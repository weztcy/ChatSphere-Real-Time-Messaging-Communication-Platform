import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';
import { connect, redis } from '../src/lib/db.js';
import * as models from '../src/models/index.js';
import { pairKey } from '../src/lib/http.js';
import { teams, cities, clients, exchange, reportCases, closingMessage } from './bulk-scenarios.js';

export const batch = 'operational-20261122-v1';
export const oid = (kind, key) =>
  new mongoose.Types.ObjectId(
    crypto.createHash('sha256').update(`${batch}/${kind}/${key}`).digest('hex').slice(0, 24),
  );
export const digest = (doc) => {
  const sorted = (v) =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((key) => [key, sorted(v[key])]),
          )
        : v;
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(sorted(JSON.parse(JSON.stringify(doc)))))
    .digest('hex');
};
export const reportDir =
  process.env.BULK_REPORT_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/data-population');
const firstNames = [
  'Arga',
  'Alya',
  'Bagas',
  'Citra',
  'Daffa',
  'Dewi',
  'Evan',
  'Farah',
  'Gilang',
  'Hana',
  'Ilham',
  'Intan',
  'Jefri',
  'Karina',
  'Lukman',
  'Maya',
  'Naufal',
  'Nindya',
  'Oscar',
  'Putri',
  'Rafi',
  'Ratna',
  'Satria',
  'Sekar',
  'Taufik',
  'Tiara',
  'Umar',
  'Vania',
  'Wahyu',
  'Yasmin',
];
const lastNames = [
  'Mahendra',
  'Kusumawardani',
  'Saputra',
  'Anggraini',
  'Wibowo',
  'Permatasari',
  'Hidayat',
  'Lestari',
  'Nugroho',
  'Ramadhani',
  'Wijaya',
  'Puspitasari',
];
const jobs = ['Koordinator', 'Analis', 'Spesialis', 'Supervisor', 'Manajer', 'Associate'];
const now = new Date();
// Keep the newest history relative to execution time, within notification retention.
const minute = 60000,
  day = 86400000;
const at = (daysAgo, minutes = 0) => new Date(now.getTime() - daysAgo * day + minutes * minute);
const id = (doc) => doc._id.toString();
const chronologicalId = (doc) =>
  new mongoose.Types.ObjectId(
    Math.floor(doc.createdAt.getTime() / 1000)
      .toString(16)
      .padStart(8, '0') + id(doc).slice(8),
  );

// Report/notification cursors sort by ObjectId, so their timestamp prefix must match history.
async function repairCursorDates(runs, previous) {
  if (previous.chronologicalCursors) return;
  const replacements = new Map();
  await mongoose.connection.transaction(async (session) => {
    for (const collection of ['reports', 'notifications']) {
      const model = mongoose.connection.collection(collection);
      const records = await model
        .find(
          { _id: { $in: previous.ids[collection].map((v) => new mongoose.Types.ObjectId(v)) } },
          { session },
        )
        .toArray();
      const copied = records.map((doc) => {
        const nextId = chronologicalId(doc);
        replacements.set(id(doc), nextId.toString());
        return { ...doc, _id: nextId };
      });
      await model.insertMany(copied, { session });
      await model.deleteMany({ _id: { $in: records.map((doc) => doc._id) } }, { session });
    }
    const logs = await models.AuditLog.collection
      .find(
        { _id: { $in: previous.ids.auditlogs.map((v) => new mongoose.Types.ObjectId(v)) } },
        { session },
      )
      .toArray();
    const changes = logs
      .filter((doc) => replacements.has(doc.targetId) || replacements.has(doc.metadata?.reportId))
      .map((doc) => ({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              targetId: replacements.get(doc.targetId) || doc.targetId,
              metadata: {
                ...doc.metadata,
                ...(doc.metadata?.reportId
                  ? { reportId: replacements.get(doc.metadata.reportId) || doc.metadata.reportId }
                  : {}),
              },
            },
          },
        },
      }));
    if (changes.length) await models.AuditLog.collection.bulkWrite(changes, { session });
    await runs.updateOne(
      { _id: batch },
      {
        $set: {
          'ids.reports': previous.ids.reports.map((value) => replacements.get(value)),
          'ids.notifications': previous.ids.notifications.map((value) => replacements.get(value)),
          chronologicalCursors: true,
        },
      },
      { session },
    );
  });
}

async function refreshSummaries(runs, previous) {
  if (previous.summaryRevision === 2) return;
  const messages = await models.Message.collection
    .find({
      _id: { $in: previous.ids.messages.map((value) => new mongoose.Types.ObjectId(value)) },
      text: /^Catatan tindak lanjut /,
    })
    .toArray();
  const rooms = await models.Conversation.collection
    .find({
      _id: { $in: previous.ids.conversations.map((value) => new mongoose.Types.ObjectId(value)) },
    })
    .toArray();
  const types = new Map(rooms.map((room) => [id(room), room.type]));
  await mongoose.connection.transaction(async (session) => {
    for (const message of messages) {
      const index = previous.ids.conversations.indexOf(message.conversationId);
      const text = closingMessage(index, types.get(message.conversationId));
      await models.Message.collection.updateOne(
        { _id: message._id },
        { $set: { text } },
        { session },
      );
      await models.Notification.collection.updateMany(
        {
          _id: {
            $in: previous.ids.notifications.map((value) => new mongoose.Types.ObjectId(value)),
          },
          referenceId: id(message),
          body: { $ne: 'Pesan baru' },
        },
        { $set: { body: text.slice(0, 160) } },
        { session },
      );
    }
    await runs.updateOne({ _id: batch }, { $set: { summaryRevision: 2 } }, { session });
  });
}

async function main() {
  if (config.production && process.env.ALLOW_DEMO_SEED !== '1')
    throw new Error('Bulk seed requires ALLOW_DEMO_SEED=1 in production.');
  await connect();
  await fs.mkdir(reportDir, { recursive: true });
  const runs = mongoose.connection.collection('operational_seed_runs');
  let previous = await runs.findOne({ _id: batch });
  if (previous) {
    await repairCursorDates(runs, previous);
    previous = await runs.findOne({ _id: batch });
    await refreshSummaries(runs, previous);
    const ownedUserIds = previous.ids.users.map((value) => new mongoose.Types.ObjectId(value));
    const oldUsernames = await models.User.collection
      .find({ _id: { $in: ownedUserIds }, username: /\./ })
      .toArray();
    if (oldUsernames.length)
      await mongoose.connection.transaction(async (session) => {
        await models.User.collection.bulkWrite(
          oldUsernames.map((user) => ({
            updateOne: {
              filter: { _id: user._id },
              update: { $set: { username: user.username.replaceAll('.', '_') } },
            },
          })),
          { session },
        );
      });
    // Repair only this batch's synthetic chronology if an earlier run used an invalid date.
    const syntheticIds = previous.ids.friendships.map(
      (value) => new mongoose.Types.ObjectId(value),
    );
    const invalidDates = await models.Friendship.collection
      .find({ _id: { $in: syntheticIds }, $expr: { $lt: ['$updatedAt', '$createdAt'] } })
      .toArray();
    if (invalidDates.length)
      await models.Friendship.collection.bulkWrite(
        invalidDates.map((doc) => ({
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { updatedAt: new Date(doc.createdAt.getTime() + 5 * day) } },
          },
        })),
      );
    console.log(
      JSON.stringify(
        {
          result: 'already-seeded',
          batch,
          counts: previous.counts,
          repairedSyntheticTimestamps: invalidDates.length,
        },
        null,
        2,
      ),
    );
    return;
  }
  // Snapshot every pre-existing application document, including normally excluded password/token fields.
  const baseline = {};
  const entities = Object.values(models).filter((m) => m?.modelName);
  for (const model of entities) {
    baseline[model.collection.name] = (await model.collection.find({}).toArray()).map((doc) => ({
      id: id(doc),
      hash: digest(doc),
    }));
  }
  const data = Object.fromEntries(entities.map((m) => [m.modelName, []]));
  const passwordHash = await bcrypt.hash('ChatSphere2026!', 12);
  for (let n = 0; n < 360; n++) {
    const first = firstNames[n % 30],
      last = lastNames[Math.floor(n / 30)];
    const team = n % 12,
      city = cities[Math.floor(n / 12) % cities.length];
    data.User.push({
      _id: oid('user', n),
      username: `${first}_${last}`.toLowerCase(),
      email: `${first}.${last}@nusaloka.example`.toLowerCase(),
      passwordHash,
      displayName: `${first} ${last}`,
      role: n === 359 ? 'admin' : 'user',
      bio: `${jobs[Math.floor(n / 60)]} ${teams[team][0]} di Nusaloka, ${city}. ${['Senang merapikan proses agar kolaborasi lebih mudah.', 'Terbuka untuk diskusi lintas tim dan berbagi praktik kerja.', 'Mengutamakan komunikasi yang jelas dan tindak lanjut yang terukur.', 'Biasa dihubungi pada jam kerja; pesan akan saya balas setelah sesi lapangan.'][n % 4]}`,
      status: 'active',
      lastSeen: at(n % 8, -(n % 50)),
      privacy: {
        presence: n % 11 === 0 ? 'friends' : 'everyone',
        lastSeen: n % 9 === 0 ? 'nobody' : 'friends',
        contact: 'everyone',
        discoverable: n % 37 !== 0 || n === 0,
        notifications: n % 19 !== 0 || n === 0,
        previews: n % 13 !== 0 || n === 0,
      },
      createdAt: at(120 + (n % 90)),
      updatedAt: at(n % 10),
    });
  }
  const users = data.User,
    primary = id(users[0]),
    moderator = id(users[359]);
  const existingMain = await models.User.findOne({ email: 'dimas@chatsphere.local' });
  const anchor = existingMain?.id;
  const friendPairs = new Set();
  const addFriend = (a, b, status, incoming = false, index = 0) => {
    if (a === b) return;
    const pair = pairKey(a, b);
    if (friendPairs.has(pair)) return;
    friendPairs.add(pair);
    const requesterId = incoming ? b : a,
      recipientId = incoming ? a : b;
    const doc = {
      _id: oid('friend', pair),
      pair,
      requesterId,
      recipientId,
      status,
      createdAt: at(70 - (index % 45)),
      updatedAt: at(65 - (index % 45)),
    };
    data.Friendship.push(doc);
    if (status === 'pending')
      data.Notification.push({
        _id: oid('friend-notification', pair),
        userId: recipientId,
        type: 'friend',
        title: 'Permintaan pertemanan',
        body: `${users.find((u) => id(u) === requesterId)?.displayName || existingMain?.displayName} ingin berteman dengan Anda.`,
        referenceId: id(doc),
        createdAt: at(2 + (index % 14)),
        updatedAt: at(2 + (index % 14)),
      });
  };
  for (let n = 1; n <= 90; n++)
    addFriend(primary, id(users[n]), n <= 66 ? 'accepted' : 'pending', n % 2 === 0, n);
  for (let n = 1; n <= 24; n++)
    addFriend(moderator, id(users[100 + n]), n <= 18 ? 'accepted' : 'pending', n % 2 === 0, n);
  if (anchor)
    for (let n = 1; n <= 48; n++)
      addFriend(anchor, id(users[n]), n <= 32 ? 'accepted' : 'pending', n % 2 === 0, n);
  for (let n = 1; n < 359; n++)
    for (const offset of [1, 12, 24, 36])
      addFriend(
        id(users[n]),
        id(users[(n + offset) % 359]),
        n % 17 ? 'accepted' : 'pending',
        false,
        n,
      );

  const conversations = [];
  // Every team has a coherent branch room; group sizes stay below the 100 member product limit.
  for (let n = 0; n < 96; n++) {
    const team = n % 12,
      city = cities[Math.floor(n / 12)];
    const memberIds = [
      primary,
      ...users
        .filter((u, i) => i > 0 && i < 359 && i % 12 === team)
        .slice((n % 3) * 3, (n % 3) * 3 + 10)
        .map(id),
    ];
    if (anchor && n < 12) memberIds.push(anchor);
    if ([9, 21, 33].includes(n)) memberIds.push(moderator);
    conversations.push({
      type: 'group',
      topic: team,
      title: `${teams[team][0]} · ${city}`,
      description: `${teams[team][1]} Ruang koordinasi cabang ${city}; keputusan dan serah terima dicatat di sini.`,
      memberIds,
      index: n,
    });
  }
  const dmPairs = new Set();
  const addDM = (a, b, n) => {
    const pair = pairKey(a, b);
    if (a === b || dmPairs.has(pair)) return;
    dmPairs.add(pair);
    conversations.push({
      type: 'private',
      privateKey: pair,
      topic: n % 12,
      memberIds: [a, b],
      index: conversations.length,
    });
  };
  for (let n = 1; n <= 32; n++) addDM(primary, id(users[n]), n);
  if (anchor) for (let n = 1; n <= 20; n++) addDM(anchor, id(users[n]), n);
  for (let n = 1; n <= 6; n++) addDM(moderator, id(users[100 + n]), n);
  for (let n = 1; n < 359; n++) addDM(id(users[n]), id(users[(n + 13) % 359]), n);

  const fileContents = new Map();
  const senderName = (uid) =>
    users.find((u) => id(u) === uid)?.displayName || existingMain?.displayName;
  for (const [ci, spec] of conversations.entries()) {
    const cid = oid('conversation', ci),
      started = at(62 - (ci % 8));
    const rounds = 10 + (ci % 7);
    const raw = [];
    for (let round = 0; round < rounds; round++) {
      for (const [step, text] of exchange(spec.topic, round, ci).entries()) {
        raw.push({
          text,
          date: new Date(
            started.getTime() +
              Math.floor((round / (rounds - 1)) * (45 + (ci % 4))) * day +
              (9 * 60 + step * (3 + (ci % 5))) * minute,
          ),
        });
      }
    }
    // Recent handover keeps each conversation useful for unread/filter/date coverage.
    raw.push({
      text: closingMessage(ci, spec.type),
      date: at(0, -(20 + ci * 2)),
    });
    // Report evidence is authored by a synthetic member, and explicitly visible to the reporter.
    if (ci >= 96 && ci < 336)
      raw.push({ text: reportCases[(ci - 96) % 5][1], date: at(0, -(19 + ci * 2)), report: true });
    raw.sort((a, b) => a.date - b.date);
    const members = spec.memberIds.map((userId, mi) => ({
      userId,
      role: spec.type === 'group' && mi < 2 ? 'admin' : 'member',
      joinedAt: started,
      visibleFrom: 0,
      clearedSeq: 0,
      readSeq: raw.length - (ci % 4 === 0 && mi === 0 ? 5 : 0),
      archived: ci % 13 === 0 && mi === 0,
      muted: ci % 7 === 0 && mi === 0,
      hidden: false,
    }));
    const messages = raw.map((line, mi) => {
      // Preserve the existing user's account and send history: all imported messages are synthetic senders.
      const eligible = spec.memberIds.filter((uid) => uid !== anchor);
      const senderId = line.report
        ? eligible.at(-1)
        : eligible[(mi + Math.floor(mi / 6)) % eligible.length];
      const recipients = spec.memberIds.filter((uid) => uid !== senderId);
      const seq = mi + 1,
        mid = oid('message', `${ci}/${seq}`);
      const receipts = recipients.map((userId, ri) => {
        const member = members.find((m) => m.userId === userId);
        const deliveredAt = new Date(line.date.getTime() + (ri + 1) * 20000);
        return {
          userId,
          ...(seq <= member.readSeq
            ? { deliveredAt, readAt: new Date(deliveredAt.getTime() + 60000) }
            : seq % 2
              ? { deliveredAt }
              : {}),
        };
      });
      const uuidHash = crypto.createHash('sha256').update(`${batch}/${ci}/${seq}`).digest('hex');
      const clientMessageId = `${uuidHash.slice(0, 8)}-${uuidHash.slice(8, 12)}-4${uuidHash.slice(13, 16)}-8${uuidHash.slice(17, 20)}-${uuidHash.slice(20, 32)}`;
      const message = {
        _id: mid,
        conversationId: cid.toString(),
        senderId,
        clientMessageId,
        seq,
        text: line.text,
        attachmentIds: [],
        hiddenFor: [],
        recipients,
        receipts,
        createdAt: line.date,
        updatedAt: line.date,
      };
      // Actual text documents, linked one-to-one to their uploader and message.
      if (spec.type === 'group' && (mi === raw.length - 1 || mi === raw.length - 8)) {
        const aid = oid('attachment', `${ci}/${seq}`),
          storageKey = `ops-${aid}`;
        const name = `Catatan-${teams[spec.topic][0].replaceAll(' ', '-')}-${cities[Math.floor(ci / 12)]}-${mi === raw.length - 1 ? 'serah-terima' : 'tinjauan'}.txt`;
        const content = Buffer.from(
          `NUSALOKA | ${spec.title}\nTanggal: ${line.date.toISOString().slice(0, 10)}\nPenanggung jawab: ${senderName(senderId)}\nMitra: ${clients[ci % 12]}\n\nRINGKASAN\n${line.text}\n\nTINDAK LANJUT\n1. Cocokkan catatan pekerjaan dengan kebutuhan yang disetujui.\n2. Konfirmasikan penanggung jawab dan jadwal tindak lanjut melalui ruang ini.\n3. Simpan dokumen pendukung pada ruang proyek yang memiliki izin sesuai.\n\nSTATUS\nPemeriksaan awal selesai. Konfirmasi koordinator ditunggu pada hari kerja berikutnya.\n\nCATATAN\nPerubahan ruang lingkup membutuhkan persetujuan pemilik proyek. Hindari membagikan data pribadi peserta di grup umum.\n`,
          'utf8',
        );
        data.Attachment.push({
          _id: aid,
          uploaderId: senderId,
          messageId: mid.toString(),
          conversationId: cid.toString(),
          storageKey,
          originalName: name,
          mime: 'text/plain',
          size: content.length,
          kind: 'message',
          createdAt: line.date,
          updatedAt: line.date,
        });
        fileContents.set(storageKey, content);
        message.attachmentIds.push(aid.toString());
      }
      // Notification preferences and muted memberships determine who receives an event.
      if (mi >= raw.length - 4)
        for (const member of members.filter((m) => m.userId !== senderId && !m.muted)) {
          const target = users.find((u) => id(u) === member.userId);
          const privacy = target?.privacy || existingMain?.privacy;
          if (!privacy?.notifications) continue;
          data.Notification.push({
            _id: oid('notification', `${ci}/${seq}/${member.userId}`),
            userId: member.userId,
            type: 'message',
            title: spec.type === 'group' ? spec.title : senderName(senderId),
            body: privacy.previews ? line.text.slice(0, 160) : 'Pesan baru',
            conversationId: cid.toString(),
            referenceId: mid.toString(),
            ...(seq <= member.readSeq
              ? { readAt: new Date(line.date.getTime() + 5 * minute) }
              : {}),
            createdAt: line.date,
            updatedAt: line.date,
          });
        }
      if (line.report) {
        const rn = ci - 96,
          reporterId = spec.memberIds.find((uid) => uid !== senderId);
        const status = ['new', 'reviewing', 'actioned', 'closed'][Math.floor(rn / 60)];
        const rid = oid('report', rn),
          category = reportCases[rn % 5][0],
          description = reportCases[rn % 5][2];
        data.Report.push({
          _id: rid,
          reporterId,
          reportedId: senderId,
          category,
          description,
          messageId: mid.toString(),
          evidence: {
            text: line.text,
            senderId,
            createdAt: line.date,
            conversationId: cid.toString(),
            attachmentNames: [],
          },
          status,
          ...(status !== 'new' ? { reviewedBy: moderator } : {}),
          createdAt: new Date(line.date.getTime() + minute),
          updatedAt: new Date(line.date.getTime() + 2 * minute),
        });
        data.AuditLog.push({
          _id: oid('audit-report', rn),
          actorId: reporterId,
          action: 'report.create',
          targetId: rid.toString(),
          metadata: {},
          createdAt: new Date(line.date.getTime() + minute),
          updatedAt: new Date(line.date.getTime() + minute),
        });
        if (status !== 'new')
          data.AuditLog.push({
            _id: oid('audit-review', rn),
            actorId: moderator,
            action: 'moderation.reportStatus',
            targetId: rid.toString(),
            metadata: { status },
            createdAt: new Date(line.date.getTime() + 2 * minute),
            updatedAt: new Date(line.date.getTime() + 2 * minute),
          });
        if (status === 'actioned') {
          const reason =
            'Pesan telah ditinjau. Mohon ikuti pedoman komunikasi, hindari kontak berulang yang tidak diinginkan, dan gunakan kanal persetujuan resmi.';
          data.AuditLog.push({
            _id: oid('audit-action', rn),
            actorId: moderator,
            action: 'moderation.warn',
            targetId: senderId,
            metadata: { reportId: rid.toString(), reason },
            createdAt: new Date(line.date.getTime() + 3 * minute),
            updatedAt: new Date(line.date.getTime() + 3 * minute),
          });
          data.Notification.push({
            _id: oid('moderation-notification', rn),
            userId: senderId,
            type: 'moderation',
            title: 'Pemberitahuan akun',
            body: reason,
            createdAt: new Date(line.date.getTime() + 3 * minute),
            updatedAt: new Date(line.date.getTime() + 3 * minute),
          });
          users.find((u) => id(u) === senderId).notice = reason;
        }
      }
      return message;
    });
    data.Message.push(...messages);
    data.Conversation.push({
      _id: cid,
      type: spec.type,
      ...(spec.privateKey ? { privateKey: spec.privateKey } : {}),
      title: spec.title,
      description: spec.description,
      createdBy: spec.memberIds[0],
      members,
      seq: messages.length,
      lastMessageAt: messages.at(-1).createdAt,
      events:
        spec.type === 'group'
          ? [{ action: 'group.create', actorId: spec.memberIds[0], at: started }]
          : [],
      createdAt: started,
      updatedAt: messages.at(-1).createdAt,
    });
    data.AuditLog.push({
      _id: oid('audit-conversation', ci),
      actorId: spec.memberIds[0],
      action: 'conversation.create',
      targetId: cid.toString(),
      metadata: { type: spec.type },
      createdAt: started,
      updatedAt: started,
    });
  }
  // Blocks use a pair with no friendship or shared private conversation.
  for (let n = 0; n < 36; n++) {
    const blockerId = n < 3 ? primary : id(users[100 + n]);
    const blockedId = id(users[300 + n]);
    data.Block.push({
      _id: oid('block', n),
      blockerId,
      blockedId,
      createdAt: at(5 + (n % 18)),
      updatedAt: at(5 + (n % 18)),
    });
  }
  const chronologicalReports = new Map();
  for (const record of data.Report) {
    const previousId = id(record);
    record._id = chronologicalId(record);
    chronologicalReports.set(previousId, id(record));
  }
  for (const record of data.Notification) record._id = chronologicalId(record);
  for (const log of data.AuditLog) {
    log.targetId = chronologicalReports.get(log.targetId) || log.targetId;
    if (log.metadata?.reportId)
      log.metadata.reportId =
        chronologicalReports.get(log.metadata.reportId) || log.metadata.reportId;
  }
  // Validate all schemas and fail on every collision before writing files or records.
  for (const model of entities) {
    const docs = data[model.modelName];
    for (const doc of docs) {
      const validated = new model(doc);
      const error = validated.validateSync();
      if (error) throw error;
      Object.assign(doc, validated.toObject());
    }
    if (docs.length && (await model.exists({ _id: { $in: docs.map((d) => d._id) } })))
      throw new Error(`Seed ID collision: ${model.modelName}`);
  }
  const identityCollision = await models.User.exists({
    $or: [
      { email: { $in: users.map((u) => u.email) } },
      { username: { $in: users.map((u) => u.username) } },
    ],
  });
  if (identityCollision)
    throw new Error('Synthetic identity already exists; no data has been changed.');
  await fs.mkdir(config.uploads, { recursive: true });
  for (const [storageKey, content] of fileContents) {
    const file = path.join(config.uploads, storageKey);
    try {
      await fs.writeFile(file, content, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST' || !(await fs.readFile(file)).equals(content)) throw error;
    }
  }
  const counts = Object.fromEntries(
    entities.map((m) => [m.collection.name, data[m.modelName].length]),
  );
  await mongoose.connection.transaction(async (session) => {
    for (const model of entities) {
      const docs = data[model.modelName];
      for (let offset = 0; offset < docs.length; offset += 1000) {
        await model.collection.insertMany(docs.slice(offset, offset + 1000), {
          session,
          ordered: true,
        });
      }
    }
    await runs.insertOne(
      {
        _id: batch,
        chronologicalCursors: true,
        summaryRevision: 2,
        createdAt: now,
        counts,
        baseline,
        primaryUserId: primary,
        moderatorUserId: moderator,
        existingMainId: anchor,
        ids: Object.fromEntries(
          entities.map((m) => [m.collection.name, data[m.modelName].map(id)]),
        ),
        files: data.Attachment.map((a) => ({
          storageKey: a.storageKey,
          sha256: crypto.createHash('sha256').update(fileContents.get(a.storageKey)).digest('hex'),
        })),
      },
      { session },
    );
  });
  // Fingerprint check occurs before any login/UI test can legitimately touch old sessions.
  let preserved = 0;
  for (const [collection, items] of Object.entries(baseline))
    for (const before of items) {
      const after = await mongoose.connection
        .collection(collection)
        .findOne({ _id: new mongoose.Types.ObjectId(before.id) });
      if (!after || digest(after) !== before.hash)
        throw new Error(`Original record changed: ${collection}/${before.id}`);
      preserved++;
    }
  const result = {
    batch,
    database: mongoose.connection.name,
    completedAt: new Date(),
    counts,
    preservedOriginalDocuments: preserved,
    primaryEmail: users[0].email,
    moderatorEmail: users[359].email,
    reusedExistingAccount: existingMain?.email,
    files: fileContents.size,
  };
  await fs.writeFile(
    path.join(reportDir, 'seed-result.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    if (redis.status !== 'end') await redis.quit();
  }
}
