import mongoose from 'mongoose';
const { Schema } = mongoose;
const options = {
  timestamps: true,
  toJSON: {
    transform: (_, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
};
const model = (name, fields, indexes = []) => {
  const s = new Schema(fields, options);
  for (const [keys, opts] of indexes) s.index(keys, opts);
  return mongoose.model(name, s);
};
export const User = model('User', {
  email: { type: String, unique: true, required: true },
  username: { type: String, unique: true, required: true },
  passwordHash: { type: String, required: true, select: false },
  displayName: String,
  bio: { type: String, default: '' },
  avatarId: String,
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  status: {
    type: String,
    enum: ['active', 'restricted', 'suspended', 'disabled'],
    default: 'active',
  },
  notice: String,
  lastSeen: Date,
  privacy: {
    presence: { type: String, default: 'everyone' },
    lastSeen: { type: String, default: 'friends' },
    discoverable: { type: Boolean, default: true },
    contact: { type: String, default: 'everyone' },
    notifications: { type: Boolean, default: true },
    previews: { type: Boolean, default: true },
  },
});
export const Session = model(
  'Session',
  {
    userId: { type: String, index: true },
    tokenHash: { type: String, unique: true, select: false },
    device: String,
    lastActivity: Date,
    expiresAt: Date,
    revokedAt: Date,
  },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 2592000 }]],
);
export const Reset = model(
  'Reset',
  { userId: String, tokenHash: { type: String, unique: true }, expiresAt: Date },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
);
export const Friendship = model('Friendship', {
  pair: { type: String, unique: true },
  requesterId: String,
  recipientId: String,
  status: { type: String, enum: ['pending', 'accepted'] },
});
const memberSchema = new Schema(
  {
    userId: String,
    role: { type: String, default: 'member' },
    joinedAt: Date,
    leftAt: Date,
    visibleFrom: { type: Number, default: 0 },
    clearedSeq: { type: Number, default: 0 },
    readSeq: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
    muted: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
  },
  { _id: false },
);
export const Conversation = model(
  'Conversation',
  {
    type: { type: String, enum: ['private', 'group'] },
    privateKey: String,
    createdBy: String,
    title: String,
    description: String,
    avatarId: String,
    members: [memberSchema],
    seq: { type: Number, default: 0 },
    lastMessageAt: Date,
    events: [{ _id: false, action: String, actorId: String, userId: String, at: Date }],
  },
  [
    [{ privateKey: 1 }, { unique: true, partialFilterExpression: { type: 'private' } }],
    [{ 'members.userId': 1, lastMessageAt: -1 }, {}],
  ],
);
export const Message = model(
  'Message',
  {
    conversationId: { type: String, index: true },
    senderId: String,
    clientMessageId: String,
    seq: Number,
    text: String,
    attachmentIds: [String],
    hiddenFor: [String],
    deletedAt: Date,
    recipients: [String],
    receipts: [{ _id: false, userId: String, deliveredAt: Date, readAt: Date }],
  },
  [
    [{ senderId: 1, clientMessageId: 1 }, { unique: true }],
    [{ conversationId: 1, seq: 1 }, { unique: true }],
  ],
);
export const Attachment = model('Attachment', {
  uploaderId: String,
  messageId: String,
  conversationId: String,
  storageKey: String,
  originalName: String,
  mime: String,
  size: Number,
  kind: { type: String, default: 'message' },
});
export const Block = model('Block', { blockerId: String, blockedId: String }, [
  [{ blockerId: 1, blockedId: 1 }, { unique: true }],
]);
export const Report = model('Report', {
  reporterId: String,
  reportedId: String,
  category: String,
  description: String,
  messageId: String,
  evidence: Schema.Types.Mixed,
  status: { type: String, default: 'new' },
  reviewedBy: String,
});
export const Notification = model(
  'Notification',
  {
    userId: { type: String, index: true },
    type: String,
    title: String,
    body: String,
    conversationId: String,
    referenceId: String,
    readAt: Date,
  },
  [[{ createdAt: 1 }, { expireAfterSeconds: 7776000 }]],
);
export const AuditLog = model(
  'AuditLog',
  { actorId: String, action: String, targetId: String, metadata: Schema.Types.Mixed },
  [[{ createdAt: 1 }, { expireAfterSeconds: 31536000 }]],
);
export async function ensureIndexes() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
