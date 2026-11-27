import { Router } from 'express';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { z } from 'zod';
import { Attachment, User, Conversation } from '../models/index.js';
import { config } from '../config.js';
import { auth, rateLimit } from '../middleware/security.js';
import { parse, assert, id } from '../lib/http.js';
import { conversationAccess, messageAccess, blocked, myMember, audit } from '../services/access.js';
export const fileRoutes = Router();
fileRoutes.use(auth);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxFileMB * 1024 * 1024, files: 1, fields: 3 },
});
const allowed = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
fileRoutes.post(
  '/',
  rateLimit('uploads', 40, 3600, true),
  upload.single('file'),
  async (req, res) => {
    assert(req.user.status === 'active', 403, 'Akun sedang dibatasi.');
    const v = parse(
      z.object({
        kind: z.enum(['message', 'avatar', 'group-avatar']).default('message'),
        conversationId: id.optional(),
      }),
      req.body,
    );
    assert(req.file, 400, 'Pilih file untuk diunggah.');
    let detected = await fileTypeFromBuffer(req.file.buffer);
    if (!detected && /\.(txt|csv)$/i.test(req.file.originalname) && !req.file.buffer.includes(0)) {
      const decoded = new TextDecoder('utf-8', { fatal: true });
      try {
        decoded.decode(req.file.buffer);
        detected = { mime: 'text/plain' };
      } catch {
        /* reject invalid text */
      }
    }
    assert(
      detected && (allowed.has(detected.mime) || detected.mime === 'text/plain'),
      400,
      'Tipe file tidak diizinkan. Gunakan gambar, PDF, Office, ZIP, TXT, atau CSV.',
    );
    if (v.kind !== 'message')
      assert(
        ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(detected.mime),
        400,
        'Foto harus berupa gambar raster.',
      );
    if (v.kind !== 'avatar') {
      assert(v.conversationId, 400, 'Percakapan wajib diisi.');
      const { c, member } = await conversationAccess(v.conversationId, req.user.id);
      if (v.kind === 'group-avatar')
        assert(c.type === 'group' && member.role === 'admin', 403, 'Hanya admin grup.');
    }
    const storageKey = crypto.randomUUID();
    await fs.mkdir(config.uploads, { recursive: true });
    await fs.writeFile(path.join(config.uploads, storageKey), req.file.buffer, { flag: 'wx' });
    try {
      const attachment = await Attachment.create({
        uploaderId: req.user.id,
        storageKey,
        originalName: path
          .basename(req.file.originalname)
          .replace(/[\x00-\x1f]/g, '')
          .slice(0, 200),
        mime: detected.mime,
        size: req.file.size,
        kind: v.kind,
        conversationId: v.conversationId,
      });
      await audit(req.user.id, 'attachment.upload', attachment.id);
      res.status(201).json({
        id: attachment.id,
        originalName: attachment.originalName,
        mime: attachment.mime,
        size: attachment.size,
      });
    } catch (e) {
      await fs.unlink(path.join(config.uploads, storageKey));
      throw e;
    }
  },
);
fileRoutes.get('/:id', async (req, res) => {
  const a = await Attachment.findById(parse(id, req.params.id));
  assert(a, 404, 'File tidak ditemukan.');
  if (a.kind === 'avatar') {
    const owner = await User.findOne({ avatarId: a.id });
    assert(
      owner && (owner.id === req.user.id || !(await blocked(owner.id, req.user.id))),
      404,
      'Foto tidak tersedia.',
    );
  } else if (a.kind === 'group-avatar') {
    const c = await Conversation.findOne({ _id: a.conversationId, avatarId: a.id });
    assert(c && myMember(c, req.user.id), 403, 'Akses ditolak.');
  } else {
    assert(a.messageId, 404, 'File belum terhubung ke pesan.');
    const { m } = await messageAccess(a.messageId, req.user.id);
    assert(!m.deletedAt, 404, 'Pesan telah dihapus.');
  }
  res.set({
    'Content-Type': a.mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  const inline = a.mime.startsWith('image/');
  res.set(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.originalName)}`,
  );
  res.sendFile(path.join(config.uploads, a.storageKey));
});
