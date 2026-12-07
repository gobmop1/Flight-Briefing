// Shared upstream fetch: timeout, small in-memory cache, consistent section envelopes.
const cache = new Map();
const UA = process.env.UPSTREAM_USER_AGENT || 'Clearway-Briefing/1.0 (flight briefing app)';

export async function getJson(url, { headers = {}, ttlMs = 120_000, timeoutMs = 15_000 } = {}) {
  const key = url + JSON.stringify(headers);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  const text = await res.text();
  const data = text.trim() ? JSON.parse(text) : [];
  cache.set(key, { data, expires: Date.now() + ttlMs });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return data;
}

export const ok = (source, items, extra = {}) => ({ status: 'ok', source, fetchedAt: new Date().toISOString(), items, ...extra });
export const unavailable = (source, note) => ({ status: 'unavailable', source, fetchedAt: new Date().toISOString(), items: [], note });
export const failed = (source, err) => ({ status: 'error', source, fetchedAt: new Date().toISOString(), items: [], note: `Could not retrieve: ${err.message || err}` });

export async function guard(source, fn) {
  try { return await fn(); } catch (err) { console.warn(`[${source.name}]`, err.message); return failed(source, err); }
}
