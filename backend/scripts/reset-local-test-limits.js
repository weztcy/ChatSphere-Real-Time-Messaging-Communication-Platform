// Operator-only helper for repeated local browser test runs. Does not erase user data or presence.
import { config } from '../src/config.js';
import { redis, key } from '../src/lib/db.js';
if (
  config.production ||
  !/^http:\/\/localhost:\d+$/.test(config.origin) ||
  !/^redis:\/\/(127\.0\.0\.1|localhost):/.test(config.redis)
) {
  throw new Error('This helper is restricted to a local development configuration.');
}
await redis.connect();
let removed = 0;
for (const scope of ['register', 'login']) {
  let cursor = '0';
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', key(`rate:${scope}:*`), 'COUNT', 100);
    cursor = next;
    if (keys.length) removed += await redis.del(...keys);
  } while (cursor !== '0');
}
await redis.quit();
console.log(`Cleared ${removed} local registration/login test counters. User records unchanged.`);
