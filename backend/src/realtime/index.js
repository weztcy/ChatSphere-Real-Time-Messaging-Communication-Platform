import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { parse as parseCookie } from 'cookie';
import { z } from 'zod';
import { config, logger } from '../config.js';
import { redis, key } from '../lib/db.js';
import { authenticate, cookieName } from '../middleware/security.js';
import { parse, id, assert } from '../lib/http.js';
import { User, Conversation } from '../models/index.js';
import { activeMembers, conversationAccess, publicUser, blocked } from '../services/access.js';
import { sendMessage, markReceipts } from '../services/messaging.js';
export const messageSchema = z
  .object({
    clientMessageId: z.string().uuid(),
    text: z.string().trim().max(5000).default(''),
    attachmentIds: z.array(id).max(5).default([]),
  })
  .refine((v) => v.text || v.attachmentIds.length, 'Pesan tidak boleh kosong')
  .refine((v) => new Set(v.attachmentIds).size === v.attachmentIds.length, 'Lampiran duplikat');
export async function setupRealtime(server) {
  const io = new Server(server, {
    cors: { origin: config.origin, credentials: true },
    transports: ['websocket'],
    maxHttpBufferSize: 32768,
    allowRequest: (req, cb) => cb(null, req.headers.origin === config.origin),
  });
  const pub = redis.duplicate(),
    sub = redis.duplicate();
  io.adapter(createAdapter(pub, sub, { key: key('socket') }));
  io.use(async (socket, next) => {
    try {
      socket.data.auth = await authenticate(
        parseCookie(socket.handshake.headers.cookie || '')[cookieName],
      );
      next();
    } catch {
      next(new Error('Sesi tidak valid.'));
    }
  });
  async function presence(userId) {
    const user = await User.findById(userId);
    if (!user) return;
    const convs = await Conversation.find({ members: { $elemMatch: { userId, leftAt: null } } });
    const viewers = new Set(convs.flatMap((c) => activeMembers(c).map((m) => m.userId)));
    for (const uid of viewers) io.to(`user:${uid}`).emit('presence', await publicUser(user, uid));
  }
  const presenceTimer = setInterval(async () => {
    try {
      const now = Date.now();
      const expired = await redis.zrangebyscore(key('presence:expiry'), '-inf', now);
      for (const uid of expired) {
        await redis.zremrangebyscore(key(`presence:${uid}`), '-inf', now);
        const score = await redis.zrange(key(`presence:${uid}`), -1, -1, 'WITHSCORES');
        if (score.length) await redis.zadd(key('presence:expiry'), Number(score[1]), uid);
        else {
          await redis.zrem(key('presence:expiry'), uid);
          await User.updateOne({ _id: uid }, { lastSeen: new Date() });
          await presence(uid);
        }
      }
    } catch (e) {
      logger.error({ message: e.message }, 'Presence sweep failed');
    }
  }, 10000);
  presenceTimer.unref();
  io.on('connection', async (socket) => {
    const { user, session } = socket.data.auth;
    socket.join(`user:${user.id}`);
    socket.join(`session:${session.id}`);
    logger.info({ userId: user.id, socketId: socket.id }, 'WebSocket connected');
    const heartbeat = async () => {
      await redis.zadd(key(`presence:${user.id}`), Date.now() + 45000, socket.id);
      await redis.expire(key(`presence:${user.id}`), 90);
      await redis.zadd(key('presence:expiry'), Date.now() + 45000, user.id);
    };
    try {
      await heartbeat();
      await presence(user.id);
    } catch (e) {
      logger.error({ message: e.message }, 'Presence failed');
    }
    const timer = setInterval(
      () => heartbeat().catch((e) => logger.error({ message: e.message }, 'Heartbeat failed')),
      15000,
    );
    timer.unref();
    // Revalidate every event AND periodically so revoked/expired sessions cannot receive indefinitely.
    const expiry = setInterval(async () => {
      try {
        await authenticate(parseCookie(socket.handshake.headers.cookie || '')[cookieName]);
      } catch {
        socket.disconnect(true);
      }
    }, 15000);
    expiry.unref();
    const event = (name, fn) =>
      socket.on(name, async (data, ack = () => {}) => {
        try {
          const current = await authenticate(
            parseCookie(socket.handshake.headers.cookie || '')[cookieName],
          );
          const rate = await redis.eval(
            "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],10) end; return n",
            1,
            key(`wsrate:${user.id}`),
          );
          assert(rate <= 150, 429, 'Anda telah mengirim terlalu banyak event.');
          const result = await fn(data, current.user);
          if (typeof ack === 'function') ack({ ok: true, data: result });
        } catch (e) {
          if (typeof ack === 'function')
            ack({ ok: false, error: e.status ? e.message : 'Event gagal diproses.' });
          logger.warn(
            { event: name, userId: user.id, message: e.message },
            'WebSocket event rejected',
          );
        }
      });
    event('message:send', async (data, current) => {
      const cid = parse(id, data?.conversationId);
      return sendMessage(io, current, cid, parse(messageSchema, data));
    });
    event('message:receipt', async (data) => {
      const v = parse(
        z.object({
          conversationId: id,
          messageIds: z.array(id).min(1).max(100),
          read: z.boolean().default(false),
        }),
        data,
      );
      await markReceipts(io, user.id, v.conversationId, v.messageIds, v.read);
    });
    event('typing', async (data) => {
      const v = parse(z.object({ conversationId: id, active: z.boolean() }), data);
      const { c } = await conversationAccess(v.conversationId, user.id);
      if (c.type === 'private')
        assert(
          !(await blocked(user.id, activeMembers(c).find((m) => m.userId !== user.id).userId)),
          403,
          'Interaksi diblokir.',
        );
      if (v.active) await redis.set(key(`typing:${c.id}:${user.id}`), '1', 'EX', 4);
      else await redis.del(key(`typing:${c.id}:${user.id}`));
      for (const member of activeMembers(c).filter((m) => m.userId !== user.id))
        io.to(`user:${member.userId}`).emit('typing', {
          ...v,
          userId: user.id,
          displayName: user.displayName,
          expiresAt: Date.now() + 4000,
        });
    });
    socket.on('disconnect', async () => {
      clearInterval(timer);
      clearInterval(expiry);
      try {
        await redis.zrem(key(`presence:${user.id}`), socket.id);
        if (!(await redis.zcount(key(`presence:${user.id}`), Date.now(), '+inf')))
          await User.updateOne({ _id: user.id }, { lastSeen: new Date() });
        await presence(user.id);
      } catch (e) {
        logger.error({ message: e.message }, 'Disconnect presence failed');
      }
    });
  });
  return {
    io,
    close: async () => {
      clearInterval(presenceTimer);
      await new Promise((resolve) => io.close(resolve));
      await Promise.all([pub.quit(), sub.quit()]);
    },
  };
}
