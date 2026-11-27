import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { connect, redis } from '../src/lib/db.js';
import { Attachment, User, Conversation, Message } from '../src/models/index.js';
import { config } from '../src/config.js';
await connect();
let removed = 0;
for await (const a of Attachment.find({
  createdAt: { $lt: new Date(Date.now() - 86400000) },
}).cursor()) {
  const referenced =
    a.kind === 'avatar'
      ? await User.exists({ avatarId: a.id })
      : a.kind === 'group-avatar'
        ? await Conversation.exists({ avatarId: a.id })
        : await Message.exists({ attachmentIds: a.id, deletedAt: null });
  if (referenced) continue;
  const target = path.resolve(config.uploads, a.storageKey);
  if (path.dirname(target) !== path.resolve(config.uploads)) throw new Error('Unsafe storage key');
  await fs.unlink(target).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  await a.deleteOne();
  removed++;
}
console.log(`Removed ${removed} unreferenced attachments older than 24h.`);
await mongoose.disconnect();
await redis.quit();
