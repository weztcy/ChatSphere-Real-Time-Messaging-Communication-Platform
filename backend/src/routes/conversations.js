import { Router } from 'express';
import { z } from 'zod';
import { Conversation, Message, Attachment } from '../models/index.js';
import { auth, rateLimit } from '../middleware/security.js';
import { parse, assert, id, pairKey, escapeRegex } from '../lib/http.js';
import { transaction } from '../lib/db.js';
import {
  activeMembers,
  myMember,
  conversationAccess,
  contactAllowed,
  conversationSummary,
  serializeMessage,
  visibleQuery,
  audit,
} from '../services/access.js';
import { sendMessage, markReceipts, deleteMessage } from '../services/messaging.js';
import { messageSchema } from '../realtime/index.js';
export const conversationRoutes = Router();
conversationRoutes.use(auth);
const freshMember = (uid, role = 'member', seq = 0) => ({
  userId: uid,
  role,
  joinedAt: new Date(),
  visibleFrom: seq,
  readSeq: seq,
});
const changed = (req, c) => {
  for (const m of activeMembers(c))
    req.app.get('io').to(`user:${m.userId}`).emit('conversations:changed');
};
conversationRoutes.get('/', async (req, res) => {
  const cs = await Conversation.find({
    members: { $elemMatch: { userId: req.user.id, leftAt: null, hidden: { $ne: true } } },
  }).sort({ lastMessageAt: -1, createdAt: -1 });
  const people = new Map();
  res.json(await Promise.all(cs.map((c) => conversationSummary(c, req.user.id, people))));
});
conversationRoutes.post('/', rateLimit('conversations', 30, 600, true), async (req, res) => {
  const v = parse(
    z.discriminatedUnion('type', [
      z.object({ type: z.literal('private'), userId: id }),
      z.object({
        type: z.literal('group'),
        title: z.string().trim().min(2).max(80),
        userIds: z.array(id).max(99).default([]),
      }),
    ]),
    req.body,
  );
  assert(req.user.status === 'active', 403, 'Akun sedang dibatasi.');
  let c;
  if (v.type === 'private') {
    await contactAllowed(req.user.id, v.userId);
    const pk = pairKey(req.user.id, v.userId);
    c = await Conversation.findOneAndUpdate(
      { type: 'private', privateKey: pk },
      {
        $setOnInsert: {
          type: 'private',
          privateKey: pk,
          createdBy: req.user.id,
          members: [freshMember(req.user.id), freshMember(v.userId)],
        },
      },
      { upsert: true, new: true },
    );
    const own = myMember(c, req.user.id);
    if (own.hidden) {
      own.hidden = false;
      await c.save();
    }
  } else {
    const ids = [...new Set(v.userIds.filter((uid) => uid !== req.user.id))];
    for (const uid of ids) await contactAllowed(req.user.id, uid);
    c = await Conversation.create({
      type: 'group',
      title: v.title,
      createdBy: req.user.id,
      members: [freshMember(req.user.id, 'admin'), ...ids.map((uid) => freshMember(uid))],
    });
  }
  changed(req, c);
  await audit(req.user.id, 'conversation.create', c.id, { type: c.type });
  res.status(201).json(await conversationSummary(c, req.user.id));
});
conversationRoutes.get('/search', async (req, res) => {
  const v = parse(
    z.object({
      q: z.string().trim().min(1).max(100),
      conversationId: id.optional(),
      before: z.coerce.number().int().positive().optional(),
    }),
    req.query,
  );
  const cs = v.conversationId
    ? [(await conversationAccess(v.conversationId, req.user.id)).c]
    : await Conversation.find({ members: { $elemMatch: { userId: req.user.id, leftAt: null } } });
  const filters = cs.map((c) => visibleQuery(c, myMember(c, req.user.id), req.user.id));
  if (!filters.length) return res.json([]);
  const messages = await Message.find({
    $or: filters,
    deletedAt: null,
    text: { $regex: escapeRegex(v.q), $options: 'i' },
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(50);
  const people = new Map();
  res.json(await Promise.all(messages.map((m) => serializeMessage(m, req.user.id, people))));
});
conversationRoutes.get('/:id', async (req, res) => {
  const { c } = await conversationAccess(parse(id, req.params.id), req.user.id);
  res.json(await conversationSummary(c, req.user.id));
});
conversationRoutes.patch('/:id/settings', async (req, res) => {
  const cid = parse(id, req.params.id);
  const v = parse(
    z.object({
      archived: z.boolean().optional(),
      muted: z.boolean().optional(),
      hidden: z.boolean().optional(),
    }),
    req.body,
  );
  await transaction(async (session) => {
    const { c, member } = await conversationAccess(cid, req.user.id, session);
    Object.assign(member, v);
    if (v.hidden) {
      member.clearedSeq = c.seq;
      member.readSeq = c.seq;
    }
    await c.save({ session });
  });
  req.app.get('io').to(`user:${req.user.id}`).emit('conversations:changed');
  await audit(req.user.id, 'conversation.settings', cid, v);
  res.json({ ok: true });
});
conversationRoutes.get('/:id/messages', async (req, res) => {
  const { c, member } = await conversationAccess(parse(id, req.params.id), req.user.id);
  const v = parse(
    z.object({
      before: z.coerce.number().int().positive().optional(),
      after: z.coerce.number().int().min(0).optional(),
      around: id.optional(),
      limit: z.coerce.number().int().min(1).max(100).default(40),
    }),
    req.query,
  );
  const filter = visibleQuery(c, member, req.user.id);
  if (v.before) filter.seq.$lt = v.before;
  if (v.after !== undefined) filter.seq.$gt = Math.max(filter.seq.$gt, v.after);
  if (v.around) {
    const target = await Message.findOne({ ...filter, _id: v.around });
    assert(target, 404, 'Pesan tidak ditemukan.');
    filter.seq.$gte = Math.max(filter.seq.$gt + 1, target.seq - 20);
    filter.seq.$lte = target.seq + 20;
  }
  const messages = await Message.find(filter)
    .sort({ seq: v.after !== undefined ? 1 : -1 })
    .limit(v.limit + 1);
  const hasMore = messages.length > v.limit;
  if (hasMore) messages.pop();
  messages.sort((a, b) => a.seq - b.seq);
  const people = new Map();
  res.json({
    messages: await Promise.all(messages.map((m) => serializeMessage(m, req.user.id, people))),
    hasMore,
    latestSeq: c.seq,
  });
});
conversationRoutes.post('/:id/messages', rateLimit('messages', 120, 60, true), async (req, res) => {
  res
    .status(201)
    .json(
      await sendMessage(
        req.app.get('io'),
        req.user,
        parse(id, req.params.id),
        parse(messageSchema, req.body),
      ),
    );
});
conversationRoutes.post('/:id/receipts', async (req, res) => {
  const v = parse(
    z.object({ messageIds: z.array(id).min(1).max(100), read: z.boolean().default(false) }),
    req.body,
  );
  await markReceipts(
    req.app.get('io'),
    req.user.id,
    parse(id, req.params.id),
    v.messageIds,
    v.read,
  );
  res.json({ ok: true });
});
conversationRoutes.delete('/:id/messages/:mid', async (req, res) => {
  const cid = parse(id, req.params.id),
    mid = parse(id, req.params.mid);
  assert(await Message.exists({ _id: mid, conversationId: cid }), 404, 'Pesan tidak ditemukan.');
  await deleteMessage(req.app.get('io'), req.user.id, mid, req.query.everyone === 'true');
  res.json({ ok: true });
});
conversationRoutes.patch('/:id/group', async (req, res) => {
  const cid = parse(id, req.params.id);
  const v = parse(
    z.object({
      title: z.string().trim().min(2).max(80).optional(),
      description: z.string().trim().max(500).optional(),
      avatarId: id.nullable().optional(),
    }),
    req.body,
  );
  let changedC;
  if (v.avatarId)
    assert(
      await Attachment.exists({
        _id: v.avatarId,
        uploaderId: req.user.id,
        conversationId: cid,
        kind: 'group-avatar',
      }),
      400,
      'Foto grup tidak valid.',
    );
  await transaction(async (session) => {
    const { c, member } = await conversationAccess(cid, req.user.id, session);
    assert(c.type === 'group' && member.role === 'admin', 403, 'Hanya admin grup.');
    Object.assign(c, v);
    c.events.push({ action: 'group.update', actorId: req.user.id, at: new Date() });
    await c.save({ session });
    changedC = c;
  });
  changed(req, changedC);
  await audit(req.user.id, 'group.update', cid);
  res.json({ ok: true });
});
conversationRoutes.post('/:id/members', async (req, res) => {
  const cid = parse(id, req.params.id);
  const { userId } = parse(z.object({ userId: id }), req.body);
  await contactAllowed(req.user.id, userId);
  let result;
  await transaction(async (session) => {
    const { c, member } = await conversationAccess(cid, req.user.id, session);
    assert(c.type === 'group' && member.role === 'admin', 403, 'Hanya admin grup.');
    assert(!myMember(c, userId), 409, 'Pengguna sudah menjadi anggota.');
    assert(activeMembers(c).length < 100, 400, 'Grup maksimal 100 anggota.');
    const old = c.members.find((m) => m.userId === userId);
    if (old) {
      Object.assign(old, freshMember(userId, 'member', c.seq), {
        leftAt: null,
        hidden: false,
        clearedSeq: c.seq,
      });
    } else c.members.push(freshMember(userId, 'member', c.seq));
    c.events.push({ action: 'member.join', actorId: req.user.id, userId, at: new Date() });
    await c.save({ session });
    result = c;
  });
  changed(req, result);
  await audit(req.user.id, 'group.invite', cid, { userId });
  res.json({ ok: true });
});
conversationRoutes.patch('/:id/members/:uid', async (req, res) => {
  const cid = parse(id, req.params.id),
    uid = parse(id, req.params.uid);
  const { action } = parse(
    z.object({ action: z.enum(['promote', 'demote', 'remove', 'leave']) }),
    req.body,
  );
  let result;
  await transaction(async (session) => {
    const { c, member } = await conversationAccess(cid, req.user.id, session);
    assert(c.type === 'group', 400, 'Bukan grup.');
    assert(
      action === 'leave' ? uid === req.user.id : member.role === 'admin',
      403,
      'Tidak memiliki izin.',
    );
    const target = myMember(c, uid);
    assert(target, 404, 'Anggota tidak ditemukan.');
    if (action === 'promote') target.role = 'admin';
    if (action === 'demote') target.role = 'member';
    if (['remove', 'leave'].includes(action)) target.leftAt = new Date();
    const active = activeMembers(c);
    assert(
      !active.length || active.some((m) => m.role === 'admin'),
      400,
      'Alihkan admin sebelum admin terakhir keluar atau diturunkan.',
    );
    c.events.push({
      action: `member.${action}`,
      actorId: req.user.id,
      userId: uid,
      at: new Date(),
    });
    await c.save({ session });
    result = c;
  });
  changed(req, result);
  req.app.get('io').to(`user:${uid}`).emit('conversations:changed');
  await audit(req.user.id, `group.${action}`, cid, { userId: uid });
  res.json({ ok: true });
});
conversationRoutes.get('/:id/events', async (req, res) => {
  const { c } = await conversationAccess(parse(id, req.params.id), req.user.id);
  res.json(c.events.slice(-100).reverse());
});
