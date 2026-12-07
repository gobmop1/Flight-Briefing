// PREVIEW ONLY. Illustrative sample data so the app can be explored without its server.
// None of this is real weather, NOTAM or airspace information. Every section built from it is labelled as sample.
{
  const H = 3600e3;
  const A = (icao, iata, name, city, country, countryName, lat, lon, elev, type = 'medium_airport') => ({ id: icao, icao, iata, name, city, country, countryName, lat, lon, elev, type, region: '' });
  const AIRPORTS = [
    A('EGKB', 'BQH', 'London Biggin Hill Airport', 'London', 'GB', 'United Kingdom', 51.3308, 0.0325, 598),
    A('LFAT', 'LTQ', 'Le Touquet-Côte d\'Opale Airport', 'Le Touquet', 'FR', 'France', 50.5174, 1.6206, 36),
    A('EGMD', 'LYX', 'Lydd London Ashford Airport', 'Lydd', 'GB', 'United Kingdom', 50.9561, 0.9392, 13),
    A('EGKH', '', 'Lashenden (Headcorn) Aerodrome', 'Maidstone', 'GB', 'United Kingdom', 51.1569, 0.6417, 72, 'small_airport'),
    A('EGKK', 'LGW', 'London Gatwick Airport', 'London', 'GB', 'United Kingdom', 51.1481, -0.1903, 202, 'large_airport'),
    A('EGLL', 'LHR', 'London Heathrow Airport', 'London', 'GB', 'United Kingdom', 51.4706, -0.4619, 83, 'large_airport'),
    A('EGLF', 'FAB', 'Farnborough Airport', 'Farnborough', 'GB', 'United Kingdom', 51.2758, -0.7763, 238),
    A('EGTK', 'OXF', 'Oxford Airport', 'Kidlington', 'GB', 'United Kingdom', 51.8369, -1.32, 270),
    A('EGSC', 'CBG', 'Cambridge City Airport', 'Cambridge', 'GB', 'United Kingdom', 52.205, 0.175, 47),
    A('EGHI', 'SOU', 'Southampton Airport', 'Southampton', 'GB', 'United Kingdom', 50.9503, -1.3568, 44),
    A('LFQQ', 'LIL', 'Lille Airport', 'Lille', 'FR', 'France', 50.5619, 3.0894, 157),
    A('LFRG', 'DOL', 'Deauville-Normandie Airport', 'Deauville', 'FR', 'France', 49.365, 0.1543, 479),
    A('LFPG', 'CDG', 'Paris Charles de Gaulle Airport', 'Paris', 'FR', 'France', 49.0097, 2.5478, 392, 'large_airport'),
    A('EBOS', 'OST', 'Ostend-Bruges International Airport', 'Ostend', 'BE', 'Belgium', 51.1989, 2.8622, 13),
    A('EHRD', 'RTM', 'Rotterdam The Hague Airport', 'Rotterdam', 'NL', 'Netherlands', 51.9569, 4.4372, -15),
    A('EHAM', 'AMS', 'Amsterdam Airport Schiphol', 'Amsterdam', 'NL', 'Netherlands', 52.3086, 4.7639, -11, 'large_airport'),
    A('EDDF', 'FRA', 'Frankfurt am Main Airport', 'Frankfurt', 'DE', 'Germany', 50.0333, 8.5706, 364, 'large_airport'),
    A('EDDM', 'MUC', 'Munich Airport', 'Munich', 'DE', 'Germany', 48.3538, 11.7861, 1487, 'large_airport'),
    A('EDFE', '', 'Frankfurt-Egelsbach Airport', 'Egelsbach', 'DE', 'Germany', 49.9608, 8.6436, 384, 'small_airport'),
    A('LSZH', 'ZRH', 'Zurich Airport', 'Zurich', 'CH', 'Switzerland', 47.4647, 8.5492, 1416, 'large_airport'),
    A('LOWW', 'VIE', 'Vienna International Airport', 'Vienna', 'AT', 'Austria', 48.1103, 16.5697, 600, 'large_airport'),
    A('EPWA', 'WAW', 'Warsaw Chopin Airport', 'Warsaw', 'PL', 'Poland', 52.1657, 20.9671, 362, 'large_airport'),
    A('EPMO', 'WMI', 'Warsaw Modlin Airport', 'Nowy Dwór Mazowiecki', 'PL', 'Poland', 52.4511, 20.6518, 341),
    A('EPKK', 'KRK', 'Kraków John Paul II International Airport', 'Kraków', 'PL', 'Poland', 50.0777, 19.7848, 791),
    A('EPGD', 'GDN', 'Gdańsk Lech Wałęsa Airport', 'Gdańsk', 'PL', 'Poland', 54.3776, 18.4662, 489),
    A('EPBC', '', 'Warsaw Babice Airport', 'Warsaw', 'PL', 'Poland', 52.2685, 20.9107, 352, 'small_airport'),
    A('LEMD', 'MAD', 'Adolfo Suárez Madrid-Barajas Airport', 'Madrid', 'ES', 'Spain', 40.4719, -3.5626, 1998, 'large_airport'),
    A('LIRF', 'FCO', 'Rome Fiumicino Airport', 'Rome', 'IT', 'Italy', 41.8003, 12.2389, 13, 'large_airport'),
    A('KSQL', 'SQL', 'San Carlos Airport', 'San Carlos', 'US', 'United States', 37.5119, -122.2495, 5, 'small_airport'),
    A('KPAO', 'PAO', 'Palo Alto Airport', 'Palo Alto', 'US', 'United States', 37.4611, -122.1150, 4, 'small_airport'),
    A('KHAF', 'HAF', 'Half Moon Bay Airport', 'Half Moon Bay', 'US', 'United States', 37.5134, -122.5011, 66, 'small_airport'),
    A('KMRY', 'MRY', 'Monterey Regional Airport', 'Monterey', 'US', 'United States', 36.5870, -121.8430, 257),
    A('KSNS', 'SNS', 'Salinas Municipal Airport', 'Salinas', 'US', 'United States', 36.6628, -121.6064, 85, 'small_airport'),
    A('KWVI', 'WVI', 'Watsonville Municipal Airport', 'Watsonville', 'US', 'United States', 36.9357, -121.7896, 163, 'small_airport'),
    A('KSFO', 'SFO', 'San Francisco International Airport', 'San Francisco', 'US', 'United States', 37.6190, -122.3749, 13, 'large_airport'),
    A('KOAK', 'OAK', 'Oakland San Francisco Bay Airport', 'Oakland', 'US', 'United States', 37.7213, -122.2208, 9, 'large_airport'),
    A('KSJC', 'SJC', 'San José Mineta International Airport', 'San Jose', 'US', 'United States', 37.3626, -121.9291, 62, 'large_airport'),
    A('KLAX', 'LAX', 'Los Angeles International Airport', 'Los Angeles', 'US', 'United States', 33.9425, -118.4081, 125, 'large_airport'),
    A('KJFK', 'JFK', 'John F. Kennedy International Airport', 'New York', 'US', 'United States', 40.6398, -73.7789, 13, 'large_airport'),
    A('KBOS', 'BOS', 'Boston Logan International Airport', 'Boston', 'US', 'United States', 42.3643, -71.0052, 20, 'large_airport'),
    A('KORD', 'ORD', 'Chicago O\'Hare International Airport', 'Chicago', 'US', 'United States', 41.9786, -87.9048, 672, 'large_airport'),
    A('CYYZ', 'YYZ', 'Toronto Pearson International Airport', 'Toronto', 'CA', 'Canada', 43.6772, -79.6306, 569, 'large_airport'),
  ];
  const RWY = (id, lengthFt, widthFt, surface, lighted, h1, h2) => ({ id, length: lengthFt, width: widthFt, surface, lighted, closed: false, ends: id.split('/').map((e, i) => ({ ident: e, heading: i ? h2 : h1 })) });
  const F = (type, desc, mhz) => ({ type, desc, mhz });
  const DETAIL = {
    EGKB: { runways: [RWY('03/21', 5912, 148, 'ASP', true, 26, 206), RWY('11/29', 2598, 59, 'ASP', false, 105, 285)], frequencies: [F('ATIS', 'Biggin ATIS', '121.880'), F('APP', 'Biggin Approach', '129.405'), F('TWR', 'Biggin Tower', '134.805'), F('GND', 'Biggin Ground', '121.875')], hours: 'Mon–Fri 0630–2000, Sat–Sun 0800–2000 (local); see NOTAM' },
    LFAT: { runways: [RWY('13/31', 6070, 148, 'ASP', true, 133, 313)], frequencies: [F('TWR', 'Le Touquet Tower', '118.455'), F('ATIS', 'Le Touquet ATIS', '127.925')], hours: null },
    EGMD: { runways: [RWY('03/21', 4938, 98, 'ASP', true, 34, 214), RWY('13/31', 4101, 98, 'ASP', false, 133, 313)], frequencies: [F('APP', 'Lydd Approach', '129.230'), F('TWR', 'Lydd Tower', '120.705')], hours: null },
    KSQL: { runways: [RWY('12/30', 2621, 75, 'ASP', true, 145, 325)], frequencies: [F('ATIS', 'San Carlos ATIS', '125.900'), F('TWR', 'San Carlos Tower', '119.000'), F('GND', 'San Carlos Ground', '121.600')], hours: 'Tower 0700–2000 local' },
    KMRY: { runways: [RWY('10R/28L', 7175, 150, 'ASP', true, 114, 294), RWY('10L/28R', 3513, 60, 'ASP', true, 114, 294)], frequencies: [F('ATIS', 'Monterey ATIS', '119.250'), F('TWR', 'Monterey Tower', '118.400'), F('GND', 'Monterey Ground', '121.700'), F('APP', 'Monterey Approach', '133.000')], hours: 'Tower 0600–2300 local' },
    KSNS: { runways: [RWY('08/26', 6004, 150, 'ASP', true, 97, 277), RWY('13/31', 4825, 150, 'ASP', true, 147, 327)], frequencies: [F('ATIS', 'Salinas ATIS', '124.850'), F('TWR', 'Salinas Tower', '119.400'), F('GND', 'Salinas Ground', '121.700')], hours: 'Tower 0700–2100 local' },
  };
  const SRC = (name, provider) => ({ name, provider: provider + ' (illustrative sample)', url: '', kind: 'sample' });
  const byId = new Map(AIRPORTS.map((a) => [a.icao, a]));

  // ---------- builders that keep raw text and decoded fields consistent ----------
  const z2 = (n) => String(n).padStart(2, '0');
  const ddhhmm = (ms) => { const d = new Date(ms); return `${z2(d.getUTCDate())}${z2(d.getUTCHours())}${z2(d.getUTCMinutes())}`; };
  const ddhh = (ms) => { const d = new Date(ms); return `${z2(d.getUTCDate())}${z2(d.getUTCHours())}`; };
  const windTxt = (w) => `${w[0] === 'VRB' ? 'VRB' : String(w[0]).padStart(3, '0')}${z2(w[1])}${w[2] ? 'G' + z2(w[2]) : ''}KT`;
  const visTxt = (v) => (v.m != null ? String(v.m).padStart(4, '0') : `${v.p ? 'P' : ''}${v.sm}SM`);
  const visAwc = (v) => (v.m != null ? (v.m >= 9999 ? '6+' : +(v.m / 1609.34).toFixed(2)) : v.p ? '6+' : v.sm);
  const cloudTxt = (c) => (c.length ? c.map(([cov, base, t]) => `${cov}${String(Math.round(base / 100)).padStart(3, '0')}${t || ''}`).join(' ') : '');
  const tmp = (t) => (t < 0 ? 'M' + z2(-t) : z2(t));

  function metar(st, time, o) {
    const us = st[0] === 'K';
    const raw = [`${st} ${ddhhmm(time)}Z`, o.auto ? 'AUTO' : '', windTxt(o.w), visTxt(o.v), o.wx || '', cloudTxt(o.c) || (us ? 'CLR' : 'NSC'), `${tmp(o.t)}/${tmp(o.d)}`, us ? `A${Math.round(o.q * 2.953)}` : `Q${o.q}`, o.trend || ''].filter(Boolean).join(' ');
    return { icaoId: st, obsTime: Math.floor(time / 1000), reportTime: new Date(time).toISOString(), metarType: 'METAR', rawOb: raw, wdir: o.w[0], wspd: o.w[1], wgst: o.w[2] || null, visib: visAwc(o.v), wxString: o.wx || null, temp: o.t, dewp: o.d, altim: o.q, clouds: o.c.map(([cover, base]) => ({ cover, base })) };
  }
  function taf(st, issue, from, hours, groups) {
    const to = from + hours * H;
    const head = `TAF ${st} ${ddhhmm(issue)}Z ${ddhh(from)}/${ddhh(to)}`;
    const parts = [];
    const fcsts = groups.map((g, i) => {
      const gf = from + g.f * H, gt = g.t != null ? from + g.t * H : (groups.slice(i + 1).find((x) => x.type === 'FM')?.f ?? hours) * H + from;
      const pre = g.type === 'BASE' ? '' : g.type === 'FM' ? `FM${ddhhmm(gf)}` : `${g.type} ${ddhh(gf)}/${ddhh(gt)}`;
      parts.push([pre, g.w ? windTxt(g.w) : '', g.v ? visTxt(g.v) : '', g.wx || '', g.c ? cloudTxt(g.c) || 'NSC' : ''].filter(Boolean).join(' '));
      const prob = /PROB(\d{2})/.exec(g.type);
      return { timeFrom: Math.floor(gf / 1000), timeTo: Math.floor((g.type === 'BASE' || g.type === 'FM' ? gt : gt) / 1000), fcstChange: g.type === 'BASE' ? null : prob ? 'PROB' : g.type, probability: prob ? +prob[1] : null, wdir: g.w?.[0] ?? null, wspd: g.w?.[1] ?? null, wgst: g.w?.[2] ?? null, visib: g.v ? visAwc(g.v) : null, wxString: g.wx || null, clouds: (g.c || []).map(([cover, base, type]) => ({ cover, base, type: type || null })) };
    });
    const raw = `${head} ${parts.join(' ')}`.replace(/\s+/g, ' ').trim();
    return { icaoId: st, issueTime: new Date(issue).toISOString(), validTimeFrom: Math.floor(from / 1000), validTimeTo: Math.floor(to / 1000), rawTAF: raw, fcsts };
  }

  function weather(now) {
    const eu = (t) => t - (t % (30 * 6e4)) + 20 * 6e4 - (t % (30 * 6e4) < 20 * 6e4 ? 30 * 6e4 : 0); // last :20/:50
    const us = (t) => { const h = t - (t % H); return h + 53 * 6e4 > t ? h - H + 53 * 6e4 : h + 53 * 6e4; };
    const e0 = eu(now), u0 = us(now);
    const M = [
      metar('EGKB', e0, { w: [240, 12], v: { m: 9999 }, c: [['FEW', 2800], ['SCT', 4200]], t: 11, d: 6, q: 1012 }),
      metar('EGKB', e0 - 30 * 6e4, { w: [240, 11], v: { m: 9999 }, c: [['SCT', 3000]], t: 11, d: 6, q: 1012 }),
      metar('EGKB', e0 - 60 * 6e4, { w: [230, 10], v: { m: 9999 }, c: [['SCT', 3200]], t: 10, d: 6, q: 1013 }),
      metar('LFAT', e0, { w: [250, 15, 26], v: { m: 9999 }, wx: '-SHRA', c: [['BKN', 2200], ['BKN', 4000]], t: 10, d: 8, q: 1011, trend: 'TEMPO SHRA BKN014' }),
      metar('LFAT', e0 - 30 * 6e4, { w: [250, 14, 24], v: { m: 9999 }, c: [['SCT', 2500], ['BKN', 4000]], t: 10, d: 7, q: 1011, trend: 'NOSIG' }),
      metar('EGMD', e0, { w: [230, 14], v: { m: 9999 }, c: [['SCT', 2500], ['BKN', 4000]], t: 11, d: 7, q: 1012 }),
      metar('EGMD', e0 - 30 * 6e4, { w: [230, 13], v: { m: 9999 }, c: [['SCT', 2700]], t: 11, d: 7, q: 1012 }),
      metar('KSQL', u0, { w: [290, 7], v: { sm: 6 }, wx: 'BR', c: [['OVC', 900]], t: 12, d: 10, q: 1016 }),
      metar('KSQL', u0 - H, { w: [280, 5], v: { sm: 5 }, wx: 'BR', c: [['OVC', 800]], t: 12, d: 10, q: 1016 }),
      metar('KMRY', u0, { w: [0, 0], v: { sm: 2 }, wx: 'BR', c: [['OVC', 400]], t: 11, d: 11, q: 1016 }),
      metar('KMRY', u0 - H, { w: [0, 0], v: { sm: 1.5 }, wx: 'BR', c: [['OVC', 300]], t: 11, d: 11, q: 1016 }),
      metar('KSNS', u0, { w: [320, 6], v: { sm: 5 }, wx: 'BR', c: [['OVC', 1200]], t: 12, d: 10, q: 1016 }),
      metar('KSNS', u0 - H, { w: [310, 5], v: { sm: 4 }, wx: 'BR', c: [['OVC', 1000]], t: 12, d: 10, q: 1016 }),
    ];
    const iss = now - (now % (6 * H)) - 40 * 6e4;
    const vf = now - (now % (6 * H));
    const T = [
      taf('EGKB', iss, vf, 24, [
        { type: 'BASE', f: 0, w: [240, 12], v: { m: 9999 }, c: [['SCT', 3500]] },
        { type: 'TEMPO', f: 2, t: 8, w: [250, 18, 28], v: { m: 7000 }, wx: 'SHRA', c: [['BKN', 2000]] },
        { type: 'PROB30 TEMPO', f: 4, t: 7, v: { m: 4000 }, wx: '+SHRA', c: [['BKN', 1200]] },
        { type: 'BECMG', f: 10, t: 12, w: [270, 8], c: [['FEW', 3000]] },
      ]),
      taf('LFAT', iss, vf, 24, [
        { type: 'BASE', f: 0, w: [250, 16, 27], v: { m: 9999 }, c: [['BKN', 2500]] },
        { type: 'TEMPO', f: 1, t: 9, v: { m: 5000 }, wx: 'SHRA', c: [['BKN', 1400]] },
        { type: 'BECMG', f: 9, t: 11, w: [270, 12], c: [['SCT', 3000]] },
      ]),
      taf('EGMD', iss, vf, 24, [
        { type: 'BASE', f: 0, w: [240, 14], v: { m: 9999 }, c: [['SCT', 3000]] },
        { type: 'BECMG', f: 3, t: 5, w: [250, 18, 28] },
        { type: 'PROB30 TEMPO', f: 4, t: 9, v: { m: 6000 }, wx: 'SHRA', c: [['BKN', 1800]] },
      ]),
      taf('KMRY', iss, vf, 24, [
        { type: 'BASE', f: 0, w: [0, 0], v: { sm: 2 }, wx: 'BR', c: [['OVC', 400]] },
        { type: 'FM', f: 4, w: [300, 8], v: { sm: 5 }, wx: 'BR', c: [['OVC', 1000]] },
        { type: 'FM', f: 7, w: [310, 10], v: { sm: 6, p: true }, c: [['BKN', 1800]] },
        { type: 'FM', f: 14, w: [0, 0], v: { sm: 3 }, wx: 'BR', c: [['OVC', 600]] },
      ]),
      taf('KSNS', iss, vf, 24, [
        { type: 'BASE', f: 0, w: [310, 6], v: { sm: 5 }, wx: 'BR', c: [['OVC', 1200]] },
        { type: 'FM', f: 5, w: [310, 10], v: { sm: 6, p: true }, c: [['SCT', 2000]] },
        { type: 'FM', f: 15, w: [0, 0], v: { sm: 4 }, wx: 'BR', c: [['OVC', 900]] },
      ]),
    ];
    return { M, T };
  }

  function notams(now) {
    const icao = (n) => `${n.n} NOTAMN\nQ) ${n.fir}/Q${n.q}/IV/M/A/000/999/\nA) ${n.loc} B) ${ddhh(n.s)}${z2(new Date(n.s).getUTCMinutes())} C) ${n.e ? ddhh(n.e) + z2(new Date(n.e).getUTCMinutes()) : 'PERM'}${n.d ? '\nD) ' + n.d : ''}\nE) ${n.text}${n.F ? `\nF) ${n.F} G) ${n.G}` : ''}`;
    const mk = (o) => ({ id: o.n, number: o.n, location: o.loc, issued: new Date(o.s - 26 * H).toISOString(), start: new Date(o.s).toISOString(), end: o.e ? new Date(o.e).toISOString() : null, permanent: !o.e, qcode: o.q || '', text: o.text, raw: o.us ? `!${o.loc.slice(1)} ${o.n} ${o.loc.slice(1)} ${o.text}` : icao(o), lower: o.F || '', upper: o.G || '', schedule: o.d || '' });
    const d0 = now - (now % (24 * H));
    return [
      mk({ n: 'A2417/26', fir: 'EGTT', loc: 'EGKB', q: 'MXLC', s: d0 - 3 * 24 * H, e: d0 + 4 * 24 * H, text: 'TWY B BTN TWY A AND HOLD B2 CLSD DUE WIP.' }),
      mk({ n: 'A2431/26', fir: 'EGTT', loc: 'EGKB', q: 'LPAS', s: d0 - 24 * H, e: d0 + 2 * 24 * H, text: 'RWY 21 PAPI U/S.' }),
      mk({ n: 'A2399/26', fir: 'EGTT', loc: 'EGKB', q: 'OBCE', s: d0 - 6 * 24 * H, e: d0 + 20 * 24 * H, text: 'TEMPO CRANE ERECTED PSN 511952N 0000214E, 0.8NM SE OF ARP. HGT 245FT AGL / 840FT AMSL. LGTD.' }),
      mk({ n: 'A2440/26', fir: 'EGTT', loc: 'EGKB', q: 'FAHX', s: d0 - 10 * 24 * H, e: null, text: 'PPR FOR NON-BASED ACFT. AD HR SER MON-FRI 0630-2000, SAT-SUN 0800-2000 LOCAL.' }),
      mk({ n: 'H5120/26', fir: 'EGTT', loc: 'EGTT', q: 'WPLW', s: now - 2 * H, e: now + 7 * H, F: 'SFC', G: 'FL150', text: 'PJE WI 2NM RADIUS 510919N 0003829E (HEADCORN). AVOIDING ACTION ADVISED.' }),
      mk({ n: 'H5098/26', fir: 'EGTT', loc: 'EGMD', q: 'RDCA', s: now - H, e: now + 6 * H, F: 'SFC', G: '3200FT AMSL', text: 'DANGER AREA EGD044 LYDD RANGES ACTIVE SFC-3200FT AMSL. CTC LYDD APP FOR DACS.' }),
      mk({ n: 'A2402/26', fir: 'EGTT', loc: 'EGMD', q: 'MXLC', s: d0 - 2 * 24 * H, e: d0 + 3 * 24 * H, text: 'TWY C CLSD.' }),
      mk({ n: 'F1873/26', fir: 'LFFF', loc: 'LFAT', q: 'MRLC', s: d0 + 24 * H + 7 * H, e: d0 + 24 * H + 11 * H, text: 'RWY 13/31 CLSD DUE TO MAINT.' }),
      mk({ n: 'F1880/26', fir: 'LFFF', loc: 'LFAT', q: 'NVAS', s: d0 - 24 * H, e: d0 + 5 * 24 * H, text: 'VOR LT U/S.' }),
      mk({ n: 'F1866/26', fir: 'LFFF', loc: 'LFAT', q: 'STAS', s: d0 - 2 * 24 * H, e: d0 + 2 * 24 * H, text: 'ATIS NOT AVBL. OBTAIN INFO FROM TWR.' }),
      mk({ n: 'F1890/26', fir: 'LFFF', loc: 'LFAT', q: 'FALT', s: d0 - 30 * 24 * H, e: d0 + 60 * 24 * H, text: 'CUSTOMS AND IMMIGRATION SER AVBL ON PPR 24HR BEFORE ARR.' }),
      mk({ us: true, n: '12/031', loc: 'KSQL', s: d0 - 24 * H, e: d0 + 6 * 24 * H, text: 'TWY C CLSD' }),
      mk({ us: true, n: '12/044', loc: 'KMRY', s: now - 4 * H, e: now + 8 * H, text: 'RWY 10L/28R CLSD' }),
      mk({ us: true, n: '12/051', loc: 'KMRY', s: d0 - 2 * 24 * H, e: d0 + 3 * 24 * H, text: 'NAV ILS RWY 10R GP U/S' }),
      mk({ us: true, n: '12/012', loc: 'KSNS', s: d0 - 5 * 24 * H, e: d0 + 10 * 24 * H, text: 'OBST TOWER LGT 364512N1213820W (2.1NM NE SNS) 285FT (210FT AGL) OUT OF SERVICE' }),
      mk({ us: true, n: '12/019', loc: 'KSNS', s: d0 - 24 * H, e: d0 + 24 * H, text: 'AD AP BEACON OUT OF SERVICE' }),
      mk({ us: true, n: '6/4512', loc: 'KZOA', s: now - H, e: now + 9 * H, text: 'CA..AIRSPACE MONTEREY, CA..TEMPORARY FLIGHT RESTRICTIONS WI AN AREA DEFINED AS 3NM RADIUS OF 363512N1215130W SFC-2000FT AGL. SPECIAL EVENT.' }),
    ].map((n) => ({ ...n, area: /^(EGTT|KZOA)$/.test(n.location) }));
  }
  const NOTAM_NEAR = { EGTT: ['EGKB', 'EGMD', 'LFAT'], KZOA: ['KMRY', 'KSNS', 'KSQL'] };

  function hazards(now) {
    const s0 = now - (now % (4 * H));
    return {
      sigmet: [{ id: 'LFFF-3', type: 'SIGMET', origin: 'International', fir: 'LFFF', firName: 'PARIS', hazard: 'ICE', qualifier: 'SEV', from: new Date(s0).toISOString(), to: new Date(s0 + 4 * H).toISOString(), base: 6000, top: 12000, raw: `LFFF SIGMET 3 VALID ${ddhhmm(s0)}/${ddhhmm(s0 + 4 * H)} LFPW- LFFF PARIS FIR/UIR SEV ICE FCST WI N5115 E00030 - N5115 E00300 - N4945 E00300 - N4945 E00030 - N5115 E00030 FL060/120 MOV E 15KT NC=`, coords: [{ lat: 51.25, lon: 0.5 }, { lat: 51.25, lon: 3 }, { lat: 49.75, lon: 3 }, { lat: 49.75, lon: 0.5 }] }],
      gairmet: [{ id: 'SFO-IFR-1', type: 'G-AIRMET', product: 'SIERRA', hazard: 'IFR', severity: '', from: new Date(now - H).toISOString(), to: new Date(now + 5 * H).toISOString(), validAt: new Date(now - (now % (3 * H)) + 3 * H).toISOString(), base: null, top: null, due: 'CIG BLW 010/VIS BLW 3SM BR', raw: 'SIERRA IFR CIG BLW 010/VIS BLW 3SM BR', coords: [{ lat: 37.9, lon: -122.8 }, { lat: 37.9, lon: -121.9 }, { lat: 36.3, lon: -121.4 }, { lat: 36.3, lon: -122.2 }] }],
      pirep: [{ raw: `MRY UA /OV MRY270010/TM ${ddhhmm(now - 50 * 6e4).slice(2)}/FL012/TP C172/SK OVC008-TOP014/RM TOPS 1400`, time: new Date(now - 50 * 6e4).toISOString(), lat: 36.59, lon: -122.05, fl: 12, acType: 'C172', turb: '', ice: '', type: 'PIREP' },
        { raw: `SNS UA /OV SNS/TM ${ddhhmm(now - 95 * 6e4).slice(2)}/FL045/TP PA28/TB LGT/RM SMOOTH ABV 3000`, time: new Date(now - 95 * 6e4).toISOString(), lat: 36.66, lon: -121.6, fl: 45, acType: 'PA28', turb: 'LGT', ice: '', type: 'PIREP' }],
    };
  }

  function winds(points, start, end) {
    start = typeof start === 'string' ? Date.parse(start) : start; end = typeof end === 'string' ? Date.parse(end) : end;
    const lv = [[925, 2500], [850, 4800], [700, 9900], [600, 13800], [500, 18300], [400, 23600], [300, 30000]];
    const times = [];
    for (let t = start - (start % H); t <= Math.max(end, start + H) && times.length < 6; t += H) times.push(new Date(t).toISOString());
    return points.map((p, i) => {
      const eu = p.lon > -30, base = eu ? 235 : 300, sfcT = eu ? 10 : 12;
      return {
        id: p.id, lat: p.lat, lon: p.lon, model: 'sample', times,
        levels: lv.map(([hPa, ft], k) => ({
          hPa, heightFt: times.map(() => ft),
          dir: times.map((_, j) => (base + k * 6 + j * 2 + i * 3) % 360),
          kt: times.map((_, j) => Math.round((eu ? 18 : 10) + k * (eu ? 9 : 7) + j * 1.5)),
          temp: times.map((_, j) => Math.round(sfcT - (ft / 1000) * 2 + j * 0.3 + (eu && k === 2 ? -1 : 0))),
        })),
      };
    });
  }

  const AIRSPACE = {
    EGKB: [['London TMA', 'TMA', 'A', '2500 ft AMSL', 'FL245'], ['Biggin Hill ATZ', 'ATZ', 'G', 'GND', '2000 ft AGL'], ['London City CTR', 'CTR', 'D', 'GND', '2500 ft AMSL']],
    EGMD: [['Lydd ATZ', 'ATZ', 'G', 'GND', '2000 ft AGL'], ['EGD044 Lydd Ranges', 'Danger', '', 'GND', '3200 ft AMSL', true]],
    LFAT: [['Le Touquet CTR', 'CTR', 'D', 'GND', '1500 ft AMSL'], ['Le Touquet TMA', 'TMA', 'E', '1500 ft AMSL', 'FL065']],
    KSQL: [['San Francisco Class B', 'CTA', 'B', '1500 ft AMSL', '10000 ft AMSL'], ['San Carlos Class D', 'CTR', 'D', 'GND', '1500 ft AMSL']],
    KMRY: [['Monterey Class C', 'CTR', 'C', 'GND', '4200 ft AMSL']],
    KSNS: [['Salinas Class D', 'CTR', 'D', 'GND', '2600 ft AMSL']],
  };

  CW.sample = {
    search(q) {
      const s = String(q || '').trim().toUpperCase();
      if (!s) return [];
      return AIRPORTS.map((a) => {
        const hay = `${a.name} ${a.city} ${a.countryName} ${a.country}`.toUpperCase();
        const score = a.icao === s ? 0 : a.iata === s ? 1 : a.icao.startsWith(s) ? 2 : hay.includes(s) ? 3 : null;
        return [score, a];
      }).filter((x) => x[0] != null).sort((x, y) => x[0] - y[0] || x[1].name.localeCompare(y[1].name)).slice(0, 25).map((x) => x[1]);
    },
    airport(id) {
      const a = byId.get(String(id).toUpperCase());
      if (!a) return null;
      const d = DETAIL[a.icao] || { runways: [], frequencies: [], hours: null };
      return { ...a, ...d, source: { name: 'Illustrative sample', fetchedAt: null } };
    },
    data(body) {
      const now = body.now || Date.now();
      const ids = (body.airports || []).map((x) => String(x).toUpperCase());
      const want = new Set(body.sections?.length ? body.sections : ['airports', 'metar', 'taf', 'hazards', 'pirep', 'winds', 'notams', 'airspace']);
      const iso = new Date(now).toISOString();
      const wrap = (name, provider, items, note) => ({ status: 'ok', sample: true, source: SRC(name, provider), fetchedAt: iso, items, note: note || 'Illustrative sample data for the preview. Not real information.' });
      const info = ids.map((id) => this.airport(id)).filter(Boolean);
      const wx = weather(now);
      const hz = hazards(now);
      const out = {};
      if (want.has('airports')) out.airports = wrap('Airport reference', 'OurAirports', info);
      if (want.has('metar')) out.metar = wrap('METAR', 'NOAA Aviation Weather Center', wx.M.filter((m) => ids.includes(m.icaoId)));
      if (want.has('taf')) out.taf = wrap('TAF', 'NOAA Aviation Weather Center', wx.T.filter((t) => ids.includes(t.icaoId)));
      if (want.has('hazards')) { out.sigmet = wrap('SIGMET', 'NOAA Aviation Weather Center', hz.sigmet); out.gairmet = wrap('G-AIRMET (US)', 'NOAA Aviation Weather Center', hz.gairmet); }
      if (want.has('pirep')) out.pirep = wrap('PIREP / AIREP', 'NOAA Aviation Weather Center', hz.pirep);
      if (want.has('winds')) out.winds = wrap('Winds & temperatures aloft', 'Open-Meteo (NWP model data)', winds(info.map((a) => ({ id: a.icao, lat: a.lat, lon: a.lon })), body.start || now, body.end || now + 2 * H));
      if (want.has('notams')) out.notams = wrap('NOTAM', 'FAA NOTAM API', notams(now).filter((n) => !(body.older && ['H5098/26', '12/044', 'F1880/26'].includes(n.id))).filter((n) => ids.includes(n.location) || (n.area && NOTAM_NEAR[n.location].some((x) => ids.includes(x)))), 'Illustrative sample NOTAMs. Not real notices. An empty result never confirms that no NOTAMs exist.');
      if (want.has('airspace')) {
        const seen = new Set();
        const items = [];
        for (const id of ids) for (const [name, type, cls, lower, upper, byNotam] of AIRSPACE[id] || []) {
          if (seen.has(name)) continue; seen.add(name);
          items.push({ id: name, name, type, cls, lower, upper, byNotam: !!byNotam, near: [id] });
        }
        out.airspace = wrap('Airspace', 'openAIP', items);
      }
      return { retrievedAt: iso, mode: 'preview', sections: out };
    },
    briefings(now) {
      const q = (t) => t - (t % (15 * 6e4)) + 15 * 6e4;
      return [
        { title: 'Channel crossing to Le Touquet', request: { type: 'xc', rules: 'VFR', dep: 'EGKB', dest: 'LFAT', alts: ['EGMD'], enroute: [], start: q(now + 2 * H), durationMin: 70, area: null, sections: null } },
        { title: 'Monterey IFR', request: { type: 'xc', rules: 'IFR', dep: 'KSQL', dest: 'KMRY', alts: ['KSNS'], enroute: [], start: q(now + 90 * 6e4), durationMin: 50, area: null, sections: null } },
      ];
    },
  };
}
