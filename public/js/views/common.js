// Shell, overlays and shared UI pieces.
{
  const U = CW.u, t = CW.t;
  const V = (CW.views = CW.views || {});
  const ui = (CW.ui = {});
  CW.state = { user: null, health: null, online: navigator.onLine };

  // ---------- shell ----------
  const TABS = [['briefings', 'doc', 'briefings'], ['assistant', 'chat', 'assistant'], ['history', 'clock', 'history'], ['profile', 'user', 'profile']];
  ui.shell = () => {
    const app = U.$('#app');
    if (U.$('.shell', app)) return;
    const tabs = (cls) => TABS.map(([r, i, k]) => `<a class="tab" href="#${r}" data-tab="${r}">${U.icon(i)}<span>${U.esc(t(k))}</span></a>`).join('');
    app.innerHTML = `
      ${CW.MODE === 'preview' ? '<div class="preview-banner" role="note"><b>Preview</b> Illustrative sample data, stored only on this device. Not for flight planning or operational use.</div>' : ''}
      <div class="shell">
        <nav class="rail" aria-label="Main">
          <div class="brand"><span class="brand-mark"><svg width="18" height="18" viewBox="0 0 512 512"><path d="M96 330h320" stroke="#8fb3d9" stroke-width="40" stroke-linecap="round"/><path d="M256 104l92 178H164z" fill="#f3f1ec"/></svg></span>Clearway</div>
          ${tabs()}
          <div class="rail-foot tiny muted" id="rail-status"></div>
        </nav>
        <header class="topbar" id="topbar"></header>
        <main class="main" id="main" tabindex="-1"></main>
        <nav class="tabbar" aria-label="Main">${tabs()}</nav>
      </div>`;
  };
  ui.setTab = (name) => U.$$('[data-tab]').forEach((a) => (a.dataset.tab === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  ui.topbar = ({ title = '', back = null, actions = '' } = {}) => {
    const el = U.$('#topbar');
    el.innerHTML = `${back ? `<a class="icon-btn" href="${back}" aria-label="Back">${U.icon('back')}</a>` : '<span class="brand mobile-brand"><span class="brand-mark"><svg width="18" height="18" viewBox="0 0 512 512"><path d="M96 330h320" stroke="#8fb3d9" stroke-width="40" stroke-linecap="round"/><path d="M256 104l92 178H164z" fill="#f3f1ec"/></svg></span></span>'}
      <div class="title">${U.esc(title)}</div>${!CW.state.online ? `<span class="tag amber">${U.icon('cloud-off')} Offline</span>` : ''}${actions}`;
  };
  ui.status = () => {
    const el = U.$('#rail-status');
    if (!el) return;
    el.textContent = CW.MODE === 'preview' ? 'Preview mode' : CW.state.online ? 'Connected' : 'Offline: showing saved briefings';
  };

  // ---------- overlays ----------
  ui.sheet = ({ title, body, foot = '', onMount, wide = false }) => {
    const layer = U.$('#layer');
    const wrap = document.createElement('div');
    wrap.className = 'scrim';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${U.esc(title)}" ${wide ? 'style="max-width:860px"' : ''}>
      <div class="sheet-h"><h2>${U.esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${U.icon('x')}</button></div>
      <div class="sheet-b">${body}</div>${foot ? `<div class="sheet-f">${foot}</div>` : ''}</div>`;
    const prev = document.activeElement;
    const close = () => { wrap.remove(); document.removeEventListener('keydown', key); prev?.focus?.(); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', key);
    layer.appendChild(wrap);
    const sheet = U.$('.sheet', wrap);
    onMount?.(sheet, close);
    (U.$('[autofocus]', sheet) || U.$('[data-close]', sheet)).focus();
    return { el: sheet, close };
  };
  ui.confirm = ({ title, text, ok = 'Confirm', danger = false, input = null }) => new Promise((resolve) => {
    let done = false;
    const s = ui.sheet({
      title,
      body: `<p class="muted">${U.esc(text)}</p>${input ? `<label class="field" style="margin-top:16px"><span>${U.esc(input.label)}</span><input class="input" id="confirm-input" type="${input.type || 'text'}" autocomplete="${input.autocomplete || 'off'}" value="${U.esc(input.value || '')}" autofocus></label>` : ''}`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="confirm-ok">${U.esc(ok)}</button>`,
      onMount: (el, close) => {
        const fin = (v) => { done = true; close(); resolve(v); };
        U.$('#confirm-ok', el).onclick = () => fin(input ? U.$('#confirm-input', el).value : true);
        U.$('#confirm-input', el)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') fin(e.target.value); });
        new MutationObserver((_, obs) => { if (!el.isConnected) { obs.disconnect(); if (!done) resolve(null); } }).observe(U.$('#layer'), { childList: true });
      },
    });
    return s;
  });
  ui.menu = (anchor, items) => {
    U.$$('.menu').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = items.filter(Boolean).map((it, i) => `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${U.icon(it.icon)}${U.esc(it.label)}</button>`).join('');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    m.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    const list = items.filter(Boolean);
    const off = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
    setTimeout(() => document.addEventListener('pointerdown', off, true));
    m.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; m.remove(); document.removeEventListener('pointerdown', off, true); list[+b.dataset.i].run(); });
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { m.remove(); anchor.focus(); } });
    U.$('button', m)?.focus();
  };

  // ---------- shared fragments ----------
  ui.cat = (c) => `<span class="cat cat-${c || 'NA'}">${U.esc(CW.decode.CAT_TEXT[c || 'NA'])}</span>`;
  ui.src = (s, { showTime = true } = {}) => {
    if (!s) return '';
    const stale = s.fetchedAt && Date.now() - Date.parse(s.fetchedAt) > 60 * 6e4;
    return `<span class="src">${s.sample ? '<span class="tag amber">Sample</span>' : ''}${s.source?.kind === 'model' ? '<span class="tag">Model guidance</span>' : s.source?.kind === 'official' ? '<span class="tag blue">Official source</span>' : s.source?.kind === 'reference' ? '<span class="tag">Reference data</span>' : ''}
      <span><b>${U.esc(s.source?.provider || s.source?.name || '')}</b></span>${showTime && s.fetchedAt ? `<span class="dot-sep">Retrieved ${U.esc(U.fmtT(s.fetchedAt))} (${U.esc(U.ago(s.fetchedAt))})</span>` : ''}${stale ? '<span class="tag amber">Over 1 h old</span>' : ''}</span>`;
  };
  ui.status404 = (s, what) => (!s ? `<div class="notice">${U.icon('info')}<div>${U.esc(what)} not included in this briefing.</div></div>` : s.status !== 'ok' ? `<div class="notice ${s.status === 'error' ? 'red' : 'amber'}">${U.icon('alert')}<div><b>${U.esc(what)} ${s.status === 'error' ? 'could not be retrieved' : 'not available'}.</b> ${U.esc(s.note || '')} Do not assume there is nothing to report.</div></div>` : '');
  ui.avatar = (user, cls = '') => {
    const initials = (user?.name || user?.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    return `<span class="avatar ${cls}">${user?.avatar && /^data:image\//.test(user.avatar) ? `<img alt="" src="${U.esc(user.avatar)}">` : U.esc(initials)}</span>`;
  };
  ui.empty = (icon, title, text, action = '') => `<div class="empty">${U.icon(icon)}<h3>${U.esc(title)}</h3><p class="small" style="margin:6px auto 16px;max-width:380px">${U.esc(text)}</p>${action}</div>`;
  ui.loading = (lines = 3) => `<div class="stack-s">${Array.from({ length: lines }, (_, i) => `<div class="skel" style="height:${i ? 56 : 120}px"></div>`).join('')}</div>`;

  // ---------- favourites and recents ----------
  ui.favorites = () => CW.state.user?.favorites || [];
  ui.recents = () => CW.state.user?.recents || [];
  ui.toggleFavorite = async (id) => {
    const fav = ui.favorites();
    const next = fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id];
    CW.state.user = { ...CW.state.user, favorites: next };
    try { CW.state.user = await CW.api.updateMe({ favorites: next }); } catch { U.toast('Saved on this device; will sync when online'); }
    return next.includes(id);
  };
  ui.addRecent = (ids) => {
    const next = [...new Set([...ids, ...ui.recents()])].slice(0, 12);
    CW.state.user = { ...CW.state.user, recents: next };
    CW.api.updateMe({ recents: next }).catch(() => {});
  };
  const apCache = new Map();
  ui.airportInfo = async (id) => {
    if (apCache.has(id)) return apCache.get(id);
    const a = await CW.api.airport(id).catch(() => null);
    apCache.set(id, a);
    return a;
  };

  // ---------- airport picker ----------
  // Resolves with an array of ICAO ids (multi) or a single id. Search by ICAO, IATA, name, city or country.
  ui.pickAirport = ({ title = 'Select airport', multi = false, selected = [], exclude = [] } = {}) => new Promise((resolve) => {
    let chosen = [...selected];
    let results = [];
    let settled = false;
    const row = (a) => {
      const id = a.icao || a.id;
      const on = chosen.includes(id);
      const fav = ui.favorites().includes(id);
      return `<li><div class="li" style="padding-right:8px">
        <button class="grow" data-pick="${U.esc(id)}" style="all:unset;cursor:pointer;display:flex;gap:12px;align-items:center;flex:1;min-width:0;min-height:44px">
          <span style="width:52px;font-weight:700">${U.esc(id)}</span>
          <span class="grow"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(a.name)}</span><span class="sub">${U.esc([a.iata, a.city, a.countryName].filter(Boolean).join(' · '))}</span></span>
          ${multi ? `<span class="tag ${on ? 'blue' : ''}">${on ? 'Selected' : 'Add'}</span>` : ''}
        </button>
        <button class="icon-btn sm" data-fav="${U.esc(id)}" aria-label="${fav ? 'Remove from' : 'Add to'} favourites" aria-pressed="${fav}" style="color:${fav ? 'var(--amber)' : ''}">${U.icon(fav ? 'star-f' : 'star')}</button></div></li>`;
    };
    const quick = async (ids, label) => {
      if (!ids.length) return '';
      const infos = (await Promise.all(ids.map((id) => ui.airportInfo(id)))).filter(Boolean);
      return infos.length ? `<div class="label-row"><h4>${label}</h4></div><ul class="list card">${infos.filter((a) => !exclude.includes(a.icao || a.id)).map(row).join('')}</ul>` : '';
    };
    const s = ui.sheet({
      title,
      body: `<label class="sr" for="ap-q">Search airports</label>
        <div style="position:relative"><span style="position:absolute;left:12px;top:13px;color:var(--ink-3)">${U.icon('search')}</span>
        <input class="input" id="ap-q" placeholder="ICAO, IATA, name, city or country" autocomplete="off" autocapitalize="characters" spellcheck="false" style="padding-left:40px" autofocus></div>
        ${multi ? '<div class="chips" id="ap-chosen" style="margin-top:12px"></div>' : ''}
        <div id="ap-res" style="margin-top:12px"></div>`,
      foot: multi ? '<button class="btn primary" id="ap-done">Done</button>' : '',
      onMount: (el, close) => {
        const res = U.$('#ap-res', el);
        const finish = (v) => { settled = true; close(); resolve(v); };
        const drawChosen = () => { const c = U.$('#ap-chosen', el); if (c) c.innerHTML = chosen.map((id) => `<span class="chip" aria-pressed="true">${U.esc(id)}<span class="x" role="button" tabindex="0" data-rm="${U.esc(id)}" aria-label="Remove ${U.esc(id)}">${U.icon('x')}</span></span>`).join('') || '<span class="hint">No airports selected yet</span>'; };
        const drawIdle = async () => { res.innerHTML = (await quick(ui.favorites(), 'Favourites')) + (await quick(ui.recents().filter((x) => !ui.favorites().includes(x)).slice(0, 6), 'Recent')) || '<p class="hint">Type at least 2 characters to search.</p>'; };
        const search = U.debounce(async (q) => {
          if (q.trim().length < 2) return drawIdle();
          res.innerHTML = '<div class="row muted small"><span class="spinner"></span>Searching…</div>';
          try {
            results = (await CW.api.searchAirports(q)).filter((a) => !exclude.includes(a.icao || a.id));
            res.innerHTML = results.length ? `<ul class="list card">${results.map(row).join('')}</ul>` : `<p class="muted small">No airports match “${U.esc(q)}”. ${CW.MODE === 'preview' ? 'The preview includes a limited airport list.' : ''}</p>`;
          } catch (e) { res.innerHTML = `<div class="notice amber">${U.icon('alert')}<div>${U.esc(e.message)}</div></div>`; }
        }, 180);
        U.$('#ap-q', el).addEventListener('input', (e) => search(e.target.value));
        U.$('#ap-q', el).addEventListener('keydown', (e) => { if (e.key === 'Enter' && results[0] && !multi) finish(results[0].icao || results[0].id); });
        el.addEventListener('click', async (e) => {
          const p = e.target.closest('[data-pick]'), f = e.target.closest('[data-fav]'), r = e.target.closest('[data-rm]');
          if (f) { const on = await ui.toggleFavorite(f.dataset.fav); f.innerHTML = U.icon(on ? 'star-f' : 'star'); f.style.color = on ? 'var(--amber)' : ''; f.setAttribute('aria-pressed', on); return; }
          if (r) { chosen = chosen.filter((x) => x !== r.dataset.rm); drawChosen(); return; }
          if (!p) return;
          const id = p.dataset.pick;
          if (!multi) return finish(id);
          chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
          drawChosen();
          const tag = U.$('.tag', p); if (tag) { tag.textContent = chosen.includes(id) ? 'Selected' : 'Add'; tag.classList.toggle('blue', chosen.includes(id)); }
        });
        U.$('#ap-done', el)?.addEventListener('click', () => finish(chosen));
        new MutationObserver((_, obs) => { if (!el.isConnected) { obs.disconnect(); if (!settled) resolve(null); } }).observe(U.$('#layer'), { childList: true });
        drawChosen();
        drawIdle();
      },
    });
    return s;
  });
}
