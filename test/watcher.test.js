// Briefing watcher: decides which changes to push, sends each change once, warns about old data once.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearway-watch-'));
process.env.DB_FILE = path.join(dir, 'w.db');
const { db } = await import('../server/db.js');
const { checkOnce } = await import('../server/watcher.js');
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const NOW = Date.UTC(2026, 11, 7, 12, 0);
const sec = (ms) => Math.floor(ms / 1000);
const metar = (raw, t, extra) => ({ icaoId: raw.slice(0, 4), obsTime: sec(t), rawOb: raw, ...extra });
const ok = (items) => ({ status: 'ok', source: { name: 'test' }, fetchedAt: new Date(NOW).toISOString(), items });

const vfr = metar('EGKB 071120Z 24008KT 9999 FEW040 10/05 Q1015', NOW - 40 * 6e4, { visib: '6+', clouds: [{ cover: 'FEW', base: 4000 }], wdir: 240, wspd: 8 });
const ifr = metar('EGKB 071150Z 24008KT 3000 BR OVC006 09/08 Q1014', NOW - 10 * 6e4, { visib: 1.86, clouds: [{ cover: 'OVC', base: 600 }], wdir: 240, wspd: 8 });
const taf1 = { icaoId: 'EGKB', issueTime: new Date(NOW - 3 * 3600e3).toISOString(), rawTAF: 'TAF EGKB 070800Z 0709/0718 24010KT 9999 SCT035' };
const taf2 = { icaoId: 'EGKB', issueTime: new Date(NOW - 30 * 6e4).toISOString(), rawTAF: 'TAF AMD EGKB 071130Z 0712/0718 24010KT 4000 BR BKN008' };
const notam1 = { id: 'N1', location: 'EGKB', text: 'RWY 03/21 CLSD' };
const notam2 = { id: 'N2', location: 'EGKB', text: 'TWY A CLSD' };

function setup({ start, retrievedAt, notify = {} }) {
  const user = { id: 'u1', email: 'p@example.com', name: 'P', settings: { notify: { changes: true, notams: true, metar: false, taf: true, expiring: true, ...notify } } };
  db.users.put(user);
  db.push.put('u1', { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p', auth: 'a' } });
  const b = {
    id: 'b1', userId: 'u1', title: 'EGKB local', saved: true, createdAt: '', updatedAt: new Date(retrievedAt).toISOString(),
    request: { type: 'local', rules: 'VFR', dep: 'EGKB', dest: null, alts: [], enroute: [], start, durationMin: 60, area: { radiusNm: 25 } },
    versions: [{ id: 'v1', retrievedAt: new Date(retrievedAt).toISOString(), sections: { metar: ok([vfr]), taf: ok([taf1]), notams: ok([notam1]) } }],
  };
  db.briefings.put(b);
  return b;
}

test('pushes category change, amended TAF and new NOTAM once', async () => {
  setup({ start: NOW + 60 * 6e4, retrievedAt: NOW - 20 * 6e4 });
  const fetchers = { metar: async () => ok([vfr, ifr]), taf: async () => ok([taf2]), notams: async () => ok([notam1, notam2]) };
  const sent = [];
  const send = async (userId, m) => { sent.push({ userId, ...m }); return { sent: 1 }; };

  const r1 = await checkOnce({ now: NOW, fetchers, send });
  assert.equal(r1.notified, 1);
  assert.equal(sent[0].userId, 'u1');
  assert.equal(sent[0].url, '#b-b1');
  assert.match(sent[0].body, /EGKB now IFR \(was VFR\)/);
  assert.match(sent[0].body, /Forecast changed for EGKB/);
  assert.match(sent[0].body, /1 new NOTAM \(EGKB\)/);
  assert.doesNotMatch(sent[0].body, /New observation/, 'METAR updates are off in preferences');
  assert.equal(sent[0].urgent, true);

  const r2 = await checkOnce({ now: NOW + 15 * 6e4, fetchers, send });
  assert.equal(r2.notified, 0, 'the same change is not sent twice');
});

test('a failed source is not reported as a change', async () => {
  db.users.remove('u1');
  setup({ start: NOW + 60 * 6e4, retrievedAt: NOW - 20 * 6e4 });
  const sent = [];
  const down = { status: 'error', items: [], note: 'timeout' };
  await checkOnce({ now: NOW, fetchers: { metar: async () => down, taf: async () => down, notams: async () => down }, send: async (u, m) => sent.push(m) });
  assert.equal(sent.length, 0);
});

test('warns once when data is old shortly before the flight, ignores past flights', async () => {
  db.users.remove('u1');
  setup({ start: NOW + 45 * 6e4, retrievedAt: NOW - 3 * 3600e3 });
  const same = { metar: async () => ok([vfr]), taf: async () => ok([taf1]), notams: async () => ok([notam1]) };
  const sent = [];
  const send = async (u, m) => sent.push(m);
  await checkOnce({ now: NOW, fetchers: same, send });
  assert.equal(sent.length, 1);
  assert.match(sent[0].body, /180 min old and the flight starts in 45 min/);
  await checkOnce({ now: NOW + 5 * 6e4, fetchers: same, send });
  assert.equal(sent.length, 1);

  db.users.remove('u1');
  setup({ start: NOW - 3 * 3600e3, retrievedAt: NOW - 4 * 3600e3 });
  const r = await checkOnce({ now: NOW, fetchers: same, send });
  assert.equal(r.briefings, 0);
});
