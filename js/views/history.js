/* Vues : historique de mes matchs + fiche détaillée */
import * as store from '../store.js';
import { prepare, summary, normName, myAgeAt, opponents, filterByPeriod, todayStr, streaks, categories, filterByCategory, NO_CAT } from '../stats.js';
import { dateField, bindDateFields, esc, icon, emptyState, fmtDate, fmtWeekday, pctText, plural, confirmDialog, toast, scoreText, num1 } from '../ui.js';
import { matchCard } from './shared.js';
import { wlBar } from '../charts.js';

const PAGE = 40;
const F = { q: '', res: 'all', type: 'all', period: 'all', opp: 'all', cat: 'all', from: '', to: '', order: 'desc', shown: PAGE };

function apply(list) {
  let l = list;
  const q = normName(F.q);
  if (q) l = l.filter((m) => normName(m.opponent).includes(q) || normName(m.partner).includes(q) || normName(m.notes).includes(q));
  if (F.res !== 'all') l = l.filter((m) => (F.res === 'win') === m.win);
  if (F.type !== 'all') l = l.filter((m) => m.type === F.type);
  l = filterByCategory(l, F.cat);
  if (F.opp !== 'all') l = l.filter((m) => normName(m.opponent) === F.opp);
  if (F.period === 'custom') {
    if (F.from) l = l.filter((m) => m.date >= F.from);
    if (F.to) l = l.filter((m) => m.date <= F.to);
  } else l = filterByPeriod(l, F.period);
  return F.order === 'desc' ? [...l].reverse() : l;
}
const chip = (group, val, label) => `<button type="button" class="chip-btn ${F[group] === val ? 'on' : ''}" data-f="${group}" data-v="${val}">${label}</button>`;

export function render() {
  const all = prepare(store.get().matches);
  if (!all.length) {
    return `<section class="page"><header class="page-head"><h1>Historique</h1></header>
      ${emptyState({ emoji: '📚', title: 'Aucun match enregistré', text: 'Vos matchs apparaîtront ici, du plus récent au plus ancien.', ctaHref: '#/add', ctaLabel: 'Ajouter un match' })}</section>`;
  }
  const cats = categories(all);
  const opps = [...opponents(all)].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return `<section class="page">
    <header class="page-head"><h1>Historique</h1><span class="muted">${plural(all.length, 'match', 'matchs')}</span></header>
    <div class="searchbar">${icon('search', 18)}<input id="q" type="search" placeholder="Rechercher un adversaire…" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="filters">
      <div class="chips" id="chips-res">${chip('res', 'all', 'Tous')}${chip('res', 'win', 'Victoires')}${chip('res', 'loss', 'Défaites')}</div>
      <div class="chips" id="chips-type">${chip('type', 'all', 'Simple + double')}${chip('type', 'single', 'Simple')}${chip('type', 'double', 'Double')}</div>
      <div class="grid2">
        <label class="field compact"><span class="field-label">Période</span>
          <select id="f-period">
            ${[['all', 'Toute la période'], ['30d', '30 derniers jours'], ['90d', '3 derniers mois'], ['year', 'Cette année'], ['custom', 'Personnalisée…']].map(([v, l]) => `<option value="${v}" ${F.period === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
        <label class="field compact"><span class="field-label">Adversaire</span>
          <select id="f-opp"><option value="all">Tous</option>${opps.map((o) => `<option value="${esc(o.key)}" ${F.opp === o.key ? 'selected' : ''}>${esc(o.name)} (${o.n})</option>`).join('')}</select></label>
      </div>
      ${cats.length ? `<label class="field compact"><span class="field-label">Catégorie</span>
        <select id="f-cat"><option value="all">Toutes les catégories</option>${cats.map((c) => `<option value="${esc(c.key)}" ${F.cat === c.key ? 'selected' : ''}>${esc(c.name)} (${c.n})</option>`).join('')}<option value="${NO_CAT}" ${F.cat === NO_CAT ? 'selected' : ''}>Sans catégorie</option></select></label>` : ''}
      <div class="grid2" id="custom-dates" ${F.period === 'custom' ? '' : 'hidden'}>
        <label class="field compact"><span class="field-label">Du</span>${dateField({ id: 'f-from', value: F.from, max: todayStr() })}</label>
        <label class="field compact"><span class="field-label">Au</span>${dateField({ id: 'f-to', value: F.to, max: todayStr() })}</label>
      </div>
    </div>
    <div class="list-meta"><span id="list-count"></span><button class="link-btn" id="order-btn"></button></div>
    <div id="list" class="stack-sm"></div>
    <button class="btn btn-ghost btn-block" id="more" hidden>Afficher plus</button>
  </section>`;
}

export function mount(root, params, signal) {
  if (!root.querySelector('#list')) return;
  const all = prepare(store.get().matches);
  bindDateFields(root, signal);
  const listEl = root.querySelector('#list');
  const more = root.querySelector('#more');

  function draw() {
    const l = apply(all);
    const s = summary(l);
    root.querySelector('#list-count').innerHTML = l.length
      ? `<b>${plural(l.length, 'match', 'matchs')}</b> · <span class="c-win">${s.w} V</span> · <span class="c-loss">${s.l} D</span> · ${pctText(s.winPct)}`
      : 'Aucun résultat';
    root.querySelector('#order-btn').textContent = F.order === 'desc' ? 'Récents d’abord ↓' : 'Anciens d’abord ↑';
    if (!l.length) {
      listEl.innerHTML = `<div class="card empty small-empty"><p class="muted">Aucun match ne correspond à ces filtres.</p><button class="btn btn-ghost" id="reset-f">Réinitialiser les filtres</button></div>`;
      more.hidden = true;
      return;
    }
    const page = l.slice(0, F.shown);
    let html = '', lastMonth = '';
    for (const m of page) {
      const mk = m.date.slice(0, 7);
      if (mk !== lastMonth) {
        lastMonth = mk;
        const d = new Date(+mk.slice(0, 4), +mk.slice(5) - 1, 1);
        html += `<h3 class="month-sep">${new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d)}</h3>`;
      }
      html += matchCard(m);
    }
    listEl.innerHTML = html;
    more.hidden = page.length >= l.length;
    more.textContent = `Afficher plus (${l.length - page.length} restants)`;
  }
  const resetFilters = () => { Object.assign(F, { q: '', res: 'all', type: 'all', period: 'all', opp: 'all', cat: 'all', from: '', to: '', shown: PAGE }); rerender(); };
  const rerender = () => { root.innerHTML = render(); mount(root, params, signal); };

  root.querySelector('#q').addEventListener('input', (e) => { F.q = e.target.value; F.shown = PAGE; draw(); }, { signal });
  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-f]');
    if (c) {
      F[c.dataset.f] = c.dataset.v; F.shown = PAGE;
      root.querySelectorAll(`[data-f="${c.dataset.f}"]`).forEach((b) => b.classList.toggle('on', b === c));
      draw();
    }
    if (e.target.closest('#order-btn')) { F.order = F.order === 'desc' ? 'asc' : 'desc'; draw(); }
    if (e.target.closest('#reset-f')) resetFilters();
  }, { signal });
  more.addEventListener('click', () => { F.shown += PAGE; draw(); }, { signal });
  root.querySelector('#f-period').addEventListener('change', (e) => {
    F.period = e.target.value; F.shown = PAGE;
    root.querySelector('#custom-dates').hidden = F.period !== 'custom';
    draw();
  }, { signal });
  const fcat = root.querySelector('#f-cat');
  if (fcat) fcat.addEventListener('change', (e) => { F.cat = e.target.value; F.shown = PAGE; draw(); }, { signal });
  root.querySelector('#f-opp').addEventListener('change', (e) => { F.opp = e.target.value; F.shown = PAGE; draw(); }, { signal });
  root.querySelector('#f-from').addEventListener('change', (e) => { F.from = e.target.value; draw(); }, { signal });
  root.querySelector('#f-to').addEventListener('change', (e) => { F.to = e.target.value; draw(); }, { signal });
  draw();
}

/* ---------- Fiche détaillée ---------- */
export const detail = {
  render({ id }) {
    const st = store.get();
    const m0 = store.getMatch(id);
    if (!m0) return `<section class="page"><header class="page-head"><a class="icon-btn" href="#/history">${icon('back')}</a><h1>Match</h1></header><div class="card empty"><h3>Match introuvable</h3><p class="muted">Il a peut-être été supprimé.</p><a class="btn btn-primary" href="#/history">Historique</a></div></section>`;
    const all = prepare(st.matches);
    const m = all.find((x) => x.id === id);
    const mine = myAgeAt(st.settings, m.date);
    let ageLine = '';
    if (Number.isFinite(m.opponentAge)) {
      const d = mine !== null ? m.opponentAge - mine : null;
      ageLine = `${m.opponentAge} ans${d === null ? '' : d === 0 ? ' · même âge que moi' : ` · ${Math.abs(d)} an${Math.abs(d) > 1 ? 's' : ''} de ${d > 0 ? 'plus' : 'moins'} que moi`}`;
    }
    const key = normName(m.opponent);
    const h2h = all.filter((x) => normName(x.opponent) === key);
    const hs = summary(h2h);
    const idx = all.findIndex((x) => x.id === id);
    return `<section class="page">
      <header class="page-head"><a class="icon-btn" href="#/history" aria-label="Retour">${icon('back')}</a><h1>Fiche du match</h1></header>
      <div class="card detail-hero ${m.win ? 'win' : 'loss'}">
        <div class="dh-res">${m.win ? 'Victoire' : 'Défaite'}</div>
        <div class="dh-score">${m.mySets}<small>–</small>${m.oppSets}</div>
        <div class="dh-pts">+${m.rankPts} point${m.rankPts > 1 ? 's' : ''}</div>
        <div class="dh-opp">contre <b>${esc(m.opponent)}</b>${m.type === 'double' ? ' <span class="chip">Double</span>' : ''}</div>
        <div class="muted small">${fmtWeekday(m.date)} ${fmtDate(m.date)}</div>
      </div>
      <div class="card">
        <h2 class="card-h">Détail des sets</h2>
        <div class="set-table">
          ${m.sets.map((s, i) => `<div class="st-row ${s.me > s.opp ? 'won' : 'lost'}"><span>Set ${i + 1}</span><b>${s.me}</b><span class="st-dash">–</span><b>${s.opp}</b><span class="st-badge">${s.me > s.opp ? 'V' : 'D'}</span></div>`).join('')}
        </div>
        <div class="kv"><span>Points marqués</span><b>${m.ptsFor}</b></div>
        <div class="kv"><span>Points encaissés</span><b>${m.ptsAgainst}</b></div>
      </div>
      <div class="card">
        <h2 class="card-h">Informations</h2>
        <div class="kv"><span>Type</span><b>${m.type === 'double' ? 'Double' : 'Simple'}</b></div>
        ${m.category ? `<div class="kv"><span>Catégorie</span><b>${esc(m.category)}</b></div>` : ''}
        ${m.partner ? `<div class="kv"><span>Partenaire</span><b>${esc(m.partner)}</b></div>` : ''}
        <div class="kv"><span>Âge de l'adversaire</span><b>${ageLine ? esc(ageLine) : 'Non renseigné'}</b></div>
        ${m.notes ? `<div class="notes"><span class="muted small">Notes</span><p>${esc(m.notes).replace(/\n/g, '<br>')}</p></div>` : ''}
      </div>
      ${h2h.length > 1 ? `<div class="card"><h2 class="card-h">Face à ${esc(m.opponent)}</h2>
        <div class="kv"><span>Bilan</span><b>${hs.w} V – ${hs.l} D (${pctText(hs.winPct)})</b></div>${wlBar(hs.w, hs.l)}
        <div class="stack-sm mt">${[...h2h].reverse().filter((x) => x.id !== id).slice(0, 4).map((x) => matchCard(x)).join('')}</div></div>` : ''}
      <div class="detail-actions">
        <a class="btn btn-ghost" href="#/add/${esc(m.id)}">${icon('edit', 18)} Modifier</a>
        <button class="btn btn-danger-ghost" id="del">${icon('trash', 18)} Supprimer</button>
      </div>
    </section>`;
  },
  mount(root, { id }, signal) {
    const del = root.querySelector('#del');
    if (!del) return;
    del.addEventListener('click', async () => {
      const m = store.getMatch(id);
      const ok = await confirmDialog({ title: 'Supprimer ce match ?', message: `Le match contre <b>${esc(m.opponent)}</b> (${esc(scoreText(m.sets))}) sera supprimé et toutes les statistiques seront recalculées.`, confirmText: 'Supprimer', danger: true });
      if (ok) { store.deleteMatch(id); toast('Match supprimé'); location.hash = '#/history'; }
    }, { signal });
  },
};
