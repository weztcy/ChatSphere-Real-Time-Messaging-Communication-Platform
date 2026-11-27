import { Router } from 'express';
import { z } from 'zod';
import { User, Friendship, Block, Conversation } from '../models/index.js';
import { auth, rateLimit } from '../middleware/security.js';
import { parse, id, assert, pairKey, escapeRegex } from '../lib/http.js';
import { publicUser, blocked, contactAllowed, audit, notify } from '../services/access.js';
export const usersRoutes = Router();
usersRoutes.use(auth);
const visibility = z.enum(['everyone', 'friends', 'nobody']);
usersRoutes.patch('/me', async (req, res) => {
  const v = parse(
    z.object({
      displayName: z.string().trim().min(2).max(60).optional(),
      bio: z.string().trim().max(300).optional(),
      avatarId: id.nullable().optional(),
      privacy: z
        .object({
          presence: visibility.optional(),
          lastSeen: visibility.optional(),
          contact: visibility.optional(),
          discoverable: z.boolean().optional(),
          notifications: z.boolean().optional(),
          previews: z.boolean().optional(),
        })
        .optional(),
    }),
    req.body,
  );
  if (v.avatarId) {
    const { Attachment } = await import('../models/index.js');
    assert(
      await Attachment.exists({ _id: v.avatarId, uploaderId: req.user.id, kind: 'avatar' }),
      400,
      'Foto profil tidak valid.',
    );
  }
  for (const field of ['displayName', 'bio', 'avatarId'])
    if (v[field] !== undefined) req.user[field] = v[field];
  if (v.privacy) Object.assign(req.user.privacy, v.privacy);
  await req.user.save();
  await audit(req.user.id, 'profile.update', req.user.id, { fields: Object.keys(v) });
  req.app.get('io').to(`user:${req.user.id}`).emit('profile:changed');
  const related = await Conversation.find({
    members: { $elemMatch: { userId: req.user.id, leftAt: null } },
  });
  for (const uid of new Set(
    related.flatMap((c) => c.members.filter((m) => !m.leftAt).map((m) => m.userId)),
  )) {
    req.app.get('io').to(`user:${uid}`).emit('conversations:changed');
    req.app.get('io').to(`user:${uid}`).emit('contacts:changed');
  }
  res.json(await publicUser(req.user, req.user.id));
});
usersRoutes.get('/search', async (req, res) => {
  const q = parse(z.string().trim().min(1).max(80), req.query.q);
  const blocks = await Block.find({
    $or: [{ blockerId: req.user.id }, { blockedId: req.user.id }],
  });
  const excluded = blocks.flatMap((b) => [b.blockerId, b.blockedId]);
  excluded.push(req.user.id);
  const users = await User.find({
    _id: { $nin: excluded },
    'privacy.discoverable': true,
    status: 'active',
    $or: [
      { displayName: { $regex: escapeRegex(q), $options: 'i' } },
      { username: { $regex: escapeRegex(q), $options: 'i' } },
    ],
  }).limit(30);
  res.json(await Promise.all(users.map((u) => publicUser(u, req.user.id))));
});
usersRoutes.get('/blocks', async (req, res) => {
  const blocks = await Block.find({ blockerId: req.user.id });
  res.json(
    await Promise.all(
      blocks.map(async (b) => ({
        id: b.id,
        user: await publicUser(await User.findById(b.blockedId), req.user.id),
      })),
    ),
  );
});
usersRoutes.post('/:id/block', async (req, res) => {
  const uid = parse(id, req.params.id);
  assert(uid !== req.user.id && (await User.exists({ _id: uid })), 400, 'Akun tidak valid.');
  await Block.updateOne(
    { blockerId: req.user.id, blockedId: uid },
    { $setOnInsert: { blockerId: req.user.id, blockedId: uid } },
    { upsert: true },
  );
  await Friendship.deleteOne({ pair: pairKey(uid, req.user.id), status: 'pending' });
  await audit(req.user.id, 'user.block', uid);
  req.app.get('io').to(`user:${req.user.id}`).emit('contacts:changed');
  for (const target of [uid, req.user.id])
    req.app.get('io').to(`user:${target}`).emit('conversations:changed');
  res.json({ ok: true });
});
usersRoutes.delete('/:id/block', async (req, res) => {
  const uid = parse(id, req.params.id);
  await Block.deleteOne({ blockerId: req.user.id, blockedId: uid });
  await audit(req.user.id, 'user.unblock', uid);
  for (const target of [uid, req.user.id])
    req.app.get('io').to(`user:${target}`).emit('conversations:changed');
  res.json({ ok: true });
});
usersRoutes.get('/:id', async (req, res) => {
  const uid = parse(id, req.params.id);
  const user = await User.findById(uid);
  assert(user, 404, 'Pengguna tidak ditemukan.');
  res.json(await publicUser(user, req.user.id));
});
export const friendsRoutes = Router();
friendsRoutes.use(auth);
friendsRoutes.get('/', async (req, res) => {
  const relations = await Friendship.find({
    $or: [{ requesterId: req.user.id }, { recipientId: req.user.id }],
  }).sort({ updatedAt: -1 });
  res.json(
    await Promise.all(
      relations.map(async (r) => ({
        ...r.toJSON(),
        incoming: r.recipientId === req.user.id,
        user: await publicUser(
          await User.findById(r.requesterId === req.user.id ? r.recipientId : r.requesterId),
          req.user.id,
        ),
      })),
    ),
  );
});
friendsRoutes.post('/', rateLimit('friend', 30, 3600, true), async (req, res) => {
  const { userId } = parse(z.object({ userId: id }), req.body);
  await contactAllowed(req.user.id, userId);
  assert(req.user.status === 'active', 403, 'Akun sedang dibatasi.');
  const friendship = await Friendship.create({
    pair: pairKey(req.user.id, userId),
    requesterId: req.user.id,
    recipientId: userId,
    status: 'pending',
  });
  await audit(req.user.id, 'friend.request', friendship.id);
  await notify(req.app.get('io'), userId, {
    type: 'friend',
    title: 'Permintaan pertemanan',
    body: `${req.user.displayName} ingin berteman dengan Anda.`,
    referenceId: friendship.id,
  });
  for (const uid of [userId, req.user.id])
    req.app.get('io').to(`user:${uid}`).emit('contacts:changed');
  res.status(201).json(friendship);
});
friendsRoutes.patch('/:id', async (req, res) => {
  const fid = parse(id, req.params.id);
  const v = parse(z.object({ action: z.enum(['accept', 'reject', 'cancel', 'remove']) }), req.body);
  const r = await Friendship.findById(fid);
  assert(
    r && [r.requesterId, r.recipientId].includes(req.user.id),
    404,
    'Permintaan tidak ditemukan.',
  );
  if (v.action === 'accept') {
    assert(
      r.recipientId === req.user.id && r.status === 'pending',
      403,
      'Tidak dapat menerima permintaan ini.',
    );
    assert(!(await blocked(r.requesterId, r.recipientId)), 403, 'Interaksi diblokir.');
    await Friendship.updateOne({ _id: fid, status: 'pending' }, { status: 'accepted' });
  } else {
    assert(
      v.action === 'remove'
        ? r.status === 'accepted'
        : r.status === 'pending' &&
            (v.action === 'cancel' ? r.requesterId === req.user.id : r.recipientId === req.user.id),
      403,
      'Tindakan tidak diizinkan.',
    );
    await Friendship.deleteOne({ _id: fid });
  }
  for (const uid of [r.requesterId, r.recipientId])
    req.app.get('io').to(`user:${uid}`).emit('contacts:changed');
  await audit(req.user.id, `friend.${v.action}`, fid);
  res.json({ ok: true });
});
