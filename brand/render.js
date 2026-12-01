// Renders Wheelhouse's token image (1000×1000, 512×512), X profile picture (800×800) and X banner (3000×1000).
//   node brand/render.js
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const here = __dirname;
const b64 = (f) => fs.readFileSync(f).toString("base64");
const SEMI = b64(path.join(here, "../web/assets/InterDisplay-SemiBold.otf"));
const MONO = b64(path.join(here, "JetBrainsMono.woff2"));
const mark = (size, glow) =>
  `<svg viewBox="0 0 64 64" width="${size}" height="${size}" fill="none" style="${glow ? "filter:drop-shadow(0 0 22px rgba(245,185,66,.55))" : ""}"><line x1="39.00" y1="32.00" x2="60.00" y2="32.00" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="36.95" y1="36.95" x2="51.80" y2="51.80" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="32.00" y1="39.00" x2="32.00" y2="60.00" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="27.05" y1="36.95" x2="12.20" y2="51.80" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="25.00" y1="32.00" x2="4.00" y2="32.00" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="27.05" y1="27.05" x2="12.20" y2="12.20" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="32.00" y1="25.00" x2="32.00" y2="4.00" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><line x1="36.95" y1="27.05" x2="51.80" y2="12.20" stroke="#F5B942" stroke-width="3.6" stroke-linecap="round"/><circle cx="32" cy="32" r="18" stroke="#F5B942" stroke-width="4"/><circle cx="32" cy="32" r="6" stroke="#5CC8E8" stroke-width="4"/></svg>`;
const base = `@font-face{font-family:S;src:url(data:font/otf;base64,${SEMI})}
@font-face{font-family:J;src:url(data:font/woff2;base64,${MONO}) format("woff2");font-weight:100 800}
*{box-sizing:border-box;margin:0}body{background:#050607;color:#E6EDF3;overflow:hidden}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(245,185,66,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(245,185,66,.07) 1px,transparent 1px)}`;

const square = (label) => `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:500px;height:500px;background:radial-gradient(circle at 50% ${label ? 44 : 50}%,rgba(245,185,66,.2),transparent 58%),#050607}
.grid{background-size:40px 40px;-webkit-mask-image:radial-gradient(circle,#000 30%,transparent 75%)}
.m{position:absolute;left:50%;top:${label ? 44 : 50}%;transform:translate(-50%,-50%)}
.t{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-family:J;font-weight:800;font-size:40px;letter-spacing:.12em}
.t span{color:#F5B942}
</style></head><body><div class="grid"></div><div class="m">${mark(label ? 250 : 300, true)}</div>${label ? '<div class="t"><span>$</span>WHEEL</div>' : ""}</body></html>`;

const banner = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
body{width:1500px;height:500px;background:radial-gradient(ellipse at 90% 15%,rgba(245,185,66,.17),transparent 45%),radial-gradient(ellipse at 70% 100%,rgba(92,200,232,.1),transparent 50%),#050607}
.grid{background-size:50px 50px}
.wrap{position:absolute;left:80px;top:64px}
.kick{font-family:J;font-weight:700;font-size:17px;letter-spacing:.2em;color:#5CC8E8;margin-top:30px}
h1{font-family:S;font-size:58px;line-height:1.08;letter-spacing:-1.6px;margin-top:18px}
h1 span{color:#F5B942}
.row{display:flex;align-items:center;gap:16px;font-family:S;font-size:30px}
.row b{color:#F5B942;font-weight:inherit}
.tag{font-family:J;font-weight:700;font-size:15px;letter-spacing:.14em;color:#F5B942;border:1.5px solid rgba(245,185,66,.5);padding:7px 12px;margin-left:8px}
.feed{position:absolute;right:56px;top:84px;width:400px;border:1.5px solid #243039;background:rgba(10,13,16,.85);font-family:J;font-size:14px}
.feed div{display:flex;justify-content:space-between;padding:11px 14px;border-bottom:1px solid #1a2229;color:#B4C0CB}
.feed div:last-child{border:0}.feed b{color:#F5B942;font-weight:700}.feed i{font-style:normal;color:#4E5A65}
</style></head><body><div class="grid"></div>
<div class="wrap">
  <div class="row">${mark(42)}<span>Wheel<b>house</b></span><span class="tag">$WHEEL</span></div>
  <div class="kick">ELYSIUM · OPTIONS VAULT ON ELYSTRIKE</div>
  <h1>A HYPE vault that sells options.<br><span>And keeps the premiums.</span></h1>
</div>
<div class="feed">
  <div><span>Holding HYPE</span><b>sell puts</b></div>
  <div><span>Put exercised</span><i>buy wNVDAx at the strike</i></div>
  <div><span>Holding wNVDAx</span><b>sell calls</b></div>
  <div><span>Every premium</span><b>kept by the vault</b></div>
</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const shot = async (html, w, h, scale, out) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(here, out) });
    await page.close();
    console.log(`Wrote brand/${out}`);
  };
  await shot(square(true), 500, 500, 2, "token-1000.png");
  await shot(square(true), 500, 500, 512 / 500, "token-512.png");
  await shot(square(false), 500, 500, 1.6, "x-profile.png");
  await shot(banner, 1500, 500, 2, "x-banner.png");
  await browser.close();
})();
