// Deterministic decoding of official aviation data. Nothing here guesses: missing values stay missing.
{
  const D = (CW.decode = {});
  const U = CW.u;
  const toMs = (t) => (t == null || t === '' ? null : typeof t === 'number' ? (t < 1e12 ? t * 1000 : t) : Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : t + 'Z'));

  // ---------- weather phenomena ----------
  const WX = { RA: 'rain', SN: 'snow', DZ: 'drizzle', GR: 'hail', GS: 'small hail', PL: 'ice pellets', SG: 'snow grains', IC: 'ice crystals', UP: 'unknown precipitation', FG: 'fog', BR: 'mist', HZ: 'haze', FU: 'smoke', VA: 'volcanic ash', DU: 'widespread dust', SA: 'sand', PY: 'spray', SQ: 'squalls', FC: 'funnel cloud', SS: 'sandstorm', DS: 'duststorm', PO: 'dust whirls', TS: 'thunderstorm' };
  const DESC = { MI: 'shallow', BC: 'patches of', PR: 'partial', DR: 'low drifting', BL: 'blowing', SH: 'showers of', TS: 'thunderstorm with', FZ: 'freezing' };
  D.wxText = (code) => {
    if (!code) return '';
    return code.trim().split(/\s+/).map((tok) => {
      let s = tok, out = [];
      if (s === 'NSW') return 'no significant weather';
      if (s.startsWith('+')) { out.push('heavy'); s = s.slice(1); } else if (s.startsWith('-')) { out.push('light'); s = s.slice(1); }
      let vc = false;
      if (s.startsWith('VC')) { vc = true; s = s.slice(2); }
      const parts = s.match(/.{1,2}/g) || [];
      for (const p of parts) out.push(DESC[p] && parts.length > 1 && p !== parts[parts.length - 1] ? DESC[p] : WX[p] || DESC[p] || p);
      if (vc) out.push('in the vicinity');
      return out.join(' ').replace('thunderstorm with', parts.length === 1 ? 'thunderstorm' : 'thunderstorm with');
    }).join(', ');
  };
  const COVER = { SKC: 'Clear', CLR: 'Clear', NCD: 'No cloud detected', NSC: 'No significant cloud', FEW: 'Few', SCT: 'Scattered', BKN: 'Broken', OVC: 'Overcast', OVX: 'Sky obscured', VV: 'Vertical visibility', CAVOK: 'CAVOK' };
  D.coverText = (c) => COVER[c] || c;

  // ---------- visibility from raw text ----------
  function rawVis(raw) {
    if (!raw) return {};
    if (/\bCAVOK\b/.test(raw)) return { m: 10000, plus: true, cavok: true };
    const toks = raw.split(/\s+/);
    const wi = toks.findIndex((t) => /^(\d{3}|VRB)\d{2,3}(G\d{2,3})?(KT|MPS|KMH)$/.test(t) || t === '/////KT');
    const from = wi >= 0 ? wi + 1 : 2;
    for (let i = from; i < Math.min(toks.length, from + 3); i++) {
      const t = toks[i];
      if (/^\d{3}V\d{3}$/.test(t)) continue;
      if (/^\d{4}(NDV)?$/.test(t)) { const m = +t.slice(0, 4); return { m, plus: m === 9999 }; }
      let m = t.match(/^(P|M)?(\d+)?(?:\/(\d+))?SM$/);
      if (m) {
        let v = m[3] ? +m[2] / +m[3] : +m[2];
        if (i > from && /^\d+$/.test(toks[i - 1])) v += +toks[i - 1];
        return { sm: v, plus: m[1] === 'P' };
      }
      if (/^\d+$/.test(t) && /^\d\/\dSM$/.test(toks[i + 1] || '')) {
        const [a, b] = toks[i + 1].replace('SM', '').split('/');
        return { sm: +t + a / b, plus: false };
      }
    }
    return {};
  }
  const awcVis = (v) => {
    if (v == null || v === '') return {};
    if (typeof v === 'number') return { sm: v, plus: false };
    const s = String(v);
    return { sm: parseFloat(s), plus: s.includes('+') };
  };

  // ---------- clouds, ceiling, flight category ----------
  const normClouds = (list) => (list || []).filter((c) => c && c.cover).map((c) => ({ cover: c.cover, base: c.base ?? null, type: c.type || (/(CB|TCU)$/.exec(c.cover || '') || [])[1] || '' }));
  D.ceiling = (clouds) => {
    const c = (clouds || []).filter((x) => ['BKN', 'OVC', 'OVX', 'VV'].includes(x.cover) && x.base != null).sort((a, b) => a.base - b.base)[0];
    return c ? c.base : null;
  };
  D.category = (ceilFt, vis) => {
    const sm = vis?.sm ?? (vis?.m != null ? vis.m / 1609.34 : null);
    if (ceilFt == null && sm == null) return 'NA';
    const c = ceilFt ?? 99999, v = sm ?? 99;
    if (c < 500 || v < 1) return 'LIFR';
    if (c < 1000 || v < 3) return 'IFR';
    if (c <= 3000 || v <= 5) return 'MVFR';
    return 'VFR';
  };
  D.CAT_TEXT = { VFR: 'VFR', MVFR: 'Marginal VFR', IFR: 'IFR', LIFR: 'Low IFR', NA: 'Not available' };
  const CAT_RANK = { LIFR: 0, IFR: 1, MVFR: 2, VFR: 3, NA: 4 };
  D.worstCat = (cats) => cats.filter((c) => c && c !== 'NA').sort((a, b) => CAT_RANK[a] - CAT_RANK[b])[0] || 'NA';

  // ---------- METAR ----------
  D.metar = (m) => {
    if (!m) return null;
    const raw = m.rawOb || m.raw || '';
    const rv = rawVis(raw);
    const av = awcVis(m.visib);
    const vis = { m: rv.m ?? null, sm: rv.sm ?? (rv.m == null ? av.sm ?? null : null), plus: rv.plus || av.plus || false, cavok: !!rv.cavok };
    if (vis.m == null && vis.sm == null) { vis.m = null; vis.sm = null; }
    const clouds = rv.cavok ? [] : normClouds(m.clouds);
    const ceiling = D.ceiling(clouds);
    const time = toMs(m.obsTime ?? m.reportTime);
    const out = {
      station: m.icaoId, raw, time, type: m.metarType || (raw.startsWith('SPECI') ? 'SPECI' : 'METAR'),
      wind: { dir: m.wdir === 'VRB' || m.wdir === 'VRB' ? 'VRB' : m.wdir ?? null, spd: m.wspd ?? null, gust: m.wgst ?? null, variable: (raw.match(/\b(\d{3})V(\d{3})\b/) || []).slice(1).map(Number) },
      vis, clouds, ceiling, wx: m.wxString || '', temp: m.temp ?? null, dewp: m.dewp ?? null, altim: m.altim ?? null,
      auto: /\bAUTO\b/.test(raw), trend: (raw.match(/\b(NOSIG|(?:BECMG|TEMPO)\b.*?)(?=\sRMK|$)/) || [])[1] || '',
    };
    out.cat = m.fltCat && CAT_RANK[m.fltCat] != null ? m.fltCat : D.category(ceiling, vis);
    if (rv.cavok) out.cat = 'VFR';
    out.ageMin = time ? Math.round((Date.now() - time) / 6e4) : null;
    out.outdated = out.ageMin != null && out.ageMin > 90;
    return out;
  };

  D.explainMetar = (m) => {
    if (!m) return '';
    const s = [];
    s.push(`${m.type === 'SPECI' ? 'Special observation' : 'Observation'} at ${m.station}, ${U.fmtT(m.time)}${m.auto ? ' (automated)' : ''}.`);
    if (m.wind.spd != null) s.push(m.wind.spd === 0 ? 'Wind calm.' : `Wind ${m.wind.dir === 'VRB' ? 'variable in direction' : 'from ' + String(m.wind.dir).padStart(3, '0') + '° true'} at ${U.fmtSpeed(m.wind.spd)}${m.wind.gust ? `, gusting ${U.fmtSpeed(m.wind.gust)}` : ''}${m.wind.variable?.length ? `, varying between ${m.wind.variable[0]}° and ${m.wind.variable[1]}°` : ''}.`);
    if (m.vis.cavok) s.push('CAVOK: visibility 10 km or more, no cloud below 5,000 ft or minimum sector altitude, no cumulonimbus or towering cumulus, no significant weather.');
    else if (m.vis.m != null || m.vis.sm != null) s.push(`Visibility ${U.fmtVis(m.vis)}.`);
    if (m.wx) s.push(`Weather: ${D.wxText(m.wx)}.`);
    if (!m.vis.cavok) {
      if (m.clouds.length) s.push('Cloud: ' + m.clouds.map((c) => `${D.coverText(c.cover).toLowerCase()}${c.base != null ? ' at ' + U.fmtAlt(c.base) : ''}${c.type ? ' (' + (c.type === 'CB' ? 'cumulonimbus' : 'towering cumulus') + ')' : ''}`).join(', ') + '.');
      s.push(m.ceiling != null ? `Ceiling ${U.fmtAlt(m.ceiling)} above the aerodrome.` : 'No ceiling reported.');
    }
    if (m.temp != null) s.push(`Temperature ${U.fmtTemp(m.temp)}${m.dewp != null ? `, dew point ${U.fmtTemp(m.dewp)} (spread ${Math.round(m.temp - m.dewp)}°C)` : ''}.`);
    if (m.altim != null) s.push(`${U.regionTerms().pressure} ${U.fmtPress(m.altim)}.`);
    if (m.trend) s.push(`Trend: ${m.trend === 'NOSIG' ? 'no significant change expected in the next 2 hours' : m.trend}.`);
    return s.join(' ');
  };

  // ---------- TAF ----------
  function splitTafRaw(raw) {
    const body = (raw || '').replace(/\s+/g, ' ').trim();
    return body.split(/\s(?=(?:FM\d{6}|BECMG\s|TEMPO\s|PROB\d{2}\s))/).reduce((acc, part) => {
      if (/^TEMPO/.test(part) && /^PROB\d{2}$/.test(acc[acc.length - 1]?.trim())) acc[acc.length - 1] += ' ' + part;
      else acc.push(part);
      return acc;
    }, []).map((s) => s.trim());
  }
  D.taf = (t) => {
    if (!t) return null;
    const raw = t.rawTAF || t.raw || '';
    const parts = splitTafRaw(raw);
    const fc = t.fcsts || [];
    const periods = [];
    let prev = null;
    fc.forEach((f, i) => {
      let type = f.fcstChange || (i === 0 ? 'BASE' : 'FM');
      if (type === 'PROB' || f.probability) type = `PROB${f.probability || ''}${/TEMPO/.test(parts[i] || '') ? ' TEMPO' : ''}`;
      const rawPart = parts.length === fc.length ? parts[i] : '';
      const rv = rawVis(' 00000KT ' + (rawPart || '').replace(/^(FM\d{6}|BECMG \d{4}\/\d{4}|TEMPO \d{4}\/\d{4}|PROB\d{2}( TEMPO)? \d{4}\/\d{4}|\S+ \S+ \d{4}\/\d{4})\s?/, '') + ' ');
      const av = awcVis(f.visib);
      const hasVis = rv.m != null || rv.sm != null || av.sm != null;
      const vis = hasVis ? { m: rv.m ?? null, sm: rv.sm ?? (rv.m == null ? av.sm : null), plus: rv.plus || av.plus, cavok: !!rv.cavok } : null;
      const clouds = rv.cavok ? [] : f.clouds?.length ? normClouds(f.clouds) : f.vertVis ? [{ cover: 'VV', base: f.vertVis }] : null;
      const p = {
        type, from: toMs(f.timeFrom), to: toMs(f.timeTo), becTo: toMs(f.timeBec),
        wind: f.wspd != null ? { dir: f.wdir, spd: f.wspd, gust: f.wgst ?? null } : null,
        vis, clouds, wx: f.wxString || '', raw: rawPart, cavok: !!rv.cavok,
      };
      // effective conditions: temporary groups and BECMG inherit unstated elements from the prevailing period
      const base = /TEMPO|PROB|BECMG/.test(type) && prev ? prev : null;
      const effVis = p.vis || base?.eff.vis || null;
      const effClouds = p.clouds ?? base?.eff.clouds ?? [];
      p.eff = { vis: effVis, clouds: effClouds, wind: p.wind || base?.eff.wind || null, wx: p.wx || (type === 'BECMG' ? base?.eff.wx : '') || '' };
      p.ceiling = D.ceiling(p.eff.clouds);
      p.cat = p.cavok ? 'VFR' : D.category(p.ceiling, p.eff.vis);
      p.temporary = /TEMPO|PROB/.test(type);
      if (!p.temporary) prev = p;
      periods.push(p);
    });
    const from = toMs(t.validTimeFrom), to = toMs(t.validTimeTo);
    return {
      station: t.icaoId, raw, issued: toMs(t.issueTime), from, to, periods,
      amended: /\bTAF AMD\b|\bAMD\b/.test(raw.slice(0, 20)), corrected: /\bCOR\b/.test(raw.slice(0, 20)),
      expired: to != null && to < Date.now(),
    };
  };
  D.tafWindow = (taf, start, end) => {
    if (!taf) return null;
    const inWin = taf.periods.filter((p) => p.from != null && p.from < end && (p.to ?? taf.to) > start);
    const covered = taf.from != null && taf.to != null && taf.from <= start && taf.to >= end;
    const partially = taf.from != null && taf.to != null && taf.from < end && taf.to > start;
    return { periods: inWin, worst: D.worstCat(inWin.map((p) => p.cat)), covered, partially };
  };
  D.periodText = (p) => {
    const bits = [];
    if (p.wind) bits.push(`wind ${U.fmtWind(p.wind)}`);
    if (p.cavok) bits.push('CAVOK');
    else {
      if (p.vis) bits.push(`visibility ${U.fmtVis(p.vis)}`);
      if (p.wx) bits.push(D.wxText(p.wx));
      if (p.clouds) bits.push(p.clouds.length ? p.clouds.map((c) => `${c.cover}${c.base != null ? ' ' + U.fmtAlt(c.base) : ''}${c.type ? ' ' + c.type : ''}`).join(', ') : 'no significant cloud');
    }
    return bits.join(' · ') || 'No change to elements stated';
  };
  D.TAF_TYPES = { BASE: 'Initial', FM: 'From', BECMG: 'Becoming', TEMPO: 'Temporarily', PROB30: '30% probability', PROB40: '40% probability', 'PROB30 TEMPO': '30% probability, temporarily', 'PROB40 TEMPO': '40% probability, temporarily' };

  // ---------- NOTAM ----------
  D.NOTAM_CATS = [
    ['runway', 'Runways'], ['taxiway', 'Taxiways and aprons'], ['aerodrome', 'Aerodrome operations'], ['navaid', 'Navigation aids'],
    ['comms', 'Communications and ATS'], ['airspace', 'Airspace restrictions'], ['tra', 'Temporary restricted areas and activities'],
    ['obstacle', 'Obstacles'], ['lighting', 'Lighting'], ['procedure', 'Procedures'], ['other', 'Other notices'],
  ];
  D.NOTAM_CAT_NAME = Object.fromEntries(D.NOTAM_CATS);
  const QSUB = (s) => {
    if (!s) return null;
    const a = s[0], two = s.slice(0, 2);
    if (two === 'OB') return 'obstacle';
    if (two === 'OL') return 'obstacle';
    if (['MR', 'MD', 'MT', 'MS', 'MU', 'MW', 'MB'].includes(two)) return 'runway';
    if (['MX', 'MY', 'MK', 'MN', 'MP'].includes(two)) return 'taxiway';
    if (a === 'M' || a === 'F') return 'aerodrome';
    if (a === 'L') return 'lighting';
    if (a === 'I' || a === 'N' || a === 'G') return 'navaid';
    if (a === 'C' || a === 'S') return 'comms';
    if (a === 'P') return 'procedure';
    if (['RT', 'RA', 'RM', 'RO'].includes(two) || a === 'W') return 'tra';
    if (a === 'R' || a === 'A') return 'airspace';
    return null;
  };
  const KEYWORDS = [
    ['tra', /\b(TFR|TEMPORARY FLIGHT RESTRICTIONS?|TRA|TSA|PJE|PARACHUT|UAS|DRONE|AIR DISPLAY|AEROBATIC|EXER|MIL ACT|GLIDER ACT|AIRSHOW)\b/],
    ['airspace', /\b(AIRSPACE|CTR|TMA|CTA|ATZ|RMZ|TMZ|RESTRICTED AREA|DANGER AREA|PROHIBITED|R-\d+|D-\d+|EG[RD]\d+)\b/],
    ['obstacle', /\b(OBST|CRANE|TOWER|MAST|WIND TURBINE|OBSTACLE)\b/],
    ['lighting', /\b(LGT|LIGHTING|PAPI|VASI|ALS|HIRL|MIRL|REIL|RCLL|TDZ LGT|ABN|BCN|BEACON)\b/],
    ['navaid', /\b(ILS|LOC|GP|GS|VOR|DME|NDB|TACAN|GNSS|GPS|RAIM|WAAS|EGNOS)\b/],
    ['runway', /\bRWY\b/],
    ['taxiway', /\b(TWY|TAXIWAY|APRON|STAND)\b/],
    ['comms', /\b(FREQ|ATIS|TWR|APP|GND|DEL|CTAF|UNICOM|AFIS|RDO|RADAR|CPDLC|ATC)\b/],
    ['procedure', /\b(SID|STAR|IAP|INSTRUMENT APPROACH|RNAV|RNP|APCH|PROC|DEP PROC|MISSED)\b/],
    ['aerodrome', /\b(AD|AERODROME|AIRPORT|PPR|FUEL|AVGAS|JET A|CUSTOMS|FIRE|RFFS|HR SER|OPR HR)\b/],
  ];
  const ABBR = { ABV: 'above', ACFT: 'aircraft', ACT: 'active', AD: 'aerodrome', ADJ: 'adjacent', AGL: 'above ground level', ALS: 'approach lighting system', ALT: 'altitude', AMSL: 'above mean sea level', APCH: 'approach', APP: 'approach control', APRX: 'approximately', ARR: 'arrival', ASPH: 'asphalt', AVBL: 'available', BTN: 'between', CL: 'centre line', CLSD: 'closed', COORD: 'coordinates', CTN: 'caution', DEP: 'departure', DLY: 'daily', DME: 'distance measuring equipment', DSTN: 'designated', E: 'east', EST: 'estimated', EXC: 'except', FLW: 'as follows', FM: 'from', FREQ: 'frequency', FT: 'ft', GND: 'ground', GP: 'glide path', HEL: 'helicopter', HGT: 'height', HR: 'hours', ILS: 'instrument landing system', INFO: 'information', INOP: 'inoperative', INSTL: 'installed', LDG: 'landing', LGT: 'lighting', LGTD: 'lighted', LOC: 'localizer', MAINT: 'maintenance', MIL: 'military', MNM: 'minimum', MOV: 'movement', N: 'north', NDB: 'non-directional beacon', NM: 'NM', OBST: 'obstacle', OPR: 'operating', OPS: 'operations', PAX: 'passengers', PERM: 'permanent', PJE: 'parachute jumping exercise', PPR: 'prior permission required', PSN: 'position', RCLL: 'runway centre line lights', REF: 'reference', RTE: 'route', RWY: 'runway', S: 'south', SER: 'service', SFC: 'surface', SR: 'sunrise', SS: 'sunset', SVC: 'service', TEMPO: 'temporarily', TFC: 'traffic', THR: 'threshold', TKOF: 'take-off', TWR: 'tower', TWY: 'taxiway', U: 'unserviceable', UFN: 'until further notice', UNL: 'unlimited', VOR: 'VHF omnidirectional range', W: 'west', WEF: 'with effect from', WI: 'within', WID: 'width', WIP: 'work in progress', WKN: 'weekends', WRNG: 'warning', WX: 'weather', 'U/S': 'unserviceable', 'NOT AVBL': 'not available', HJ: 'sunrise to sunset', HN: 'sunset to sunrise', H24: '24 hours', TIL: 'until', OUT: 'out', SKED: 'scheduled', ATC: 'air traffic control', ATIS: 'ATIS', CTR: 'control zone', DCT: 'direct', VIS: 'visibility', WEST: 'west', RMK: 'remark', INCL: 'including', ACCORDING: 'according', AVGAS: 'AVGAS', BA: 'braking action', CAT: 'category', DTHR: 'displaced threshold', FIC: 'flight information centre', TORA: 'take-off run available', TODA: 'take-off distance available', ASDA: 'accelerate-stop distance available', LDA: 'landing distance available', CRANE: 'crane', MAX: 'maximum', MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };
  D.expandNotam = (text) => {
    const t = String(text || '').replace(/U\/S/g, '§US§').replace(/NOT AVBL/g, '§NA§');
    return t.replace(/\b[A-Z][A-Z0-9]{0,7}\b/g, (w) => (ABBR[w] && !/^\d/.test(w) && w.length > 1 ? ABBR[w] : w))
      .replace(/§US§/g, 'unserviceable').replace(/§NA§/g, 'not available');
  };
  function parseIcaoFields(raw) {
    const f = {};
    const re = /\b([QABCDEFG])\)\s*([\s\S]*?)(?=\s+[ABCDEFG]\)\s|$)/g;
    let m;
    while ((m = re.exec(raw))) if (!f[m[1]]) f[m[1]] = m[2].trim();
    return f;
  }
  const yymmdd = (s) => { const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(s || ''); return m ? Date.UTC(2000 + +m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; };
  function summarize(text, cat) {
    const t = text.toUpperCase();
    let m;
    if (/\bAD\b.*\bCLSD\b|\bAERODROME CLSD|\bAIRPORT CLSD/.test(t)) return 'Aerodrome closed' + ((m = /CLSD (.{0,40})/.exec(t)) && /EXC|PPR/.test(m[1]) ? ' (exceptions apply)' : '');
    if ((m = /RWY\s*([0-9]{2}[LRC]?(?:\/[0-9]{2}[LRC]?)?)\s*(?:CLSD|CLOSED)/.exec(t))) return `Runway ${m[1]} closed`;
    if ((m = /RWY\s*([0-9]{2}[LRC]?(?:\/[0-9]{2}[LRC]?)?).{0,40}?(TORA|TODA|ASDA|LDA|DECLARED DIST)/.exec(t))) return `Runway ${m[1]} declared distances changed`;
    if ((m = /RWY\s*([0-9]{2}[LRC]?(?:\/[0-9]{2}[LRC]?)?).{0,30}?THR DISPLACED|DTHR/.exec(t))) return `Runway ${m[1] || ''} threshold displaced`.replace('  ', ' ');
    if ((m = /TWY\s*([A-Z0-9]+)\b[^.]{0,50}?\bCLSD/.exec(t))) return `Taxiway ${m[1]} closed${/BTN|BETWEEN|PARTLY/.test(m[0]) ? ' (part)' : ''}`;
    if ((m = /\b(ILS|LOC|GP|GS|VOR\/DME|VOR|DME|NDB|TACAN|GNSS|GPS|RNAV|RNP)\b[^.]{0,40}?(U\/S|UNSERVICEABLE|OUT OF SERVICE|NOT AVBL|OTS|UNUSABLE|UNREL)/.exec(t))) return `${m[1]} unserviceable or unreliable`;
    if ((m = /\b(PAPI|VASI|ALS|APCH LGT|HIRL|MIRL|REIL|RCLL|TDZ LGT|EDGE LGT|LGT|ABN|BEACON)\b[^.]{0,40}?(U\/S|OUT OF SERVICE|NOT AVBL|OTS|INOP)/.exec(t))) return `${{ LGT: 'Lighting', ABN: 'Aerodrome beacon', BEACON: 'Beacon' }[m[1]] || m[1]} unserviceable`;
    if ((m = /\b(OBST|CRANE|MAST|TOWER|WIND TURBINE)\b.{0,80}?(\d{2,5})\s?FT\s?(AMSL|AGL)/.exec(t))) return `${m[1] === 'OBST' ? 'Obstacle' : m[1][0] + m[1].slice(1).toLowerCase()} ${m[2]} ft ${m[3]}`;
    if (/\b(OBST|CRANE)\b/.test(t)) return 'New or changed obstacle';
    if ((m = /\b(ATIS|TWR|APP|GND|AFIS|FIS|RDO|CTAF)\b.{0,30}?(U\/S|NOT AVBL|OUT OF SERVICE|OTS)/.exec(t))) return `${m[1]} frequency/service unavailable`;
    if ((m = /\b(TFR|TEMPORARY FLIGHT RESTRICTION)/.exec(t))) return 'Temporary flight restriction';
    if ((m = /\b(PJE|PARACHUT\w*)/.exec(t))) return 'Parachute jumping activity';
    if ((m = /\b(UAS|DRONE)/.exec(t))) return 'Unmanned aircraft activity';
    if ((m = /\b(AIR DISPLAY|AEROBATIC\w*|AIRSHOW)/.exec(t))) return 'Air display / aerobatics';
    if ((m = /\b(EG[RD]\d+[A-Z]?|[RD]-?\d{2,4}[A-Z]?|TRA\s?\S+|TSA\s?\S+)\b.{0,20}?\b(ACT|ACTIVE|ACTIVATED)\b/.exec(t))) return `${m[1]} active`;
    if (/\bPPR\b/.test(t)) return 'Prior permission required';
    if (/\b(AVGAS|JET A|FUEL)\b.{0,30}(NOT AVBL|U\/S|LIMITED)/.test(t)) return 'Fuel availability limited';
    if (/\b(HR SER|OPR HR|HOURS OF OPS|OPS HR)\b/.test(t)) return 'Operating hours changed';
    if (/\bWIP\b|WORK IN PROGRESS/.test(t)) return 'Work in progress';
    if (/\bBIRD/.test(t)) return 'Bird activity';
    const first = D.expandNotam(text).split(/[.\n]/)[0].trim();
    return (first.length > 70 ? first.slice(0, 68).replace(/\s\S*$/, '') + '…' : first) || D.NOTAM_CAT_NAME[cat];
  }
  D.notam = (n, ctx = {}) => {
    const raw = n.raw || n.text || '';
    const f = parseIcaoFields(raw);
    const qline = f.Q || '';
    const qcode = (n.qcode || (qline.split('/')[1] || '')).replace(/^Q/, '').toUpperCase();
    const text = (n.text && !/^\s*[A-Z]\)/.test(n.text) ? n.text : f.E) || n.text || raw;
    let cat = QSUB(qcode.slice(0, 2));
    if (!cat || cat === 'aerodrome') {
      const up = text.toUpperCase();
      for (const [c, re] of KEYWORDS) if (re.test(up)) { if (!cat || c !== 'aerodrome') cat = c; break; }
    }
    cat = cat || 'other';
    const start = toMs(n.start) ?? yymmdd(f.B);
    const endRaw = n.end ?? (f.C && !/PERM/.test(f.C) ? f.C : null);
    const end = typeof endRaw === 'string' && /^\d{10}/.test(endRaw) ? yymmdd(endRaw) : toMs(endRaw);
    const permanent = !!n.permanent || /PERM/.test(f.C || '');
    const estimated = !!n.estimated || /EST/.test(f.C || '');
    const summary = summarize(text, cat);
    const now = Date.now();
    const ws = ctx.start ?? now, we = ctx.end ?? now + 3 * 3600e3;
    const activeWindow = (start == null || start <= we) && (end == null || end >= ws);
    const expired = end != null && end < now;
    let sig = 'low';
    const up = (summary + ' ' + text).toUpperCase();
    if (/AERODROME CLOSED|RUNWAY .* CLOSED|TEMPORARY FLIGHT RESTRICTION|\bACTIVE\b|PARACHUTE|UNMANNED|AIR DISPLAY/.test(up)) sig = 'high';
    else if (cat === 'runway' || cat === 'obstacle' || cat === 'tra' || cat === 'airspace' || cat === 'lighting') sig = 'med';
    else if (cat === 'navaid' || cat === 'procedure') sig = ctx.rules === 'IFR' ? (/ILS|LOC|GP|GNSS|GPS|RNAV|RNP/.test(up) ? 'high' : 'med') : 'low';
    else if (cat === 'taxiway' || cat === 'comms' || cat === 'aerodrome') sig = 'med';
    if (!activeWindow && sig === 'high') sig = 'med';
    return {
      id: n.id, number: n.number || (raw.match(/^([A-Z]\d{4}\/\d{2})/) || [])[1] || n.id, location: n.location || f.A || '',
      qcode, cat, catName: D.NOTAM_CAT_NAME[cat], summary, text, expanded: D.expandNotam(text), raw,
      start, end, permanent, estimated, schedule: n.schedule || f.D || '', lower: n.lower || f.F || '', upper: n.upper || f.G || '',
      issued: toMs(n.issued), activeWindow, expired, sig, source: ctx.source || null,
    };
  };

  // ---------- hazards (SIGMET / AIRMET) ----------
  function inPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.lat > p.lat !== b.lat > p.lat && p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) inside = !inside;
    }
    return inside;
  }
  D.distToPoly = (p, poly) => {
    if (!poly || poly.length < 3) return Infinity;
    if (inPoly(p, poly)) return 0;
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      for (let k = 0; k <= 8; k++) best = Math.min(best, U.nm(p, { lat: a.lat + ((b.lat - a.lat) * k) / 8, lon: a.lon + ((b.lon - a.lon) * k) / 8 }));
    }
    return best;
  };
  const HAZ = { TURB: 'Turbulence', ICE: 'Icing', TS: 'Thunderstorms', CONVECTIVE: 'Convection', IFR: 'IFR conditions', 'MT_OBSC': 'Mountain obscuration', MTW: 'Mountain waves', VA: 'Volcanic ash', TC: 'Tropical cyclone', DS: 'Dust storm', SS: 'Sandstorm', RDOACT: 'Radioactive cloud', 'LLWS': 'Low-level wind shear', 'SFC_WND': 'Strong surface wind', FZLVL: 'Freezing level', 'M_FZLVL': 'Multiple freezing levels', 'TURB-HI': 'High-level turbulence', 'TURB-LO': 'Low-level turbulence', CB: 'Cumulonimbus' };
  D.hazardName = (h) => HAZ[String(h || '').toUpperCase()] || String(h || 'Hazard');
  D.hazard = (h, points, ctx) => {
    const near = points.map((p) => ({ id: p.id, d: D.distToPoly(p, h.coords) })).filter((x) => x.d <= (ctx.radiusNm || 50));
    const from = toMs(h.from), to = toMs(h.to ?? h.validAt);
    return {
      ...h, from, to, near, name: D.hazardName(h.hazard),
      expired: to != null && to < Date.now(),
      activeWindow: (from == null || from <= ctx.end) && (to == null || to >= Math.min(ctx.start, Date.now())),
    };
  };

  // ---------- sun ----------
  D.sun = (dayMs, lat, lon) => {
    const r = Math.PI / 180;
    const day = new Date(dayMs);
    const midnight = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
    const N = Math.floor((midnight - Date.UTC(day.getUTCFullYear(), 0, 0)) / 864e5);
    const lngHour = lon / 15;
    const calc = (rising, zenith) => {
      const t = N + ((rising ? 6 : 18) - lngHour) / 24;
      const M = 0.9856 * t - 3.289;
      let L = (M + 1.916 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 282.634 + 720) % 360;
      let RA = (Math.atan(0.91764 * Math.tan(L * r)) / r + 720) % 360;
      RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15;
      const sinDec = 0.39782 * Math.sin(L * r), cosDec = Math.cos(Math.asin(sinDec));
      const cosH = (Math.cos(zenith * r) - sinDec * Math.sin(lat * r)) / (cosDec * Math.cos(lat * r));
      if (cosH > 1) return { never: 'rise' };
      if (cosH < -1) return { never: 'set' };
      const H = (rising ? 360 - Math.acos(cosH) / r : Math.acos(cosH) / r) / 15;
      const T = H + RA - 0.06571 * t - 6.622;
      const UT = (((T - lngHour) % 24) + 24) % 24;
      let ms = midnight + UT * 3600e3;
      const noon = midnight + (12 - lngHour) * 3600e3;
      if (ms < noon - 12 * 3600e3) ms += 864e5;
      if (ms > noon + 12 * 3600e3) ms -= 864e5;
      return { ms };
    };
    const rise = calc(true, 90.833), set = calc(false, 90.833), dawn = calc(true, 96), dusk = calc(false, 96);
    return { rise: rise.ms ?? null, set: set.ms ?? null, dawn: dawn.ms ?? null, dusk: dusk.ms ?? null, polar: rise.never || set.never || null };
  };
}
