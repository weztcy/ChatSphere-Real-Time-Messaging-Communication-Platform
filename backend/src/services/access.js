import {
  User,
  Friendship,
  Block,
  Conversation,
  Message,
  Attachment,
  AuditLog,
  Notification,
} from '../models/index.js';
import { assert, pairKey } from '../lib/http.js';
import { redis, key } from '../lib/db.js';
export const activeMembers = (c) => c.members.filter((m) => !m.leftAt);
export const myMember = (c, uid) => c.members.find((m) => m.userId === uid && !m.leftAt);
export async function conversationAccess(cid, uid, session) {
  const c = await Conversation.findById(cid).session(session || null);
  assert(c, 404, 'Percakapan tidak ditemukan.');
  const member = myMember(c, uid);
  assert(member, 403, 'Anda bukan anggota aktif percakapan ini.');
  return { c, member };
}
export async function blocked(a, b) {
  return !!(await Block.exists({
    $or: [
      { blockerId: a, blockedId: b },
      { blockerId: b, blockedId: a },
    ],
  }));
}
export async function friends(a, b) {
  return !!(await Friendship.exists({ pair: pairKey(a, b), status: 'accepted' }));
}
export async function canSee(setting, owner, viewer) {
  return (
    owner === viewer ||
    setting === 'everyone' ||
    (setting === 'friends' && (await friends(owner, viewer)))
  );
}
export async function contactAllowed(actorId, targetId) {
  assert(actorId !== targetId, 400, 'Pilih pengguna lain.');
  const target = await User.findById(targetId);
  assert(
    target && !['suspended', 'disabled'].includes(target.status),
    404,
    'Pengguna tidak tersedia.',
  );
  assert(!(await blocked(actorId, targetId)), 403, 'Interaksi dengan akun ini tidak diizinkan.');
  assert(
    await canSee(target.privacy.contact, targetId, actorId),
    403,
    'Pengaturan privasi membatasi interaksi ini.',
  );
  return target;
}
export async function publicUser(user, viewer) {
  if (!user) return null;
  const obj = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    avatarId: user.avatarId,
  };
  if (user.id === viewer)
    return {
      ...obj,
      email: user.email,
      privacy: user.privacy,
      role: user.role,
      status: user.status,
      notice: user.notice,
    };
  if (await blocked(user.id, viewer)) return obj;
  if (await canSee(user.privacy.presence, user.id, viewer)) {
    obj.online = (await redis.zcount(key(`presence:${user.id}`), Date.now(), '+inf')) > 0;
  }
  if (await canSee(user.privacy.lastSeen, user.id, viewer)) obj.lastSeen = user.lastSeen;
  return obj;
}
// Cache only within one response: privacy decisions remain specific to the viewer.
const userForView = (userId, viewer, people) => {
  const key = `${userId}:${viewer}`;
  if (!people.has(key))
    people.set(
      key,
      User.findById(userId).then((user) => publicUser(user, viewer)),
    );
  return people.get(key);
};
export async function serializeMessage(m, uid, people = new Map()) {
  const obj = m.toJSON();
  obj.sender = await userForView(m.senderId, uid, people);
  obj.attachments = m.deletedAt
    ? []
    : await Attachment.find({ _id: { $in: m.attachmentIds } }).then((items) =>
        items.map((a) => ({ id: a.id, originalName: a.originalName, mime: a.mime, size: a.size })),
      );
  if (m.deletedAt) obj.text = '';
  delete obj.hiddenFor;
  delete obj.attachmentIds;
  return obj;
}
export const visibleQuery = (c, member, uid) => ({
  conversationId: c.id,
  seq: { $gt: Math.max(member.visibleFrom, member.clearedSeq) },
  hiddenFor: { $ne: uid },
});
export async function messageAccess(mid, uid) {
  const m = await Message.findById(mid);
  assert(m, 404, 'Pesan tidak ditemukan.');
  const { c, member } = await conversationAccess(m.conversationId, uid);
  assert(
    m.seq > Math.max(member.visibleFrom, member.clearedSeq) && !m.hiddenFor.includes(uid),
    404,
    'Pesan tidak tersedia.',
  );
  return { m, c, member };
}
export const audit = (actorId, action, targetId, metadata = {}) =>
  AuditLog.create({ actorId, action, targetId, metadata });
export async function notify(io, userId, data, mongoSession) {
  const [n] = await Notification.create(
    [{ userId, ...data }],
    mongoSession ? { session: mongoSession } : {},
  );
  if (!mongoSession) io?.to(`user:${userId}`).emit('notification', n.toJSON());
  return n;
}
export async function conversationSummary(c, uid, people = new Map()) {
  const member = myMember(c, uid);
  const members = await Promise.all(
    activeMembers(c).map(async (m) => ({
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      user: await userForView(m.userId, uid, people),
    })),
  );
  const last = await Message.findOne(visibleQuery(c, member, uid)).sort({ seq: -1 });
  const unread = await Message.countDocuments({
    ...visibleQuery(c, member, uid),
    senderId: { $ne: uid },
    deletedAt: null,
    receipts: { $elemMatch: { userId: uid, readAt: null } },
  });
  return {
    id: c.id,
    type: c.type,
    title: c.title,
    description: c.description,
    avatarId: c.avatarId,
    createdBy: c.createdBy,
    members,
    settings: member,
    unread,
    seq: c.seq,
    lastMessageAt: last?.createdAt || c.createdAt,
    lastMessage: last ? await serializeMessage(last, uid, people) : null,
  };
}
