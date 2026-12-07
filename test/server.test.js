// Server API tests: start the real server on a temporary database and exercise accounts, briefings and push.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearway-api-'));
const PORT = 18000 + Math.floor(Math.random() * 2000);
let server, out = '';

test.before(async () => {
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, PORT: String(PORT), DB_FILE: path.join(dir, 'test.db'), SMTP_URL: 'json', WATCH_INTERVAL_MIN: '0', ANTHROPIC_API_KEY: '', PUBLIC_URL: 'https://clearway.test' },
  });
  server.stdout.on('data', (d) => (out += d));
  server.stderr.on('data', (d) => (out += d));
  for (let i = 0; i < 50 && !out.includes('running on'); i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(out, /running on/);
});
test.after(() => { server.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

// A tiny client with its own cookie jar.
const client = () => {
  let cookie = '';
  return async (method, p, body, { csrf = true } = {}) => {
    const res = await fetch(`http://localhost:${PORT}${p}`, {
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Clearway': '1' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
};

const PW = 'correct horse 42';
const fcm = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'x'.repeat(22) } };

test('accounts, briefings, push subscriptions and account deletion', async () => {
  const a = client(), b = client();
  assert.equal((await a('POST', '/api/auth/register', { email: 'Pilot@Example.com', password: 'short' })).status, 400);
  const reg = await a('POST', '/api/auth/register', { email: 'Pilot@Example.com', password: PW, name: 'Pat' });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.email, 'pilot@example.com');
  assert.equal(reg.body.user.passwordHash, undefined);
  assert.equal((await b('POST', '/api/auth/register', { email: 'pilot@example.com', password: PW })).status, 409);
  assert.equal((await b('POST', '/api/auth/login', { email: 'pilot@example.com', password: 'wrong password' })).status, 401);
  assert.equal((await a('PATCH', '/api/me', { name: 'X' }, { csrf: false })).status, 403);

  const me = await a('PATCH', '/api/me', { settings: { theme: 'dark' }, favorites: ['EGKB', 'not valid!'] });
  assert.equal(me.body.user.settings.theme, 'dark');
  assert.deepEqual(me.body.user.favorites, ['EGKB']);
  assert.equal((await a('PATCH', '/api/me', { settings: { big: 'x'.repeat(20000) } })).status, 400);

  // briefings are private to their owner
  const br = { title: 'Test', request: { type: 'local', dep: 'EGKB' }, saved: true, versions: [{ id: 'v1', retrievedAt: new Date().toISOString(), sections: {} }], meta: { cats: [{ id: 'EGKB', cat: 'VFR' }], high: 1, med: 0, junk: 'x' } };
  assert.equal((await a('PUT', '/api/briefings/brief-0001', br)).status, 200);
  const list = await a('GET', '/api/briefings');
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].versionCount, 1);
  assert.deepEqual(list.body.items[0].meta, { cats: [{ id: 'EGKB', cat: 'VFR' }], high: 1, med: 0 });
  assert.equal(list.body.items[0].versions, undefined);
  await b('POST', '/api/auth/register', { email: 'other@example.com', password: PW });
  assert.equal((await b('GET', '/api/briefings/brief-0001')).status, 404);
  assert.equal((await b('PUT', '/api/briefings/brief-0001', br)).status, 404);
  assert.equal((await b('DELETE', '/api/briefings/brief-0001')).status, 404);
  assert.equal((await a('GET', '/api/briefings/brief-0001')).body.title, 'Test');

  // data endpoint needs a session
  assert.equal((await client()('POST', '/api/data', { airports: ['EGKB'] })).status, 401);

  // push: only known push services are accepted
  assert.equal((await a('GET', '/api/push/key')).status, 200);
  assert.equal((await a('POST', '/api/push/subscribe', { subscription: { ...fcm, endpoint: 'https://169.254.169.254/latest' } })).status, 400);
  assert.equal((await a('POST', '/api/push/subscribe', { subscription: { ...fcm, endpoint: 'http://fcm.googleapis.com/x' } })).status, 400);
  assert.equal((await a('POST', '/api/push/subscribe', { subscription: fcm })).status, 200);

  // reporting an AI answer
  assert.equal((await a('POST', '/api/assistant/report', { answer: '' })).status, 400);
  const rep = await a('POST', '/api/assistant/report', { question: 'Is it VFR?', answer: 'Yes.', reason: 'Wrong' });
  assert.equal(rep.status, 200);
  assert.ok(rep.body.id > 0);

  // deleting the account needs the password and removes everything
  assert.equal((await a('DELETE', '/api/me', { password: 'nope nope nope' })).status, 401);
  assert.equal((await a('DELETE', '/api/me', { password: PW })).status, 200);
  assert.equal((await a('GET', '/api/me')).status, 401);
  const again = client();
  assert.equal((await again('POST', '/api/auth/login', { email: 'pilot@example.com', password: PW })).status, 401);
});

test('password reset by email', async () => {
  const a = client();
  await a('POST', '/api/auth/register', { email: 'reset@example.com', password: PW, name: 'Robin' });
  const before = out.length;
  assert.equal((await client()('POST', '/api/auth/forgot', { email: 'nobody@example.com' })).status, 200);
  assert.equal((await client()('POST', '/api/auth/forgot', { email: 'reset@example.com' })).status, 200);
  for (let i = 0; i < 30 && !out.slice(before).includes('#reset-'); i++) await new Promise((r) => setTimeout(r, 100));
  const mail = out.slice(before);
  assert.match(mail, /Reset your Clearway password/);
  assert.doesNotMatch(mail, /nobody@example\.com/);
  const token = mail.match(/https:\/\/clearway\.test\/#reset-([\w-]+)/)[1];

  const c = client();
  assert.equal((await c('POST', '/api/auth/reset', { token, password: 'new password 123' })).status, 200);
  assert.equal((await c('POST', '/api/auth/reset', { token, password: 'new password 456' })).status, 400, 'a reset link works once');
  assert.equal((await a('GET', '/api/me')).status, 401, 'old sessions are signed out');
  assert.equal((await client()('POST', '/api/auth/login', { email: 'reset@example.com', password: 'new password 123' })).status, 200);
});

test('public pages for app stores', async () => {
  const get = (p) => fetch(`http://localhost:${PORT}${p}`);
  const priv = await get('/privacy');
  assert.equal(priv.status, 200);
  const text = await priv.text();
  assert.match(text, /Privacy policy/);
  assert.match(text, /Server setup incomplete/, 'warns when operator details are missing');
  const del = await (await get('/delete-account')).text();
  assert.match(del, /Profile<\/b>, then <b>Delete account/);
  assert.match(del, /https:\/\/clearway\.test\/#forgot/);
  assert.equal((await get('/.well-known/assetlinks.json')).status, 404, 'not served until configured');
  const man = await (await get('/manifest.webmanifest')).json();
  assert.ok(man.icons.some((i) => i.purpose === 'maskable' && i.type === 'image/png'));
  assert.equal((await get('/icons/icon-512.png')).headers.get('content-type'), 'image/png');
});
