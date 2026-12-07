// AI briefing assistant: answers questions in the context of a selected briefing.
{
  const U = CW.u, ui = CW.ui, B = CW.brief, t = CW.t;
  const V = CW.views;
  const esc = U.esc;
  const SUGGEST = [
    'What should I pay particular attention to in this briefing?',
    'Summarize the relevant weather information.',
    'What are the most important NOTAMs?',
    'Explain the departure METAR in plain English.',
    'What does the destination TAF mean for my arrival time?',
    'What weather changes are expected during my time window?',
    'Compare the weather at my selected airports.',
  ];

  // Minimal, safe markdown: everything is escaped first.
  const md = (src) => {
    const lines = esc(src).split('\n');
    let out = '', list = null;
    const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    const close = () => { if (list) { out += `</${list}>`; list = null; } };
    for (const raw of lines) {
      const l = raw.trimEnd();
      let m;
      if ((m = /^\s*[-*•]\s+(.*)/.exec(l))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; }
      else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; }
      else if ((m = /^#{1,4}\s+(.*)/.exec(l))) { close(); out += `<p><b>${inline(m[1])}</b></p>`; }
      else if (!l.trim()) close();
      else { close(); out += `<p>${inline(l)}</p>`; }
    }
    close();
    return out;
  };

  V.assistant = async (main, { id } = {}) => {
    ui.topbar({ title: t('assistant') });
    main.innerHTML = ui.loading(2);
    let list = [];
    try { list = (await CW.api.listBriefings()).items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)); } catch {}
    const sel = id === 'none' ? '' : id || CW.state.currentBriefing || list.find((b) => b.saved)?.id || list[0]?.id || '';
    let model = null, briefing = null;
    if (sel) {
      try { const r = await CW.api.getBriefing(sel); briefing = r.briefing; const v = briefing.versions.at(-1); model = B.compile(briefing.request, v, briefing.versions.at(-2) || null); model.cached = r.offline; } catch {}
    }
    const key = 'chat.' + (briefing?.id || 'general');
    let msgs = U.store.get(key, []);
    const configured = CW.state.health?.providers?.assistant !== false;
    let ctrl = null;

    main.innerHTML = `<div class="stack" style="max-width:860px">
      <div class="card pad stack-s">
        <label class="field"><span>Briefing in context</span>
          <select class="input" id="as-ctx"><option value="">No briefing (general aviation questions)</option>${list.map((b) => `<option value="${esc(b.id)}" ${b.id === briefing?.id ? 'selected' : ''}>${esc(b.title)} · ${esc(U.fmtDT(b.request?.start))}</option>`).join('')}</select></label>
        ${model ? `<p class="tiny muted">Using data retrieved ${esc(U.fmtDT(model.version.retrievedAt))} (${esc(U.ago(model.version.retrievedAt))}).${model.sample ? ' <span class="tag amber">Sample data</span>' : ''}${model.cached ? ' <span class="tag amber">Cached copy</span>' : ''} <a href="#b-${esc(briefing.id)}">Open briefing</a></p>` : '<p class="tiny muted">Without a briefing, the assistant has no current weather or NOTAM data and will say so.</p>'}
      </div>
      <div class="notice blue">${U.icon('sparkle')}<div>Answers are AI-generated interpretations of the briefing data. Official text is quoted where used. The assistant never replaces official sources or your decision as pilot in command.</div></div>
      ${configured ? '' : `<div class="notice amber">${U.icon('alert')}<div>The assistant is not configured on this server.</div></div>`}
      <div class="chat" id="chat"></div>
      <div class="chips" id="sugg">${SUGGEST.map((s) => `<button class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <form class="composer" id="comp"><label class="sr" for="q">Ask about this briefing</label><textarea id="q" rows="1" placeholder="Ask about weather, NOTAMs or anything in this briefing" ${configured ? '' : 'disabled'}></textarea>
        <button class="icon-btn" id="stop" type="button" aria-label="Stop" hidden>${U.icon('x')}</button>
        <button class="btn primary" type="submit" aria-label="Send" ${configured ? '' : 'disabled'}>${U.icon('send')}</button></form>
      ${msgs.length ? '<button class="linkbtn" id="clear" style="justify-self:start">Clear conversation</button>' : ''}
    </div>`;

    const chat = U.$('#chat', main);
    const bubble = (m, i) => m.role === 'user' ? `<div class="msg-u">${esc(m.content)}</div>`
      : `<div class="msg-a"><div class="ai-label">${U.icon('sparkle')}AI interpretation${m.at ? ` · ${esc(U.fmtT(m.at))}` : ''}</div><div class="ai-body">${m.error ? `<p style="color:var(--red)">${esc(m.content)}</p>` : md(m.content) || '<p class="typing"></p>'}${m.notice ? `<p class="tiny muted">${esc(m.notice)}</p>` : ''}</div>${!m.error && m.content && m !== pending ? `<div class="ai-foot"><button class="linkbtn tiny" data-report="${i}">${m.reported ? 'Reported' : 'Report this answer'}</button></div>` : ''}</div>`;
    let pending = null;
    const draw = () => { chat.innerHTML = msgs.map(bubble).join(''); U.$('#sugg', main).hidden = msgs.length > 0; };
    draw();

    const send = async (q) => {
      q = q.trim();
      if (!q || ctrl) return;
      msgs.push({ role: 'user', content: q });
      const ans = { role: 'assistant', content: '', at: Date.now() };
      msgs.push(ans);
      pending = ans;
      draw();
      chat.lastElementChild.scrollIntoView({ block: 'end' });
      ctrl = new AbortController();
      U.$('#stop', main).hidden = false;
      const context = model ? B.toText(model, { forAssistant: true }) : 'No briefing is selected. No current weather, NOTAM or airport data is available in this conversation.';
      const body = chat.lastElementChild.querySelector('.ai-body');
      try {
        const r = await CW.api.ask({
          context, signal: ctrl.signal,
          messages: msgs.filter((m) => !m.error && m !== ans).map((m) => ({ role: m.role, content: m.content })),
          onText: (text) => { ans.content = text; body.innerHTML = md(text) + '<span class="typing"></span>'; },
        });
        ans.content = r.text || ans.content; ans.notice = r.notice;
      } catch (e) {
        if (e.name === 'AbortError') ans.notice = 'Stopped.';
        else { ans.content = e.message; ans.error = true; }
      }
      ctrl = null;
      pending = null;
      U.$('#stop', main).hidden = true;
      U.store.set(key, msgs.slice(-30));
      draw();
    };

    // Lets pilots flag wrong, unsafe or offensive AI answers for review by the operator.
    const report = async (i) => {
      const ans = msgs[i];
      if (!ans || ans.reported) return;
      const q = [...msgs.slice(0, i)].reverse().find((m) => m.role === 'user');
      const reason = await ui.confirm({ title: 'Report this answer', text: 'Tell us what is wrong, for example incorrect, misleading, unsafe or offensive. Your question and this answer are sent to the operator of this service for review.', ok: 'Send report', input: { label: 'What is wrong?', value: '' } });
      if (reason == null) return;
      try {
        await CW.api.reportAnswer({ question: q?.content || '', answer: ans.content, reason: reason.trim(), briefingId: briefing?.id || null });
        ans.reported = true; U.store.set(key, msgs.slice(-30)); draw(); U.toast(CW.MODE === 'preview' ? 'Report saved on this device (preview mode).' : 'Thanks. The report was sent.');
      } catch (x) { U.toast(x.message || 'Could not send the report'); }
    };

    U.$('#comp', main).onsubmit = (e) => { e.preventDefault(); const q = U.$('#q', main); send(q.value); q.value = ''; q.style.height = ''; };
    U.$('#q', main).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); U.$('#comp', main).requestSubmit(); } });
    U.$('#q', main).addEventListener('input', (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'; });
    U.$('#stop', main).onclick = () => ctrl?.abort();
    main.onclick = (e) => {
      const s = e.target.closest('[data-q]');
      if (s) send(s.dataset.q);
      const rep = e.target.closest('[data-report]');
      if (rep) { report(+rep.dataset.report); return; }
      if (e.target.closest('#clear')) { msgs = []; U.store.del(key); draw(); e.target.remove(); }
    };
    U.$('#as-ctx', main).onchange = (e) => { location.hash = '#assistant-' + (e.target.value || 'none'); };
    if (CW.state.ask) { const q = CW.state.ask; CW.state.ask = null; send(q); }
  };
}
