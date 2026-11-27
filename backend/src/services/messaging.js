import { Conversation, Message, Attachment, User, Notification } from '../models/index.js';
import { config } from '../config.js';
import { transaction } from '../lib/db.js';
import { assert } from '../lib/http.js';
import {
  activeMembers,
  conversationAccess,
  blocked,
  serializeMessage,
  visibleQuery,
  myMember,
  contactAllowed,
} from './access.js';
export async function sendMessage(io, user, cid, data) {
  assert(user.status === 'active', 403, user.notice || 'Akun sedang dibatasi.');
  // Verify membership before honoring idempotency; a removed member cannot use an old key to fetch data.
  await conversationAccess(cid, user.id);
  let saved;
  let notifications = [];
  let replay = false;
  try {
    await transaction(async (session) => {
      notifications = [];
      const { c } = await conversationAccess(cid, user.id, session);
      const existing = await Message.findOne({
        senderId: user.id,
        clientMessageId: data.clientMessageId,
      }).session(session);
      if (existing) {
        assert(existing.conversationId === cid, 409, 'ID pesan sudah digunakan.');
        saved = existing;
        replay = true;
        return;
      }
      if (c.type === 'private')
        await contactAllowed(user.id, activeMembers(c).find((m) => m.userId !== user.id).userId);
      const recipients = activeMembers(c)
        .filter((m) => m.userId !== user.id)
        .map((m) => m.userId);
      const attachments = await Attachment.find({
        _id: { $in: data.attachmentIds },
        uploaderId: user.id,
        conversationId: cid,
        messageId: null,
        kind: 'message',
      }).session(session);
      assert(
        attachments.length === data.attachmentIds.length,
        400,
        'Lampiran tidak tersedia atau sudah digunakan.',
      );
      c.seq += 1;
      c.lastMessageAt = new Date();
      for (const member of activeMembers(c)) member.hidden = false;
      await c.save({ session }); // Serializes sends and membership changes through the same conversation document.
      [saved] = await Message.create(
        [
          {
            conversationId: cid,
            senderId: user.id,
            clientMessageId: data.clientMessageId,
            seq: c.seq,
            text: data.text,
            attachmentIds: data.attachmentIds,
            recipients,
            receipts: recipients.map((userId) => ({ userId })),
          },
        ],
        { session },
      );
      await Attachment.updateMany(
        { _id: { $in: data.attachmentIds } },
        { messageId: saved.id },
        { session },
      );
      for (const member of activeMembers(c).filter((m) => m.userId !== user.id && !m.muted)) {
        const target = await User.findById(member.userId).session(session);
        if (target?.privacy.notifications) {
          const [n] = await Notification.create(
            [
              {
                userId: target.id,
                type: 'message',
                title: c.type === 'group' ? c.title : user.displayName,
                body: target.privacy.previews
                  ? (data.text || 'Mengirim lampiran').slice(0, 160)
                  : 'Pesan baru',
                conversationId: cid,
                referenceId: saved.id,
              },
            ],
            { session },
          );
          notifications.push(n);
        }
      }
    });
  } catch (e) {
    if (e.code !== 11000) throw e;
    saved = await Message.findOne({ senderId: user.id, clientMessageId: data.clientMessageId });
    assert(saved && saved.conversationId === cid, 409, 'Konflik ID pesan.');
    replay = true;
  }
  if (!replay) {
    for (const uid of [user.id, ...saved.recipients])
      io.to(`user:${uid}`).emit('message:new', await serializeMessage(saved, uid));
    for (const n of notifications) io.to(`user:${n.userId}`).emit('notification', n.toJSON());
  }
  return serializeMessage(saved, user.id);
}
export async function markReceipts(io, uid, cid, messageIds, read) {
  const { c, member } = await conversationAccess(cid, uid);
  const messages = await Message.find({
    ...visibleQuery(c, member, uid),
    _id: { $in: messageIds },
    recipients: uid,
  });
  const now = new Date();
  for (const m of messages) {
    await Message.updateOne(
      { _id: m.id },
      {
        $set: {
          'receipts.$[r].deliveredAt': now,
        },
      },
      { arrayFilters: [{ 'r.userId': uid, 'r.deliveredAt': null }] },
    );
    if (read)
      await Message.updateOne(
        { _id: m.id },
        { $set: { 'receipts.$[r].readAt': now } },
        { arrayFilters: [{ 'r.userId': uid, 'r.readAt': null }] },
      );
  }
  if (read && messages.length)
    await Conversation.updateOne(
      { _id: cid, members: { $elemMatch: { userId: uid, leftAt: null } } },
      { $max: { 'members.$.readSeq': Math.max(...messages.map((m) => m.seq)) } },
    );
  for (const m of await Message.find({ _id: { $in: messages.map((m) => m.id) } })) {
    const latest = await Conversation.findById(cid);
    for (const target of activeMembers(latest))
      if (m.seq > myMember(latest, target.userId).visibleFrom)
        io.to(`user:${target.userId}`).emit('message:receipt', {
          id: m.id,
          conversationId: cid,
          receipts: m.receipts,
        });
  }
  io.to(`user:${uid}`).emit('conversations:changed');
}
export async function deleteMessage(io, uid, mid, everyone) {
  const { messageAccess, audit } = await import('./access.js');
  const { m, c } = await messageAccess(mid, uid);
  if (everyone) {
    assert(m.senderId === uid, 403, 'Hanya pengirim yang dapat menghapus untuk semua.');
    assert(
      Date.now() - m.createdAt.getTime() <= config.deleteMinutes * 60000,
      400,
      `Batas penghapusan adalah ${config.deleteMinutes} menit.`,
    );
    m.deletedAt ||= new Date();
    m.text = '';
    await m.save();
    for (const member of activeMembers(c))
      io.to(`user:${member.userId}`).emit('message:deleted', { id: mid, conversationId: c.id });
  } else {
    await Message.updateOne({ _id: mid }, { $addToSet: { hiddenFor: uid } });
    io.to(`user:${uid}`).emit('message:hidden', { id: mid, conversationId: c.id });
  }
  await audit(uid, everyone ? 'message.deleteEveryone' : 'message.hide', mid);
}
