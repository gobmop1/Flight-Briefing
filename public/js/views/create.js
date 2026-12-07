// New briefing: flight type, rules, airports, time window. Selections only decide which information is retrieved.
{
  const U = CW.u, ui = CW.ui, t = CW.t;
  const V = CW.views;
  const DUR = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360];

  V.new = async (main) => {
    ui.topbar({ title: t('newBriefing'), back: '#briefings' });
    const st = U.settings();
    const draft = CW.state.draft || {};
    CW.state.draft = null;
    const nextQuarter = () => { const n = Date.now() + 60 * 6e4; return n - (n % (15 * 6e4)) + 15 * 6e4; };
    const f = {
      type: draft.type || st.defaultType, rules: draft.rules || st.defaultRules,
      dep: draft.dep || null, dest: draft.dest || null, alts: draft.alts || [], enroute: draft.enroute || [],
      start: draft.start || nextQuarter(), durationMin: draft.durationMin || (draft.type === 'local' || st.defaultType === 'local' ? 60 : 90),
      area: draft.area || { text: '', radiusNm: 25 }, sections: draft.sections || st.sections,
    };
    const names = {};
    const nameOf = async (id) => { if (!id) return ''; if (!(id in names)) names[id] = (await ui.airportInfo(id))?.name || 'Not in airport database'; return names[id]; };

    const slot = (key, label, id, opts = {}) => `<div class="field"><span>${U.esc(label)}${opts.optional ? ' <span class="hint">(optional)</span>' : ''}</span>
      <button type="button" class="ap-slot ${id ? '' : 'empty'}" data-slot="${key}">
        ${id ? `<span class="id">${U.esc(id)}</span><span class="grow"><span style="display:block" data-name="${U.esc(id)}">…</span></span>${U.icon('edit')}` : `${U.icon('search')}<span class="grow">${U.esc(opts.placeholder || 'Select airport')}</span>`}
      </button></div>`;
    const multi = (key, label, ids, hint) => `<div class="field"><span>${U.esc(label)} <span class="hint">(optional)</span></span>
      <div class="chips">${ids.map((id) => `<span class="chip" aria-pressed="true">${U.esc(id)}<span class="x" role="button" tabindex="0" data-rm="${key}:${U.esc(id)}" aria-label="Remove ${U.esc(id)}">${U.icon('x')}</span></span>`).join('')}
      <button type="button" class="chip" data-multi="${key}">${U.icon('plus')}Add</button></div>${hint ? `<span class="hint">${U.esc(hint)}</span>` : ''}</div>`;

    const draw = async () => {
      const local = f.type === 'local';
      main.innerHTML = `<form id="cf" class="form-grid cols" novalidate>
        <div class="stack">
          <section class="card pad stack">
            <div class="row between"><h2>Flight</h2></div>
            <div class="grid-2">
              <div class="seg full" role="group" aria-label="Flight type"><button type="button" data-type="xc" aria-pressed="${!local}">Cross-country</button><button type="button" data-type="local" aria-pressed="${local}">Local</button></div>
              <div class="seg full" role="group" aria-label="Flight rules"><button type="button" data-rules="VFR" aria-pressed="${f.rules === 'VFR'}">VFR</button><button type="button" data-rules="IFR" aria-pressed="${f.rules === 'IFR'}">IFR</button></div>
            </div>
            ${slot('dep', local ? 'Base airport' : t('departure'), f.dep)}
            ${local ? '' : slot('dest', t('destination'), f.dest)}
            ${local ? `<div class="grid-2"><label class="field"><span>Operating area <span class="hint">(optional)</span></span><input class="input" id="area" maxlength="80" placeholder="e.g. training area north of the field" value="${U.esc(f.area.text)}"></label>
              <label class="field"><span>Area radius</span><select class="input" id="radius">${[10, 15, 25, 40, 60].map((r) => `<option value="${r}" ${f.area.radiusNm === r ? 'selected' : ''}>${U.esc(U.fmtDist(r))}</option>`).join('')}</select></label></div>` : ''}
            ${local ? '' : multi('alts', t('alternates'), f.alts)}
            ${multi('enroute', local ? 'Nearby airports' : t('enroute'), f.enroute, local ? 'Airports in or near your operating area to include.' : 'Airports along the way whose weather and NOTAMs you want to see.')}
          </section>
        </div>
        <div class="stack">
          <section class="card pad stack">
            <h2>When</h2>
            <label class="field"><span>${local ? 'Start' : 'Departure'} (${st.time === 'utc' ? 'UTC' : 'local time'})</span><input class="input" id="start" type="datetime-local" value="${U.toInput(f.start)}" required></label>
            <label class="field"><span>${local ? 'Duration' : 'Estimated flight time'}</span><select class="input" id="dur">${DUR.map((d) => `<option value="${d}" ${f.durationMin === d ? 'selected' : ''}>${U.esc(U.dur(d))}</option>`).join('')}</select></label>
            <p class="hint" id="win"></p>
          </section>
          <section class="card pad stack">
            <h2>Include</h2>
            <div class="chips">${CW.brief.SECTIONS.filter(([k]) => k !== 'overview').map(([k, label]) => `<button type="button" class="chip" data-sec="${k}" aria-pressed="${f.sections.includes(k)}">${U.esc(t(label))}</button>`).join('')}</div>
            <p class="hint">You can switch sections on and off later in the briefing.</p>
          </section>
          ${CW.MODE === 'preview' ? '<p class="hint">Preview sample weather and NOTAMs exist for EGKB, LFAT, EGMD, KSQL, KMRY and KSNS. Other airports show how missing data is reported.</p>' : ''}
          <p class="err" hidden></p>
          <div class="sticky-cta"><button class="btn primary block" type="submit" style="min-height:52px;font-size:16px">${U.esc(t('generate'))}</button></div>
        </div>
      </form>`;
      U.$$('[data-name]', main).forEach(async (el) => (el.textContent = await nameOf(el.dataset.name)));
      showWindow();
    };
    const showWindow = () => {
      const w = U.$('#win', main);
      if (!w) return;
      const end = f.start + f.durationMin * 6e4;
      w.textContent = `Briefing window ${U.fmtDT(f.start)} to ${U.fmtT(end)}. ${f.start < Date.now() - 30 * 6e4 ? 'This time is in the past.' : f.start - Date.now() > 30 * 3600e3 ? 'More than 30 h ahead: forecasts may not cover it yet.' : ''}`;
    };
    const err = (m) => { const e = U.$('.err', main); e.textContent = m || ''; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center' }); };

    main.onclick = async (e) => {
      const ty = e.target.closest('[data-type]'), ru = e.target.closest('[data-rules]'), sl = e.target.closest('[data-slot]');
      const mu = e.target.closest('[data-multi]'), rm = e.target.closest('[data-rm]'), sec = e.target.closest('[data-sec]');
      if (ty) { f.type = ty.dataset.type; if (f.type === 'local') { f.dest = null; f.alts = []; } return draw(); }
      if (ru) { f.rules = ru.dataset.rules; U.$$('[data-rules]', main).forEach((b) => b.setAttribute('aria-pressed', b === ru)); return; }
      if (sec) { const k = sec.dataset.sec; f.sections = f.sections.includes(k) ? f.sections.filter((x) => x !== k) : [...f.sections, k]; sec.setAttribute('aria-pressed', f.sections.includes(k)); return; }
      if (sl) {
        const key = sl.dataset.slot;
        const id = await ui.pickAirport({ title: key === 'dep' ? (f.type === 'local' ? 'Base airport' : 'Departure airport') : 'Destination airport', exclude: [] });
        if (id) { f[key] = id; draw(); }
        return;
      }
      if (mu) {
        const key = mu.dataset.multi;
        const ids = await ui.pickAirport({ title: key === 'alts' ? 'Alternate airports' : f.type === 'local' ? 'Nearby airports' : 'En-route airports', multi: true, selected: f[key], exclude: [f.dep, f.dest].filter(Boolean) });
        if (ids) { f[key] = ids.slice(0, 8); draw(); }
        return;
      }
      if (rm) { const [key, id] = rm.dataset.rm.split(':'); f[key] = f[key].filter((x) => x !== id); draw(); }
    };
    main.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-rm]')) { e.preventDefault(); e.target.click(); } };
    main.oninput = (e) => {
      if (e.target.id === 'start') { const v = U.fromInput(e.target.value); if (!isNaN(v)) { f.start = v; showWindow(); } }
      if (e.target.id === 'dur') { f.durationMin = +e.target.value; showWindow(); }
      if (e.target.id === 'area') f.area.text = e.target.value;
      if (e.target.id === 'radius') f.area.radiusNm = +e.target.value;
    };
    main.onsubmit = async (e) => {
      e.preventDefault();
      err();
      if (!f.dep) return err(f.type === 'local' ? 'Select your base airport.' : 'Select a departure airport.');
      if (f.type === 'xc' && !f.dest) return err('Select a destination airport, or choose Local for a flight that returns to the same airport.');
      if (isNaN(f.start)) return err('Enter a valid date and time.');
      const all = CW.brief.airportList({ ...f });
      if (all.length > 12) return err('A briefing can include up to 12 airports.');
      const req = { type: f.type, rules: f.rules, dep: f.dep, dest: f.type === 'local' ? null : f.dest, alts: f.type === 'local' ? [] : f.alts, enroute: f.enroute, start: f.start, durationMin: f.durationMin, area: f.type === 'local' ? { ...f.area } : null, sections: f.sections };
      CW.views.generating(main, req);
    };
    draw();
  };

  // progress screen while data is retrieved
  V.generating = async (main, req, opts = {}) => {
    ui.topbar({ title: 'Preparing briefing', back: '#briefings' });
    const steps = ['Airport information', 'METAR and TAF', 'SIGMET, AIRMET and pilot reports', 'Winds aloft', 'NOTAMs', 'Airspace'];
    main.innerHTML = `<div class="card pad" style="max-width:560px;margin:4vh auto 0"><h2 style="margin-bottom:6px">${U.esc(CW.brief.title(req))}</h2>
      <p class="muted small" style="margin-bottom:18px">Retrieving the latest information for ${CW.brief.airportList(req).length} airport${CW.brief.airportList(req).length > 1 ? 's' : ''}.</p>
      <div class="progress">${steps.map((s) => `<div class="step"><span class="spinner"></span>${U.esc(s)}</div>`).join('')}</div><p class="err" hidden style="margin-top:16px"></p></div>`;
    try {
      const b = await CW.bstore.generate(req, opts);
      U.$$('.step', main).forEach((s) => { s.classList.add('done'); s.innerHTML = U.icon('info').replace('class="i"', 'class="i" style="color:var(--green)"') + s.textContent; });
      location.hash = '#b-' + b.id;
    } catch (e) {
      const el = U.$('.err', main);
      el.hidden = false;
      el.innerHTML = `${U.esc(e.message)} <a href="#new">Back to the form</a>`;
      U.$$('.spinner', main).forEach((s) => s.remove());
    }
  };
}
