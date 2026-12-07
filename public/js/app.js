// Boot, routing, background checks and notifications.
{
  const U = CW.u, ui = CW.ui, V = CW.views, B = CW.brief;
  const app = (CW.app = {});
  const AUTH = ['login', 'signup', 'forgot', 'reset'];
  const TAB = { briefings: 'briefings', new: 'briefings', briefing: 'briefings', assistant: 'assistant', history: 'history', profile: 'profile' };

  let samplePromise = null;
  CW.previewSample = () => (samplePromise ||= window.claude?.use ? Promise.resolve(window.claude.use('sample')).catch(() => null) : Promise.resolve(null));

  const parse = () => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith('sec-') || h.startsWith('wx-')) return null; // in-page anchors
    if (h.startsWith('reset-')) return ['reset', { token: h.slice(6) }];
    if (h.startsWith('b-')) return ['briefing', { id: h.slice(2) }];
    if (h.startsWith('assistant-')) return ['assistant', { id: h.slice(10) }];
    if ([...AUTH, 'briefings', 'new', 'assistant', 'history', 'profile'].includes(h)) return [h, {}];
    return ['briefings', {}];
  };

  app.route = async () => {
    const r = parse();
    if (!r) return;
    const [name, params] = r;
    U.$$('.menu').forEach((m) => m.remove());
    if (AUTH.includes(name)) {
      if (CW.state.user && name !== 'reset') { location.hash = '#briefings'; return; }
      return V[name](params);
    }
    if (!CW.state.user) { location.hash = '#login'; return; }
    ui.shell();
    ui.setTab(TAB[name]);
    ui.status();
    const main = U.$('#main');
    main.onclick = main.oninput = main.onchange = main.onsubmit = main.onkeydown = null;
    const fresh = main.cloneNode(false); // drop listeners added with addEventListener by the previous view
    main.replaceWith(fresh);
    window.scrollTo(0, 0);
    try { await V[name](fresh, params); }
    catch (e) { console.error(e); fresh.innerHTML = `<div class="card">${ui.empty('alert', 'Something went wrong', e.message || 'Unexpected error', '<a class="btn" href="#briefings">Back to briefings</a>')}</div>`; }
  };

  app.rebuildShell = () => { U.$('.shell')?.remove(); U.$('.preview-banner')?.remove(); };

  app.afterSignIn = async () => {
    const u = CW.state.user;
    if (u?.settings && Object.keys(u.settings).length) U.setSettings(u.settings);
    else if (u) CW.api.updateMe({ settings: U.settings() }).catch(() => {});
    U.$('#app').innerHTML = '';
    if (CW.MODE === 'preview') await seedPreview();
    if (!location.hash || AUTH.some((a) => location.hash.startsWith('#' + a))) location.hash = '#briefings';
    else app.route();
  };
  app.signedOut = () => {
    CW.state.user = null;
    U.store.del('lastUser');
    U.$('#app').innerHTML = '';
    location.hash = '#login';
    app.route();
  };

  // Preview opens mid-use: two example briefings, the first with an earlier version to compare.
  async function seedPreview() {
    const { items } = await CW.api.listBriefings();
    if (items.length) return;
    const now = Date.now();
    for (const [i, s] of CW.sample.briefings(now).entries()) {
      const mk = (at, older) => { const d = CW.sample.data({ ...CW.bstore.body(s.request), now: at, older }); return { id: U.uid(), retrievedAt: d.retrievedAt, mode: d.mode, sections: d.sections }; };
      const versions = i === 0 ? [mk(now - 50 * 6e4, true), mk(now)] : [mk(now)];
      const b = { id: U.uid(), title: s.title, request: s.request, saved: true, createdAt: new Date(now - (i ? 20 : 50) * 6e4).toISOString(), updatedAt: new Date(now).toISOString(), versions };
      await CW.bstore.persist(b);
    }
  }

  // ---------- notifications ----------
  app.notifyChanges = (b, d) => {
    const n = U.settings().notify;
    const msgs = [];
    if (n.metar && d.metar.length) msgs.push(`New observation at ${d.metar.map((x) => x.station).join(', ')}`);
    if (n.changes) for (const x of d.metar) if (x.oldCat !== x.newCat) msgs.push(`${x.station} now ${CW.decode.CAT_TEXT[x.newCat]} (was ${CW.decode.CAT_TEXT[x.oldCat]})`);
    if (n.taf && d.taf.length) msgs.push(`Forecast changed for ${d.taf.map((x) => x.station).join(', ')}`);
    if (n.notams && d.notamsNew.length) msgs.push(`${d.notamsNew.length} new NOTAM${d.notamsNew.length > 1 ? 's' : ''}`);
    if (!msgs.length) return;
    const text = `${b.title}: ${msgs.join('; ')}`;
    if (n.browser && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
      try { new Notification('Clearway briefing update', { body: text, tag: 'cw-' + b.id, icon: 'icons/icon.svg' }); } catch {}
    } else U.toast(text, 4200);
  };

  // ---------- push (live server only) ----------
  // Push subscriptions belong to one device, so their state is read from the browser, not from synced settings.
  const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
  CW.push = {
    supported: () => CW.MODE === 'live' && !!CW.state.health?.providers?.push && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    // iPhone and iPad only offer web push to apps added to the Home Screen.
    needsInstall: () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !('PushManager' in window) && !matchMedia('(display-mode: standalone)').matches,
    async current() {
      if (!CW.push.supported()) return null;
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? reg.pushManager.getSubscription() : null;
    },
    async enable() {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error('Notifications were not allowed. You can change this in your browser or system settings.');
      const reg = await navigator.serviceWorker.ready;
      const key = await CW.api.pushKey();
      let sub = await reg.pushManager.getSubscription();
      if (sub && sub.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== key.replace(/=+$/, '')) { await sub.unsubscribe(); sub = null; }
      sub = sub || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
      await CW.api.pushSubscribe(sub.toJSON());
      return sub;
    },
    async disable() {
      const sub = await CW.push.current();
      if (!sub) return;
      await CW.api.pushUnsubscribe(sub.endpoint).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    },
  };

  async function backgroundCheck() {
    const s = U.settings();
    if (!CW.state.user || !navigator.onLine || CW.MODE === 'preview') return;
    let items;
    try { ({ items } = await CW.api.listBriefings()); } catch { return; }
    const now = Date.now();
    for (const meta of items.filter((x) => x.saved && x.request?.start > now - 3600e3 && x.request.start < now + 24 * 3600e3)) {
      try {
        const { briefing: b } = await CW.api.getBriefing(meta.id);
        const last = b.versions.at(-1);
        const age = now - Date.parse(last.retrievedAt);
        if (s.autoRefresh && age > 14 * 6e4) {
          await CW.bstore.refresh(b);
          app.notifyChanges(b, B.diff(b.versions.at(-2), b.versions.at(-1)));
        } else if (s.notify.expiring && age > 90 * 6e4 && b.request.start - now < 3 * 3600e3) {
          U.toast(`${b.title}: briefing data is ${Math.round(age / 6e4)} min old. Refresh before flight.`, 5000);
        }
      } catch {}
    }
    if (CW.state.currentBriefing && location.hash === '#b-' + CW.state.currentBriefing) app.route();
  }

  // ---------- boot ----------
  async function boot() {
    U.applyTheme();
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', U.applyTheme);
    window.addEventListener('online', () => { CW.state.online = true; ui.status(); U.toast('Back online'); });
    window.addEventListener('offline', () => { CW.state.online = false; ui.status(); U.toast('Offline: saved briefings remain available'); });
    window.addEventListener('hashchange', app.route);
    if (CW.MODE === 'live' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (CW.MODE === 'preview' && !CW.sample) await new Promise((res) => { const s = document.createElement('script'); s.src = 'js/sample.js'; s.onload = res; s.onerror = res; document.head.appendChild(s); });
    try { CW.state.health = await CW.api.health(); } catch { CW.state.health = null; }
    CW.state.user = await CW.api.me().catch(() => null);
    if (CW.state.user) {
      U.store.set('lastUser', CW.state.user);
      if (CW.state.user.settings && Object.keys(CW.state.user.settings).length) U.setSettings(CW.state.user.settings);
      if (CW.MODE === 'preview') await seedPreview();
    }
    app.route();
    setInterval(backgroundCheck, 15 * 6e4);
  }
  boot();
}
