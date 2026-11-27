import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { User, Session, Reset } from '../models/index.js';
import {
  auth,
  cookieName,
  cookieOptions,
  digest,
  randomToken,
  rateLimit,
} from '../middleware/security.js';
import { parse, assert, id } from '../lib/http.js';
import { config } from '../config.js';
import { transaction } from '../lib/db.js';
import { audit, publicUser } from '../services/access.js';
export const authRoutes = Router();
const password = z
  .string()
  .min(10)
  .max(128)
  .regex(/[a-z]/, 'Perlu huruf kecil')
  .regex(/[A-Z]/, 'Perlu huruf besar')
  .regex(/[0-9]/, 'Perlu angka');
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(128),
});
async function createSession(req, res, user) {
  const token = randomToken();
  const session = await Session.create({
    userId: user.id,
    tokenHash: digest(token),
    device: (req.get('user-agent') || 'Unknown device').slice(0, 250),
    lastActivity: new Date(),
    expiresAt: new Date(Date.now() + cookieOptions.maxAge),
  });
  res.cookie(cookieName, token, cookieOptions);
  return session;
}
authRoutes.post('/register', rateLimit('register', 20, 3600), async (req, res) => {
  const v = parse(
    credentials.extend({
      password,
      displayName: z.string().trim().min(2).max(60),
      username: z
        .string()
        .toLowerCase()
        .regex(/^[a-z][a-z0-9_]{2,29}$/, 'Username: 3–30 huruf, angka, atau underscore'),
    }),
    req.body,
  );
  const user = await User.create({ ...v, passwordHash: await bcrypt.hash(v.password, 12) });
  await createSession(req, res, user);
  await audit(user.id, 'auth.register', user.id);
  res.status(201).json({ user: await publicUser(user, user.id) });
});
authRoutes.post('/login', rateLimit('login', 30, 900), async (req, res) => {
  const v = parse(credentials, req.body);
  const user = await User.findOne({ email: v.email }).select('+passwordHash');
  // Dummy comparison keeps unknown account timing comparable.
  const valid = await bcrypt.compare(
    v.password,
    user?.passwordHash || '$2b$12$yi7V.QLxPbGQm5BFHfDkveNRGXZ3aY6uHA5yBDUkMx9J65qt.vRwy',
  );
  assert(user && valid, 401, 'Email atau kata sandi tidak cocok.');
  assert(
    !['suspended', 'disabled'].includes(user.status),
    403,
    user.notice || 'Akun tidak dapat digunakan.',
  );
  await createSession(req, res, user);
  await audit(user.id, 'auth.login', user.id);
  res.json({ user: await publicUser(user, user.id) });
});
authRoutes.get('/me', auth, async (req, res) =>
  res.json({
    user: await publicUser(req.user, req.user.id),
    sessionId: req.session.id,
    policy: { maxFileMB: config.maxFileMB, deleteMinutes: config.deleteMinutes },
  }),
);
authRoutes.post('/logout', auth, async (req, res) => {
  await Session.updateOne({ _id: req.session.id }, { revokedAt: new Date() });
  req.app.get('io').in(`session:${req.session.id}`).disconnectSockets(true);
  res.clearCookie(cookieName, { ...cookieOptions, maxAge: undefined });
  await audit(req.user.id, 'session.logout', req.session.id);
  res.json({ ok: true });
});
authRoutes.get('/sessions', auth, async (req, res) =>
  res.json(
    await Session.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .then((items) => items.map((s) => ({ ...s.toJSON(), current: s.id === req.session.id }))),
  ),
);
authRoutes.delete('/sessions/:id', auth, async (req, res) => {
  const sid = parse(id, req.params.id);
  const session = await Session.findOne({ _id: sid, userId: req.user.id });
  assert(session, 404, 'Sesi tidak ditemukan.');
  session.revokedAt = new Date();
  await session.save();
  req.app.get('io').in(`session:${sid}`).disconnectSockets(true);
  await audit(req.user.id, 'session.revoke', sid);
  res.json({ ok: true });
});
authRoutes.post('/sessions/revoke-others', auth, async (req, res) => {
  const sessions = await Session.find({
    userId: req.user.id,
    _id: { $ne: req.session.id },
    revokedAt: null,
  });
  await Session.updateMany({ _id: { $in: sessions.map((s) => s.id) } }, { revokedAt: new Date() });
  for (const s of sessions) req.app.get('io').in(`session:${s.id}`).disconnectSockets(true);
  await audit(req.user.id, 'session.revokeOthers', req.user.id);
  res.json({ ok: true });
});
authRoutes.post('/forgot-password', rateLimit('reset', 5, 900), async (req, res) => {
  const { email } = parse(
    z.object({
      email: z
        .email()
        .max(254)
        .transform((v) => v.toLowerCase()),
    }),
    req.body,
  );
  const user = await User.findOne({ email });
  if (user) {
    const token = randomToken();
    await Reset.deleteMany({ userId: user.id });
    await Reset.create({
      userId: user.id,
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + 1800000),
    });
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || '127.0.0.1',
      port: Number(process.env.SMTP_PORT || 1183),
      secure: process.env.SMTP_SECURE === 'true',
      ...(process.env.SMTP_USER
        ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }
        : {}),
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM || 'ChatSphere <no-reply@chatsphere.local>',
      to: email,
      subject: 'Atur ulang kata sandi ChatSphere',
      text: `Buka ${config.origin}/?reset=${token}\nTautan berlaku 30 menit dan hanya dapat digunakan satu kali.`,
    });
    await audit(user.id, 'auth.resetRequested', user.id);
  }
  res.json({
    message: 'Jika email terdaftar, tautan pemulihan akan dikirim. Periksa kotak masuk Anda.',
  });
});
authRoutes.post('/reset-password', rateLimit('reset-submit', 10, 900), async (req, res) => {
  const v = parse(z.object({ token: z.string().min(30).max(100), password }), req.body);
  let uid;
  const hash = await bcrypt.hash(v.password, 12);
  await transaction(async (session) => {
    const reset = await Reset.findOneAndDelete(
      { tokenHash: digest(v.token), expiresAt: { $gt: new Date() } },
      { session },
    );
    assert(reset, 400, 'Tautan pemulihan tidak valid atau sudah kedaluwarsa.');
    uid = reset.userId;
    await User.updateOne({ _id: uid }, { passwordHash: hash }, { session });
    await Session.updateMany(
      { userId: uid, revokedAt: null },
      { revokedAt: new Date() },
      { session },
    );
  });
  req.app.get('io').in(`user:${uid}`).disconnectSockets(true);
  await audit(uid, 'auth.passwordReset', uid);
  res.clearCookie(cookieName, { ...cookieOptions, maxAge: undefined });
  res.json({ message: 'Kata sandi diperbarui. Silakan login.' });
});
