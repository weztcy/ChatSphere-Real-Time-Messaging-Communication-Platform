import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { io as client } from 'socket.io-client';
const dbName = `chatsphere_test_${process.pid}`;
process.env.MONGODB_URI = `mongodb://127.0.0.1:27183/${dbName}?replicaSet=rs0&directConnection=true`;
process.env.REDIS_PREFIX = dbName;
process.env.LOG_LEVEL = 'silent';
process.env.UPLOAD_DIR = `uploads/test-${process.pid}`;
const { config } = await import('../src/config.js');
const { connect, redis, key } = await import('../src/lib/db.js');
const { createApp } = await import('../src/app.js');
const { setupRealtime } = await import('../src/realtime/index.js');
const { User, Session, Message, Reset, AuditLog, Attachment } =
  await import('../src/models/index.js');
const { default: mongoose } = await import('mongoose');
let app, server, rt, app2, server2, rt2, a, b, outsider, admin, cid, mid, socketA, socketB;
const sockets = [];
const req = (actor, method, url, body) => {
  const r = request(app)[method](`/api${url}`).set('Origin', config.origin);
  if (actor) r.set('Cookie', actor.cookie);
  return body ? r.send(body) : r;
};
async function register(name) {
  const r = await req(null, 'post', '/auth/register', {
    username: name,
    displayName: `User ${name}`,
    email: `${name}@example.com`,
    password: 'SecurePassword123!',
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.user.id, cookie: r.headers['set-cookie'][0].split(';')[0] };
}
async function send(actor, conversationId, text, more = {}) {
  return req(actor, 'post', `/conversations/${conversationId}/messages`, {
    text,
    clientMessageId: crypto.randomUUID(),
    attachmentIds: [],
    ...more,
  });
}
async function socket(actor, url) {
  const s = client(url, {
    transports: ['websocket'],
    extraHeaders: { Origin: config.origin, Cookie: actor.cookie },
    reconnection: false,
    forceNew: true,
  });
  sockets.push(s);
  await new Promise((resolve, reject) => {
    s.once('connect', resolve);
    s.once('connect_error', reject);
  });
  return s;
}
const once = (socket, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout ${event}`)), 5000);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
const ack = (s, event, data) =>
  new Promise((resolve) =>
    s
      .timeout(5000)
      .emit(event, data, (err, result) =>
        resolve(err ? { ok: false, error: err.message } : result),
      ),
  );
before(async () => {
  await connect();
  app = createApp();
  server = http.createServer(app);
  rt = await setupRealtime(server);
  app.set('io', rt.io);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  app2 = createApp();
  server2 = http.createServer(app2);
  rt2 = await setupRealtime(server2);
  app2.set('io', rt2.io);
  await new Promise((resolve) => server2.listen(0, '127.0.0.1', resolve));
  a = await register('alice');
  b = await register('bob');
  outsider = await register('outsider');
  admin = await register('moderator');
  await User.updateOne({ _id: admin.id }, { role: 'admin' });
});
after(async () => {
  for (const s of sockets) s.disconnect();
  if (rt) await rt.close();
  if (rt2) await rt2.close();
  if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  const keys = await redis.keys(key('*'));
  if (keys.length) await redis.del(...keys);
  await mongoose.disconnect();
  await redis.quit();
  const target = path.resolve(config.uploads);
  assert.ok(target.includes(`test-${process.pid}`));
  await fs.rm(target, { recursive: true, force: true });
});
test('registration validates password, unique identity, safe responses and origin', async () => {
  const weak = await req(null, 'post', '/auth/register', {
    username: 'weak',
    displayName: 'Weak',
    email: 'weak@example.com',
    password: 'weak',
  });
  assert.equal(weak.status, 400);
  const duplicate = await req(null, 'post', '/auth/register', {
    username: 'alice',
    displayName: 'Alice',
    email: 'other@example.com',
    password: 'SecurePassword123!',
  });
  assert.equal(duplicate.status, 409);
  assert.equal((await request(app).post('/api/auth/login').send({})).status, 403);
  const me = await req(a, 'get', '/auth/me');
  assert.equal(me.status, 200);
  assert.ok(!JSON.stringify(me.body).includes('passwordHash'));
  assert.equal((await req(null, 'get', '/conversations')).status, 401);
  assert.equal((await req(a, 'get', '/admin/reports')).status, 403);
});
test('friendship supports accept, reject, cancel, remove; prevents self and duplicates', async () => {
  assert.equal((await req(a, 'post', '/friends', { userId: a.id })).status, 400);
  const f = await req(a, 'post', '/friends', { userId: b.id });
  assert.equal(f.status, 201);
  assert.equal((await req(a, 'post', '/friends', { userId: b.id })).status, 409);
  assert.equal((await req(a, 'patch', `/friends/${f.body.id}`, { action: 'accept' })).status, 403);
  assert.equal((await req(b, 'patch', `/friends/${f.body.id}`, { action: 'accept' })).status, 200);
  assert.equal((await req(a, 'get', '/friends')).body[0].status, 'accepted');
  const other = await req(a, 'post', '/friends', { userId: outsider.id });
  assert.equal(
    (await req(a, 'patch', `/friends/${other.body.id}`, { action: 'cancel' })).status,
    200,
  );
  const other2 = await req(outsider, 'post', '/friends', { userId: a.id });
  assert.equal(
    (await req(a, 'patch', `/friends/${other2.body.id}`, { action: 'reject' })).status,
    200,
  );
});
test('private conversation is unique and outsiders cannot read or send', async () => {
  const c = await req(a, 'post', '/conversations', { type: 'private', userId: b.id });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  cid = c.body.id;
  const duplicate = await req(b, 'post', '/conversations', { type: 'private', userId: a.id });
  assert.equal(duplicate.body.id, cid);
  assert.equal((await req(outsider, 'get', `/conversations/${cid}/messages`)).status, 403);
  assert.equal((await send(outsider, cid, 'intrusion')).status, 403);
});
test('two backend instances deliver WebSocket events via Redis; delivery requires client acknowledgement', async () => {
  socketA = await socket(a, `http://127.0.0.1:${server.address().port}`);
  socketB = await socket(b, `http://127.0.0.1:${server2.address().port}`);
  const received = once(socketB, 'message:new');
  const r = await send(a, cid, 'Hello realtime 👋');
  assert.equal(r.status, 201);
  mid = r.body.id;
  assert.equal((await received).id, mid);
  assert.equal(r.body.receipts[0].deliveredAt, undefined);
  const update = once(socketA, 'message:receipt');
  assert.equal(
    (await ack(socketB, 'message:receipt', { conversationId: cid, messageIds: [mid], read: false }))
      .ok,
    true,
  );
  assert.ok((await update).receipts[0].deliveredAt);
  assert.equal(
    (await ack(socketB, 'message:receipt', { conversationId: cid, messageIds: [mid], read: true }))
      .ok,
    true,
  );
  assert.ok((await Message.findById(mid)).receipts[0].readAt);
  const typing = once(socketA, 'typing');
  await ack(socketB, 'typing', { conversationId: cid, active: true });
  assert.equal((await typing).userId, b.id);
  const intrusion = await ack(socketB, 'typing', {
    conversationId: new mongoose.Types.ObjectId().toString(),
    active: true,
  });
  assert.equal(intrusion.ok, false);
});
test('idempotent retries and concurrent sends persist once with total sequence ordering', async () => {
  const clientMessageId = crypto.randomUUID();
  const results = await Promise.all(
    Array.from({ length: 4 }, () => send(a, cid, 'Retry exactly once', { clientMessageId })),
  );
  assert.ok(
    results.every((r) => r.status === 201),
    JSON.stringify(results.map((r) => r.body)),
  );
  assert.equal(new Set(results.map((r) => r.body.id)).size, 1);
  const burst = await Promise.all(Array.from({ length: 5 }, (_, i) => send(a, cid, `Burst ${i}`)));
  assert.ok(burst.every((r) => r.status === 201));
  const msgs = await Message.find({ conversationId: cid }).sort({ seq: 1 });
  assert.equal(new Set(msgs.map((m) => m.seq)).size, msgs.length);
  assert.equal(await Message.countDocuments({ clientMessageId }), 1);
});
test('pagination, scoped search, offline sync and receipt privacy', async () => {
  const page1 = await req(b, 'get', `/conversations/${cid}/messages?limit=2`);
  assert.equal(page1.body.messages.length, 2);
  assert.equal(page1.body.hasMore, true);
  const page2 = await req(
    b,
    'get',
    `/conversations/${cid}/messages?before=${page1.body.messages[0].seq}&limit=2`,
  );
  assert.ok(page2.body.messages.at(-1).seq < page1.body.messages[0].seq);
  assert.equal(
    (await req(outsider, 'get', `/conversations/search?q=Hello&conversationId=${cid}`)).status,
    403,
  );
  assert.equal((await req(outsider, 'get', '/conversations/search?q=Hello')).body.length, 0);
  assert.equal(
    (await req(a, 'get', `/conversations/search?q=Hello&conversationId=${cid}`)).body[0].id,
    mid,
  );
  socketB.disconnect();
  const after = (await Message.findOne({ conversationId: cid }).sort({ seq: -1 })).seq;
  await send(a, cid, 'Offline catchup');
  const catchup = await req(b, 'get', `/conversations/${cid}/messages?after=${after}`);
  assert.equal(catchup.body.messages[0].text, 'Offline catchup');
  socketB = await socket(b, `http://127.0.0.1:${server2.address().port}`);
});
test('attachments use content detection and participant authorization, never public storage', async () => {
  const upload = await request(app)
    .post('/api/files')
    .set('Origin', config.origin)
    .set('Cookie', a.cookie)
    .field('conversationId', cid)
    .field('kind', 'message')
    .attach('file', Buffer.from('Private document content'), 'notes.txt');
  assert.equal(upload.status, 201, JSON.stringify(upload.body));
  assert.equal((await req(a, 'get', `/files/${upload.body.id}`)).status, 404);
  const m = await send(a, cid, 'Document', { attachmentIds: [upload.body.id] });
  assert.equal(m.status, 201);
  assert.equal((await req(b, 'get', `/files/${upload.body.id}`)).status, 200);
  assert.equal((await req(outsider, 'get', `/files/${upload.body.id}`)).status, 403);
  assert.equal((await req(null, 'get', `/files/${upload.body.id}`)).status, 401);
  assert.equal((await send(a, cid, 'Reuse', { attachmentIds: [upload.body.id] })).status, 400);
  const spoof = await request(app)
    .post('/api/files')
    .set('Origin', config.origin)
    .set('Cookie', a.cookie)
    .field('conversationId', cid)
    .attach('file', Buffer.from('<script>alert(1)</script>'), {
      filename: 'bad.png',
      contentType: 'image/png',
    });
  assert.equal(spoof.status, 400);
  await req(a, 'delete', `/conversations/${cid}/messages/${m.body.id}?everyone=true`);
  assert.equal((await req(b, 'get', `/files/${upload.body.id}`)).status, 404);
});
test('group admins, membership history, join boundaries and last-admin invariant', async () => {
  const group = await req(a, 'post', '/conversations', {
    type: 'group',
    title: 'Engineering',
    userIds: [b.id],
  });
  const gid = group.body.id;
  assert.equal(group.status, 201);
  const first = await send(a, gid, 'Before outsider joins');
  assert.equal(
    (await req(b, 'patch', `/conversations/${gid}/group`, { title: 'Hijack' })).status,
    403,
  );
  assert.equal(
    (await req(a, 'post', `/conversations/${gid}/members`, { userId: outsider.id })).status,
    200,
  );
  assert.equal(
    (await req(outsider, 'get', `/conversations/${gid}/messages`)).body.messages.length,
    0,
  );
  const next = await send(a, gid, 'After joining');
  assert.equal(
    (await req(outsider, 'get', `/conversations/${gid}/messages`)).body.messages[0].id,
    next.body.id,
  );
  assert.equal(
    (await req(a, 'patch', `/conversations/${gid}/members/${a.id}`, { action: 'leave' })).status,
    400,
  );
  assert.equal(
    (await req(a, 'patch', `/conversations/${gid}/members/${b.id}`, { action: 'promote' })).status,
    200,
  );
  assert.equal(
    (await req(b, 'patch', `/conversations/${gid}/members/${outsider.id}`, { action: 'remove' }))
      .status,
    200,
  );
  assert.equal((await req(outsider, 'get', `/conversations/${gid}/messages`)).status, 403);
  assert.equal(
    (
      await req(outsider, 'post', `/conversations/${gid}/messages`, {
        text: 'replay',
        clientMessageId: next.body.clientMessageId,
      })
    ).status,
    403,
  );
  assert.ok((await req(a, 'get', `/conversations/${gid}/events`)).body.length >= 3);
  assert.equal(
    (await req(a, 'patch', `/conversations/${gid}/members/${a.id}`, { action: 'leave' })).status,
    200,
  );
});
test('privacy controls contact, discovery, presence and block without deleting history', async () => {
  await req(b, 'patch', '/users/me', {
    privacy: { contact: 'friends', discoverable: false, presence: 'nobody', lastSeen: 'nobody' },
  });
  assert.equal((await req(outsider, 'get', '/users/search?q=bob')).body.length, 0);
  assert.equal(
    (await req(outsider, 'post', '/conversations', { type: 'private', userId: b.id })).status,
    403,
  );
  const visible = await req(a, 'get', `/users/${b.id}`);
  assert.equal(visible.body.online, undefined);
  assert.equal(visible.body.lastSeen, undefined);
  await req(b, 'post', `/users/${a.id}/block`);
  assert.equal((await send(a, cid, 'blocked')).status, 403);
  assert.ok((await req(a, 'get', `/conversations/${cid}/messages`)).body.messages.length > 0);
  await req(b, 'delete', `/users/${a.id}/block`);
  assert.equal((await send(a, cid, 'unblocked')).status, 201);
  await req(b, 'patch', '/users/me', { privacy: { contact: 'everyone', discoverable: true } });
});
test('mute prevents notification creation; archive and clearing are user-specific', async () => {
  await req(b, 'patch', `/conversations/${cid}/settings`, { muted: true, archived: true });
  const before = (await req(b, 'get', '/notifications')).body.length;
  await send(a, cid, 'Quiet message');
  assert.equal((await req(b, 'get', '/notifications')).body.length, before);
  const bList = (await req(b, 'get', '/conversations')).body;
  assert.equal(bList.find((c) => c.id === cid).settings.archived, true);
  await req(b, 'patch', `/conversations/${cid}/settings`, { hidden: true });
  assert.equal((await req(b, 'get', `/conversations/${cid}/messages`)).body.messages.length, 0);
  assert.ok((await req(a, 'get', `/conversations/${cid}/messages`)).body.messages.length > 0);
  await send(a, cid, 'A fresh start');
  const bAfter = await req(b, 'get', `/conversations/${cid}/messages`);
  assert.equal(bAfter.body.messages.length, 1);
  await req(b, 'patch', `/conversations/${cid}/settings`, { muted: false, archived: false });
});
test('message hiding and time-limited deletion are enforced server-side', async () => {
  const m = await send(a, cid, 'Delete me');
  assert.equal(
    (await req(b, 'delete', `/conversations/${cid}/messages/${m.body.id}?everyone=true`)).status,
    403,
  );
  await req(b, 'delete', `/conversations/${cid}/messages/${m.body.id}`);
  assert.ok(
    (await req(a, 'get', `/conversations/${cid}/messages`)).body.messages.some(
      (x) => x.id === m.body.id,
    ),
  );
  assert.ok(
    !(await req(b, 'get', `/conversations/${cid}/messages`)).body.messages.some(
      (x) => x.id === m.body.id,
    ),
  );
  const old = await send(a, cid, 'Expired');
  await Message.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(old.body.id) },
    { $set: { createdAt: new Date(Date.now() - 3600000) } },
  );
  assert.equal(
    (await req(a, 'delete', `/conversations/${cid}/messages/${old.body.id}?everyone=true`)).status,
    400,
  );
});
test('reported evidence is scoped; moderators have no general private-chat access', async () => {
  const evidence = await send(b, cid, 'Report this example');
  assert.equal(
    (
      await req(outsider, 'post', '/reports', {
        reportedId: b.id,
        category: 'spam',
        description: 'Not my message',
        messageId: evidence.body.id,
      })
    ).status,
    403,
  );
  const r = await req(a, 'post', '/reports', {
    reportedId: b.id,
    category: 'spam',
    description: 'Repeated test spam',
    messageId: evidence.body.id,
  });
  assert.equal(r.status, 201);
  const list = await req(admin, 'get', '/admin/reports');
  assert.equal(list.body[0].evidence.text, 'Report this example');
  assert.equal((await req(admin, 'get', `/conversations/${cid}/messages`)).status, 403);
  assert.equal(
    (await req(admin, 'patch', `/admin/reports/${r.body.id}`, { status: 'reviewing' })).status,
    200,
  );
  assert.equal(
    (
      await req(admin, 'post', `/admin/reports/${r.body.id}/actions`, {
        action: 'restrict',
        reason: 'Test restriction reason',
      })
    ).status,
    200,
  );
  assert.equal((await send(b, cid, 'Restricted')).status, 403);
  assert.ok(await AuditLog.exists({ action: 'moderation.restrict', actorId: admin.id }));
  await req(admin, 'post', `/admin/reports/${r.body.id}/actions`, {
    action: 'restore',
    reason: 'Restriction lifted after review',
  });
});
test('session revocation disconnects WebSocket and invalidates cookies', async () => {
  const login = await req(null, 'post', '/auth/login', {
    email: 'alice@example.com',
    password: 'SecurePassword123!',
  });
  const second = { id: a.id, cookie: login.headers['set-cookie'][0].split(';')[0] };
  const s = await socket(second, `http://127.0.0.1:${server2.address().port}`);
  const disconnected = once(s, 'disconnect');
  const me = await req(second, 'get', '/auth/me');
  assert.equal((await req(a, 'delete', `/auth/sessions/${me.body.sessionId}`)).status, 200);
  await disconnected;
  assert.equal((await req(second, 'get', '/auth/me')).status, 401);
  assert.equal((await req(a, 'get', '/auth/me')).status, 200);
});
test('password reset sends email; expiring token is single-use and revokes existing sessions', async () => {
  assert.equal(
    (await req(null, 'post', '/auth/forgot-password', { email: 'outsider@example.com' })).status,
    200,
  );
  const mail = await fetch('http://127.0.0.1:8183/api/v1/messages').then((r) => r.json());
  const item = mail.messages.find((m) => m.To.some((t) => t.Address === 'outsider@example.com'));
  assert.ok(item);
  const detail = await fetch(`http://127.0.0.1:8183/api/v1/message/${item.ID}`).then((r) =>
    r.json(),
  );
  const token = detail.Text.match(/reset=([A-Za-z0-9_-]+)/)[1];
  assert.equal(
    (await req(null, 'post', '/auth/reset-password', { token, password: 'NewPassword123!' }))
      .status,
    200,
  );
  assert.equal((await req(outsider, 'get', '/auth/me')).status, 401);
  assert.equal(
    (await req(null, 'post', '/auth/reset-password', { token, password: 'AgainPassword123!' }))
      .status,
    400,
  );
  const login = await req(null, 'post', '/auth/login', {
    email: 'outsider@example.com',
    password: 'NewPassword123!',
  });
  assert.equal(login.status, 200);
});
test('reading only a visible newer message leaves older unseen messages unread', async () => {
  const c = await req(a, 'post', '/conversations', {
    type: 'group',
    title: 'Unread check',
    userIds: [b.id],
  });
  const gid = c.body.id;
  await send(a, gid, 'Older unseen message');
  const newer = await send(a, gid, 'Visible newer message');
  await req(b, 'post', `/conversations/${gid}/receipts`, {
    messageIds: [newer.body.id],
    read: true,
  });
  const summary = await req(b, 'get', `/conversations/${gid}`);
  assert.equal(summary.body.unread, 1);
  assert.equal(summary.body.members[0].settings, undefined);
  assert.equal(summary.body.members[0].readSeq, undefined);
  assert.equal(summary.body.members[0].muted, undefined);
});
test('expired reset tokens cannot change a password and revoke-others retains current session', async () => {
  const { digest } = await import('../src/middleware/security.js');
  const token = crypto.randomBytes(32).toString('base64url');
  await Reset.create({
    userId: a.id,
    tokenHash: digest(token),
    expiresAt: new Date(Date.now() - 1000),
  });
  assert.equal(
    (await req(null, 'post', '/auth/reset-password', { token, password: 'AnotherPassword123!' }))
      .status,
    400,
  );
  const login = await req(null, 'post', '/auth/login', {
    email: 'alice@example.com',
    password: 'SecurePassword123!',
  });
  const second = { id: a.id, cookie: login.headers['set-cookie'][0].split(';')[0] };
  assert.equal((await req(a, 'post', '/auth/sessions/revoke-others')).status, 200);
  assert.equal((await req(a, 'get', '/auth/me')).status, 200);
  assert.equal((await req(second, 'get', '/auth/me')).status, 401);
});
