// Email + password accounts, cookie sessions, password reset.
import crypto from 'node:crypto';
import { db } from './db.js';

const COOKIE = 'cw_session';
const SESSION_DAYS = 30;
export const RESET_MINUTES = 30;

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(pw, stored) {
  const [alg, saltB64, hashB64] = String(stored || '').split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const got = crypto.scryptSync(pw, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, got);
}

export const validEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const passwordProblem = (pw) =>
  typeof pw !== 'string' || pw.length < 10 ? 'Use at least 10 characters.' :
  pw.length > 200 ? 'Password is too long.' : null;

export function findUserByEmail(email) {
  return db.users.byEmail(email);
}

export function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

export function createSession(res, req, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.sessions.put(sha(token), userId, Date.now() + SESSION_DAYS * 864e5);
  setCookie(res, req, token, SESSION_DAYS * 86400);
}

export function destroySession(req, res) {
  const token = readCookie(req);
  if (token) db.sessions.remove(sha(token));
  setCookie(res, req, '', 0);
}

export function destroyAllSessions(userId) {
  db.sessions.removeForUser(userId);
  db.resets.removeForUser(userId);
}

export function currentUser(req) {
  const token = readCookie(req);
  if (!token) return null;
  const s = db.sessions.get(sha(token));
  if (!s || s.expires < Date.now()) return null;
  return db.users.get(s.userId);
}

export function createResetToken(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.resets.put(sha(token), userId, Date.now() + RESET_MINUTES * 6e4);
  return token;
}

export function consumeResetToken(token) {
  const key = sha(String(token || ''));
  const r = db.resets.take(key);
  if (!r || r.expires < Date.now()) return null;
  return db.users.get(r.userId);
}

function readCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function setCookie(res, req, value, maxAge) {
  const secure = process.env.COOKIE_SECURE === '1' || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${COOKIE}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// Simple fixed-window limiter for login / reset endpoints.
const hits = new Map();
export function rateLimited(key, max = 10, windowMs = 10 * 6e4) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
  h.n += 1;
  return h.n > max;
}
