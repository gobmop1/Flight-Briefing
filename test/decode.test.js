// Decoder tests: run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {}, document: { documentElement: { dataset: {} } }, localStorage: undefined, crypto: globalThis.crypto, console, Intl, Date, Math, JSON };
ctx.window = ctx; ctx.CW = undefined;
vm.createContext(ctx);
for (const f of ['util.js', 'decode.js', 'briefing.js']) vm.runInContext(fs.readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8'), ctx);
const { decode: D, u: U, brief: B } = ctx.CW;

test('METAR with metric visibility and ceiling', () => {
  const m = D.metar({ icaoId: 'EGLL', obsTime: Date.now() / 1000 - 600, rawOb: 'EGLL 071450Z 24012G25KT 210V270 4000 -RA BKN008 OVC015 09/08 Q1009 TEMPO 2000 RADZ', wdir: 240, wspd: 12, wgst: 25, visib: 2.49, temp: 9, dewp: 8, altim: 1009, wxString: '-RA', clouds: [{ cover: 'BKN', base: 800 }, { cover: 'OVC', base: 1500 }] });
  assert.equal(m.vis.m, 4000);
  assert.equal(m.ceiling, 800);
  assert.equal(m.cat, 'IFR');
  assert.deepEqual([...m.wind.variable], [210, 270]);
  assert.match(m.trend, /^TEMPO/);
  assert.equal(m.outdated, false);
});

test('CAVOK is VFR with no ceiling', () => {
  const m = D.metar({ icaoId: 'LFPG', obsTime: Date.now() / 1000, rawOb: 'LFPG 071500Z 20005KT CAVOK 12/04 Q1020 NOSIG', wdir: 200, wspd: 5, visib: '6+', clouds: [] });
  assert.equal(m.vis.cavok, true);
  assert.equal(m.cat, 'VFR');
  assert.equal(m.ceiling, null);
});

test('US METAR fractional statute miles', () => {
  const m = D.metar({ icaoId: 'KMRY', obsTime: Date.now() / 1000 - 7200, rawOb: 'KMRY 071353Z 00000KT 1 1/2SM BR OVC003 11/11 A3002', wdir: 0, wspd: 0, visib: 1.5, clouds: [{ cover: 'OVC', base: 300 }] });
  assert.equal(m.vis.sm, 1.5);
  assert.equal(m.cat, 'LIFR');
  assert.equal(m.outdated, true);
});

test('flight category thresholds', () => {
  assert.equal(D.category(3000, { sm: 10 }), 'MVFR');
  assert.equal(D.category(3100, { sm: 5.5 }), 'VFR');
  assert.equal(D.category(999, { sm: 10 }), 'IFR');
  assert.equal(D.category(null, { m: 800 }), 'LIFR');
  assert.equal(D.category(null, null), 'NA');
});

test('weather phenomena text', () => {
  assert.equal(D.wxText('-SHRA'), 'light showers of rain');
  assert.equal(D.wxText('+TSRA'), 'heavy thunderstorm with rain');
  assert.equal(D.wxText('VCFG'), 'fog in the vicinity');
  assert.equal(D.wxText('FZFG'), 'freezing fog');
});

test('TAF periods inherit and window selection', () => {
  const f = Date.UTC(2026, 11, 7, 12) / 1000;
  const t = D.taf({ icaoId: 'EGKB', issueTime: '2026-12-07T11:20:00Z', validTimeFrom: f, validTimeTo: f + 86400,
    rawTAF: 'TAF EGKB 071120Z 0712/0812 24012KT 9999 SCT035 TEMPO 0714/0720 7000 SHRA BKN020 PROB30 TEMPO 0716/0719 4000 +SHRA BKN012',
    fcsts: [
      { timeFrom: f, timeTo: f + 86400, fcstChange: null, wdir: 240, wspd: 12, visib: '6+', clouds: [{ cover: 'SCT', base: 3500 }] },
      { timeFrom: f + 7200, timeTo: f + 8 * 3600, fcstChange: 'TEMPO', visib: 4.35, wxString: 'SHRA', clouds: [{ cover: 'BKN', base: 2000 }] },
      { timeFrom: f + 4 * 3600, timeTo: f + 7 * 3600, fcstChange: 'PROB', probability: 30, visib: 2.49, wxString: '+SHRA', clouds: [{ cover: 'BKN', base: 1200 }] },
    ] });
  assert.equal(t.periods.length, 3);
  assert.equal(t.periods[0].cat, 'VFR');
  assert.equal(t.periods[1].cat, 'MVFR');
  assert.equal(t.periods[2].type, 'PROB30 TEMPO');
  assert.equal(t.periods[2].eff.vis.m, 4000);
  assert.equal(t.periods[2].cat, 'IFR');
  const w = D.tafWindow(t, f * 1000 + 5 * 3600e3, f * 1000 + 6 * 3600e3);
  assert.equal(w.worst, 'IFR');
  const w2 = D.tafWindow(t, f * 1000 + 10 * 3600e3, f * 1000 + 11 * 3600e3);
  assert.equal(w2.worst, 'VFR');
});

test('NOTAM classification and summaries', () => {
  const n = (text, qcode = '') => D.notam({ id: text, text, qcode, start: new Date(Date.now() - 3600e3).toISOString(), end: new Date(Date.now() + 3600e3).toISOString() }, { rules: 'IFR' });
  assert.equal(n('RWY 09L/27R CLSD').cat, 'runway');
  assert.equal(n('RWY 09L/27R CLSD').summary, 'Runway 09L/27R closed');
  assert.equal(n('RWY 09L/27R CLSD').sig, 'high');
  assert.equal(n('TWY B BTN TWY A AND HOLD B2 CLSD DUE WIP.').summary, 'Taxiway B closed (part)');
  const ils = n('NAV ILS RWY 10R GP U/S');
  assert.equal(ils.cat, 'navaid');
  assert.equal(ils.sig, 'high');
  assert.equal(n('RWY 21 PAPI U/S.', 'LPAS').cat, 'lighting');
  assert.equal(n('CRANE ERECTED PSN 511952N 0000214E. HGT 245FT AGL.', 'OBCE').summary, 'Crane 245 ft AGL');
  assert.equal(n('TEMPORARY FLIGHT RESTRICTIONS WI 3NM RADIUS SFC-2000FT').cat, 'tra');
  assert.match(D.expandNotam('RWY 21 PAPI U/S'), /runway 21 PAPI unserviceable/);
});

test('ICAO-format NOTAM fields are parsed', () => {
  const x = D.notam({ id: 'A1/26', raw: 'A0001/26 NOTAMN\nQ) EGTT/QMRLC/IV/NBO/A/000/999/\nA) EGKB B) 2612071000 C) 2612071800 EST\nE) RWY 03/21 CLSD.' });
  assert.equal(x.qcode, 'MRLC');
  assert.equal(x.location, 'EGKB');
  assert.equal(x.start, Date.UTC(2026, 11, 7, 10));
  assert.equal(x.end, Date.UTC(2026, 11, 7, 18));
  assert.equal(x.estimated, true);
  assert.equal(x.summary, 'Runway 03/21 closed');
});

test('sunrise and sunset are plausible (London, 7 Dec)', () => {
  const s = D.sun(Date.UTC(2026, 11, 7, 12), 51.47, -0.46);
  const h = (ms) => new Date(ms).getUTCHours() + new Date(ms).getUTCMinutes() / 60;
  assert.ok(Math.abs(h(s.rise) - 7.92) < 0.15, 'sunrise ~07:55Z');
  assert.ok(Math.abs(h(s.set) - 15.9) < 0.15, 'sunset ~15:54Z');
  assert.ok(s.dusk > s.set && s.dawn < s.rise);
});

test('SIGMET proximity', () => {
  const poly = [{ lat: 51, lon: 0 }, { lat: 51, lon: 2 }, { lat: 50, lon: 2 }, { lat: 50, lon: 0 }];
  assert.equal(D.distToPoly({ lat: 50.5, lon: 1 }, poly), 0);
  const d = D.distToPoly({ lat: 51.5, lon: 1 }, poly);
  assert.ok(d > 29 && d < 31, `~30 NM, got ${d}`);
});

test('version diff finds new METAR and NOTAMs', () => {
  const v1 = { retrievedAt: '2026-12-07T14:00:00Z', sections: { metar: { items: [{ icaoId: 'EGKB', obsTime: 1, rawOb: 'EGKB 071350Z 24010KT 9999 FEW030 10/05 Q1012', clouds: [] }] }, notams: { items: [{ id: 'a' }] } } };
  const v2 = { retrievedAt: '2026-12-07T14:30:00Z', sections: { metar: { items: [{ icaoId: 'EGKB', obsTime: 2, rawOb: 'EGKB 071420Z 24012KT 3000 BR OVC004 10/09 Q1012', visib: 1.86, clouds: [{ cover: 'OVC', base: 400 }] }] }, notams: { items: [{ id: 'a' }, { id: 'b' }] } } };
  const d = B.diff(v1, v2);
  assert.equal(d.metar.length, 1);
  assert.equal(d.metar[0].newCat, 'LIFR');
  assert.equal(d.notamsNew.length, 1);
});
