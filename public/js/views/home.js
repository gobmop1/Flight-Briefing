// Briefings tab: start a new briefing, quick starts from favourites, saved briefings.
// Also hosts the briefing store (generate, refresh, save, rename, duplicate, delete).
{
  const U = CW.u, ui = CW.ui, B = CW.brief, t = CW.t;
  const V = CW.views;

  // ---------- briefing store ----------
  const S = (CW.bstore = {});
  S.meta = (b) => {
    const v = b.versions[b.versions.length - 1];
    const prev = b.versions.length > 1 ? b.versions[b.versions.length - 2] : null;
    const m = B.compile(b.request, v, prev);
    return { cats: m.airports.map((a) => ({ id: a.id, cat: a.metar?.cat || 'NA' })), high: m.highlights.filter((h) => h.sev === 'high').length, med: m.highlights.filter((h) => h.sev === 'med').length };
  };
  S.body = (req, sections) => {
    const w = B.window(req);
    return { airports: B.airportList(req).map((a) => a.id), start: new Date(w.start).toISOString(), end: new Date(w.end).toISOString(), sections, area: req.type === 'local' ? { radiusNm: req.area?.radiusNm || 25 } : null };
  };
  S.fetchVersion = async (req, sections) => {
    const data = await CW.api.fetchData(S.body(req, sections));
    return { id: U.uid(), retrievedAt: data.retrievedAt, mode: data.mode, sections: data.sections };
  };
  S.persist = async (b) => {
    b.updatedAt = new Date().toISOString();
    try { b.meta = S.meta(b); } catch (e) { console.warn(e); }
    try { await CW.api.saveBriefing(b); } catch (e) { if (e.status === 0) U.toast('Offline: saved on this device only'); else throw e; }
    return b;
  };
  S.generate = async (req, { title, saved = false } = {}) => {
    const v = await S.fetchVersion(req);
    const now = new Date().toISOString();
    const b = { id: U.uid(), title: title || B.title(req), request: req, saved, createdAt: now, updatedAt: now, versions: [v] };
    ui.addRecent(B.airportList(req).map((a) => a.id));
    return S.persist(b);
  };
  // Refresh everything, or only some data sections (others are carried over with their original retrieval time).
  S.refresh = async (b, dataSections) => {
    const last = b.versions[b.versions.length - 1];
    const v = await S.fetchVersion(b.request, dataSections);
    if (dataSections) v.sections = { ...last.sections, ...v.sections };
    v.partial = dataSections || null;
    b.versions = [...b.versions, v].slice(-6);
    return S.persist(b);
  };
  S.duplicate = async (b) => {
    const copy = { ...JSON.parse(JSON.stringify(b)), id: U.uid(), title: b.title + ' (copy)', saved: true, createdAt: new Date().toISOString() };
    copy.versions = copy.versions.slice(-1);
    return S.persist(copy);
  };
  S.rename = async (b) => {
    const name = await ui.confirm({ title: 'Rename briefing', text: 'Choose a name you will recognise in your list.', ok: 'Rename', input: { label: 'Name', value: b.title } });
    if (name == null || !name.trim()) return false;
    b.title = name.trim().slice(0, 120);
    await S.persist(b);
    return true;
  };
  S.remove = async (b) => {
    const ok = await ui.confirm({ title: 'Delete briefing?', text: `“${b.title}” and its update history will be removed from all your devices.`, ok: 'Delete', danger: true });
    if (!ok) return false;
    await CW.api.deleteBriefing(b.id);
    U.toast('Briefing deleted');
    return true;
  };

  // ---------- list item ----------
  ui.briefingItem = (b) => {
    const r = b.request || {};
    const route = r.type === 'local' ? `${U.esc(r.dep)} <span class="arr">local</span>` : [r.dep, r.dest].filter(Boolean).map(U.esc).join('<span class="arr">→</span>');
    const extra = [...(r.alts || []).map((x) => 'alt ' + x), ...(r.enroute || [])].join(', ');
    const cats = (b.meta?.cats || []).map((c) => `<i class="bg-${c.cat}" title="${U.esc(c.id)}: ${U.esc(CW.decode.CAT_TEXT[c.cat])}"></i>`).join('');
    const past = r.start && r.start + (r.durationMin || 60) * 6e4 < Date.now();
    return `<a class="li bitem" href="#b-${U.esc(b.id)}">
      <span class="cats" aria-hidden="true">${cats || '<i class="bg-NA"></i>'}</span>
      <span class="grow"><span class="route" style="display:block">${route}</span>
        <span class="sub">${U.esc(b.title !== B.title(r) ? b.title + ' · ' : '')}${r.type === 'local' ? 'Local' : 'Cross-country'} ${U.esc(r.rules || '')} · ${U.esc(U.fmtDT(r.start))}${extra ? ' · ' + U.esc(extra) : ''}</span>
        <span class="sub">${past ? 'Flight time passed · ' : ''}Updated ${U.esc(U.ago(b.updatedAt))}${b.meta?.high ? ` · <span style="color:var(--red)">${b.meta.high} flagged</span>` : ''}</span></span>
      ${U.icon('chev')}</a>`;
  };

  V.briefings = async (main) => {
    ui.topbar({ title: t('briefings'), actions: `<a class="btn primary sm" href="#new">${U.icon('plus')}<span>${U.esc(t('newBriefing'))}</span></a>` });
    const favs = ui.favorites();
    main.innerHTML = `<div class="stack-l">
      <section class="card hero-new">
        <div><h1 style="font-size:clamp(24px,3.4vw,30px)">Where are you flying?</h1>
          <p class="muted" style="margin-top:6px">Pick airports and a time. Clearway gathers the weather, NOTAMs, airport and airspace information into one briefing.</p>
          ${favs.length ? `<div class="chips" style="margin-top:14px" aria-label="Quick start from favourites">${favs.slice(0, 6).map((f) => `<a class="chip" href="#new" data-quick="${U.esc(f)}">${U.icon('star-f')}<span>${U.esc(f)}</span></a>`).join('')}</div>` : ''}
        </div>
        <div class="row"><a class="btn primary" href="#new" data-kind="xc">${U.icon('plus')}Cross-country</a><a class="btn" href="#new" data-kind="local">Local flight</a></div>
      </section>
      <section><div class="sec-title"><h2>Saved briefings</h2><a class="small" href="#history">All history</a></div><div id="saved">${ui.loading(2)}</div></section>
      <section id="recent-wrap"></section></div>`;
    main.addEventListener('click', (e) => {
      const q = e.target.closest('[data-quick]'), k = e.target.closest('[data-kind]');
      if (q) CW.state.draft = { dep: q.dataset.quick };
      if (k) CW.state.draft = { type: k.dataset.kind };
    });
    let res;
    try { res = await CW.api.listBriefings(); } catch (e) { U.$('#saved').innerHTML = `<div class="notice red">${U.icon('alert')}<div>${U.esc(e.message)}</div></div>`; return; }
    const items = res.items.sort((a, b) => (a.request?.start || 0) - (b.request?.start || 0));
    const now = Date.now();
    const saved = items.filter((b) => b.saved);
    const upcoming = saved.filter((b) => (b.request.start || 0) + (b.request.durationMin || 60) * 6e4 >= now);
    const past = saved.filter((b) => !upcoming.includes(b)).reverse();
    U.$('#saved').innerHTML = (res.offline ? `<div class="notice amber" style="margin-bottom:12px">${U.icon('cloud-off')}<div>You are offline. Showing briefings saved on this device. Their data is not current.</div></div>` : '') +
      (saved.length ? `<ul class="list card">${[...upcoming, ...past].map((b) => `<li>${ui.briefingItem(b)}</li>`).join('')}</ul>`
        : `<div class="card">${ui.empty('doc', 'No saved briefings yet', 'Generate a briefing and tap Save to keep it here. Every briefing you generate is also kept in History.', `<a class="btn primary" href="#new">${U.icon('plus')}${U.esc(t('newBriefing'))}</a>`)}</div>`);
    const recent = items.filter((b) => !b.saved).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 4);
    if (recent.length) U.$('#recent-wrap').innerHTML = `<div class="sec-title"><h2>Recently generated</h2></div><ul class="list card">${recent.map((b) => `<li>${ui.briefingItem(b)}</li>`).join('')}</ul>`;
  };
}
