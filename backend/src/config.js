import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
export const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
export const config = {
  port: Number(process.env.PORT || 4183),
  origin: process.env.APP_ORIGIN || 'http://localhost:5183',
  mongo:
    process.env.MONGODB_URI ||
    'mongodb://127.0.0.1:27183/chatsphere?replicaSet=rs0&directConnection=true',
  redis: process.env.REDIS_URL || 'redis://127.0.0.1:6383',
  prefix: process.env.REDIS_PREFIX || 'chatsphere',
  uploads: path.resolve(backendDir, process.env.UPLOAD_DIR || 'uploads'),
  sessionDays: Number(process.env.SESSION_DAYS || 30),
  maxFileMB: Number(process.env.MAX_FILE_MB || 10),
  deleteMinutes: Number(process.env.DELETE_FOR_ALL_MINUTES || 15),
  secure: process.env.COOKIE_SECURE === 'true',
  production: process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY === 'true',
};
if (config.production && !config.secure && !process.env.ALLOW_LOCAL_HTTP)
  throw new Error(
    'Production requires COOKIE_SECURE=true (or ALLOW_LOCAL_HTTP=1 for local Docker only).',
  );
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['password', 'token', 'cookie', 'authorization'],
});
