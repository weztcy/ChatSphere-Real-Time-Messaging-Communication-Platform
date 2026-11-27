import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connect, redis } from '../src/lib/db.js';
import { config } from '../src/config.js';
import { User, Friendship, Conversation } from '../src/models/index.js';
import { pairKey } from '../src/lib/http.js';
import { sendMessage } from '../src/services/messaging.js';
if (config.production && !process.env.ALLOW_DEMO_SEED)
  throw new Error('Demo seed disabled in production. Set ALLOW_DEMO_SEED=1 only for local review.');
await connect();
const passwordHash = await bcrypt.hash('ChatSphere2026!', 12);
const users = [];
for (const [username, displayName, bio, role] of [
  ['dimas', 'Dimas Pratama', 'Merangkai ide, satu percakapan setiap hari.', 'user'],
  ['nadia', 'Nadia Putri', 'Designing things that bring people together ✨', 'user'],
  ['rizky', 'Rizky Aditya', 'Kode, kopi, dan percakapan yang baik.', 'user'],
  ['admin', 'Moderator ChatSphere', 'Menjaga ruang percakapan tetap nyaman.', 'admin'],
]) {
  const u = await User.findOneAndUpdate(
    { email: `${username}@chatsphere.local` },
    {
      $setOnInsert: {
        email: `${username}@chatsphere.local`,
        username,
        displayName,
        bio,
        role,
        passwordHash,
      },
    },
    { upsert: true, new: true },
  );
  users.push(u);
}
for (const u of users.slice(1, 3))
  await Friendship.updateOne(
    { pair: pairKey(users[0].id, u.id) },
    {
      $setOnInsert: {
        pair: pairKey(users[0].id, u.id),
        requesterId: users[0].id,
        recipientId: u.id,
        status: 'accepted',
      },
    },
    { upsert: true },
  );
const members = (ids, admin) =>
  ids.map((uid) => ({
    userId: uid,
    role: uid === admin ? 'admin' : 'member',
    joinedAt: new Date(),
  }));
const privateKey = pairKey(users[0].id, users[1].id);
const dm = await Conversation.findOneAndUpdate(
  { type: 'private', privateKey },
  {
    $setOnInsert: {
      type: 'private',
      privateKey,
      createdBy: users[0].id,
      members: members([users[0].id, users[1].id]),
    },
  },
  { upsert: true, new: true },
);
let group = await Conversation.findOne({
  type: 'group',
  title: 'Ruang Kreatif',
  createdBy: users[0].id,
});
group ||= await Conversation.create({
  type: 'group',
  title: 'Ruang Kreatif',
  description: 'Tempat ide kecil tumbuh menjadi sesuatu yang berarti.',
  createdBy: users[0].id,
  members: members(
    users.slice(0, 3).map((u) => u.id),
    users[0].id,
  ),
});
const noop = { to: () => ({ emit() {} }) };
if (!dm.seq) {
  await sendMessage(noop, users[1], dm.id, {
    text: 'Halo Dimas! Selamat datang di ChatSphere 👋',
    attachmentIds: [],
    clientMessageId: '00000000-0000-4000-8000-000000000001',
  });
  await sendMessage(noop, users[0], dm.id, {
    text: 'Halo Nadia! Senang punya ruang untuk tetap terhubung.',
    attachmentIds: [],
    clientMessageId: '00000000-0000-4000-8000-000000000002',
  });
  await sendMessage(noop, users[1], dm.id, {
    text: 'Ide berikutnya dimulai dari percakapan kecil. Siap berkolaborasi? ✨',
    attachmentIds: [],
    clientMessageId: '00000000-0000-4000-8000-000000000003',
  });
}
if (!group.seq)
  await sendMessage(noop, users[2], group.id, {
    text: 'Selamat datang di Ruang Kreatif! Bagikan inspirasi, file, dan ide kita di sini. 🚀',
    attachmentIds: [],
    clientMessageId: '00000000-0000-4000-8000-000000000004',
  });
console.log(
  'Demo siap: dimas / nadia / rizky / admin @chatsphere.local. Kata sandi: ChatSphere2026! (lokal saja).',
);
await mongoose.disconnect();
await redis.quit();
