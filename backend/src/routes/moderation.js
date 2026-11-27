import { Router } from 'express';
import { z } from 'zod';
import { Report, User, Session, Notification, AuditLog, Attachment } from '../models/index.js';
import { auth, admin, rateLimit } from '../middleware/security.js';
import { parse, id, assert } from '../lib/http.js';
import { audit, messageAccess, notify } from '../services/access.js';
import { transaction } from '../lib/db.js';
export const reportRoutes = Router();
reportRoutes.use(auth);
reportRoutes.post('/', rateLimit('reports', 5, 3600, true), async (req, res) => {
  const v = parse(
    z.object({
      reportedId: id,
      category: z.enum(['spam', 'harassment', 'impersonation', 'unsafe-content', 'other']),
      description: z.string().trim().min(5).max(2000),
      messageId: id.optional(),
    }),
    req.body,
  );
  assert(
    v.reportedId !== req.user.id && (await User.exists({ _id: v.reportedId })),
    400,
    'Akun terlapor tidak valid.',
  );
  let evidence;
  if (v.messageId) {
    const { m } = await messageAccess(v.messageId, req.user.id);
    assert(m.senderId === v.reportedId && !m.deletedAt, 400, 'Pesan bukti tidak sesuai.');
    evidence = {
      text: m.text,
      senderId: m.senderId,
      createdAt: m.createdAt,
      conversationId: m.conversationId,
      attachmentNames: await Attachment.find({ _id: { $in: m.attachmentIds } }).then((as) =>
        as.map((a) => a.originalName),
      ),
    };
  }
  const report = await Report.create({ ...v, reporterId: req.user.id, evidence });
  await audit(req.user.id, 'report.create', report.id);
  res.status(201).json({ id: report.id, status: report.status });
});
export const moderationRoutes = Router();
moderationRoutes.use(auth, admin);
moderationRoutes.get('/reports', async (req, res) => {
  const v = parse(
    z.object({
      status: z.enum(['new', 'reviewing', 'actioned', 'closed']).optional(),
      before: id.optional(),
    }),
    req.query,
  );
  const reports = await Report.find({
    ...(v.status ? { status: v.status } : {}),
    ...(v.before ? { _id: { $lt: v.before } } : {}),
  })
    .sort({ _id: -1 })
    .limit(50);
  res.json(
    await Promise.all(
      reports.map(async (r) => ({
        ...r.toJSON(),
        reported: await User.findById(r.reportedId).select('displayName username status notice'),
      })),
    ),
  );
});
moderationRoutes.patch('/reports/:id', async (req, res) => {
  const rid = parse(id, req.params.id);
  const { status } = parse(
    z.object({ status: z.enum(['new', 'reviewing', 'actioned', 'closed']) }),
    req.body,
  );
  const report = await Report.findByIdAndUpdate(
    rid,
    { status, reviewedBy: req.user.id },
    { new: true },
  );
  assert(report, 404, 'Laporan tidak ditemukan.');
  await audit(req.user.id, 'moderation.reportStatus', rid, { status });
  res.json(report);
});
moderationRoutes.post('/reports/:id/actions', async (req, res) => {
  const rid = parse(id, req.params.id);
  const v = parse(
    z.object({
      action: z.enum(['warn', 'restrict', 'suspend', 'disable', 'restore']),
      reason: z.string().trim().min(5).max(1000),
    }),
    req.body,
  );
  let targetId;
  let n;
  await transaction(async (session) => {
    const report = await Report.findById(rid).session(session);
    assert(report, 404, 'Laporan tidak ditemukan.');
    const target = await User.findById(report.reportedId).session(session);
    assert(
      target && target.role !== 'admin',
      403,
      'Akun ini tidak dapat dimoderasi melalui panel.',
    );
    targetId = target.id;
    if (v.action !== 'warn')
      target.status = {
        restrict: 'restricted',
        suspend: 'suspended',
        disable: 'disabled',
        restore: 'active',
      }[v.action];
    target.notice = v.reason;
    await target.save({ session });
    report.status = 'actioned';
    report.reviewedBy = req.user.id;
    await report.save({ session });
    await AuditLog.create(
      [
        {
          actorId: req.user.id,
          action: `moderation.${v.action}`,
          targetId,
          metadata: { reason: v.reason, reportId: rid },
        },
      ],
      { session },
    );
    [n] = await Notification.create(
      [{ userId: targetId, type: 'moderation', title: 'Pemberitahuan akun', body: v.reason }],
      { session },
    );
    if (['suspend', 'disable'].includes(v.action))
      await Session.updateMany({ userId: targetId }, { revokedAt: new Date() }, { session });
  });
  const io = req.app.get('io');
  io.to(`user:${targetId}`).emit('notification', n.toJSON());
  io.to(`user:${targetId}`).emit('profile:changed');
  if (['suspend', 'disable'].includes(v.action)) io.in(`user:${targetId}`).disconnectSockets(true);
  res.json({ ok: true });
});
moderationRoutes.get('/audit', async (req, res) =>
  res.json(
    await AuditLog.find({ action: /^moderation\./ })
      .sort({ createdAt: -1 })
      .limit(100),
  ),
);
export const notificationRoutes = Router();
notificationRoutes.use(auth);
notificationRoutes.get('/', async (req, res) => {
  const before = req.query.before ? parse(id, req.query.before) : null;
  res.json(
    await Notification.find({ userId: req.user.id, ...(before ? { _id: { $lt: before } } : {}) })
      .sort({ _id: -1 })
      .limit(50),
  );
});
notificationRoutes.post('/read', async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, readAt: null }, { readAt: new Date() });
  req.app.get('io').to(`user:${req.user.id}`).emit('notifications:changed');
  res.json({ ok: true });
});
