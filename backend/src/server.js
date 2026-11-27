import http from 'node:http';
import mongoose from 'mongoose';
import { config, logger } from './config.js';
import { connect, redis } from './lib/db.js';
import { createApp } from './app.js';
import { setupRealtime } from './realtime/index.js';
await connect();
const app = createApp(),
  server = http.createServer(app),
  realtime = await setupRealtime(server);
app.set('io', realtime.io);
server.listen(config.port, '0.0.0.0', () =>
  logger.info({ port: config.port }, 'ChatSphere API ready'),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    logger.info('Shutting down');
    await realtime.close();
    await mongoose.disconnect();
    await redis.quit();
    process.exit(0);
  });
