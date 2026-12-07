// Web Push (VAPID). Keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY, or are generated once and kept in the database.
import * as webpush from 'web-push';
import { db } from './db.js';

// The server only ever sends to these push services, so a subscription cannot point it at arbitrary hosts.
const DEFAULT_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'web.push.apple.com', 'api.push.apple.com', 'notify.windows.com', 'wns2-*.notify.windows.com'];
const HOSTS = (process.env.PUSH_HOSTS ? process.env.PUSH_HOSTS.split(',') : DEFAULT_HOSTS).map((h) => h.trim().toLowerCase()).filter(Boolean);
const hostAllowed = (host) => HOSTS.some((p) => (p.includes('*') ? new RegExp('^' + p.replace(/\./g, '\\.').replace(/\*/g, '[a-z0-9-]+') + '$').test(host) : host === p || host.endsWith('.' + p)));

let keys = null;
export function initPush() {
  if (process.env.PUSH_DISABLED === '1') return false;
  keys = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
    : db.kv.get('vapid') || (() => { const k = webpush.generateVAPIDKeys(); db.kv.set('vapid', k); return k; })();
  const pub = process.env.PUBLIC_URL || '';
  const fromAddr = (process.env.MAIL_FROM || '').match(/[^<\s]+@[^>\s]+/)?.[0];
  const subject = process.env.VAPID_SUBJECT || (pub.startsWith('https://') ? pub : fromAddr ? 'mailto:' + fromAddr : null);
  if (!subject) console.warn('[push] Set VAPID_SUBJECT (mailto: address or https URL). Some push services reject messages without it.');
  webpush.setVapidDetails(subject || 'mailto:admin@example.invalid', keys.publicKey, keys.privateKey);
  return true;
}
export const pushConfigured = () => !!keys;
export const publicKey = () => keys?.publicKey || null;

// Returns a clean subscription object or an error message.
export function checkSubscription(sub) {
  if (!sub || typeof sub !== 'object') return { error: 'Missing subscription.' };
  let url;
  try { url = new URL(String(sub.endpoint || '')); } catch { return { error: 'Invalid subscription endpoint.' }; }
  if (url.protocol !== 'https:' || String(sub.endpoint).length > 1000) return { error: 'Invalid subscription endpoint.' };
  if (!hostAllowed(url.hostname.toLowerCase())) return { error: 'This browser\'s push service is not supported by this server.' };
  const p256dh = String(sub.keys?.p256dh || ''), auth = String(sub.keys?.auth || '');
  if (!/^[A-Za-z0-9_-]{40,200}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,60}={0,2}$/.test(auth)) return { error: 'Invalid subscription keys.' };
  return { sub: { endpoint: url.href, keys: { p256dh, auth } } };
}

let sender = (sub, payload, opts) => webpush.sendNotification(sub, payload, opts);
export const setSender = (fn) => { sender = fn; }; // for tests

// Sends to every device of a user. Subscriptions the push service reports as gone are removed.
export async function pushToUser(userId, message) {
  if (!keys) return { sent: 0, failed: 0 };
  const subs = db.push.forUser(userId);
  let sent = 0, failed = 0;
  await Promise.all(subs.map(async (sub) => {
    try {
      await sender(sub, JSON.stringify(message), { TTL: 3 * 3600, urgency: message.urgent ? 'high' : 'normal', topic: message.topic, timeout: 10_000 });
      sent += 1;
    } catch (err) {
      failed += 1;
      if (err.statusCode === 404 || err.statusCode === 410) db.push.remove(sub.endpoint);
      else console.error('[push] send failed:', err.statusCode || '', err.message);
    }
  }));
  return { sent, failed };
}
