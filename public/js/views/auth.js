// Sign in, create account, forgot password, reset password.
{
  const U = CW.u, ui = CW.ui;
  const V = CW.views;
  const brand = `<div class="brand"><span class="brand-mark"><svg width="18" height="18" viewBox="0 0 512 512"><path d="M96 330h320" stroke="#8fb3d9" stroke-width="40" stroke-linecap="round"/><path d="M256 104l92 178H164z" fill="#f3f1ec"/></svg></span>Clearway</div>`;
  const frame = (inner) => {
    U.$('#app').innerHTML = `${CW.MODE === 'preview' ? '<div class="preview-banner"><b>Preview</b> Accounts and briefings are stored only in this browser. Sample data only.</div>' : ''}<div class="auth"><div class="auth-card">${brand}${inner}</div></div>`;
    U.$('#app input')?.focus();
  };
  const busy = (form, on) => { const b = U.$('button[type=submit]', form); b.disabled = on; b.innerHTML = on ? '<span class="spinner"></span>' : b.dataset.label; };
  const err = (form, msg) => { const e = U.$('.err', form); e.textContent = msg || ''; e.hidden = !msg; };
  const signedIn = (user) => { CW.state.user = user; U.store.set('lastUser', user); CW.app.afterSignIn(); };

  V.login = () => {
    frame(`<h1>Sign in</h1><p class="muted" style="margin-bottom:24px">Weather, NOTAMs and airport information for your flight, in one briefing.</p>
      <form id="f" class="stack" novalidate>
        <label class="field"><span>Email</span><input class="input" id="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field"><span>Password</span><input class="input" id="password" type="password" autocomplete="current-password" required></label>
        <p class="err" hidden></p>
        <button class="btn primary block" type="submit" data-label="Sign in">Sign in</button>
        <div class="row between"><a class="linkbtn" href="#forgot">Forgot password?</a><a class="linkbtn" href="#signup">Create account</a></div>
      </form>`);
    const f = U.$('#f');
    f.onsubmit = async (e) => {
      e.preventDefault(); err(f); busy(f, true);
      try { signedIn(await CW.api.login({ email: U.$('#email').value, password: U.$('#password').value })); }
      catch (x) { err(f, x.message); busy(f, false); }
    };
  };

  V.signup = () => {
    frame(`<h1>Create account</h1><p class="muted" style="margin-bottom:24px">Save briefings, favourite airports and preferences across your devices.</p>
      <form id="f" class="stack" novalidate>
        <label class="field"><span>Name</span><input class="input" id="name" autocomplete="name"></label>
        <label class="field"><span>Email</span><input class="input" id="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field"><span>Password</span><input class="input" id="password" type="password" autocomplete="new-password" minlength="10" required><span class="hint">At least 10 characters.</span></label>
        <p class="err" hidden></p>
        <button class="btn primary block" type="submit" data-label="Create account">Create account</button>
        <p class="tiny muted">Clearway is a briefing and situational awareness aid. It does not replace official aviation information or your judgement as pilot in command.${CW.MODE === 'live' ? ' By creating an account you agree to the <a href="/privacy" target="_blank" rel="noopener">privacy policy</a>.' : ''}</p>
        <div class="divider">Already have an account?</div>
        <a class="btn block" href="#login">Sign in</a>
      </form>`);
    const f = U.$('#f');
    f.onsubmit = async (e) => {
      e.preventDefault(); err(f);
      if (U.$('#password').value.length < 10) return err(f, 'Use at least 10 characters.');
      busy(f, true);
      try { signedIn(await CW.api.register({ name: U.$('#name').value, email: U.$('#email').value, password: U.$('#password').value })); }
      catch (x) { err(f, x.message); busy(f, false); }
    };
  };

  V.forgot = () => {
    frame(`<h1>Reset password</h1><p class="muted" style="margin-bottom:24px">Enter your account email and we will send a link to choose a new password.</p>
      <form id="f" class="stack" novalidate>
        <label class="field"><span>Email</span><input class="input" id="email" type="email" autocomplete="email" inputmode="email" required></label>
        <p class="err" hidden></p>
        <button class="btn primary block" type="submit" data-label="Send reset link">Send reset link</button>
        <a class="linkbtn" href="#login">Back to sign in</a>
      </form><div id="done"></div>`);
    const f = U.$('#f');
    f.onsubmit = async (e) => {
      e.preventDefault(); err(f); busy(f, true);
      try {
        const r = await CW.api.forgot(U.$('#email').value);
        f.hidden = true;
        U.$('#done').innerHTML = `<div class="notice blue">${U.icon('info')}<div>If an account exists for that email, a reset link is on its way. The link is valid for 30 minutes.</div></div>
          ${r.previewToken ? `<p class="small muted" style="margin-top:16px">Preview mode cannot send email.</p><a class="btn block" style="margin-top:8px" href="#reset-${U.esc(r.previewToken)}">Open the reset link</a>` : ''}
          <a class="btn block" style="margin-top:12px" href="#login">Back to sign in</a>`;
      } catch (x) { err(f, x.message); busy(f, false); }
    };
  };

  V.reset = ({ token }) => {
    frame(`<h1>Choose a new password</h1><p class="muted" style="margin-bottom:24px">You will be signed out on your other devices.</p>
      <form id="f" class="stack" novalidate>
        <label class="field"><span>New password</span><input class="input" id="password" type="password" autocomplete="new-password" minlength="10" required><span class="hint">At least 10 characters.</span></label>
        <p class="err" hidden></p>
        <button class="btn primary block" type="submit" data-label="Save password">Save password</button>
        <a class="linkbtn" href="#login">Back to sign in</a>
      </form>`);
    const f = U.$('#f');
    f.onsubmit = async (e) => {
      e.preventDefault(); err(f); busy(f, true);
      try { const u = await CW.api.reset(token, U.$('#password').value); U.toast('Password updated'); location.hash = '#briefings'; signedIn(u); }
      catch (x) { err(f, x.message); busy(f, false); }
    };
  };
}
