import crypto from 'node:crypto';
import { Session, User } from '../models/index.js';
import { config } from '../config.js';
import { assert, HttpError } from '../lib/http.js';
import { redis, key } from '../lib/db.js';
export const digest = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('base64url');
export const cookieName = 'cs_session';
export const cookieOptions = {
  httpOnly: true,
  secure: config.secure,
  sameSite: 'lax',
  path: '/',
  maxAge: config.sessionDays * 86400000,
};
export async function authenticate(token) {
  assert(typeof token === 'string' && token.length < 200, 401, 'Silakan login kembali.');
  const session = await Session.findOne({
    tokenHash: digest(token),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
  assert(session, 401, 'Sesi telah berakhir.');
  const user = await User.findById(session.userId);
  assert(
    user && !['suspended', 'disabled'].includes(user.status),
    403,
    user?.notice || 'Akun tidak dapat digunakan.',
  );
  if (Date.now() - session.lastActivity.getTime() > 60000)
    await Session.updateOne({ _id: session.id }, { lastActivity: new Date() });
  return { user, session };
}
export async function auth(req, res, next) {
  try {
    Object.assign(req, await authenticate(req.cookies[cookieName]));
    next();
  } catch (e) {
    next(e);
  }
}
export function originGuard(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== config.origin)
    return next(new HttpError(403, 'Origin permintaan tidak diizinkan.'));
  next();
}
export function admin(req, res, next) {
  try {
    assert(req.user.role === 'admin', 403, 'Hanya administrator sistem.');
    next();
  } catch (e) {
    next(e);
  }
}
export const rateLimit =
  (name, limit, seconds, byUser = false) =>
  async (req, res, next) => {
    try {
      const k = key(`rate:${name}:${byUser ? req.user.id : req.ip}`);
      const count = await redis.eval(
        "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
        1,
        k,
        seconds,
      );
      if (count > limit) {
        res.set('Retry-After', String(seconds));
        throw new HttpError(429, 'Terlalu banyak permintaan. Coba lagi nanti.');
      }
      next();
    } catch (e) {
      next(e);
    }
  };
