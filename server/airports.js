// Airport search and reference data from the OurAirports dataset (public domain).
// Run `npm run airports` to download it into data/ourairports.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve('data/ourairports');
const SOURCE = { name: 'OurAirports', url: 'https://ourairports.com/data/' };
let airports = [];
let byId = new Map();
let runways = new Map();
let freqs = new Map();
let fetchedAt = null;

export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const num = (v) => (v === '' || v == null ? null : Number(v));
const TYPE_RANK = { large_airport: 0, medium_airport: 1, small_airport: 2, seaplane_base: 3, heliport: 4 };

function load() {
  const f = (n) => path.join(DIR, n);
  if (!fs.existsSync(f('airports.csv'))) {
    console.warn('[airports] dataset missing: run `npm run airports` to enable airport search and reference data.');
    return;
  }
  const countries = new Map(parseCsv(fs.readFileSync(f('countries.csv'), 'utf8')).map((c) => [c.code, c.name]));
  airports = parseCsv(fs.readFileSync(f('airports.csv'), 'utf8'))
    .filter((a) => a.type !== 'closed' && a.type !== 'balloonport')
    .map((a) => {
      const icao = a.icao_code || (/^[A-Z]{4}$/.test(a.ident) ? a.ident : '') || a.gps_code || '';
      return {
        id: a.ident, icao, iata: a.iata_code || '', local: a.local_code || '', name: a.name,
        city: a.municipality || '', region: a.iso_region || '', country: a.iso_country,
        countryName: countries.get(a.iso_country) || a.iso_country,
        lat: num(a.latitude_deg), lon: num(a.longitude_deg), elev: num(a.elevation_ft), type: a.type,
        scheduled: a.scheduled_service === 'yes', keywords: a.keywords || '',
      };
    });
  byId = new Map();
  for (const a of airports) {
    byId.set(a.id.toUpperCase(), a);
    if (a.icao) byId.set(a.icao.toUpperCase(), a);
  }
  runways = new Map();
  if (fs.existsSync(f('runways.csv'))) {
    for (const r of parseCsv(fs.readFileSync(f('runways.csv'), 'utf8'))) {
      const list = runways.get(r.airport_ident) || [];
      list.push({
        id: [r.le_ident, r.he_ident].filter(Boolean).join('/'),
        length: num(r.length_ft), width: num(r.width_ft), surface: r.surface || null,
        lighted: r.lighted === '1', closed: r.closed === '1',
        ends: [
          { ident: r.le_ident, heading: num(r.le_heading_degT), elev: num(r.le_elevation_ft), displaced: num(r.le_displaced_threshold_ft) },
          { ident: r.he_ident, heading: num(r.he_heading_degT), elev: num(r.he_elevation_ft), displaced: num(r.he_displaced_threshold_ft) },
        ].filter((e) => e.ident),
      });
      runways.set(r.airport_ident, list);
    }
  }
  freqs = new Map();
  if (fs.existsSync(f('airport-frequencies.csv'))) {
    for (const r of parseCsv(fs.readFileSync(f('airport-frequencies.csv'), 'utf8'))) {
      const list = freqs.get(r.airport_ident) || [];
      list.push({ type: r.type, desc: r.description, mhz: r.frequency_mhz });
      freqs.set(r.airport_ident, list);
    }
  }
  try { fetchedAt = fs.readFileSync(f('fetched-at.txt'), 'utf8').trim(); } catch { fetchedAt = null; }
  console.log(`[airports] loaded ${airports.length} airports`);
}
load();

export const airportsReady = () => airports.length > 0;

export function searchAirports(q, limit = 25) {
  const s = String(q || '').trim().toUpperCase();
  if (!s) return [];
  const scored = [];
  for (const a of airports) {
    let score = null;
    if (a.icao === s || a.id === s) score = 0;
    else if (a.iata === s) score = 1;
    else if (a.local === s) score = 2;
    else if (a.icao.startsWith(s) || a.id.startsWith(s)) score = 3;
    else {
      const hay = `${a.name} ${a.city} ${a.countryName} ${a.country} ${a.keywords}`.toUpperCase();
      if (hay.includes(s)) score = hay.split(/[\s,()/-]+/).some((w) => w.startsWith(s)) ? 4 : 5;
    }
    if (score !== null) scored.push([score, TYPE_RANK[a.type] ?? 5, a]);
  }
  scored.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2].name.localeCompare(y[2].name));
  return scored.slice(0, limit).map((x) => x[2]);
}

export function getAirport(id) {
  const a = byId.get(String(id || '').toUpperCase());
  if (!a) return null;
  return {
    ...a,
    runways: runways.get(a.id) || [],
    frequencies: freqs.get(a.id) || [],
    hours: null, // not in the OurAirports dataset: shown as "not available" in the app
    source: { ...SOURCE, fetchedAt },
  };
}
