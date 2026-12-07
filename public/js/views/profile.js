// Profile, preferences, favourites, notifications, account.
{
  const U = CW.u, ui = CW.ui, t = CW.t;
  const V = CW.views;
  const esc = U.esc;

  const select = (id, value, opts) => `<select class="input" id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const row = (title, sub, control, forId) => `<div class="set-row"><div class="grow"><div>${forId ? `<label for="${forId}">${esc(title)}</label>` : esc(title)}</div>${sub ? `<div class="tiny muted">${esc(sub)}</div>` : ''}</div>${control}</div>`;
  const sw = (id, on, label) => `<span class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} aria-label="${esc(label)}"><span></span></span>`;

  // Resize an image file to a 256px square JPEG data URL.
  const avatarFrom = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => reject(new Error('That file could not be read as an image.'));
    img.src = URL.createObjectURL(file);
  });

  V.profile = async (main) => {
    ui.topbar({ title: t('profile') });
    const u = CW.state.user || {};
    const s = U.settings();
    const R = { EASA: 'EASA (Europe)', FAA: 'FAA (United States)', ICAO: 'Other ICAO authority' };
    main.innerHTML = `<div class="stack-l" style="max-width:820px">
      <section class="card pad"><div class="row" style="gap:18px;align-items:center">
        <div style="position:relative">${ui.avatar(u)}</div>
        <div class="grow"><h2>${esc(u.name || 'Pilot')}</h2><p class="muted small">${esc(u.email || '')}${u.createdAt ? ' · member since ' + esc(U.fmtD(u.createdAt, { tz: 'local' })) : ''}</p>
          <div class="row" style="margin-top:10px"><label class="btn sm" for="av-file">${U.icon('user')}Change picture</label><input type="file" id="av-file" accept="image/png,image/jpeg,image/webp" class="sr">${u.avatar ? '<button class="btn sm ghost" id="av-rm">Remove</button>' : ''}</div></div></div>
        <form id="pf" class="grid-2" style="margin-top:18px" novalidate>
          <label class="field"><span>Name</span><input class="input" id="p-name" value="${esc(u.name || '')}" autocomplete="name"></label>
          <label class="field"><span>Email</span><input class="input" id="p-email" type="email" value="${esc(u.email || '')}" autocomplete="email"></label>
          <div class="row"><button class="btn primary" type="submit">Save profile</button><span class="err" id="p-err" hidden></span></div>
        </form></section>

      <section><div class="sec-title"><h2>Aviation region</h2></div><div class="card">
        ${row('Authority', 'Adapts terminology, units and where the app points you for official information.', select('s-region', s.region, Object.entries(R)), 's-region')}
        <p class="tiny muted" style="padding:0 18px 14px">${esc(s.region === 'FAA' ? 'Altimeter in inHg, visibility in statute miles, Chart Supplement references, FAA official sources.' : s.region === 'EASA' ? 'QNH in hPa, visibility in metres and kilometres, AIP references, national AIS and MET services.' : 'ICAO conventions: QNH in hPa, visibility in metres, AIP of the State of operation.')}</p></div></section>

      <section><div class="sec-title"><h2>Preferences</h2></div><div class="card">
        ${row('Appearance', '', select('s-theme', s.theme, [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]), 's-theme')}
        ${row('Times', 'Times in briefings and forms', select('s-time', s.time, [['utc', 'UTC (Z)'], ['local', 'Local time']]), 's-time')}
        ${row('Units', s.units === 'aviation' ? 'Knots, feet, and region pressure/visibility units' : '', select('s-units', s.units, [['aviation', 'Aviation standard'], ['metric', 'Metric'], ['imperial', 'Imperial']]), 's-units')}
        ${row('Briefing format', 'How briefings open', select('s-format', s.format, [['concise', t('concise')], ['comprehensive', t('comprehensive')]]), 's-format')}
        ${row('Default flight type', '', select('s-type', s.defaultType, [['xc', 'Cross-country'], ['local', 'Local']]), 's-type')}
        ${row('Default flight rules', '', select('s-rules', s.defaultRules, [['VFR', 'VFR'], ['IFR', 'IFR']]), 's-rules')}
        ${row('Language', 'Original aviation text is never translated', select('s-lang', s.lang, CW.LANGS), 's-lang')}
      </div></section>

      <section><div class="sec-title"><h2>Favourite airports</h2></div><div class="card pad">
        <div class="chips" id="favs">${ui.favorites().map((f) => `<span class="chip" aria-pressed="true">${U.icon('star-f')}${esc(f)}<span class="x" role="button" tabindex="0" data-unfav="${esc(f)}" aria-label="Remove ${esc(f)}">${U.icon('x')}</span></span>`).join('')}<button class="chip" id="fav-add">${U.icon('plus')}Add</button></div>
        <p class="hint" style="margin-top:10px">Favourites appear first in airport search and as quick starts on the Briefings tab.</p></div></section>

      <section><div class="sec-title"><h2>Notifications</h2></div><div class="card">
        ${row('Significant changes in saved briefings', 'Flight category changes and new significant items', sw('n-changes', s.notify.changes, 'Significant changes'))}
        ${row('Newly issued NOTAMs', 'For airports in your saved briefings', sw('n-notams', s.notify.notams, 'New NOTAMs'))}
        ${row('Updated weather observations', 'New METAR or SPECI', sw('n-metar', s.notify.metar, 'Updated observations'))}
        ${row('Forecast changes', 'Amended or new TAF', sw('n-taf', s.notify.taf, 'Forecast changes'))}
        ${row('Expiring information', 'When briefing data becomes outdated before your flight', sw('n-expiring', s.notify.expiring, 'Expiring information'))}
        ${row('Check saved briefings automatically', 'Every 15 minutes while Clearway is open, for flights in the next 24 h', sw('n-auto', s.autoRefresh, 'Automatic checks'))}
        ${CW.push.supported()
          ? row('Push notifications on this device', 'Alerts about saved briefings for flights in the next 24 h, also when Clearway is closed. Uses the preferences above.', `<span class="row" style="gap:10px"><button class="btn sm" id="push-test" hidden>Test</button>${sw('n-push', false, 'Push notifications on this device')}</span>`)
          : row('Device notifications', CW.push.needsInstall() ? 'On iPhone and iPad, add Clearway to your Home Screen (Share, Add to Home Screen) to receive notifications when it is closed. Until then alerts show while it is open.' : 'Show alerts outside the app window while Clearway is open, when allowed by your browser', sw('n-browser', s.notify.browser, 'Device notifications'))}
      </div></section>

      <section><div class="sec-title"><h2>Offline and data</h2></div><div class="card">
        ${row('Briefings stored on this device', `${Object.keys(CW.api.cache.list()).length} briefing(s) available offline. Cached data is always labelled with its retrieval time.`, '<button class="btn sm" id="clear-cache">Clear</button>')}
      </div></section>

      <section><div class="sec-title"><h2>Account</h2></div><div class="card">
        <button class="li" id="a-pass">${U.icon('edit')}<span class="grow">Change password</span>${U.icon('chev')}</button>
        <button class="li" id="a-out" style="border-top:1px solid var(--line)">${U.icon('back')}<span class="grow">${esc(t('signOut'))}</span></button>
        <button class="li" id="a-del" style="border-top:1px solid var(--line);color:var(--red)">${U.icon('trash')}<span class="grow">Delete account</span></button>
      </div></section>

      <section class="small muted stack-s"><h3 style="color:var(--ink)">About the data</h3>
        <p>Observations, forecasts, SIGMETs, G-AIRMETs and pilot reports: NOAA Aviation Weather Center. NOTAMs: FAA NOTAM API, where configured. Winds aloft: Open-Meteo numerical model data (guidance only). Airport reference: OurAirports. Airspace: openAIP, where configured. Sun times are computed.</p>
        <p>Clearway is a briefing and situational awareness aid. It does not plan routes, fuel, weight and balance or performance, and does not replace official aviation information or your judgement as pilot in command.</p>
        ${CW.MODE === 'live' ? '<p><a href="/privacy" target="_blank" rel="noopener">Privacy policy</a> · <a href="/delete-account" target="_blank" rel="noopener">Deleting your account</a></p>' : ''}
        ${CW.MODE === 'preview' ? '<p><b>Preview mode:</b> not connected to data sources; all briefing content is illustrative sample data.</p>' : ''}
      </section></div>`;

    if (U.$('#n-push', main)) CW.push.current().then((sub) => { const t = U.$('#n-push', main); if (!t) return; t.checked = !!sub && Notification.permission === 'granted'; U.$('#push-test', main).hidden = !t.checked; }).catch(() => {});

    const saveSettings = async (patch) => {
      const next = U.setSettings(patch);
      try { CW.state.user = await CW.api.updateMe({ settings: next }); } catch {}
    };
    main.onchange = async (e) => {
      const id = e.target.id;
      const map = { 's-region': 'region', 's-theme': 'theme', 's-time': 'time', 's-units': 'units', 's-format': 'format', 's-type': 'defaultType', 's-rules': 'defaultRules', 's-lang': 'lang' };
      if (map[id]) { await saveSettings({ [map[id]]: e.target.value }); U.toast('Preference saved'); if (id === 's-lang') { CW.app.rebuildShell(); } V.profile(main); return; }
      const nmap = { 'n-changes': 'changes', 'n-notams': 'notams', 'n-metar': 'metar', 'n-taf': 'taf', 'n-expiring': 'expiring' };
      if (nmap[id]) return saveSettings({ notify: { [nmap[id]]: e.target.checked } });
      if (id === 'n-auto') return saveSettings({ autoRefresh: e.target.checked });
      if (id === 'n-push') {
        e.target.disabled = true;
        try {
          if (e.target.checked) { await CW.push.enable(); U.toast('Push notifications are on for this device'); }
          else { await CW.push.disable(); U.toast('Push notifications are off for this device'); }
        } catch (x) { e.target.checked = !e.target.checked; U.toast(x.message || 'Could not change notifications'); }
        e.target.disabled = false;
        U.$('#push-test', main).hidden = !e.target.checked;
        return;
      }
      if (id === 'n-browser') {
        if (e.target.checked) {
          let perm = 'denied';
          try { perm = 'Notification' in window ? await Notification.requestPermission() : 'unsupported'; } catch {}
          if (perm !== 'granted') { e.target.checked = false; U.toast(perm === 'unsupported' ? 'This browser does not support notifications here' : 'Notifications were not allowed'); return; }
        }
        return saveSettings({ notify: { browser: e.target.checked } });
      }
      if (id === 'av-file' && e.target.files[0]) {
        try { const data = await avatarFrom(e.target.files[0]); CW.state.user = await CW.api.updateMe({ avatar: data }); U.toast('Picture updated'); V.profile(main); }
        catch (x) { U.toast(x.message); }
      }
    };
    U.$('#pf').onsubmit = async (e) => {
      e.preventDefault();
      const err = U.$('#p-err');
      try { CW.state.user = await CW.api.updateMe({ name: U.$('#p-name').value, email: U.$('#p-email').value }); err.hidden = true; U.toast('Profile saved'); V.profile(main); }
      catch (x) { err.textContent = x.message; err.hidden = false; }
    };
    main.onclick = async (e) => {
      const el = (s) => e.target.closest(s);
      if (el('#push-test')) {
        try { const r = await CW.api.pushTest(); U.toast(r.sent ? 'Test notification sent' : 'No device received it. Turn notifications off and on again.'); } catch (x) { U.toast(x.message); }
        return;
      }
      if (el('#av-rm')) { CW.state.user = await CW.api.updateMe({ avatar: null }); V.profile(main); }
      if (el('[data-unfav]')) { await ui.toggleFavorite(el('[data-unfav]').dataset.unfav); V.profile(main); }
      if (el('#fav-add')) { const ids = await ui.pickAirport({ title: 'Add favourite airports', multi: true, selected: [] }); if (ids?.length) { for (const id of ids) if (!ui.favorites().includes(id)) await ui.toggleFavorite(id); V.profile(main); } }
      if (el('#clear-cache')) { if (await ui.confirm({ title: 'Clear offline copies?', text: CW.MODE === 'preview' ? 'In preview mode briefings live only on this device, so this deletes them.' : 'Briefings stay in your account; only copies stored on this device are removed.', ok: 'Clear' })) { CW.api.cache.clear(); U.toast('Cleared'); V.profile(main); } }
      if (el('#a-pass')) {
        ui.sheet({
          title: 'Change password',
          body: `<form id="cp" class="stack" novalidate><label class="field"><span>Current password</span><input class="input" type="password" id="cp-a" autocomplete="current-password" autofocus></label><label class="field"><span>New password</span><input class="input" type="password" id="cp-b" autocomplete="new-password"><span class="hint">At least 10 characters. Other devices will be signed out.</span></label><p class="err" hidden></p><button class="btn primary" type="submit">Change password</button></form>`,
          onMount: (sh, close) => { U.$('#cp', sh).onsubmit = async (ev) => { ev.preventDefault(); try { await CW.api.changePassword(U.$('#cp-a', sh).value, U.$('#cp-b', sh).value); close(); U.toast('Password changed'); } catch (x) { const er = U.$('.err', sh); er.textContent = x.message; er.hidden = false; } }; },
        });
      }
      if (el('#a-out')) { await CW.api.logout().catch(() => {}); CW.app.signedOut(); }
      if (el('#a-del')) {
        const pw = await ui.confirm({ title: 'Delete your account?', text: 'This permanently deletes your account, saved briefings, favourites and settings. This cannot be undone.', ok: 'Delete account', danger: true, input: { label: 'Enter your password to confirm', type: 'password', autocomplete: 'current-password' } });
        if (pw == null) return;
        try { await CW.api.deleteMe(pw); U.toast('Account deleted'); CW.app.signedOut(); } catch (x) { U.toast(x.message); }
      }
    };
    main.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-unfav]')) { e.preventDefault(); e.target.click(); } };
  };
}
