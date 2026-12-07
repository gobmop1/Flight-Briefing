// Public pages app stores ask for: privacy policy, account deletion, and Android app links (Digital Asset Links).
// Operator details come from the environment so the pages always name who runs this server.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const env = () => ({
  operator: process.env.OPERATOR_NAME || '',
  contact: process.env.CONTACT_EMAIL || '',
  url: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  updated: process.env.PRIVACY_UPDATED || '',
});

const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · Clearway</title>
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<style>
:root{color-scheme:light dark;--bg:#f6f5f2;--ink:#1d2228;--mut:#5b6470;--line:#dedbd4;--acc:#2f5d8a}
@media(prefers-color-scheme:dark){:root{--bg:#111418;--ink:#e8e6e1;--mut:#9aa3ad;--line:#2a3038;--acc:#8fb3d9}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:720px;margin:0 auto;padding:40px 22px 64px}
h1{font-size:28px;line-height:1.25;margin:0 0 6px}h2{font-size:18px;margin:32px 0 8px}
p,li{color:var(--ink)}.mut{color:var(--mut);font-size:14px}a{color:var(--acc)}
ul{padding-left:20px}li{margin:4px 0}.box{border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:18px 0}
.warn{border-color:#c98a1b}
</style></head><body><main>${body}</main></body></html>`;

const contactLine = ({ contact, operator }) => contact
  ? `<a href="mailto:${esc(contact)}">${esc(contact)}</a>${operator ? ` (${esc(operator)})` : ''}`
  : '<b>the operator of this server</b>';

const missing = ({ operator, contact }) => (!operator || !contact)
  ? '<div class="box warn"><b>Server setup incomplete:</b> set OPERATOR_NAME and CONTACT_EMAIL so this page names who runs Clearway and how to reach them. App stores reject policies without this.</div>'
  : '';

export function privacyPage() {
  const e = env();
  return page('Privacy policy', `${missing(e)}
<h1>Privacy policy</h1>
<p class="mut">Clearway flight briefing app${e.operator ? `, operated by ${esc(e.operator)}` : ''}.${e.updated ? ` Last updated ${esc(e.updated)}.` : ''}</p>

<p>Clearway helps pilots review weather, NOTAMs, airport and airspace information for a planned flight. This policy explains what the app stores about you, why, and who else receives any of it.</p>

<h2>What we store</h2>
<ul>
<li><b>Account:</b> your email address, the name you enter, and your password, stored only as a salted scrypt hash.</li>
<li><b>Profile picture</b>, if you add one.</li>
<li><b>Preferences:</b> settings such as units, time format, region, theme and notification choices, plus favourite and recently used airports.</li>
<li><b>Briefings:</b> the flights you brief (airports, date, time, flight type) and the aviation data retrieved for them, so you can reopen, compare and refresh them.</li>
<li><b>Reports:</b> if you report an assistant answer, the question, the answer and your comment, so they can be reviewed.</li>
<li><b>Push notifications:</b> if you turn them on, the push address your browser or phone gives us for that device.</li>
<li><b>Sign-in:</b> a session cookie that keeps you signed in. It is needed for the app to work and is not used for tracking.</li>
</ul>
<p>On your device, the app also keeps copies of your briefings, settings and recent assistant conversations so they work offline. Signing out or clearing offline copies removes the briefing copies.</p>

<h2>What we do not do</h2>
<ul><li>No advertising, no analytics or tracking tools, and no selling or sharing of your data for marketing.</li>
<li>We do not collect your location. Airports and areas are only what you choose.</li></ul>

<h2>Who else receives data</h2>
<ul>
<li><b>Aviation data providers</b> (NOAA Aviation Weather Center, Open-Meteo, the FAA NOTAM API and openAIP where configured) receive the airport identifiers and positions needed to fetch data. They do not receive your name or email.</li>
<li><b>AI assistant:</b> when you ask a question, your question and the text of that briefing are sent to Anthropic, which generates the answer. Your name and email are not included. The Clearway server does not keep these conversations.</li>
<li><b>Push services</b> (Google, Apple, Mozilla or Microsoft, depending on your device) deliver notifications. Message content is encrypted between our server and your device.</li>
<li><b>Email:</b> password-reset emails are sent through our email provider.</li>
<li><b>Fonts</b> are loaded from Google Fonts, which can see your IP address when the app loads them.</li>
<li><b>Hosting:</b> our hosting provider stores the data above on our behalf.</li>
</ul>

<h2>How long we keep it</h2>
<p>Your account data and briefings are kept until you delete them or your account. Sign-in sessions expire after 30 days and password-reset links after 30 minutes. Deleting your account removes your account, settings, briefings and push registrations from the server immediately.</p>

<h2>Your choices</h2>
<ul>
<li>Change your details, preferences and notifications in the app under Profile.</li>
<li>Delete your account at any time in the app under Profile, Delete account. See <a href="/delete-account">how to delete your account</a>, including without the app.</li>
<li>For a copy of your data, or any privacy question, contact ${contactLine(e)}.</li>
</ul>

<h2>Security</h2>
<p>Connections are encrypted (HTTPS). Passwords are hashed, sign-in tokens are stored only as hashes, and requests are rate limited.</p>

<h2>Children</h2>
<p>Clearway is meant for pilots and is not directed at children under 16.</p>

<h2>Changes</h2>
<p>If this policy changes, the updated version will be published at this address with a new date.</p>
<p class="mut"><a href="/">Open Clearway</a></p>`);
}

export function deletePage() {
  const e = env();
  return page('Delete your account', `${missing(e)}
<h1>Delete your Clearway account</h1>
<p class="mut">Clearway flight briefing app${e.operator ? `, operated by ${esc(e.operator)}` : ''}.</p>

<h2>In the app or on the web</h2>
<ol>
<li>Open Clearway${e.url ? ` (on your phone or at <a href="${esc(e.url)}/">${esc(e.url)}</a>)` : ''} and sign in.</li>
<li>Go to <b>Profile</b>, then <b>Delete account</b>.</li>
<li>Enter your password to confirm.</li>
</ol>
<p>Deletion happens immediately. Forgot your password? Use <b>Forgot password</b> on the sign-in screen first${e.url ? ` (<a href="${esc(e.url)}/#forgot">reset it here</a>)` : ''}.</p>

<h2>Without signing in</h2>
<p>Email ${contactLine(e)} from the address you registered with, asking to delete your account. We will delete it within 30 days and confirm by email.</p>

<div class="box"><b>What is deleted:</b> your account (email, name, password hash, profile picture), preferences, favourite and recent airports, all saved briefings and their history, assistant answers you reported, and push notification registrations for all your devices.<br><br>
<b>What is kept:</b> nothing linked to your account. Copies stored on a device stay there until you sign out or clear the app's data on that device.</div>
<p class="mut"><a href="/privacy">Privacy policy</a></p>`);
}

// Lets Android open this site full screen in the Play Store app (Trusted Web Activity), without a browser bar.
export function assetLinks() {
  const pkg = process.env.ANDROID_PACKAGE_NAME;
  const prints = (process.env.ANDROID_SHA256_FINGERPRINTS || '').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  if (!pkg || !prints.length) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints } }];
}
