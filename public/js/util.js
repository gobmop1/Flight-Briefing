// Shared helpers: DOM, escaping, storage, settings, time and unit formatting.
window.CW = window.CW || {};
{
  const U = (CW.u = {});
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  U.icon = (name, cls = 'i') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  U.uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 20);
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ---------- storage (may be unavailable) ----------
  U.store = {
    get(k, d = null) { try { const v = localStorage.getItem('cw.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('cw.' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem('cw.' + k); } catch {} },
  };

  // ---------- settings ----------
  U.DEFAULT_SETTINGS = {
    region: 'EASA', theme: 'auto', time: 'utc', units: 'aviation', format: 'concise', defaultType: 'xc', defaultRules: 'VFR', lang: 'en',
    sections: ['overview', 'weather', 'hazards', 'winds', 'notams', 'airports', 'airspace'],
    notify: { changes: true, notams: true, metar: false, taf: true, expiring: true, browser: false }, autoRefresh: true,
  };
  let settings = { ...U.DEFAULT_SETTINGS, ...U.store.get('settings', {}) };
  U.settings = () => settings;
  U.setSettings = (patch) => {
    settings = { ...settings, ...patch, notify: { ...settings.notify, ...(patch.notify || {}) } };
    U.store.set('settings', settings);
    U.applyTheme();
    return settings;
  };
  U.applyTheme = () => {
    const t = settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else if (document.documentElement.dataset.theme && !U._viewerTheme) delete document.documentElement.dataset.theme;
    document.documentElement.lang = settings.lang || 'en';
  };
  U._viewerTheme = document.documentElement.dataset.theme || null;

  // ---------- time ----------
  const toDate = (v) => (v instanceof Date ? v : typeof v === 'number' ? new Date(v) : new Date(v));
  const pad = (n) => String(n).padStart(2, '0');
  U.ts = (v) => (v == null ? null : toDate(v).getTime());
  U.fmtT = (v, opts = {}) => {
    if (v == null) return '—';
    const d = toDate(v);
    if (isNaN(d)) return '—';
    const utc = (opts.tz || settings.time) === 'utc';
    if (utc) return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
    return d.toLocaleTimeString(settings.lang || undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  };
  U.fmtD = (v, opts = {}) => {
    if (v == null) return '—';
    const d = toDate(v);
    const utc = (opts.tz || settings.time) === 'utc';
    return d.toLocaleDateString(settings.lang || undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: utc ? 'UTC' : undefined });
  };
  U.fmtDT = (v, opts) => (v == null ? '—' : `${U.fmtD(v, opts)} ${U.fmtT(v, opts)}`);
  U.ago = (v) => {
    if (v == null) return '';
    const m = Math.round((Date.now() - toDate(v).getTime()) / 6e4);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 48) return `${h} h ${m % 60 ? (m % 60) + ' min ' : ''}ago`;
    return `${Math.floor(h / 24)} days ago`;
  };
  U.dur = (min) => `${Math.floor(min / 60)} h${min % 60 ? ' ' + pad(min % 60) : ''}`;
  U.dayKey = (v) => { const d = toDate(v); return settings.time === 'utc' ? d.toISOString().slice(0, 10) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  // value for <input type=datetime-local> in the chosen time basis, and back
  U.toInput = (ms) => { const d = new Date(ms); return settings.time === 'utc' ? d.toISOString().slice(0, 16) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  U.fromInput = (s) => (settings.time === 'utc' ? Date.parse(s + ':00Z') : new Date(s).getTime());

  // ---------- units ----------
  // Base units in the data: wind kt, heights ft, visibility statute miles or metres, pressure hPa, temperature °C.
  U.unitPrefs = () => {
    const faa = settings.region === 'FAA';
    if (settings.units === 'metric') return { wind: 'km/h', alt: 'm', vis: 'm', press: 'hPa', temp: 'C', len: 'm', dist: 'km' };
    if (settings.units === 'imperial') return { wind: 'mph', alt: 'ft', vis: 'SM', press: 'inHg', temp: 'F', len: 'ft', dist: 'SM' };
    return { wind: 'kt', alt: 'ft', vis: faa ? 'SM' : 'm', press: faa ? 'inHg' : 'hPa', temp: 'C', len: faa ? 'ft' : 'm', dist: 'NM' };
  };
  const n0 = (v) => Math.round(v).toLocaleString('en-US');
  U.fmtSpeed = (kt) => {
    if (kt == null) return '—';
    const u = U.unitPrefs().wind;
    return u === 'km/h' ? `${Math.round(kt * 1.852)} km/h` : u === 'mph' ? `${Math.round(kt * 1.15078)} mph` : `${Math.round(kt)} kt`;
  };
  U.fmtWind = (w) => {
    if (!w || w.spd == null) return '—';
    if (w.spd === 0) return 'Calm';
    const dir = w.dir === 'VRB' ? 'Variable' : `${String(w.dir).padStart(3, '0')}°`;
    return `${dir} ${U.fmtSpeed(w.spd)}${w.gust ? ` G ${U.fmtSpeed(w.gust).replace(/ .*/, '')}` : ''}`;
  };
  U.fmtAlt = (ft, suffix = '') => {
    if (ft == null) return '—';
    return U.unitPrefs().alt === 'm' ? `${n0(ft * 0.3048)} m${suffix}` : `${n0(ft)} ft${suffix}`;
  };
  U.fmtLen = (ft) => (ft == null ? '—' : U.unitPrefs().len === 'm' ? `${n0(ft * 0.3048)} m` : `${n0(ft)} ft`);
  U.fmtVis = (v) => {
    if (!v || (v.m == null && v.sm == null)) return '—';
    const pref = U.unitPrefs().vis;
    if (pref === 'SM') {
      const sm = v.sm ?? v.m / 1609.34;
      if (v.plus && sm >= 6) return `${sm >= 10 ? 10 : Math.round(sm)}+ SM`;
      return `${sm < 1 ? +sm.toFixed(2) : sm < 3 ? +sm.toFixed(1) : Math.round(sm)} SM`;
    }
    const m = v.m ?? v.sm * 1609.34;
    if (m >= 9999 || (v.plus && m >= 9000)) return '10 km or more';
    if (m >= 5000) return `${Math.floor(m / 1000)} km`;
    return `${n0(Math.round(m / 50) * 50)} m`;
  };
  U.fmtPress = (hPa) => {
    if (hPa == null) return '—';
    return U.unitPrefs().press === 'inHg' ? `${(hPa * 0.0295300).toFixed(2)} inHg` : `${Math.round(hPa)} hPa`;
  };
  U.fmtTemp = (c) => (c == null ? '—' : U.unitPrefs().temp === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`);
  U.fmtDist = (nm) => {
    const u = U.unitPrefs().dist;
    return u === 'km' ? `${Math.round(nm * 1.852)} km` : u === 'SM' ? `${Math.round(nm * 1.15078)} SM` : `${Math.round(nm)} NM`;
  };
  U.regionTerms = () => settings.region === 'FAA'
    ? { airport: 'Airport', ref: 'Chart Supplement', ais: 'FAA NOTAM Search / Flight Service (1800wxbrief.com)', met: 'aviationweather.gov', pressure: 'Altimeter' }
    : settings.region === 'EASA'
      ? { airport: 'Aerodrome', ref: 'AIP', ais: 'your national AIS (AIP, NOTAM office) or EAD', met: 'your national aviation MET service', pressure: 'QNH' }
      : { airport: 'Aerodrome', ref: 'AIP', ais: 'the State AIS for the country of operation', met: 'the national aviation MET service', pressure: 'QNH' };

  // ---------- geo ----------
  U.nm = (a, b) => {
    const R = 3440.065, r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };

  // ---------- small UI primitives ----------
  U.toast = (msg, ms = 2600) => {
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };
  U.copy = async (text) => {
    try { await navigator.clipboard.writeText(text); U.toast('Copied'); return true; }
    catch { U.toast('Copy is not available here'); return false; }
  };
}
