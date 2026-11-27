import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { connect, redis } from '../src/lib/db.js';
import { config } from '../src/config.js';
import { batch, digest, reportDir } from './seed-bulk.js';
import * as models from '../src/models/index.js';
import { pairKey } from '../src/lib/http.js';

const results = [],
  failures = [];
function check(condition, description) {
  results.push({ check: description, passed: !!condition });
  if (!condition) failures.push(description);
}
try {
  await connect();
  const run = await mongoose.connection.collection('operational_seed_runs').findOne({ _id: batch });
  assert(run, 'Bulk seed manifest must exist.');
  const docs = {};
  for (const model of Object.values(models).filter((m) => m?.modelName)) {
    docs[model.modelName] = await model.collection.find({}).toArray();
  }
  const byId = (name) => new Map(docs[name].map((d) => [d._id.toString(), d]));
  const users = byId('User'),
    conversations = byId('Conversation'),
    messages = byId('Message'),
    attachments = byId('Attachment');
  const owned = (name, collection) => {
    const ids = new Set(run.ids[collection]);
    return docs[name].filter((d) => ids.has(d._id.toString()));
  };
  const importedMessages = owned('Message', 'messages');
  const importedConversations = owned('Conversation', 'conversations');
  check(
    owned('User', 'users').every(
      (user) =>
        /^[a-z][a-z0-9_]{2,29}$/.test(user.username) &&
        user.displayName?.length >= 2 &&
        user.bio?.length <= 300 &&
        user.email.endsWith('@nusaloka.example'),
    ),
    'Synthetic identities follow registration rules and reserved email domain',
  );
  check(
    ['Report', 'Notification'].every((name) =>
      owned(name, name === 'Report' ? 'reports' : 'notifications').every(
        (doc) => Math.abs(doc._id.getTimestamp() - doc.createdAt) < 1000,
      ),
    ),
    'Report and notification cursor IDs match historical timestamps',
  );
  let originalCount = 0;
  for (const [collection, items] of Object.entries(run.baseline))
    for (const before of items) {
      const after = await mongoose.connection
        .collection(collection)
        .findOne({ _id: new mongoose.Types.ObjectId(before.id) });
      check(
        after && digest(after) === before.hash,
        `Original unchanged: ${collection}/${before.id}`,
      );
      originalCount++;
    }
  for (const [collection, ids] of Object.entries(run.ids)) {
    check(
      (await mongoose.connection
        .collection(collection)
        .countDocuments({ _id: { $in: ids.map((i) => new mongoose.Types.ObjectId(i)) } })) ===
        ids.length,
      `All imported ${collection} persisted (${ids.length})`,
    );
  }
  const grouped = Map.groupBy(importedMessages, (m) => m.conversationId);
  let validMessages = true,
    validSequences = true,
    validReceipts = true,
    validFiles = true,
    validReports = true,
    validNotifications = true;
  for (const c of importedConversations) {
    const ms = (grouped.get(c._id.toString()) || []).sort((a, b) => a.seq - b.seq);
    validSequences &&=
      ms.length === c.seq &&
      ms.every((m, i) => m.seq === i + 1) &&
      +ms.at(-1)?.createdAt === +c.lastMessageAt;
    check(
      c.members.length <= 100 &&
        new Set(c.members.map((m) => m.userId)).size === c.members.length &&
        c.members.every((m) => users.has(m.userId)),
      `Conversation membership: ${c._id}`,
    );
    if (c.type === 'private')
      check(
        c.members.length === 2 && c.privateKey === pairKey(...c.members.map((m) => m.userId)),
        `Private pair: ${c._id}`,
      );
    else
      check(
        c.members.some((m) => m.role === 'admin' && !m.leftAt) &&
          c.title?.length >= 2 &&
          !!c.description,
        `Group metadata/admin: ${c._id}`,
      );
    for (const m of ms) {
      const member = c.members.find((x) => x.userId === m.senderId);
      validMessages &&=
        !!member &&
        users.has(m.senderId) &&
        m.seq > member.visibleFrom &&
        m.createdAt >= member.joinedAt &&
        m.createdAt <= new Date() &&
        !!m.text?.trim();
      validMessages &&=
        m.recipients.length === c.members.length - 1 &&
        new Set(m.recipients).size === m.recipients.length &&
        m.recipients.every(
          (uid) => uid !== m.senderId && c.members.some((cm) => cm.userId === uid),
        );
      validReceipts &&=
        m.receipts.length === m.recipients.length &&
        m.receipts.every(
          (r) =>
            m.recipients.includes(r.userId) &&
            (!r.readAt || (r.deliveredAt && r.readAt >= r.deliveredAt)) &&
            (!r.deliveredAt || r.deliveredAt >= m.createdAt),
        );
      validMessages &&= m.attachmentIds.every((aid) => {
        const a = attachments.get(aid);
        return (
          a &&
          a.messageId === m._id.toString() &&
          a.uploaderId === m.senderId &&
          a.conversationId === m.conversationId
        );
      });
    }
  }
  check(validSequences, 'Every conversation has contiguous sequence and matching lastMessageAt');
  check(
    validMessages,
    'Messages have valid senders, visibility, dates, recipients and attachment ownership',
  );
  check(validReceipts, 'Delivery/read receipts match recipients and chronological order');
  for (const a of owned('Attachment', 'attachments')) {
    try {
      const buffer = await fs.readFile(path.join(config.uploads, a.storageKey));
      const expected = run.files.find((f) => f.storageKey === a.storageKey);
      validFiles &&=
        buffer.length === a.size &&
        crypto.createHash('sha256').update(buffer).digest('hex') === expected.sha256 &&
        messages.has(a.messageId);
    } catch {
      validFiles = false;
    }
  }
  check(validFiles, 'Every imported attachment exists on disk with matching size/hash and message');
  for (const f of owned('Friendship', 'friendships'))
    check(
      users.has(f.requesterId) &&
        users.has(f.recipientId) &&
        f.requesterId !== f.recipientId &&
        f.pair === pairKey(f.requesterId, f.recipientId) &&
        f.updatedAt >= f.createdAt,
      `Friendship relation/dates: ${f._id}`,
    );
  for (const r of owned('Report', 'reports')) {
    const m = messages.get(r.messageId),
      c = m && conversations.get(m.conversationId);
    validReports &&=
      users.has(r.reporterId) &&
      users.has(r.reportedId) &&
      m?.senderId === r.reportedId &&
      r.evidence?.text === m.text &&
      c.members.some((member) => member.userId === r.reporterId && m.seq > member.visibleFrom) &&
      (!r.reviewedBy || users.get(r.reviewedBy)?.role === 'admin') &&
      r.createdAt >= m.createdAt;
  }
  check(
    validReports,
    'Reports link visible evidence to the reported author and an authorized reviewer',
  );
  for (const n of owned('Notification', 'notifications')) {
    validNotifications &&= users.has(n.userId);
    if (n.type === 'message') {
      const m = messages.get(n.referenceId),
        c = conversations.get(n.conversationId);
      validNotifications &&=
        !!m &&
        !!c &&
        m.recipients.includes(n.userId) &&
        c.members.some((member) => member.userId === n.userId && !member.muted) &&
        users.get(n.userId).privacy.notifications;
    }
  }
  check(validNotifications, 'Notifications target existing recipients and honor mute/preferences');
  check(
    owned('Block', 'blocks').every(
      (b) =>
        users.has(b.blockerId) &&
        users.has(b.blockedId) &&
        b.blockerId !== b.blockedId &&
        !docs.Friendship.some((f) => f.pair === pairKey(b.blockerId, b.blockedId)),
    ),
    'Blocks have valid users and no contradictory friendship',
  );
  check(
    owned('AuditLog', 'auditlogs').every(
      (a) =>
        users.has(a.actorId) &&
        (!a.action.startsWith('moderation.') || users.get(a.actorId).role === 'admin'),
    ),
    'Audit actors exist; moderation actions are performed by admins',
  );
  check(
    ['new', 'reviewing', 'actioned', 'closed'].every(
      (status) => owned('Report', 'reports').filter((r) => r.status === status).length >= 50,
    ),
    'Every report status contains enough data to exercise pagination',
  );
  const result = {
    batch,
    database: mongoose.connection.name,
    checkedAt: new Date(),
    originalDocuments: originalCount,
    checks: results.length,
    passed: results.length - failures.length,
    failures,
    importedCounts: run.counts,
    totals: Object.fromEntries(Object.entries(docs).map(([name, ds]) => [name, ds.length])),
  };
  await fs.mkdir(reportDir, { recursive: true });
  await fs.writeFile(
    path.join(reportDir, 'integrity-result.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result, null, 2));
  if (failures.length) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
  if (redis.status !== 'end') await redis.quit();
}
