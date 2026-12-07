// NOAA Aviation Weather Center Data API: https://aviationweather.gov/data/api/
// METAR, TAF, international SIGMETs, US SIGMETs/AIRMETs, G-AIRMETs, PIREPs.
import { getJson, ok, guard } from './http.js';

const BASE = 'https://aviationweather.gov/api/data';
const src = (name, path) => ({ name, provider: 'NOAA Aviation Weather Center', url: `https://aviationweather.gov/data/api/#/Data/${path}`, kind: 'official' });

export const metar = (ids) => guard(src('METAR', 'dataMetars'), async () => {
  const data = await getJson(`${BASE}/metar?ids=${ids.join(',')}&format=json&hours=3`, { ttlMs: 60_000 });
  return ok(src('METAR', 'dataMetars'), Array.isArray(data) ? data : []);
});

export const taf = (ids) => guard(src('TAF', 'dataTaf'), async () => {
  const data = await getJson(`${BASE}/taf?ids=${ids.join(',')}&format=json`, { ttlMs: 120_000 });
  return ok(src('TAF', 'dataTaf'), Array.isArray(data) ? data : []);
});

// Hazards are fetched worldwide and filtered by proximity in the client (polygon test).
export const sigmet = () => guard(src('SIGMET', 'dataIsigmet'), async () => {
  const [intl, us] = await Promise.all([
    getJson(`${BASE}/isigmet?format=json`, { ttlMs: 300_000 }).catch(() => []),
    getJson(`${BASE}/airsigmet?format=json`, { ttlMs: 300_000 }).catch(() => []),
  ]);
  const norm = (s, origin) => ({
    id: s.isigmetId || s.airSigmetId || `${s.icaoId || s.firId || ''}-${s.seriesId || ''}-${s.validTimeFrom}`,
    type: (s.airSigmetType || 'SIGMET').toUpperCase(),
    origin,
    fir: s.firId || s.icaoId || '',
    firName: s.firName || '',
    hazard: s.hazard || '',
    qualifier: s.qualifier || s.severity || '',
    from: toIso(s.validTimeFrom), to: toIso(s.validTimeTo),
    base: s.base ?? s.altitudeLow1 ?? null, top: s.top ?? s.altitudeHi1 ?? null,
    raw: s.rawSigmet || s.rawAirSigmet || '',
    coords: Array.isArray(s.coords) ? s.coords.map((c) => ({ lat: +c.lat, lon: +c.lon })) : [],
  });
  const items = [...(Array.isArray(intl) ? intl : []).map((s) => norm(s, 'International')), ...(Array.isArray(us) ? us : []).map((s) => norm(s, 'US'))];
  return ok(src('SIGMET', 'dataIsigmet'), items);
});

export const gairmet = () => guard(src('G-AIRMET (US)', 'dataGairmet'), async () => {
  const data = await getJson(`${BASE}/gairmet?format=json`, { ttlMs: 300_000 });
  const items = (Array.isArray(data) ? data : []).map((g) => ({
    id: `${g.tag || ''}-${g.hazard}-${g.validTime || g.forecastHour}`,
    type: 'G-AIRMET', product: g.product, hazard: g.hazard, severity: g.severity || '',
    from: toIso(g.issueTime), to: toIso(g.expireTime || g.validTime),
    validAt: toIso(g.validTime), base: g.base ?? null, top: g.top ?? null, due: g.dueTo || '',
    coords: Array.isArray(g.coords) ? g.coords.map((c) => ({ lat: +c.lat, lon: +c.lon })) : [],
    raw: [g.product, g.hazard, g.severity, g.dueTo].filter(Boolean).join(' '),
  }));
  return ok(src('G-AIRMET (US)', 'dataGairmet'), items);
});

export const pirep = (points) => guard(src('PIREP / AIREP', 'dataPirep'), async () => {
  const all = await Promise.all(points.map((p) =>
    getJson(`${BASE}/pirep?id=${p.id}&distance=${p.radius || 100}&age=3&format=json`, { ttlMs: 300_000 }).catch(() => [])));
  const seen = new Set();
  const items = [];
  for (const list of all) for (const r of Array.isArray(list) ? list : []) {
    const key = r.rawOb + r.obsTime;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      raw: r.rawOb, time: toIso(r.obsTime), lat: r.lat, lon: r.lon, fl: r.fltLvl ?? null, acType: r.acType || '',
      turb: [r.tbInt1, r.tbType1].filter(Boolean).join(' '), ice: [r.icgInt1, r.icgType1].filter(Boolean).join(' '),
      type: r.pirepType || 'PIREP',
    });
  }
  return ok(src('PIREP / AIREP', 'dataPirep'), items);
});

function toIso(t) {
  if (t == null || t === '') return null;
  if (typeof t === 'number') return new Date(t * 1000).toISOString();
  const d = new Date(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : t + 'Z');
  return isNaN(d) ? null : d.toISOString();
}
