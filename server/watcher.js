// Watches saved briefings for upcoming flights and sends push notifications when METARs, TAFs or NOTAMs change.
// It compares new data with the last version the pilot saw (or with what it last notified about), using the
// app's own diff. It never changes the saved briefing: the pilot sees the changes when they refresh.
import { db } from './db.js';
import { B, D } from './shared.js';
import * as awc from './providers/awc.js';
import { notams, notamConfigured } from './providers/notams.js';
import { pushToUser, pushConfigured } from './push.js';
import { getAirport } from './airports.js';

const AHEAD_H = 24;          // watch flights starting within this many hours
const EXPIRING_MIN = 90;     // warn when the pilot's data is older than this...
const EXPIRING_BEFORE_H = 2; // ...and the flight starts within this many hours
const WATCHED = ['metar', 'taf', 'notams'];

const defaults = { changes: true, notams: true, metar: false, taf: true, expiring: true };
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const topicFor = (id) => ('b' + String(id).replace(/[^A-Za-z0-9_-]/g, '')).slice(0, 32);

// The notification text, following the same preferences as the in-app alerts.
export function describe(d, n) {
  const msgs = [];
  if (n.changes) for (const x of d.metar) if (x.oldCat !== x.newCat) msgs.push(`${x.station} now ${D.CAT_TEXT[x.newCat]} (was ${D.CAT_TEXT[x.oldCat]})`);
  if (n.metar && d.metar.length) msgs.push(`New observation at ${d.metar.map((x) => x.station).join(', ')}`);
  if (n.taf && d.taf.length) msgs.push(`Forecast changed for ${d.taf.map((x) => x.station).join(', ')}`);
  if (n.notams && d.notamsNew.length) msgs.push(`${d.notamsNew.length} new NOTAM${d.notamsNew.length > 1 ? 's' : ''} (${[...new Set(d.notamsNew.map((x) => x.location).filter(Boolean))].join(', ') || 'see briefing'})`);
  return msgs;
}

const defaultFetchers = {
  metar: (ids) => awc.metar(ids),
  taf: (ids) => awc.taf(ids),
  notams: (ids, area) => (notamConfigured() ? notams(ids, area) : null),
};

export async function checkOnce({ now = Date.now(), fetchers = defaultFetchers, send = pushToUser } = {}) {
  const users = new Set(db.push.userIds());
  if (!users.size) return { briefings: 0, notified: 0 };
  const due = db.briefings.saved().filter((b) => {
    if (!users.has(b.userId) || !b.versions?.length || !b.request?.start) return false;
    const w = B.window(b.request);
    return w.end > now && w.start < now + AHEAD_H * 3600e3;
  });
  if (!due.length) return { briefings: 0, notified: 0 };

  // METAR and TAF for all airports in one go; NOTAMs per briefing (they may include an area search).
  const airportsOf = (b) => B.airportList(b.request).map((a) => a.id);
  const all = [...new Set(due.flatMap(airportsOf))];
  const merge = (results) => {
    const okOnes = results.filter((r) => r?.status === 'ok');
    return okOnes.length ? { ...okOnes[0], items: okOnes.flatMap((r) => r.items) } : null;
  };
  const [metar, taf] = await Promise.all([
    Promise.all(chunk(all, 30).map(fetchers.metar)).then(merge),
    Promise.all(chunk(all, 30).map(fetchers.taf)).then(merge),
  ]);

  let notified = 0;
  for (const b of due) {
    const user = db.users.get(b.userId);
    if (!user) continue;
    const prefs = { ...defaults, ...(user.settings?.notify || {}) };
    const ids = new Set(airportsOf(b));
    const last = b.versions.at(-1);
    const state = db.watch.get(b.id);
    // Start again from the pilot's own data whenever they refresh the briefing.
    const base = state && state.basedOn === last.id ? state.snapshot : Object.fromEntries(WATCHED.map((k) => [k, last.sections?.[k]]));
    const fresh = {};
    if (metar) fresh.metar = { ...metar, items: metar.items.filter((m) => ids.has(m.icaoId)) };
    if (taf) fresh.taf = { ...taf, items: taf.items.filter((t) => ids.has(t.icaoId)) };
    if (base.notams?.status === 'ok') {
      const ref = b.request.type === 'local' ? getAirport(b.request.dep) : null;
      const area = ref?.lat != null ? { lat: ref.lat, lon: ref.lon, radiusNm: b.request.area?.radiusNm || 25 } : null;
      const r = await fetchers.notams([...ids], area);
      if (r?.status === 'ok') fresh.notams = r;
    }
    // Only compare sections that were retrieved successfully both times.
    const prev = { sections: {} }, cur = { sections: {} };
    for (const k of WATCHED) if (base[k]?.status === 'ok' && fresh[k]) { prev.sections[k] = base[k]; cur.sections[k] = fresh[k]; }
    const d = B.diff(prev, cur);
    const msgs = describe(d, prefs);

    const age = now - Date.parse(last.retrievedAt);
    const startsIn = B.window(b.request).start - now;
    const expiring = prefs.expiring && !state?.expiringSent && age > EXPIRING_MIN * 6e4 && startsIn > 0 && startsIn < EXPIRING_BEFORE_H * 3600e3;
    if (expiring) msgs.push(`Your briefing data is ${Math.round(age / 6e4)} min old and the flight starts in ${Math.max(1, Math.round(startsIn / 6e4))} min. Refresh before flight.`);

    if (msgs.length) {
      await send(b.userId, { title: b.title || 'Clearway briefing update', body: msgs.join('\n'), url: '#b-' + b.id, tag: 'cw-' + b.id, topic: topicFor(b.id), urgent: d.metar.some((x) => x.oldCat !== x.newCat) });
      notified += 1;
    }
    // Remember what was notified so the same change is not sent twice.
    const snapshot = { ...base };
    if (d.any) for (const k of Object.keys(cur.sections)) snapshot[k] = cur.sections[k];
    db.watch.put(b.id, { basedOn: last.id, snapshot, expiringSent: !!(state?.basedOn === last.id && state.expiringSent) || expiring, checkedAt: new Date(now).toISOString() });
  }
  return { briefings: due.length, notified };
}

export function startWatcher(intervalMin = Number(process.env.WATCH_INTERVAL_MIN || 15)) {
  if (!pushConfigured() || !(intervalMin > 0)) return null;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await checkOnce();
      if (r.notified) console.log(`[watch] checked ${r.briefings} briefings, sent ${r.notified} notifications`);
    } catch (err) {
      console.error('[watch]', err);
    } finally { running = false; }
  };
  setTimeout(tick, 30_000).unref();
  return setInterval(tick, intervalMin * 6e4).unref();
}
