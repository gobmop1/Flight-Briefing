// Outgoing email over SMTP (nodemailer). Without SMTP_URL, messages are written to the server log instead.
import nodemailer from 'nodemailer';

const SMTP_URL = process.env.SMTP_URL || '';
const FROM = process.env.MAIL_FROM || 'Clearway <no-reply@localhost>';
const transport = SMTP_URL === 'json' ? nodemailer.createTransport({ jsonTransport: true }) : SMTP_URL ? nodemailer.createTransport(SMTP_URL) : null;

export const mailConfigured = () => !!transport;

export async function sendMail({ to, subject, text, html }) {
  if (!transport) {
    console.log(`[mail] SMTP_URL not set. Message for ${to}:\n  ${subject}\n  ${text.replace(/\n/g, '\n  ')}`);
    return { logged: true };
  }
  const info = await transport.sendMail({ from: FROM, to, subject, text, html });
  if (SMTP_URL === 'json') console.log('[mail]', info.message);
  return info;
}

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function resetEmail({ name, link, minutes }) {
  const hello = name ? `Hello ${name},` : 'Hello,';
  const text = `${hello}

Someone asked to reset the password for your Clearway account. To choose a new password, open this link within ${minutes} minutes:

${link}

If you did not ask for this, you can ignore this email. Your password will not change.`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.5;color:#1d2228;max-width:520px">
<p>${escape(hello)}</p>
<p>Someone asked to reset the password for your Clearway account. To choose a new password, use this link within ${minutes} minutes:</p>
<p><a href="${escape(link)}" style="display:inline-block;background:#2f5d8a;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px">Choose a new password</a></p>
<p style="color:#5b6470;font-size:13px">Or copy this address into your browser:<br>${escape(link)}</p>
<p style="color:#5b6470;font-size:13px">If you did not ask for this, you can ignore this email. Your password will not change.</p></div>`;
  return { subject: 'Reset your Clearway password', text, html };
}
