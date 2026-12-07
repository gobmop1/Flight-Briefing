// Renders PNG icons and Google Play listing graphics with Playwright (Chromium).
// Usage: node scripts/store-assets.cjs [previewUrl]
// Icons are always rendered. Screenshots need the preview served locally, e.g.
//   (cd public && python3 -m http.server 5174) then node scripts/store-assets.cjs http://localhost:5174/index.html
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'public/icons/icon.svg'), 'utf8');
const square = svg.replace(/rx="\d+"/, 'rx="0"'); // full-bleed for maskable / Play icons (the launcher applies its own shape)
const html = (inner, w, h, bg = 'transparent') => `<!DOCTYPE html><html><head><style>html,body{margin:0;width:${w}px;height:${h}px;background:${bg};overflow:hidden}svg{display:block;width:100%;height:100%}</style></head><body>${inner}</body></html>`;

(async () => {
  const b = await chromium.launch();
  const shot = async (content, w, h, file, scale = 1) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await p.setContent(content);
    await p.screenshot({ path: path.join(root, file), omitBackground: true });
    await p.close();
  };
  for (const s of [192, 512]) await shot(html(svg, s, s), s, s, `public/icons/icon-${s}.png`);
  await shot(html(square, 512, 512), 512, 512, 'public/icons/maskable-512.png');
  await shot(html(square, 180, 180), 180, 180, 'public/icons/apple-touch-icon.png');
  await shot(html(square, 512, 512), 512, 512, 'store/play-icon-512.png');

  // Feature graphic, 1024 x 500
  await shot(`<!DOCTYPE html><html><head><style>
    html,body{margin:0;width:1024px;height:500px;overflow:hidden;background:#1d2630;font-family:Inter,system-ui,sans-serif;color:#f3f1ec}
    .w{display:flex;align-items:center;gap:56px;height:100%;padding:0 88px;box-sizing:border-box}
    .i{width:200px;height:200px;flex:none}.i svg{width:100%;height:100%}
    h1{font-size:76px;margin:0;font-weight:700;letter-spacing:-1.5px}
    p{font-size:30px;margin:14px 0 0;color:#b9c7d6;line-height:1.3}
    .rule{position:absolute;left:0;right:0;bottom:0;height:10px;background:#8fb3d9;opacity:.5}
    </style></head><body><div class="w"><div class="i">${svg}</div><div><h1>Clearway</h1><p>Weather, NOTAMs and airport information for your flight, clearly explained.</p></div></div><div class="rule"></div></body></html>`, 1024, 500, 'store/feature-graphic.png');

  const url = process.argv[2];
  if (url) {
    // Phone screenshots, 1080 x 1920, using preview mode's illustrative sample data (preview notices hidden).
    // Retake them from your live server before launch if you prefer real data.
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, colorScheme: 'light' });
    const p = await ctx.newPage();
    await p.goto(url);
    await p.waitForTimeout(500);
    await p.click('a[href="#signup"]'); await p.waitForSelector('#name');
    await p.fill('#name', 'Alex'); await p.fill('#email', 'alex@example.com'); await p.fill('#password', 'correcthorse1');
    await p.click('button[type=submit]');
    await p.waitForTimeout(2000);
    const hideBanner = () => p.addStyleTag({ content: '.preview-banner,.notice.amber{display:none!important}' });
    const save = async (name) => { await hideBanner(); await p.waitForTimeout(300); await p.screenshot({ path: path.join(root, 'store', name) }); };
    await save('phone-1-briefings.png');
    await p.click('.bitem >> nth=1'); await p.waitForTimeout(1200);
    await p.evaluate(() => { const el = document.getElementById('sec-overview'); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 64); });
    await save('phone-2-overview.png');
    await p.evaluate(() => document.getElementById('sec-weather')?.scrollIntoView()); await save('phone-3-weather.png');
    await p.evaluate(() => document.getElementById('sec-notams')?.scrollIntoView()); await save('phone-4-notams.png');
    await p.goto(url + '#new'); await p.waitForTimeout(1000); await save('phone-5-new.png');
    await ctx.close();
  }
  await b.close();
  console.log('done');
})();
