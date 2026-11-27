import mongoose from 'mongoose';
import Redis from 'ioredis';
import { config, logger } from '../config.js';
import { ensureIndexes } from '../models/index.js';
export const redis = new Redis(config.redis, { lazyConnect: true, maxRetriesPerRequest: 2 });
redis.on('error', (e) => logger.error({ message: e.message }, 'Redis connection error'));
export const key = (value) => `${config.prefix}:${value}`;
export async function connect() {
  await mongoose.connect(config.mongo, {
    serverSelectionTimeoutMS: 10000,
    writeConcern: { w: 'majority', j: true },
  });
  await ensureIndexes();
  await redis.connect();
}
export async function transaction(fn) {
  return mongoose.connection.transaction(fn);
}
