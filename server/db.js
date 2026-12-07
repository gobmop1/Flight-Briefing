// SQLite store (node:sqlite, built into Node 22.13+). One file, WAL mode, foreign keys with cascade delete.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const FILE = path.resolve(process.env.DB_FILE || 'data/clearway.db');
const LEGACY = path.resolve(path.dirname(FILE), 'db.json');
fs.mkdirSync(path.dirname(FILE), { recursive: true });

const sql = new DatabaseSync(FILE);
sql.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, doc TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS resets (
    hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS briefings (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    updated_at TEXT NOT NULL, meta TEXT NOT NULL, versions TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS briefings_user ON briefings(user_id, updated_at);
  CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doc TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL, doc TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS watch_state (
    briefing_id TEXT PRIMARY KEY REFERENCES briefings(id) ON DELETE CASCADE, doc TEXT NOT NULL);
`);

const q = (s) => sql.prepare(s);
const parse = (s) => (s == null ? null : JSON.parse(s));
const st = {
  userGet: q('SELECT doc FROM users WHERE id = ?'),
  userByEmail: q('SELECT doc FROM users WHERE email = ?'),
  userPut: q('INSERT INTO users (id, email, doc) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, doc = excluded.doc'),
  userDel: q('DELETE FROM users WHERE id = ?'),
  sesPut: q('INSERT OR REPLACE INTO sessions (hash, user_id, expires) VALUES (?, ?, ?)'),
  sesGet: q('SELECT user_id AS userId, expires FROM sessions WHERE hash = ?'),
  sesDel: q('DELETE FROM sessions WHERE hash = ?'),
  sesDelUser: q('DELETE FROM sessions WHERE user_id = ?'),
  resPut: q('INSERT OR REPLACE INTO resets (hash, user_id, expires) VALUES (?, ?, ?)'),
  resGet: q('SELECT user_id AS userId, expires FROM resets WHERE hash = ?'),
  resDel: q('DELETE FROM resets WHERE hash = ?'),
  resDelUser: q('DELETE FROM resets WHERE user_id = ?'),
  purge1: q('DELETE FROM sessions WHERE expires < ?'),
  purge2: q('DELETE FROM resets WHERE expires < ?'),
  bGet: q('SELECT user_id AS userId, meta, versions FROM briefings WHERE id = ?'),
  bList: q('SELECT meta, json_array_length(versions) AS n FROM briefings WHERE user_id = ? ORDER BY updated_at DESC'),
  bAll: q('SELECT id, user_id AS userId, meta, versions FROM briefings WHERE json_extract(meta, \'$.saved\') = 1'),
  bPut: q('INSERT INTO briefings (id, user_id, updated_at, meta, versions) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, meta = excluded.meta, versions = excluded.versions'),
  bDel: q('DELETE FROM briefings WHERE id = ?'),
  pPut: q('INSERT INTO push_subs (endpoint, user_id, doc, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, doc = excluded.doc'),
  pDel: q('DELETE FROM push_subs WHERE endpoint = ?'),
  pDelUser: q('DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?'),
  pUser: q('SELECT doc FROM push_subs WHERE user_id = ?'),
  pUsers: q('SELECT DISTINCT user_id AS userId FROM push_subs'),
  rAdd: q('INSERT INTO reports (user_id, created_at, doc) VALUES (?, ?, ?)'),
  rList: q('SELECT id, user_id AS userId, created_at AS createdAt, doc FROM reports ORDER BY id DESC LIMIT ?'),
  wGet: q('SELECT doc FROM watch_state WHERE briefing_id = ?'),
  wPut: q('INSERT OR REPLACE INTO watch_state (briefing_id, doc) VALUES (?, ?)'),
  kvGet: q('SELECT value FROM kv WHERE key = ?'),
  kvSet: q('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)'),
  kvDel: q('DELETE FROM kv WHERE key = ?'),
};

const splitBriefing = ({ versions, ...meta }) => ({ meta, versions: versions || [] });

export const db = {
  file: FILE,
  tx(fn) {
    sql.exec('BEGIN IMMEDIATE');
    try { const r = fn(); sql.exec('COMMIT'); return r; } catch (e) { sql.exec('ROLLBACK'); throw e; }
  },
  users: {
    get: (id) => parse(st.userGet.get(id)?.doc),
    byEmail: (email) => parse(st.userByEmail.get(String(email || '').trim().toLowerCase())?.doc),
    put: (u) => { st.userPut.run(u.id, u.email, JSON.stringify(u)); return u; },
    remove: (id) => st.userDel.run(id), // cascades to sessions, resets, briefings, push subscriptions
  },
  sessions: {
    put: (hash, userId, expires) => st.sesPut.run(hash, userId, expires),
    get: (hash) => st.sesGet.get(hash) || null,
    remove: (hash) => st.sesDel.run(hash),
    removeForUser: (userId) => st.sesDelUser.run(userId),
  },
  resets: {
    put: (hash, userId, expires) => st.resPut.run(hash, userId, expires),
    take: (hash) => { const r = st.resGet.get(hash) || null; st.resDel.run(hash); return r; },
    removeForUser: (userId) => st.resDelUser.run(userId),
  },
  briefings: {
    get(id) {
      const r = st.bGet.get(id);
      return r ? { ...parse(r.meta), userId: r.userId, versions: parse(r.versions) } : null;
    },
    list: (userId) => st.bList.all(userId).map((r) => ({ ...parse(r.meta), versionCount: r.n })),
    saved: () => st.bAll.all().map((r) => ({ ...parse(r.meta), id: r.id, userId: r.userId, versions: parse(r.versions) })),
    put(b) {
      const { meta, versions } = splitBriefing(b);
      st.bPut.run(b.id, b.userId, b.updatedAt, JSON.stringify(meta), JSON.stringify(versions));
    },
    remove: (id) => st.bDel.run(id),
  },
  push: {
    put: (userId, sub) => st.pPut.run(sub.endpoint, userId, JSON.stringify(sub), Date.now()),
    remove: (endpoint) => st.pDel.run(endpoint),
    removeForUser: (userId, endpoint) => st.pDelUser.run(userId, endpoint),
    forUser: (userId) => st.pUser.all(userId).map((r) => parse(r.doc)),
    userIds: () => st.pUsers.all().map((r) => r.userId),
  },
  reports: {
    add: (userId, doc) => Number(st.rAdd.run(userId, new Date().toISOString(), JSON.stringify(doc)).lastInsertRowid),
    list: (limit = 100) => st.rList.all(limit).map((r) => ({ ...parse(r.doc), id: r.id, userId: r.userId, createdAt: r.createdAt })),
  },
  watch: {
    get: (id) => parse(st.wGet.get(id)?.doc),
    put: (id, doc) => st.wPut.run(id, JSON.stringify(doc)),
  },
  kv: {
    get: (key) => parse(st.kvGet.get(key)?.value),
    set: (key, value) => st.kvSet.run(key, JSON.stringify(value)),
    del: (key) => st.kvDel.run(key),
  },
  purgeExpired() { const now = Date.now(); st.purge1.run(now); st.purge2.run(now); },
  close() { try { sql.close(); } catch {} },
};

// One-time import of the JSON store used by earlier versions.
if (fs.existsSync(LEGACY) && !sql.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  try {
    const old = JSON.parse(fs.readFileSync(LEGACY, 'utf8'));
    db.tx(() => {
      for (const u of Object.values(old.users || {})) db.users.put(u);
      for (const [h, s] of Object.entries(old.sessions || {})) if (old.users?.[s.userId]) db.sessions.put(h, s.userId, s.expires);
      for (const b of Object.values(old.briefings || {})) if (old.users?.[b.userId]) db.briefings.put(b);
    });
    fs.renameSync(LEGACY, LEGACY + '.imported');
    console.log(`[db] imported ${Object.keys(old.users || {}).length} accounts from ${LEGACY}`);
  } catch (err) {
    console.error('[db] could not import the old JSON store:', err.message);
  }
}

db.purgeExpired();
setInterval(() => db.purgeExpired(), 3600e3).unref();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { db.close(); process.exit(0); });
