// Compiles retrieved source data into a structured briefing, highlights and version comparisons.
{
  const B = (CW.brief = {});
  const U = CW.u, D = CW.decode;

  B.SECTIONS = [
    ['overview', 'overview'], ['weather', 'weather'], ['hazards', 'hazards'], ['winds', 'winds'],
    ['notams', 'notams'], ['airports', 'airports'], ['airspace', 'airspace'],
  ];
  // which raw data sections feed each briefing section (for per-section refresh)
  B.DATA_FOR = { weather: ['metar', 'taf'], hazards: ['hazards', 'pirep'], winds: ['winds'], notams: ['notams'], airports: ['airports'], airspace: ['airspace', 'notams'] };
  B.DATA_SECTIONS = ['airports', 'metar', 'taf', 'hazards', 'pirep', 'winds', 'notams', 'airspace'];
  const RAW_KEYS = { hazards: ['sigmet', 'gairmet'] };
  B.rawKeys = (dataSections) => dataSections.flatMap((s) => RAW_KEYS[s] || [s]);

  B.airportList = (req) => {
    const list = [];
    const add = (id, role) => { if (id && !list.some((x) => x.id === id)) list.push({ id, role }); };
    add(req.dep, req.type === 'local' ? 'Local' : 'Departure');
    if (req.type !== 'local') add(req.dest, 'Destination');
    (req.alts || []).forEach((a) => add(a, 'Alternate'));
    (req.enroute || []).forEach((a) => add(a, req.type === 'local' ? 'Nearby' : 'En route'));
    return list;
  };
  B.window = (req) => ({ start: req.start, end: req.start + (req.durationMin || 60) * 6e4 });
  B.title = (req) => {
    if (req.type === 'local') return `${req.dep} local`;
    return [req.dep, req.dest].filter(Boolean).join(' → ');
  };

  const latestBy = (items, key, time) => {
    const m = new Map();
    for (const it of items || []) {
      const k = it[key];
      const t = time(it) || 0;
      if (!m.has(k) || (time(m.get(k)) || 0) < t) m.set(k, it);
    }
    return m;
  };

  B.compile = (req, version, prev) => {
    const S = version.sections || {};
    const win = B.window(req);
    const list = B.airportList(req);
    const ids = list.map((a) => a.id);
    const infoMap = new Map((S.airports?.items || []).map((a) => [String(a.icao || a.id).toUpperCase(), a]));
    for (const a of S.airports?.items || []) infoMap.set(String(a.id).toUpperCase(), a);

    const metarAll = (S.metar?.items || []).map((m) => D.metar(m));
    const metarLatest = latestBy(metarAll, 'station', (m) => m.time);
    const tafLatest = latestBy((S.taf?.items || []).map((t) => D.taf(t)), 'station', (t) => t.issued);
    const lastIdx = list.length - 1;

    const airports = list.map((a, i) => {
      const info = infoMap.get(a.id) || null;
      const metar = metarLatest.get(a.id) || null;
      const history = metarAll.filter((m) => m.station === a.id && m !== metar).sort((x, y) => y.time - x.time);
      const taf = tafLatest.get(a.id) || null;
      // time of interest per airport: departure at start, destination/alternates at end, others across the window
      const isArr = a.role === 'Destination' || a.role === 'Alternate';
      const focus = a.role === 'Departure' ? { start: win.start - 3600e3, end: win.start + 3600e3 } : isArr ? { start: win.end - 3600e3, end: win.end + 3600e3 } : win;
      const tafWin = D.tafWindow(taf, focus.start, focus.end);
      const sun = info?.lat != null ? D.sun(win.start, info.lat, info.lon) : null;
      return { ...a, info, metar, history, taf, tafWin, focus, sun, order: i, last: i === lastIdx };
    });

    const points = airports.filter((a) => a.info?.lat != null).map((a) => ({ id: a.id, lat: a.info.lat, lon: a.info.lon }));
    const hz = { start: win.start, end: win.end, radiusNm: req.type === 'local' ? Math.max(50, req.area?.radiusNm || 25) : 50 };
    const sigmets = (S.sigmet?.items || []).map((h) => D.hazard(h, points, hz)).filter((h) => h.near.length && !h.expired && h.activeWindow);
    const gairmets = (S.gairmet?.items || []).map((h) => D.hazard(h, points, hz)).filter((h) => h.near.length && !h.expired && h.activeWindow);
    const pireps = (S.pirep?.items || []).filter((p) => p.lat == null || points.some((pt) => U.nm(pt, p) <= 100))
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

    const ctx = { ...win, rules: req.rules, source: S.notams?.source };
    const prevNotamIds = new Set((prev?.sections?.notams?.items || []).map((n) => n.id));
    const notams = (S.notams?.items || []).map((n) => {
      const x = D.notam(n, ctx);
      x.isNew = !!prev && !prevNotamIds.has(n.id);
      if (!ids.includes(x.location)) x.areaNotam = true;
      return x;
    }).sort((a, b) => ({ high: 0, med: 1, low: 2 }[a.sig] - { high: 0, med: 1, low: 2 }[b.sig]) || (b.start || 0) - (a.start || 0));

    const model = {
      req, win, airports, metarAll, sigmets, gairmets, pireps, notams,
      winds: S.winds, airspace: S.airspace, version, prev,
      sections: Object.fromEntries(Object.entries(S).filter(([, v]) => v).map(([k, v]) => [k, { status: v.status, source: v.source, fetchedAt: v.fetchedAt, note: v.note, sample: !!v.sample }])),
      sample: version.mode === 'preview',
    };
    model.changes = prev ? B.diff(prev, version) : null;
    model.highlights = B.highlights(model);
    model.summary = B.summary(model);
    return model;
  };

  B.highlights = (m) => {
    const H = [];
    const add = (sev, text, section, meta = '') => H.push({ sev, text, section, meta });
    const { req, win } = m;
    for (const [key, label] of [['metar', 'METAR'], ['taf', 'TAF'], ['notams', 'NOTAMs'], ['sigmet', 'SIGMETs'], ['airports', 'Airport reference data']]) {
      const s = m.sections[key];
      if (s && s.status !== 'ok') add(key === 'notams' ? 'high' : 'med', `${label} not available: ${s.note || 'source did not respond'}`, key === 'notams' ? 'notams' : key === 'airports' ? 'airports' : 'weather');
    }
    for (const a of m.airports) {
      const met = a.metar;
      if (!met && m.sections.metar?.status === 'ok') add('info', `No METAR for ${a.id} in the source data`, 'weather', a.role);
      if (met) {
        if (met.outdated) add('med', `${a.id} METAR is ${Math.round(met.ageMin / 60)} h ${met.ageMin % 60} min old: treat as outdated`, 'weather', a.role);
        if (met.cat === 'IFR' || met.cat === 'LIFR') add('high', `${a.id} currently ${D.CAT_TEXT[met.cat]}: ${met.ceiling != null ? 'ceiling ' + U.fmtAlt(met.ceiling) + ', ' : ''}visibility ${U.fmtVis(met.vis)}`, 'weather', `${a.role} · observed ${U.fmtT(met.time)}`);
        else if (met.cat === 'MVFR') add('med', `${a.id} currently marginal VFR${met.ceiling != null ? ', ceiling ' + U.fmtAlt(met.ceiling) : ''}`, 'weather', `${a.role} · observed ${U.fmtT(met.time)}`);
        if (/TS|FZ|\+|GR|FC|SQ|VA/.test(met.wx)) add('high', `${a.id} reports ${D.wxText(met.wx)}`, 'weather', a.role);
        if (met.wind.gust >= 25 || met.wind.spd >= 25) add('med', `${a.id} wind ${U.fmtWind(met.wind)}`, 'weather', a.role);
        if (met.temp != null && met.dewp != null && met.temp - met.dewp <= 2 && (met.cat === 'VFR' || met.cat === 'MVFR')) add('info', `${a.id} temperature/dew point spread ${Math.round(met.temp - met.dewp)}°C: fog or low cloud may form`, 'weather', 'Observation-based note');
      }
      const tw = a.tafWin;
      if (a.taf?.expired) add('med', `${a.id} TAF has expired (valid to ${U.fmtDT(a.taf.to)})`, 'weather', a.role);
      else if (a.taf && tw && !tw.partially) add('info', `${a.id} TAF does not cover your time at this airport`, 'weather', `TAF valid ${U.fmtT(a.taf.from)}–${U.fmtT(a.taf.to)}`);
      else if (!a.taf && m.sections.taf?.status === 'ok' && a.role !== 'En route' && a.role !== 'Nearby') add('info', `No TAF issued for ${a.id}`, 'weather', a.role);
      if (tw?.periods.length) {
        const worst = tw.worst;
        const when = `${U.fmtT(a.focus.start)}–${U.fmtT(a.focus.end)}`;
        const wp = tw.periods.find((p) => p.cat === worst);
        const how = wp?.temporary ? ` (${(D.TAF_TYPES[wp.type] || wp.type).toLowerCase()})` : '';
        if ((worst === 'IFR' || worst === 'LIFR')) add(req.rules === 'VFR' ? 'high' : 'med', `${a.id} forecast ${D.CAT_TEXT[worst]}${how} around your time, ${when}`, 'weather', `${a.role} · TAF`);
        else if (worst === 'MVFR' && req.rules === 'VFR') add('med', `${a.id} forecast marginal VFR${how} around your time, ${when}`, 'weather', `${a.role} · TAF`);
        const ts = tw.periods.find((p) => /TS|CB/.test(p.eff.wx + ' ' + (p.clouds || []).map((c) => c.type).join(' ')));
        if (ts) add('high', `${a.id} TAF includes ${/TS/.test(ts.eff.wx) ? 'thunderstorms' : 'cumulonimbus'} (${D.TAF_TYPES[ts.type] || ts.type} ${U.fmtT(ts.from)}–${U.fmtT(ts.to)})`, 'weather', `${a.role} · TAF`);
        const gust = tw.periods.map((p) => p.wind?.gust || 0).reduce((x, y) => Math.max(x, y), 0);
        if (gust >= 25) add('med', `${a.id} TAF gusts up to ${U.fmtSpeed(gust)} around your time`, 'weather', `${a.role} · TAF`);
        if (req.rules === 'IFR' && a.role === 'Destination') {
          const low = tw.periods.some((p) => (p.ceiling != null && p.ceiling < 2000) || (p.eff.vis && (p.eff.vis.sm ?? p.eff.vis.m / 1609.34) < 3));
          if (low) add('med', `${a.id} forecast ceiling below 2,000 ft or visibility below 3 SM within 1 h of arrival: review alternate requirements`, 'weather', 'Destination · TAF');
        }
      }
      if (a.sun && a.sun.set && a.sun.rise) {
        const sunNote = `sunset ${U.fmtT(a.sun.set)}, end of civil twilight ${U.fmtT(a.sun.dusk)}`;
        if (a.role === 'Local' && win.end > a.sun.set) add('info', `Flight window extends after sunset at ${a.id} (${sunNote})`, 'weather', 'Computed sun times');
        if (a.role === 'Departure' && win.start > a.sun.set) add('info', `Departure is after sunset at ${a.id} (${sunNote})`, 'weather', 'Computed sun times');
        if (a.role === 'Destination' && win.end > a.sun.set) add('info', `Arrival is after sunset at ${a.id} (${sunNote})`, 'weather', 'Computed sun times');
        if ((a.role === 'Departure' || a.role === 'Local') && win.start < a.sun.rise) add('info', `Start is before sunrise at ${a.id} (sunrise ${U.fmtT(a.sun.rise)})`, 'weather', 'Computed sun times');
      }
    }
    for (const h of m.sigmets) add(/TS|CONVECT|VA|TC/.test(h.hazard) || /SEV/.test(h.qualifier + h.raw) ? 'high' : 'med', `${h.type} ${h.name}${h.qualifier ? ' (' + h.qualifier.toLowerCase() + ')' : ''} near ${h.near.map((n) => n.id).join(', ')}`, 'hazards', `Valid ${U.fmtT(h.from)}–${U.fmtT(h.to)}${h.base != null || h.top != null ? ' · ' + levelText(h.base, h.top) : ''}`);
    for (const h of m.gairmets.slice(0, 4)) add('med', `G-AIRMET ${h.name}${h.severity ? ' (' + h.severity.toLowerCase() + ')' : ''} near ${h.near.map((n) => n.id).join(', ')}`, 'hazards', `Valid ${U.fmtT(h.validAt || h.from)}`);
    const pirepSev = m.pireps.filter((p) => /MOD|SEV|EXTRM/.test(p.turb + ' ' + p.ice));
    if (pirepSev.length) add('med', `${pirepSev.length} pilot report${pirepSev.length > 1 ? 's' : ''} of moderate or greater turbulence or icing nearby`, 'hazards', 'PIREP/AIREP');
    for (const n of m.notams.filter((x) => x.sig === 'high' && x.activeWindow).slice(0, 6)) add('high', `${n.location}: ${n.summary}`, 'notams', `NOTAM ${n.number} · ${validityText(n)}`);
    if (m.changes) {
      const c = m.changes;
      if (c.notamsNew.length) add('info', `${c.notamsNew.length} new NOTAM${c.notamsNew.length > 1 ? 's' : ''} since the previous update`, 'notams');
      if (c.metar.length) add('info', `New observation${c.metar.length > 1 ? 's' : ''} for ${c.metar.map((x) => x.station).join(', ')}`, 'weather');
      if (c.taf.length) add('info', `Changed TAF for ${c.taf.map((x) => x.station).join(', ')}`, 'weather');
    }
    const rank = { high: 0, med: 1, info: 2 };
    return H.sort((a, b) => rank[a.sev] - rank[b.sev]);
  };

  B.summary = (m) => {
    const parts = m.airports.filter((a) => a.role !== 'En route' && a.role !== 'Nearby').map((a) => {
      const now = a.metar ? D.CAT_TEXT[a.metar.cat] : 'no current observation';
      const fc = a.tafWin?.periods.length ? `, forecast ${a.tafWin.worst === 'NA' ? 'not decodable' : D.CAT_TEXT[a.tafWin.worst]} around your time` : '';
      return `${a.role.toLowerCase()} ${a.id} ${now}${fc}`;
    });
    const hi = m.highlights.filter((h) => h.sev === 'high').length, md = m.highlights.filter((h) => h.sev === 'med').length;
    const first = parts.length ? parts.join('; ') : 'No airports selected';
    return `${first[0].toUpperCase() + first.slice(1)}. ${hi ? `${hi} item${hi > 1 ? 's' : ''} flagged for attention` : 'No items flagged as significant'}${md ? `, ${md} to note` : ''}.`;
  };

  B.diff = (prev, cur) => {
    const ps = prev.sections || {}, cs = cur.sections || {};
    const latest = (sec, key, tkey) => latestBy(sec?.items || [], key, (x) => (typeof x[tkey] === 'number' ? x[tkey] : Date.parse(x[tkey])));
    const pm = latest(ps.metar, 'icaoId', 'obsTime'), cm = latest(cs.metar, 'icaoId', 'obsTime');
    const metar = [];
    for (const [st, m] of cm) { const o = pm.get(st); if (o && o.rawOb !== m.rawOb) metar.push({ station: st, old: o.rawOb, new: m.rawOb, oldCat: D.metar(o).cat, newCat: D.metar(m).cat }); }
    const pt = latest(ps.taf, 'icaoId', 'issueTime'), ct = latest(cs.taf, 'icaoId', 'issueTime');
    const taf = [];
    for (const [st, t] of ct) { const o = pt.get(st); if (o && o.rawTAF !== t.rawTAF) taf.push({ station: st, old: o.rawTAF, new: t.rawTAF }); }
    const ids = (s) => new Set((s?.items || []).map((x) => x.id));
    const pn = ids(ps.notams), cn = ids(cs.notams);
    const notamsNew = (cs.notams?.items || []).filter((n) => !pn.has(n.id));
    const notamsGone = (ps.notams?.items || []).filter((n) => !cn.has(n.id));
    const hz = (s) => [...(s.sigmet?.items || []), ...(s.gairmet?.items || [])];
    const ph = new Set(hz(ps).map((h) => h.id)), ch = new Set(hz(cs).map((h) => h.id));
    return {
      from: prev.retrievedAt, to: cur.retrievedAt, metar, taf, notamsNew, notamsGone,
      hazardsNew: hz(cs).filter((h) => !ph.has(h.id)).length, hazardsGone: hz(ps).filter((h) => !ch.has(h.id)).length,
      any: metar.length + taf.length + notamsNew.length + notamsGone.length > 0,
    };
  };

  const levelText = (b, t) => {
    const f = (v) => (v == null ? '' : v === 0 ? 'SFC' : v >= 18000 ? `FL${Math.round(v / 100)}` : `${Number(v).toLocaleString('en-US')} ft`);
    return b != null && t != null ? `${f(b)}–${f(t)}` : t != null ? `up to ${f(t)}` : `from ${f(b)}`;
  };
  B.levelText = levelText;
  const validityText = (n) => `${n.start ? U.fmtDT(n.start) : 'in effect'} – ${n.permanent ? 'permanent' : n.end ? U.fmtDT(n.end) + (n.estimated ? ' (estimated)' : '') : 'until further notice'}`;
  B.validityText = validityText;

  // Plain-text rendering, used for sharing and as the assistant's context.
  B.toText = (m, { forAssistant = false } = {}) => {
    const L = [];
    const r = m.req;
    L.push(`FLIGHT BRIEFING ${B.title(r)}`);
    L.push(`Flight: ${r.type === 'local' ? 'Local' : 'Cross-country'} ${r.rules}. Window ${U.fmtDT(m.win.start, { tz: 'utc' })} to ${U.fmtDT(m.win.end, { tz: 'utc' })} (${U.dur(r.durationMin)}).`);
    if (r.type === 'local' && r.area?.text) L.push(`Operating area: ${r.area.text} (about ${r.area.radiusNm} NM).`);
    L.push(`Airports: ${m.airports.map((a) => `${a.id} (${a.role}${a.info ? ', ' + a.info.name : ''})`).join('; ')}`);
    L.push(`Data retrieved: ${U.fmtDT(m.version.retrievedAt, { tz: 'utc' })}${m.sample ? ' — ILLUSTRATIVE SAMPLE DATA, NOT REAL OBSERVATIONS' : ''}${m.cached ? ' — CACHED COPY, MAY BE OUT OF DATE' : ''}`);
    L.push(`Pilot preferences: region ${U.settings().region}, units ${U.settings().units}.`);
    L.push('', 'SUMMARY (generated by app rules from the data): ' + m.summary);
    m.highlights.forEach((h) => L.push(`- [${h.sev}] ${h.text}${h.meta ? ' (' + h.meta + ')' : ''}`));
    for (const [k, s] of Object.entries(m.sections)) if (s.status !== 'ok') L.push(`NOTE: ${k} data ${s.status}: ${s.note || ''}`);
    L.push('', 'WEATHER');
    for (const a of m.airports) {
      L.push(`${a.id} (${a.role}):`);
      if (a.metar) L.push(`  METAR${a.metar.outdated ? ' [OUTDATED]' : ''} observed ${U.fmtT(a.metar.time, { tz: 'utc' })}: ${a.metar.raw}  [category ${a.metar.cat}]`);
      else L.push('  METAR: none available');
      if (forAssistant) a.history.slice(0, 2).forEach((h) => L.push(`  earlier: ${h.raw}`));
      if (a.taf) L.push(`  TAF${a.taf.expired ? ' [EXPIRED]' : ''}: ${a.taf.raw}`);
      else L.push('  TAF: none available');
      if (a.tafWin?.periods.length) L.push(`  Forecast around pilot's time at this airport (${U.fmtT(a.focus.start, { tz: 'utc' })}-${U.fmtT(a.focus.end, { tz: 'utc' })}): worst category ${a.tafWin.worst}`);
      if (a.sun?.rise) L.push(`  Sun (computed): civil dawn ${U.fmtT(a.sun.dawn, { tz: 'utc' })}, sunrise ${U.fmtT(a.sun.rise, { tz: 'utc' })}, sunset ${U.fmtT(a.sun.set, { tz: 'utc' })}, civil dusk ${U.fmtT(a.sun.dusk, { tz: 'utc' })}`);
    }
    L.push('', 'SIGMET / AIRMET near the selected airports');
    if (!m.sigmets.length && !m.gairmets.length) L.push(m.sections.sigmet?.status === 'ok' ? '  None found near the selected airports in the retrieved data.' : '  Not available.');
    m.sigmets.forEach((h) => L.push(`  ${h.type} ${h.name} valid ${U.fmtT(h.from, { tz: 'utc' })}-${U.fmtT(h.to, { tz: 'utc' })}: ${h.raw}`));
    m.gairmets.forEach((h) => L.push(`  G-AIRMET ${h.name} ${h.severity || ''} ${levelText(h.base, h.top)} valid at ${U.fmtT(h.validAt || h.from, { tz: 'utc' })}`));
    if (m.pireps.length) { L.push('PIREPs:'); m.pireps.slice(0, 10).forEach((p) => L.push(`  ${p.raw}`)); }
    if (m.winds?.status === 'ok' && forAssistant) {
      L.push('', 'WINDS/TEMPERATURES ALOFT (numerical model guidance, not an official forecast)');
      for (const w of m.winds.items || []) {
        L.push(`  ${w.id} at ${U.fmtT(w.times[0], { tz: 'utc' })}: ` + w.levels.map((l) => `${l.heightFt[0] ?? '?'}ft ${l.dir[0] ?? '?'}°/${Math.round(l.kt[0] ?? 0)}kt ${Math.round(l.temp[0] ?? 0)}C`).join('; '));
      }
    }
    L.push('', `NOTAMs (${m.notams.length})${m.sections.notams?.status !== 'ok' ? ' — NOT AVAILABLE' : ''}`);
    for (const n of m.notams) {
      L.push(`  [${n.catName}${n.sig === 'high' ? ', significant' : ''}${n.expired ? ', EXPIRED' : ''}${n.activeWindow ? '' : ', not active in flight window'}] ${n.location} ${n.number}: ${n.summary}. Valid ${validityText(n)}.`);
      if (forAssistant) L.push(`    Original: ${n.text.replace(/\s+/g, ' ')}`);
    }
    if (forAssistant) {
      L.push('', 'AIRPORT REFERENCE DATA');
      for (const a of m.airports) {
        if (!a.info) { L.push(`  ${a.id}: not available`); continue; }
        L.push(`  ${a.id} ${a.info.name}, ${a.info.city}, ${a.info.countryName}. Elevation ${a.info.elev ?? '?'} ft.`);
        (a.info.runways || []).forEach((rw) => L.push(`    RWY ${rw.id}: ${rw.length ?? '?'} x ${rw.width ?? '?'} ft, ${rw.surface || 'surface unknown'}${rw.closed ? ', CLOSED in reference data' : ''}`));
        (a.info.frequencies || []).forEach((f) => L.push(`    ${f.type} ${f.desc || ''} ${f.mhz} MHz`));
        L.push(`    Operating hours: ${a.info.hours || 'not available in data'}`);
      }
      if (m.airspace?.status === 'ok') { L.push('', 'NEARBY AIRSPACE (reference)'); (m.airspace.items || []).forEach((s) => L.push(`  ${s.name} — ${s.type}${s.cls ? ' class ' + s.cls : ''}, ${s.lower} to ${s.upper}${s.byNotam ? ', activated by NOTAM' : ''}`)); }
    }
    if (!forAssistant) L.push('', 'Situational awareness aid only. Verify with official sources before flight.');
    return L.join('\n');
  };
}
