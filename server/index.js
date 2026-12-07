// Clearway server: static app, accounts, briefing storage, aviation data retrieval, AI assistant.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from './db.js';
import * as auth from './auth.js';
import { searchAirports, getAirport, airportsReady } from './airports.js';
import * as awc from './providers/awc.js';
import { windsAloft } from './providers/winds.js';
import { notams, notamConfigured } from './providers/notams.js';
import { airspace, airspaceConfigured } from './providers/airspace.js';
import { streamAnswer, assistantConfigured } from './assistant.js';
import { sendMail, resetEmail, mailConfigured } from './mail.js';
import { initPush, pushConfigured, publicKey, checkSubscription, pushToUser } from './push.js';
import { startWatcher } from './watcher.js';
import { privacyPage, deletePage, assetLinks } from './pages.js';

const PORT = Number(process.env.PORT || 8080);
const PUBLIC = path.resolve('public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const MAX_BODY = 4 * 1024 * 1024;

const send = (res, status, data, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
};
const fail = (res, status, message) => send(res, status, { error: message });

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Request too large'), { status: 413 });
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

const ip = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const ICAO = /^[A-Z0-9]{3,7}$/;

const routes = [];
const route = (method, pattern, handler, { authed = false } = {}) => routes.push({ method, pattern, handler, authed });

// ---------- health ----------
route('GET', '/api/health', (req, res) => send(res, 200, {
  mode: 'live', time: new Date().toISOString(),
  providers: { airports: airportsReady(), weather: true, winds: true, notams: notamConfigured(), airspace: airspaceConfigured(), assistant: assistantConfigured(), email: mailConfigured(), push: pushConfigured() },
}));

// ---------- auth ----------
route('POST', '/api/auth/register', async (req, res) => {
  if (auth.rateLimited('reg:' + ip(req), 20)) return fail(res, 429, 'Too many attempts. Try again later.');
  const { email, password, name } = await body(req);
  const e = String(email || '').trim().toLowerCase();
  if (!auth.validEmail(e)) return fail(res, 400, 'Enter a valid email address.');
  const p = auth.passwordProblem(password);
  if (p) return fail(res, 400, p);
  if (auth.findUserByEmail(e)) return fail(res, 409, 'An account with this email already exists.');
  const user = { id: crypto.randomUUID(), email: e, name: String(name || '').trim().slice(0, 80), avatar: null, passwordHash: auth.hashPassword(password), createdAt: new Date().toISOString(), settings: {}, favorites: [], recents: [] };
  db.users.put(user);
  auth.createSession(res, req, user.id);
  send(res, 201, { user: auth.publicUser(user) });
});

route('POST', '/api/auth/login', async (req, res) => {
  if (auth.rateLimited('login:' + ip(req), 15)) return fail(res, 429, 'Too many attempts. Try again in a few minutes.');
  const { email, password } = await body(req);
  const user = auth.findUserByEmail(email);
  if (!user || !auth.verifyPassword(String(password || ''), user.passwordHash)) return fail(res, 401, 'Email or password is incorrect.');
  auth.createSession(res, req, user.id);
  send(res, 200, { user: auth.publicUser(user) });
});

route('POST', '/api/auth/logout', (req, res) => { auth.destroySession(req, res); send(res, 200, { ok: true }); });

route('POST', '/api/auth/forgot', async (req, res) => {
  if (auth.rateLimited('forgot:' + ip(req), 5)) return fail(res, 429, 'Too many requests. Try again later.');
  const { email } = await body(req);
  const user = auth.findUserByEmail(email);
  if (user) {
    const token = auth.createResetToken(user.id);
    const link = `${process.env.PUBLIC_URL || `http://localhost:${PORT}`}/#reset-${token}`;
    // Sent in the background so the response time does not reveal whether the account exists.
    sendMail({ to: user.email, ...resetEmail({ name: user.name, link, minutes: auth.RESET_MINUTES }) })
      .catch((err) => console.error('[mail] could not send reset email:', err.message));
  }
  send(res, 200, { ok: true }); // same answer whether or not the account exists
});

route('POST', '/api/auth/reset', async (req, res) => {
  const { token, password } = await body(req);
  const p = auth.passwordProblem(password);
  if (p) return fail(res, 400, p);
  const user = auth.consumeResetToken(token);
  if (!user) return fail(res, 400, 'This reset link is invalid or has expired.');
  user.passwordHash = auth.hashPassword(password);
  db.users.put(user);
  auth.destroyAllSessions(user.id);
  auth.createSession(res, req, user.id);
  send(res, 200, { user: auth.publicUser(user) });
});

// ---------- profile ----------
route('GET', '/api/me', (req, res, { user }) => send(res, 200, { user: auth.publicUser(user) }), { authed: true });

route('PATCH', '/api/me', async (req, res, { user }) => {
  const b = await body(req);
  if (b.name !== undefined) user.name = String(b.name).trim().slice(0, 80);
  if (b.email !== undefined) {
    const e = String(b.email).trim().toLowerCase();
    if (!auth.validEmail(e)) return fail(res, 400, 'Enter a valid email address.');
    const other = auth.findUserByEmail(e);
    if (other && other.id !== user.id) return fail(res, 409, 'That email is already in use.');
    user.email = e;
  }
  if (b.avatar !== undefined) {
    if (b.avatar !== null && !(typeof b.avatar === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(b.avatar) && b.avatar.length < 400_000)) return fail(res, 400, 'Profile picture must be a PNG, JPEG or WebP under 300 KB.');
    user.avatar = b.avatar;
  }
  if (b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings)) {
    const next = { ...user.settings, ...b.settings };
    if (JSON.stringify(next).length > 16_000) return fail(res, 400, 'Settings are too large.');
    user.settings = next;
  }
  if (Array.isArray(b.favorites)) user.favorites = b.favorites.filter((x) => ICAO.test(x)).slice(0, 100);
  if (Array.isArray(b.recents)) user.recents = b.recents.filter((x) => ICAO.test(x)).slice(0, 20);
  db.users.put(user);
  send(res, 200, { user: auth.publicUser(user) });
}, { authed: true });

route('POST', '/api/me/password', async (req, res, { user }) => {
  const { current, next } = await body(req);
  if (!auth.verifyPassword(String(current || ''), user.passwordHash)) return fail(res, 401, 'Current password is incorrect.');
  const p = auth.passwordProblem(next);
  if (p) return fail(res, 400, p);
  user.passwordHash = auth.hashPassword(next);
  db.users.put(user);
  auth.destroyAllSessions(user.id);
  auth.createSession(res, req, user.id);
  send(res, 200, { ok: true });
}, { authed: true });

route('DELETE', '/api/me', async (req, res, { user }) => {
  const { password } = await body(req);
  if (!auth.verifyPassword(String(password || ''), user.passwordHash)) return fail(res, 401, 'Password is incorrect.');
  db.users.remove(user.id); // also removes sessions, reset links, briefings and push subscriptions
  auth.destroySession(req, res);
  send(res, 200, { ok: true });
}, { authed: true });

// ---------- airports ----------
route('GET', '/api/airports/search', (req, res, { url }) => {
  if (!airportsReady()) return fail(res, 503, 'Airport database is not installed on this server.');
  send(res, 200, { items: searchAirports(url.searchParams.get('q'), 25) });
});
route('GET', /^\/api\/airports\/([A-Za-z0-9-]{2,10})$/, (req, res, { params }) => {
  const a = getAirport(params[0]);
  return a ? send(res, 200, a) : fail(res, 404, 'Airport not found.');
});

// ---------- aviation data ----------
// Returns raw source data for the requested airports and window. The client compiles the briefing.
route('POST', '/api/data', async (req, res, { user }) => {
  if (auth.rateLimited('data:' + user.id, 120, 3600e3)) return fail(res, 429, 'Too many data requests in the last hour. Try again later.');
  const b = await body(req);
  const ids = [...new Set((b.airports || []).map((x) => String(x).toUpperCase()).filter((x) => ICAO.test(x)))].slice(0, 12);
  if (!ids.length) return fail(res, 400, 'Select at least one airport.');
  const sections = new Set(b.sections?.length ? b.sections : ['airports', 'metar', 'taf', 'hazards', 'pirep', 'winds', 'notams', 'airspace']);
  const start = new Date(b.start || Date.now()).toISOString();
  const end = new Date(b.end || Date.now() + 2 * 3600e3).toISOString();
  const info = Object.fromEntries(ids.map((id) => [id, getAirport(id)]));
  const points = ids.filter((id) => info[id]?.lat != null).map((id) => ({ id, lat: info[id].lat, lon: info[id].lon, radiusNm: b.area?.radiusNm || 25 }));
  const area = b.area && points[0] ? { lat: points[0].lat, lon: points[0].lon, radiusNm: b.area.radiusNm || 25 } : null;
  const want = (s, fn) => (sections.has(s) ? fn() : undefined);
  const [metar, taf, sigmet, gairmet, pirep, winds, notam, air] = await Promise.all([
    want('metar', () => awc.metar(ids)), want('taf', () => awc.taf(ids)),
    want('hazards', () => awc.sigmet()), want('hazards', () => awc.gairmet()),
    want('pirep', () => awc.pirep(ids.map((id) => ({ id, radius: 100 })))),
    want('winds', () => windsAloft(points, start, end)), want('notams', () => notams(ids, area)),
    want('airspace', () => airspace(points)),
  ]);
  send(res, 200, {
    retrievedAt: new Date().toISOString(), mode: 'live',
    sections: {
      airports: sections.has('airports') ? { status: airportsReady() ? 'ok' : 'unavailable', source: { name: 'Airport reference', provider: 'OurAirports', url: 'https://ourairports.com/data/', kind: 'reference' }, fetchedAt: info[ids[0]]?.source?.fetchedAt || new Date().toISOString(), items: Object.values(info).filter(Boolean), note: airportsReady() ? 'Reference data. Verify against the current AIP / Chart Supplement.' : 'Airport database is not installed on this server.' } : undefined,
      metar, taf, sigmet, gairmet, pirep, winds, notams: notam, airspace: air,
    },
  });
}, { authed: true });

// ---------- briefings ----------
const own = (user, id) => { const b = db.briefings.get(id); return b && b.userId === user.id ? b : null; };
route('GET', '/api/briefings', (req, res, { user }) => send(res, 200, { items: db.briefings.list(user.id) }), { authed: true });
// Summary the client computes for list views (flight categories per airport, flagged counts).
const cleanMeta = (m) => (m && typeof m === 'object' ? {
  cats: Array.isArray(m.cats) ? m.cats.slice(0, 12).map((c) => ({ id: String(c?.id || '').slice(0, 8), cat: String(c?.cat || 'NA').slice(0, 4) })) : [],
  high: Math.max(0, Math.min(999, Number(m.high) || 0)), med: Math.max(0, Math.min(999, Number(m.med) || 0)),
} : undefined);
route('GET', /^\/api\/briefings\/([\w-]{6,64})$/, (req, res, { user, params }) => {
  const b = own(user, params[0]);
  return b ? send(res, 200, b) : fail(res, 404, 'Briefing not found.');
}, { authed: true });
route('PUT', /^\/api\/briefings\/([\w-]{6,64})$/, async (req, res, { user, params }) => {
  const b = await body(req);
  const existing = db.briefings.get(params[0]);
  if (existing && existing.userId !== user.id) return fail(res, 404, 'Briefing not found.');
  const clean = {
    id: params[0], userId: user.id, title: String(b.title || 'Briefing').slice(0, 120), request: b.request || {},
    saved: !!b.saved, createdAt: existing?.createdAt || b.createdAt || new Date().toISOString(), updatedAt: b.updatedAt || new Date().toISOString(),
    versions: Array.isArray(b.versions) ? b.versions.slice(-6) : [], meta: cleanMeta(b.meta),
  };
  db.briefings.put(clean);
  send(res, 200, { ok: true, updatedAt: clean.updatedAt });
}, { authed: true });
route('DELETE', /^\/api\/briefings\/([\w-]{6,64})$/, (req, res, { user, params }) => {
  if (!own(user, params[0])) return fail(res, 404, 'Briefing not found.');
  db.briefings.remove(params[0]);
  send(res, 200, { ok: true });
}, { authed: true });

// ---------- push notifications ----------
route('GET', '/api/push/key', (req, res) => (pushConfigured() ? send(res, 200, { publicKey: publicKey() }) : fail(res, 503, 'Push notifications are not enabled on this server.')));
route('POST', '/api/push/subscribe', async (req, res, { user }) => {
  if (!pushConfigured()) return fail(res, 503, 'Push notifications are not enabled on this server.');
  const { sub, error } = checkSubscription((await body(req)).subscription);
  if (error) return fail(res, 400, error);
  if (db.push.forUser(user.id).length >= 10 && !db.push.forUser(user.id).some((x) => x.endpoint === sub.endpoint)) return fail(res, 400, 'Notifications are already on for 10 devices. Turn them off on a device you no longer use.');
  db.push.put(user.id, sub);
  send(res, 200, { ok: true });
}, { authed: true });
route('POST', '/api/push/unsubscribe', async (req, res, { user }) => {
  const { endpoint } = await body(req);
  db.push.removeForUser(user.id, String(endpoint || ''));
  send(res, 200, { ok: true });
}, { authed: true });
route('POST', '/api/push/test', async (req, res, { user }) => {
  if (auth.rateLimited('pushtest:' + user.id, 5)) return fail(res, 429, 'Too many test notifications. Try again later.');
  const r = await pushToUser(user.id, { title: 'Clearway', body: 'Notifications are working on this device.', url: '#profile', tag: 'cw-test' });
  send(res, 200, r);
}, { authed: true });

// ---------- assistant ----------
route('POST', '/api/assistant', async (req, res, { user }) => {
  if (!assistantConfigured()) return fail(res, 503, 'The assistant is not configured on this server.');
  if (auth.rateLimited('ai:' + user.id, 60, 60 * 6e4)) return fail(res, 429, 'Too many questions in a short time. Try again shortly.');
  const b = await body(req);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  try {
    await streamAnswer(res, b);
  } catch (err) {
    console.error('[assistant]', err.message);
    res.write(`event: error\ndata: ${JSON.stringify({ text: 'The assistant is unavailable right now.' })}\n\n`);
  }
  res.end();
}, { authed: true });

// Pilots can report AI answers that are wrong, unsafe or offensive (required by app store AI-content policies).
route('POST', '/api/assistant/report', async (req, res, { user }) => {
  if (auth.rateLimited('report:' + user.id, 20, 3600e3)) return fail(res, 429, 'Too many reports in the last hour. Try again later.');
  const b = await body(req);
  const clip = (v, n) => String(v || '').slice(0, n);
  const r = { question: clip(b.question, 4000), answer: clip(b.answer, 20000), reason: clip(b.reason, 1000), briefingId: clip(b.briefingId, 64) || null };
  if (!r.answer) return fail(res, 400, 'Nothing to report.');
  const id = db.reports.add(user.id, r);
  if (process.env.CONTACT_EMAIL) {
    sendMail({ to: process.env.CONTACT_EMAIL, subject: `Clearway: assistant answer reported (#${id})`, text: `Report #${id} from user ${user.id}\n\nReason: ${r.reason || '(none given)'}\n\nQuestion:\n${r.question}\n\nAnswer:\n${r.answer}` })
      .catch((err) => console.error('[mail] could not send report email:', err.message));
  } else console.log(`[assistant] answer reported (#${id}). Set CONTACT_EMAIL to receive reports by email.`);
  send(res, 200, { ok: true, id });
}, { authed: true });

// ---------- static ----------
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
function serveStatic(req, res, url) {
  const html = (h) => { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' }); res.end(h); };
  if (url.pathname === '/privacy' || url.pathname === '/privacy.html') return html(privacyPage());
  if (url.pathname === '/delete-account') return html(deletePage());
  if (url.pathname === '/.well-known/assetlinks.json') {
    const links = assetLinks();
    return links ? send(res, 200, links, { 'Cache-Control': 'public, max-age=3600' }) : fail(res, 404, 'Not configured');
  }
  if (url.pathname === '/config.js') {
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
    return res.end(`window.CW_CONFIG = ${JSON.stringify({ mode: 'live' })};`);
  }
  let file = path.join(PUBLIC, decodeURIComponent(url.pathname));
  if (file !== PUBLIC && !file.startsWith(PUBLIC + path.sep)) return fail(res, 403, 'Forbidden');
  if (url.pathname === '/' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=300',
    'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  });
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname.startsWith('/api/')) {
      // Basic CSRF defence: state-changing API calls must carry our header (not settable cross-site without CORS).
      if (req.method !== 'GET' && req.headers['x-clearway'] !== '1') return fail(res, 403, 'Missing request header.');
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = typeof r.pattern === 'string' ? (r.pattern === url.pathname ? [] : null) : url.pathname.match(r.pattern);
        if (!m) continue;
        const user = auth.currentUser(req);
        if (r.authed && !user) return fail(res, 401, 'Sign in to continue.');
        return await r.handler(req, res, { url, user, params: Array.isArray(m) ? m.slice(1) : [] });
      }
      return fail(res, 404, 'Not found');
    }
    serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) fail(res, err.status || 500, err.status ? err.message : 'Server error');
    else res.end();
  }
}).listen(PORT, () => {
  console.log(`Clearway running on http://localhost:${PORT}`);
  if (initPush()) startWatcher();
});
