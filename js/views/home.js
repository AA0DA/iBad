/* Vue : tableau de bord */
import * as store from '../store.js';
import { prepare, summary, cumulative, levelFor, badgeStatus, monthLabel } from '../stats.js';
import { esc, icon, tile, streakText, pctText, num1, emptyState, formDots, fmtDateShortY, plural } from '../ui.js';
import { lineChart, donut, enhanceCharts } from '../charts.js';
import { matchCard } from './shared.js';
import { sessionInfo } from '../stats.js';

let chartMode = 'count'; // 'count' | 'pct'

export function render() {
  const st = store.get();
  const list = prepare(st.matches);
  const name = st.settings.playerName;
  const hello = name ? `Salut ${esc(name)} 👋` : 'Salut 👋';
  const head = `<header class="home-head">
      <div><p class="eyebrow">Tableau de bord</p><h1>${hello}</h1></div>
      <a class="icon-btn" href="#/settings" aria-label="Réglages">${icon('sliders')}</a>
    </header>`;

  if (!list.length) {
    return `<section class="page">${head}
      <div class="hero-empty card">
        <div class="shuttle-art" aria-hidden="true">🏸</div>
        <h2>Prêt pour le premier échange&nbsp;?</h2>
        <p class="muted">Enregistrez votre premier match pour voir apparaître vos statistiques, vos séries et vos badges.</p>
        <a class="btn btn-primary btn-lg" href="#/add">${icon('plus', 20)} Ajouter mon premier match</a>
        <a class="btn btn-ghost" href="#/friends">${icon('users', 18)} Suivre mes amis</a>
      </div>
      <p class="muted center small">Vos données restent sur cet appareil. Pensez à exporter une sauvegarde depuis les <a href="#/settings">réglages</a>.</p>
    </section>`;
  }

  const s = summary(list);
  const lvl = levelFor(s.points);
  const badges = badgeStatus(list, st.settings);
  const done = badges.filter((b) => b.done).length;
  const streakTone = s.streak.type === 'W' ? 'tone-win' : 'tone-loss';
  const recent = [...list].reverse().slice(0, 5);

  return `<section class="page">${head}
    <div class="hero card">
      <div class="hero-main">
        ${donut(s.winPct, { size: 132, stroke: 13, label: 'victoires' })}
        <div class="hero-side">
          <div class="hero-wl"><b class="c-win">${s.w}</b><span>V</span><b class="c-loss">${s.l}</b><span>D</span></div>
          <div class="hero-n">${plural(s.n, 'match', 'matchs')} joués</div>
          ${formDots(list, 8)}
        </div>
      </div>
      <a class="level" href="#/challenges">
        <span class="level-ic">${lvl.icon}</span>
        <span class="level-txt"><b>${lvl.name}</b><small>${lvl.next ? `${lvl.missing} pt${lvl.missing > 1 ? 's' : ''} avant ${lvl.next.name}` : 'Niveau maximum atteint'}</small></span>
        <span class="level-bar"><i style="width:${Math.round(lvl.progress * 100)}%"></i></span>
        ${icon('right', 18)}
      </a>
    </div>

    <div class="tiles">
      ${tile({ label: 'Points', value: s.points, sub: `${num1(s.avgPoints)} / match`, icon: '' , tone: 'accent' })}
      ${tile({ label: 'Série actuelle', value: streakText(s.streak), tone: streakTone, sub: s.streak.type === 'W' ? '🔥 en cours' : 'à renverser' })}
      ${tile({ label: 'Meilleure série', value: `${s.bestWin}`, sub: s.bestWin > 1 ? 'victoires d’affilée' : 'victoire' })}
      ${tile({ label: 'Sets gagnés', value: pctText(s.setPct), sub: `${s.setsW} – ${s.setsL}` })}
    </div>

    <div class="card">
      <div class="card-title"><h2>Évolution</h2>
        <div class="seg seg-sm" role="radiogroup" aria-label="Mode du graphique">
          <label><input type="radio" name="cm" value="count" ${chartMode === 'count' ? 'checked' : ''}><span>V / D</span></label>
          <label><input type="radio" name="cm" value="pct" ${chartMode === 'pct' ? 'checked' : ''}><span>% victoires</span></label>
        </div>
      </div>
      <div id="home-chart">${evolution(list)}</div>
    </div>

    <div class="section-head"><h2>Derniers matchs</h2><a href="#/history" class="link">Tout voir ${icon('right', 16)}</a></div>
    <div class="stack-sm">${recent.map((m) => matchCard(m)).join('')}</div>

${tournamentCard(st, list)}
    <a class="card row-card" href="#/challenges">
      <span class="rc-ic">🏆</span>
      <span class="rc-txt"><b>Défis & badges</b><small>${done} / ${badges.length} badges débloqués</small></span>
      ${icon('right', 18)}
    </a>
  </section>`;
}

function tournamentCard(st, list) {
  const t = [...st.tournaments].sort((a, b) => b.year - a.year || b.createdAt - a.createdAt)[0];
  if (!t) return '';
  const info = sessionInfo(t);
  const mine = list.filter((m) => m.tournamentId === t.id);
  const w = mine.filter((m) => m.win).length;
  return `<a class="card row-card t-card" href="#/tournament">
    <span class="rc-ic">🏆</span>
    <span class="rc-txt"><b>${esc(t.name)} ${t.year}</b><small>${info.finished ? 'Terminé' : `${plural(info.remaining, 'séance')} restante${info.remaining > 1 ? 's' : ''} sur ${info.total}`} · ${mine.length ? `${w} V – ${mine.length - w} D` : 'aucun match'}</small></span>${icon('right', 18)}</a>`;
}

function evolution(list) {
  const cum = cumulative(list);
  const n = cum.length;
  const labels = n > 1 ? [fmtDateShortY(cum[0].date), n > 4 ? fmtDateShortY(cum[Math.floor((n - 1) / 2)].date) : '', fmtDateShortY(cum[n - 1].date)] : [fmtDateShortY(cum[0].date)];
  const tips = cum.map((c) => `<b>${fmtDateShortY(c.date)}</b> · ${esc(c.opponent)}<br>${c.win ? 'Victoire' : 'Défaite'} · ${c.w}V – ${c.l}D (${Math.round(c.pct)} %)`);
  if (chartMode === 'pct') {
    return lineChart({ id: 'hp', series: [{ name: '% de victoires', color: 'var(--accent)', values: cum.map((c) => +c.pct.toFixed(1)), area: true }], xLabels: labels, tips, yMax: 100, yFormat: (v) => v + '%' });
  }
  return lineChart({
    id: 'hc',
    series: [
      { name: 'Victoires', color: 'var(--win)', values: cum.map((c) => c.w), area: true },
      { name: 'Défaites', color: 'var(--loss)', values: cum.map((c) => c.l) },
    ],
    xLabels: labels, tips,
  });
}

export function mount(root, params, signal) {
  const box = root.querySelector('#home-chart');
  if (!box) return;
  enhanceCharts(box);
  root.addEventListener('change', (e) => {
    if (e.target.name === 'cm') {
      chartMode = e.target.value;
      box.innerHTML = evolution(prepare(store.get().matches));
      enhanceCharts(box);
    }
  }, { signal });
}
