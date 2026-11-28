// Génère les icônes PNG (nécessite playwright, uniquement pour le développement)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const svg = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#18222F"/><stop offset="1" stop-color="#080B10"/></linearGradient>
    <radialGradient id="glow" cx=".72" cy=".2" r=".7"><stop offset="0" stop-color="#C8F53C" stop-opacity=".28"/><stop offset="1" stop-color="#C8F53C" stop-opacity="0"/></radialGradient>
    <linearGradient id="skirt" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#9ED916"/><stop offset="1" stop-color="#E4FF7A"/></linearGradient>
    <linearGradient id="cork" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C9D3DE"/></linearGradient>
  </defs>
  <rect width="1024" height="1024" rx="${rx}" fill="url(#bg)"/><rect width="1024" height="1024" rx="${rx}" fill="url(#glow)"/>
  <g transform="rotate(-38 512 540) translate(0 40)">
    <path d="M448 650 L330 250 Q512 190 694 250 L576 650 Z" fill="url(#skirt)"/>
    <g stroke="#0B1402" stroke-opacity=".38" stroke-width="12" stroke-linecap="round" fill="none">
      <path d="M470 640 L388 262"/><path d="M512 650 L512 236"/><path d="M554 640 L636 262"/>
      <path d="M336 330 Q512 285 688 330"/><path d="M372 470 Q512 435 652 470"/>
    </g>
    <path d="M330 250 Q512 190 694 250" stroke="#F4FFC2" stroke-width="16" stroke-linecap="round" fill="none"/>
    <path d="M440 640 h144 a30 30 0 0 1 30 30 v30 a102 102 0 0 1 -204 0 v-30 a30 30 0 0 1 30 -30z" fill="url(#cork)"/>
  </g></svg>`;
(async () => {
  const out = path.join(__dirname, '..', 'icons');
  fs.writeFileSync(path.join(out, 'icon.svg'), svg(224));
  fs.writeFileSync(path.join(out, 'icon-maskable.svg'), svg(0));
  const b = await chromium.launch(); const pg = await b.newPage();
  const targets = [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]];
  for (const [name, size] of targets) {
    await pg.setViewportSize({ width: size, height: size });
    const s = name.includes('maskable') || name.includes('apple') ? svg(0) : svg(224);
    // L'icône standard garde ses coins arrondis (fond transparent), les autres sont plein cadre
    await pg.setContent(`<body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}" width="${size}" height="${size}"></body>`);
    await pg.screenshot({ path: path.join(out, name), omitBackground: true });
  }
  await b.close();
})();
