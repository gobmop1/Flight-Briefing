// History: every generated briefing, newest first, grouped by day.
{
  const U = CW.u, ui = CW.ui, t = CW.t;
  const V = CW.views;
  const esc = U.esc;

  V.history = async (main) => {
    ui.topbar({ title: t('history') });
    main.innerHTML = `<div class="stack" style="max-width:900px">
      <div style="position:relative"><span style="position:absolute;left:12px;top:13px;color:var(--ink-3)">${U.icon('search')}</span>
        <label class="sr" for="h-q">Filter history</label><input class="input" id="h-q" placeholder="Filter by airport, name or flight type" style="padding-left:40px" autocomplete="off"></div>
      <div id="h-list">${ui.loading(3)}</div></div>`;
    let res;
    try { res = await CW.api.listBriefings(); } catch (e) { U.$('#h-list').innerHTML = `<div class="notice red">${U.icon('alert')}<div>${esc(e.message)}</div></div>`; return; }
    const all = res.items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const today = U.dayKey(Date.now()), yest = U.dayKey(Date.now() - 864e5);
    const draw = (q) => {
      const s = q.trim().toUpperCase();
      const items = all.filter((b) => !s || [b.title, b.request?.dep, b.request?.dest, ...(b.request?.alts || []), ...(b.request?.enroute || []), b.request?.type === 'local' ? 'LOCAL' : 'CROSS-COUNTRY', b.request?.rules].join(' ').toUpperCase().includes(s));
      if (!items.length) {
        U.$('#h-list').innerHTML = `<div class="card">${all.length ? ui.empty('search', 'No matches', 'Try another airport or name.') : ui.empty('clock', 'No briefings yet', 'Briefings you generate appear here, newest first.', `<a class="btn primary" href="#new">${U.icon('plus')}${esc(t('newBriefing'))}</a>`)}</div>`;
        return;
      }
      const groups = new Map();
      for (const b of items) { const k = U.dayKey(b.createdAt); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
      U.$('#h-list').innerHTML = (res.offline ? `<div class="notice amber">${U.icon('cloud-off')}<div>Offline: showing briefings stored on this device.</div></div>` : '') +
        [...groups].map(([k, bs]) => `<div class="day-h">${k === today ? 'Today' : k === yest ? 'Yesterday' : esc(U.fmtD(bs[0].createdAt))}</div>
          <ul class="list card">${bs.map((b) => `<li style="display:flex;align-items:center">${ui.briefingItem(b).replace(U.icon('chev'), '')}<button class="icon-btn no-print" data-more="${esc(b.id)}" aria-label="Actions for ${esc(b.title)}" style="margin-right:6px">${U.icon('more')}</button></li>`).join('')}</ul>`).join('');
    };
    draw('');
    U.$('#h-q').addEventListener('input', (e) => draw(e.target.value));
    main.onclick = async (e) => {
      const btn = e.target.closest('[data-more]');
      if (!btn) return;
      const meta = all.find((x) => x.id === btn.dataset.more);
      const load = async () => (await CW.api.getBriefing(meta.id)).briefing;
      ui.menu(btn, [
        { icon: 'doc', label: 'Open', run: () => (location.hash = '#b-' + meta.id) },
        { icon: 'refresh', label: 'Refresh data', run: async () => { U.toast('Refreshing…', 1200); try { const b = await load(); await CW.bstore.refresh(b); location.hash = '#b-' + b.id; } catch (x) { U.toast(x.message); } } },
        { icon: meta.saved ? 'star-f' : 'star', label: meta.saved ? 'Remove from saved' : 'Save', run: async () => { const b = await load(); b.saved = !b.saved; await CW.bstore.persist(b); V.history(main); } },
        { icon: 'edit', label: 'Rename', run: async () => { const b = await load(); if (await CW.bstore.rename(b)) V.history(main); } },
        { icon: 'copy', label: 'Duplicate', run: async () => { const b = await load(); await CW.bstore.duplicate(b); U.toast('Duplicated'); V.history(main); } },
        { icon: 'plus', label: 'New briefing from this', run: () => { CW.state.draft = { ...meta.request, start: undefined }; location.hash = '#new'; } },
        { icon: 'trash', label: 'Delete', danger: true, run: async () => { const b = await load(); if (await CW.bstore.remove(b)) V.history(main); } },
      ]);
    };
  };
}
