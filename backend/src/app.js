import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { config, logger } from './config.js';
import { redis } from './lib/db.js';
import { originGuard, rateLimit } from './middleware/security.js';
import { authRoutes } from './routes/auth.js';
import { usersRoutes, friendsRoutes } from './routes/users.js';
import { conversationRoutes } from './routes/conversations.js';
import { fileRoutes } from './routes/files.js';
import { reportRoutes, moderationRoutes, notificationRoutes } from './routes/moderation.js';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.origin, credentials: true }));
  app.use(cookieParser());
  app.use(originGuard);
  app.use(express.json({ limit: '64kb' }));
  app.use((req, res, next) => {
    const start = Date.now();
    const requestPath = req.path;
    res.set('Cache-Control', 'no-store');
    res.on('finish', () =>
      logger.info(
        { method: req.method, path: requestPath, status: res.statusCode, ms: Date.now() - start },
        'HTTP',
      ),
    );
    next();
  });
  app.get('/api/health', async (req, res) => {
    const ready =
      mongoose.connection.readyState === 1 && (await redis.ping().catch(() => '')) === 'PONG';
    res
      .status(ready ? 200 : 503)
      .json({ status: ready ? 'ok' : 'unavailable', service: 'ChatSphere API' });
  });
  app.use('/api', rateLimit('api', 1000, 60));
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/friends', friendsRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/admin', moderationRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use((req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = err.status || 500,
      message = err.message;
    if (err.code === 11000) {
      status = 409;
      message = 'Data sudah ada: email, username, permintaan, atau ID duplikat.';
    }
    if (err.name === 'CastError') {
      status = 400;
      message = 'ID tidak valid.';
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 400;
      message = `File maksimal ${config.maxFileMB} MB.`;
    }
    if (err.name === 'MulterError') {
      status = 400;
      message = message || 'Unggahan tidak valid.';
    }
    logger[status >= 500 ? 'error' : 'warn'](
      { status, message: err.message, path: req.path },
      'Request failed',
    );
    res
      .status(status)
      .json({ error: status >= 500 ? 'Terjadi kesalahan server. Silakan coba kembali.' : message });
  });
  return app;
}
