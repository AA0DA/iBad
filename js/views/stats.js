/* Vue : statistiques avancées */
import * as store from '../store.js';
import { prepare, summary, monthly, monthLabel, opponentRankings, ageAnalysis, filterByPeriod, categories, filterByCategory, NO_CAT, MIN_RELIABLE, myAgeAt, todayStr } from '../stats.js';
import { esc, icon, tile, pctText, num1, plural, emptyState, reliabilityTag, streakShort, fmtDateShortY } from '../ui.js';
import { colBars, wlBar, donut } from '../charts.js';

const F = { type: 'all', period: 'all', cat: 'all' };

function filtered() {
  let l = prepare(store.get().matches);
  if (F.type !== 'all') l = l.filter((m) => m.type === F.type);
  return filterByCategory(filterByPeriod(l, F.period), F.cat);
}
const chip = (g, v, label) => `<button type="button" class="chip-btn ${F[g] === v ? 'on' : ''}" data-f="${g}" data-v="${esc(v)}">${label}</button>`;
const val = (v, suffix = '') => (v === null || v === undefined ? '—' : v + suffix);

function bilanRow(label, b, extra = '') {
  return `<div class="bilan">
    <div class="bilan-top"><b>${label}</b><span>${b.n ? `${b.w} V – ${b.l} D · <b>${pctText(b.pct)}</b>` : '<span class="muted">Aucun match</span>'}</span></div>
    ${b.n ? wlBar(b.w, b.l) : ''}
    <div class="bilan-foot">${reliabilityTag(b.n)}${extra}</div>
  </div>`;
}
function oppList(title, items, empty) {
  return `<div class="card"><h2 class="card-h">${title}</h2>${items.length ? `<div class="stack-sm">${items.map((o, i) => `
    <div class="opp-row"><span class="rank-n">${i + 1}</span>
      <div class="opp-main"><div class="opp-top"><b>${esc(o.name)}</b><span>${o.w} V – ${o.l} D</span></div>${wlBar(o.w, o.l, { height: 6 })}${o.n < 2 ? `<div class="bilan-foot">${reliabilityTag(o.n)}</div>` : ''}</div>
    </div>`).join('')}</div>` : `<p class="muted small">${empty}</p>`}</div>`;
}

export function render() {
  const all = store.get().matches;
  if (!all.length) {
    return `<section class="page"><header class="page-head"><h1>Statistiques</h1></header>${emptyState({ emoji: '📊', title: 'Pas encore de statistiques', text: 'Elles sont calculées automatiquement à partir de vos matchs enregistrés.', ctaHref: '#/add', ctaLabel: 'Ajouter un match' })}</section>`;
  }
  return `<section class="page">
    <header class="page-head"><h1>Statistiques</h1></header>
    <div class="filters">
      <div class="chips">${chip('type', 'all', 'Tous')}${chip('type', 'single', 'Simple')}${chip('type', 'double', 'Double')}</div>
      ${(() => { const cs = categories(store.get().matches); return cs.length ? `<div class="chips">${chip('cat', 'all', 'Toutes catégories')}${cs.map((c) => chip('cat', c.key, esc(c.name))).join('')}${chip('cat', NO_CAT, 'Sans catégorie')}</div>` : ''; })()}
      <div class="chips">${chip('period', 'all', 'Tout')}${chip('period', 'year', 'Cette année')}${chip('period', '90d', '3 mois')}${chip('period', '30d', '30 jours')}</div>
    </div>
    <div id="stats-body"></div>
  </section>`;
}

function body() {
  const st = store.get();
  const list = filtered();
  if (!list.length) return emptyState({ emoji: '🔍', title: 'Aucun match sur cette sélection', text: 'Changez le type de match ou la période.' });
  const s = summary(list);
  const months = monthly(list);
  const opp = opponentRankings(list, 5);
  const age = ageAnalysis(list, st.settings);
  const myAgeNow = myAgeAt(st.settings, todayStr());
  const shownMonths = months;
  const lowWarn = s.n < MIN_RELIABLE ? `<div class="notice warn">${icon('alert', 18)}<span>Seulement ${plural(s.n, 'match', 'matchs')} sur cette sélection : les pourcentages ne sont pas encore significatifs (minimum conseillé : ${MIN_RELIABLE}).</span></div>` : '';

  return `${lowWarn}
  <div class="card">
    <h2 class="card-h">Performances générales</h2>
    <div class="gen-top">
      ${donut(s.winPct, { size: 112, stroke: 12 })}
      <div class="gen-kv">
        <div class="kv"><span>Matchs</span><b>${s.n}</b></div>
        <div class="kv"><span>Victoires / défaites</span><b><span class="c-win">${s.w}</span> / <span class="c-loss">${s.l}</span></b></div>
        <div class="kv"><span>Ratio V/D</span><b>${s.l ? num1(s.w / s.l) : s.w ? '∞' : '—'}</b></div>
      </div>
    </div>
    <div class="tiles tiles-3">
      ${tile({ label: 'Points (3/1)', value: s.points, tone: 'accent' })}
      ${tile({ label: 'Moy. / match', value: num1(s.avgPoints) })}
      ${tile({ label: 'Pts marqués', value: s.ptsFor, sub: `${s.ptsAgainst} encaissés` })}
    </div>
  </div>

  <div class="card">
    <h2 class="card-h">Évolution mensuelle</h2>
    <p class="muted small">% de victoires par mois — le nombre de matchs figure sous chaque barre.</p>
    ${colBars(shownMonths.map((m) => ({ label: monthLabel(m.key) + (m.key.slice(5) === '01' || m === shownMonths[0] ? ' ' + m.key.slice(2, 4) : ''), value: m.pct, sub: `${m.w}V ${m.l}D`, faded: !m.reliable })), { scroll: shownMonths.length > 7 })}
    <p class="legend-note"><i class="swatch faded"></i> Mois de moins de ${MIN_RELIABLE} matchs : tendance peu fiable.</p>
  </div>

  <div class="card">
    <h2 class="card-h">Séries</h2>
    <div class="tiles tiles-3">
      ${tile({ label: 'Série actuelle', value: streakShort(s.streak), tone: s.streak.type === 'W' ? 'tone-win' : 'tone-loss' })}
      ${tile({ label: 'Meilleure série V', value: s.bestWin })}
      ${tile({ label: 'Pire série D', value: s.bestLoss })}
    </div>
    <div class="kv mt"><span>Plus longue période sans défaite</span><b>${s.unbeaten ? plural(s.unbeaten.sessions, 'séance') : '—'}</b></div>
    ${s.unbeaten ? `<p class="muted small">${plural(s.unbeaten.matches, 'victoire')} du ${fmtDateShortY(s.unbeaten.from)} au ${fmtDateShortY(s.unbeaten.to)}${s.unbeaten.ongoing ? ' (en cours)' : ''}.</p>` : ''}
  </div>

  <div class="card">
    <h2 class="card-h">Sets</h2>
    <div class="tiles tiles-3">
      ${tile({ label: 'Sets gagnés', value: s.setsW, tone: 'tone-win' })}
      ${tile({ label: 'Sets perdus', value: s.setsL, tone: 'tone-loss' })}
      ${tile({ label: '% de sets', value: pctText(s.setPct) })}
    </div>
    ${wlBar(s.setsW, s.setsL, { height: 10 })}
    <div class="kv mt"><span>Moy. de points marqués / set</span><b>${num1(s.avgFor)}</b></div>
    <div class="kv"><span>Moy. de points encaissés / set</span><b>${num1(s.avgAgainst)}</b></div>
    <div class="kv"><span>Matchs gagnés en 2 sets</span><b>${s.w2}</b></div>
    <div class="kv"><span>Matchs gagnés en 3 sets</span><b>${s.w3}</b></div>
    <div class="kv"><span>Matchs perdus en 3 sets</span><b>${s.l3}</b></div>
  </div>

  <div class="section-head"><h2>Adversaires</h2></div>
  ${oppList('😤 Les plus difficiles', opp.toughest, 'Aucune défaite enregistrée pour l’instant.')}
  ${oppList('💪 Contre qui j’ai le plus gagné', opp.mostWon, 'Aucune victoire enregistrée.')}
  ${oppList('😅 Contre qui j’ai le plus perdu', opp.mostLost, 'Aucune défaite enregistrée.')}
  <div class="card">
    <h2 class="card-h">Bilan contre chaque adversaire</h2>
    <div class="stack-sm" id="opp-all">
      ${[...opp.all].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr')).map((o) => `
        <div class="opp-row"><div class="opp-main"><div class="opp-top"><b>${esc(o.name)}</b><span>${o.w} V – ${o.l} D${o.n >= 2 ? ` · ${pctText(o.pct)}` : ''}</span></div>${wlBar(o.w, o.l, { height: 6 })}</div></div>`).join('')}
    </div>
    <p class="muted small mt">${plural(opp.all.length, 'adversaire différent', 'adversaires différents')}. Les noms sont regroupés sans tenir compte des majuscules ni des accents.</p>
  </div>

  <div class="section-head"><h2>Âge des adversaires</h2></div>
  <div class="card">
    ${age.knownCount === 0
      ? `<p class="muted">Aucun âge d'adversaire renseigné sur cette sélection. Ajoutez-le lors de la saisie d'un match pour débloquer cette analyse.</p>`
      : `<div class="tiles tiles-3">
          ${tile({ label: 'Âge moyen', value: `${num1(age.avgAge)}<small> ans</small>`, sub: `de ${age.minAge} à ${age.maxAge} ans` })}
          ${tile({ label: 'Âge connu', value: age.knownCount, sub: `sur ${s.n} matchs` })}
          ${tile({ label: 'Mon âge', value: myAgeNow === null ? '—' : `${myAgeNow}<small> ans</small>`, sub: myAgeNow === null ? '<a href="#/settings">À renseigner</a>' : '' })}
        </div>
        ${age.unknownCount ? `<p class="muted small mt">${plural(age.unknownCount, 'match')} sans âge renseigné ${age.unknownCount > 1 ? 'sont exclus' : 'est exclu'} de cette analyse (jamais comptés comme 0).</p>` : ''}`}
  </div>
  ${age.knownCount ? `
  <div class="card">
    <h2 class="card-h">Selon mon âge</h2>
    ${age.refCount === 0
      ? `<p class="muted">Renseignez votre âge ou date de naissance dans les <a href="#/settings">réglages</a> pour comparer avec les adversaires plus jeunes ou plus âgés.</p>`
      : `${bilanRow('Adversaires plus jeunes que moi', age.younger)}${bilanRow('Adversaires plus âgés que moi', age.older)}${age.same.n ? bilanRow('Adversaires du même âge', age.same) : ''}
         ${age.noRefCount ? `<p class="muted small">${plural(age.noRefCount, 'match')} exclu${age.noRefCount > 1 ? 's' : ''} (votre âge n'est pas connu à cette date).</p>` : ''}`}
  </div>
  <div class="card">
    <h2 class="card-h">% de victoires par tranche d'âge</h2>
    ${colBars(age.brackets.map((b) => ({ label: b.label, value: b.pct, sub: b.n ? `${b.w}V ${b.l}D<br><span class="n">${plural(b.n, 'match', 'matchs')}</span>` : '<span class="n">0 match</span>', faded: b.n > 0 && !b.reliable })))}
    <p class="legend-note"><i class="swatch faded"></i> Moins de ${MIN_RELIABLE} matchs : échantillon insuffisant pour conclure. “∅” = aucune donnée (≠ 0 %).</p>
    <div class="stack-sm mt">${age.brackets.filter((b) => b.n > 0 && !b.reliable).map((b) => `<div class="notice warn">${icon('alert', 16)}<span><b>${b.label} ans</b> : ${plural(b.n, 'match', 'matchs')} seulement, conclusion non fiable.</span></div>`).join('')}</div>
  </div>` : ''}`;
}

export function mount(root, params, signal) {
  const bodyEl = root.querySelector('#stats-body');
  if (!bodyEl) return;
  const draw = () => { bodyEl.innerHTML = body(); };
  draw();
  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-f]');
    if (!c) return;
    F[c.dataset.f] = c.dataset.v;
    root.querySelectorAll(`[data-f="${c.dataset.f}"]`).forEach((b) => b.classList.toggle('on', b === c));
    draw();
  }, { signal });
  // Les mois : défiler à la fin (mois les plus récents)
  const scrollers = () => root.querySelectorAll('.colbars.scroll').forEach((el) => { el.scrollLeft = el.scrollWidth; });
  scrollers();
  new MutationObserver(scrollers).observe(bodyEl, { childList: true });
}
