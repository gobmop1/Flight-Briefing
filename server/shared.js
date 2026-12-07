// Loads the app's own decoding and diff code (public/js) so the server judges changes exactly as the app does.
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { document: { documentElement: { dataset: {} } }, localStorage: undefined, crypto: globalThis.crypto, console, Intl, Date, Math, JSON };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['util.js', 'decode.js', 'briefing.js']) {
  vm.runInContext(fs.readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8'), ctx, { filename: f });
}
export const { decode: D, brief: B, u: U } = ctx.CW;
