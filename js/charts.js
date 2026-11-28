/* charts.js — graphiques SVG/CSS sans dépendance (fonctionnent hors ligne) */
import { esc } from './ui.js';

const W = 360, H = 190, PAD = { l: 30, r: 12, t: 14, b: 26 };

function niceMax(v) {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/**
 * Courbes (une ou plusieurs séries) avec infobulle au toucher.
 * series: [{ name, color, values:number[], area?:bool }], tips: string[] (une par index)
 */
export function lineChart({ series, xLabels = [], tips = [], yMax, yTicks = 4, yFormat = (v) => v, id = 'lc' }) {
  const n = Math.max(...series.map((s) => s.values.length));
  if (n === 0) return '';
  const max = yMax || niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (i) => PAD.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => PAD.t + ih - (v / max) * ih;
  let grid = '';
  for (let k = 0; k <= yTicks; k++) {
    const v = (max / yTicks) * k, yy = y(v);
    grid += `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${yy}" y2="${yy}"/><text class="axis" x="${PAD.l - 6}" y="${yy + 3.5}" text-anchor="end">${yFormat(Math.round(v * 10) / 10)}</text>`;
  }
  const xl = xLabels.length
    ? xLabels.map((l, i) => (l ? `<text class="axis" x="${x(Math.round((i / Math.max(1, xLabels.length - 1)) * (n - 1)))}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}">${esc(l)}</text>` : '')).join('')
    : '';
  let paths = '';
  series.forEach((s, si) => {
    const pts = s.values.map((v, i) => [x(i), y(v)]);
    if (!pts.length) return;
    const d = pts.length === 1 ? `M${pts[0][0] - 4},${pts[0][1]} L${pts[0][0] + 4},${pts[0][1]}` : pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    if (s.area && pts.length > 1) {
      paths += `<defs><linearGradient id="${id}-g${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".35"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>
        <path d="${d} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z" fill="url(#${id}-g${si})"/>`;
    }
    paths += `<path class="line-path" d="${d}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>`;
    const last = pts[pts.length - 1];
    paths += `<circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`;
  });
  const legend = series.length > 1
    ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`
    : '';
  const data = esc(JSON.stringify({ n, tips, xs: Array.from({ length: n }, (_, i) => +x(i).toFixed(1)), ys: series.map((s) => s.values.map((v) => +y(v).toFixed(1))), colors: series.map((s) => s.color) }));
  return `<div class="chart" data-chart='${data}'>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphique d'évolution">${grid}${xl}${paths}
      <line class="guide" x1="0" x2="0" y1="${PAD.t}" y2="${H - PAD.b}" style="display:none"/>
      <g class="markers"></g></svg>
    <div class="chart-tip" style="display:none"></div>${legend}</div>`;
}

/** Active l'infobulle au toucher sur tous les graphiques d'un conteneur */
export function enhanceCharts(root) {
  root.querySelectorAll('.chart[data-chart]').forEach((el) => {
    const cfg = JSON.parse(el.dataset.chart);
    const svg = el.querySelector('svg'), guide = el.querySelector('.guide'), markers = el.querySelector('.markers'), tip = el.querySelector('.chart-tip');
    const show = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      let best = 0, bd = Infinity;
      cfg.xs.forEach((xx, i) => { const d = Math.abs(xx - px); if (d < bd) { bd = d; best = i; } });
      guide.setAttribute('x1', cfg.xs[best]); guide.setAttribute('x2', cfg.xs[best]); guide.style.display = '';
      markers.innerHTML = cfg.ys.map((ys, si) => `<circle cx="${cfg.xs[best]}" cy="${ys[best]}" r="4.5" fill="${cfg.colors[si]}" stroke="var(--card)" stroke-width="2"/>`).join('');
      tip.innerHTML = cfg.tips[best] || '';
      tip.style.display = cfg.tips[best] ? '' : 'none';
      const left = (cfg.xs[best] / W) * r.width;
      tip.style.left = Math.min(Math.max(left, 70), r.width - 70) + 'px';
    };
    const hide = () => { guide.style.display = 'none'; markers.innerHTML = ''; tip.style.display = 'none'; };
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointermove', (e) => { if (e.pressure > 0 || e.pointerType === 'mouse') show(e); });
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('pointerup', () => setTimeout(hide, 1800));
  });
}

/**
 * Barres verticales (pourcentage 0-100). items: [{label, value|null, n, sub, faded}]
 * Les valeurs nulles (données absentes) n'ont pas de barre : jamais assimilées à 0 %.
 */
export function colBars(items, { scroll = false, unit = '%' } = {}) {
  const cols = items.map((it) => {
    const has = it.value !== null && it.value !== undefined;
    const h = has ? Math.max(4, it.value) : 0;
    return `<div class="col ${it.faded ? 'faded' : ''} ${has ? '' : 'nodata'}">
      <div class="col-val">${has ? Math.round(it.value) + unit : '—'}</div>
      <div class="col-track">${has ? `<div class="col-bar ${it.value >= 50 ? 'good' : 'bad'}" style="height:${h}%"></div>` : '<div class="col-none">∅</div>'}</div>
      <div class="col-label">${esc(it.label)}</div>
      <div class="col-sub">${it.sub ?? ''}</div>
    </div>`;
  }).join('');
  return `<div class="colbars ${scroll ? 'scroll' : ''}" style="--cols:${items.length}"><div class="colbars-in">${cols}</div></div>`;
}

/** Barre empilée victoires / défaites */
export function wlBar(w, l, { height = 8 } = {}) {
  const n = w + l;
  if (!n) return `<div class="wlbar" style="height:${height}px"><span class="none"></span></div>`;
  return `<div class="wlbar" style="height:${height}px"><span class="w" style="width:${(w / n) * 100}%"></span><span class="l" style="width:${(l / n) * 100}%"></span></div>`;
}

/** Anneau de pourcentage */
export function donut(value, { size = 120, stroke = 12, label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const has = value !== null && value !== undefined;
  const dash = has ? (value / 100) * c : 0;
  return `<div class="donut" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>
      <circle class="donut-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${dash} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <div class="donut-in"><b>${has ? Math.round(value) + '<small>%</small>' : '—'}</b>${label ? `<span>${esc(label)}</span>` : ''}${sub}</div>
  </div>`;
}
