/* Vue : classements, badges et records */
import * as store from '../store.js';
import { prepare, summary, friendSummary, levelFor, LEVELS, badgeStatus, records, MIN_RELIABLE, WIN_PTS, LOSS_PTS } from '../stats.js';
import { esc, icon, emptyState, pctText, num1, plural, fmtDate, fmtDateShortY } from '../ui.js';
import { avatar } from './friends.js';

const F = { tab: 'rank', by: 'points', scoredOnly: false };

/** Construit les entrées de classement : moi + mes amis */
function entries() {
  const st = store.get();
  const mine = prepare(st.matches);
  const ms = summary(mine);
  const out = [{
    id: 'me', me: true, name: st.settings.playerName || 'Moi', n: ms.n, w: ms.w, l: ms.l, points: ms.points,
    winPct: ms.winPct, withScore: ms.n, withoutScore: 0, complete: ms.n > 0, href: '#/stats',
  }];
  for (const f of st.friends) {
    let fm = store.friendMatchesOf(f.id);
    if (F.scoredOnly) fm = fm.filter((m) => Array.isArray(m.sets) && m.sets.length);
    const s = friendSummary(fm);
    out.push({
      id: f.id, me: false, name: f.name, n: s.n, w: s.w, l: s.l, points: s.points, winPct: s.winPct,
      withScore: s.withScore, withoutScore: s.withoutScore, complete: s.complete, href: `#/friend/${encodeURIComponent(f.id)}`,
    });
  }
  return out;
}

function rankRow(e, rank, maxN) {
  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
  const main = F.by === 'points' ? `<b>${e.points}</b><small>pts</small>` : `<b>${pctText(e.winPct)}</b>`;
  const dataTag = e.n === 0 ? '' : e.complete
    ? '<span class="chip chip-score">Données complètes</span>'
    : `<span class="chip chip-dashed">${e.withoutScore} sans score</span>`;
  const less = e.n > 0 && maxN > e.n ? `<span class="chip chip-warn">${maxN - e.n} match${maxN - e.n > 1 ? 's' : ''} de moins</span>` : '';
  return `<a class="rank-row ${e.me ? 'me' : ''}" href="${esc(e.href)}">
    <span class="rk">${rank === null ? '–' : medal}</span>
    ${avatar(e.name, 40)}
    <span class="rk-main">
      <span class="rk-name">${esc(e.name)}${e.me ? ' <span class="chip chip-me">Moi</span>' : ''}</span>
      <span class="rk-sub">${plural(e.n, 'match', 'matchs')} · ${e.w} V – ${e.l} D${F.by === 'points' ? ` · ${e.n ? pctText(e.winPct) : '—'}` : ` · ${e.points} pts`}${e.n ? ` · ${num1(e.points / e.n)} pt/match` : ''}</span>
      <span class="rk-tags">${dataTag}${less}</span>
    </span>
    <span class="rk-val">${main}</span>
  </a>`;
}

function rankTab() {
  const st = store.get();
  const all = entries();
  const mine = all[0];
  const lvl = levelFor(mine.points);
  const maxN = Math.max(...all.map((e) => e.n));
  const active = all.filter((e) => e.n > 0);
  let ranked, unranked = [];
  if (F.by === 'points') {
    ranked = [...active].sort((a, b) => b.points - a.points || b.n - a.n);
  } else {
    ranked = active.filter((e) => e.n >= MIN_RELIABLE).sort((a, b) => b.winPct - a.winPct || b.n - a.n);
    unranked = active.filter((e) => e.n < MIN_RELIABLE).sort((a, b) => b.winPct - a.winPct);
  }
  const idle = all.filter((e) => e.n === 0);
  const nVals = new Set(active.map((e) => e.n));
  const myRank = ranked.findIndex((e) => e.me);
  return `
    <div class="card level-card">
      <div class="lv-top"><span class="lv-ic">${lvl.icon}</span><div><div class="eyebrow">Mon niveau</div><h2>${lvl.name}</h2></div>
        <div class="lv-pts"><b>${mine.points}</b><small>points</small></div></div>
      <div class="progress"><i style="width:${Math.round(lvl.progress * 100)}%"></i></div>
      <p class="muted small">${lvl.next ? `Encore <b>${lvl.missing} pt${lvl.missing > 1 ? 's' : ''}</b> pour devenir ${lvl.next.icon} ${lvl.next.name}.` : 'Vous avez atteint le niveau maximum.'}
      ${myRank >= 0 && st.friends.length ? ` Rang parmi mes amis : <b>${myRank + 1} / ${ranked.length}</b>.` : ''}</p>
      <div class="lv-steps">${LEVELS.map((l, i) => `<span class="${i <= lvl.index ? 'on' : ''}" title="${l.name} (${l.min} pts)">${l.icon}</span>`).join('')}</div>
    </div>

    <div class="filters">
      <div class="seg" role="radiogroup" aria-label="Critère">
        <label><input type="radio" name="by" value="points" ${F.by === 'points' ? 'checked' : ''}><span>Points</span></label>
        <label><input type="radio" name="by" value="pct" ${F.by === 'pct' ? 'checked' : ''}><span>% victoires</span></label>
      </div>
      <label class="switch-row"><span>Matchs avec score uniquement<small>Exclut les résultats sans score des amis</small></span>
        <input type="checkbox" class="switch" id="scored-only" ${F.scoredOnly ? 'checked' : ''}></label>
    </div>

    ${!st.friends.length ? `<div class="notice">${icon('info', 18)}<span>Ajoutez des amis pour comparer vos résultats. <a href="#/friends">Gérer mes amis</a></span></div>` : ''}
    ${active.length > 1 && nVals.size > 1 ? `<div class="notice warn">${icon('alert', 18)}<span>Attention : les joueurs n'ont pas le même nombre de matchs (de ${Math.min(...active.map((e) => e.n))} à ${maxN}). ${F.by === 'points' ? 'Le total de points favorise ceux qui ont le plus joué : comparez aussi les points par match.' : ''}</span></div>` : ''}
    ${F.by === 'pct' ? `<p class="muted small">Le % de victoires n'est classé qu'à partir de ${MIN_RELIABLE} matchs.</p>` : ''}

    <div class="stack-sm">
      ${ranked.map((e, i) => rankRow(e, i + 1, maxN)).join('') || (active.length ? '' : '<div class="card empty small-empty"><p class="muted">Aucun match enregistré pour établir un classement.</p></div>')}
    </div>
    ${unranked.length ? `<h3 class="month-sep plain">Pas assez de matchs (moins de ${MIN_RELIABLE}) — non classés</h3><div class="stack-sm">${unranked.map((e) => rankRow(e, null, maxN)).join('')}</div>` : ''}
    ${idle.length ? `<h3 class="month-sep plain">Sans match</h3><div class="stack-sm">${idle.map((e) => rankRow(e, null, maxN)).join('')}</div>` : ''}
    <p class="muted small">Barème : victoire ${WIN_PTS} pts · défaite ${LOSS_PTS} pt. Mes matchs ont toujours un score ; ceux de mes amis peuvent être enregistrés sans score (indiqué en pointillés).</p>`;
}

function badgesTab() {
  const st = store.get();
  const list = prepare(st.matches);
  const b = badgeStatus(list, st.settings);
  const done = b.filter((x) => x.done);
  return `<div class="card"><div class="kv"><span>Badges débloqués</span><b>${done.length} / ${b.length}</b></div>
    <div class="progress"><i style="width:${(done.length / b.length) * 100}%"></i></div></div>
    <div class="badges">${[...b].sort((a, c) => Number(c.done) - Number(a.done)).map((x) => `
      <div class="badge ${x.done ? 'done' : ''}">
        <div class="badge-ic">${x.icon}</div>
        <b>${esc(x.title)}</b>
        <span class="muted small">${esc(x.desc)}</span>
        ${x.done ? '<span class="chip chip-score">Débloqué</span>' : `<div class="progress sm"><i style="width:${(x.value / x.target) * 100}%"></i></div><span class="small muted">${x.value} / ${x.target}</span>`}
      </div>`).join('')}</div>`;
}

function recordsTab() {
  const st = store.get();
  const list = prepare(st.matches);
  const r = records(list, st.settings);
  if (!r) return emptyState({ emoji: '📈', title: 'Aucun record pour l’instant', text: 'Vos records personnels apparaîtront dès le premier match.', ctaHref: '#/add', ctaLabel: 'Ajouter un match' });
  const s = r.summary;
  const rec = (ic, label, value, sub = '') => `<div class="record"><span class="rec-ic">${ic}</span><div class="rec-main"><span class="muted small">${label}</span><b>${value}</b>${sub ? `<span class="muted small">${sub}</span>` : ''}</div></div>`;
  return `<div class="stack-sm">
    ${rec('🔥', 'Meilleure série de victoires', plural(s.bestWin, 'victoire'))}
    ${s.unbeaten ? rec('🛡️', 'Plus longue période sans défaite', plural(s.unbeaten.sessions, 'séance'), `${plural(s.unbeaten.matches, 'victoire')} · du ${fmtDateShortY(s.unbeaten.from)} au ${fmtDateShortY(s.unbeaten.to)}`) : ''}
    ${r.bigMargin ? rec('💥', 'Plus large victoire en un set', r.bigMargin.score, `contre ${esc(r.bigMargin.m.opponent)} · ${fmtDateShortY(r.bigMargin.m.date)}`) : ''}
    ${r.longestSet ? rec('⏱️', 'Set le plus long', `${r.longestSet.score}`, `${r.longestSet.total} points · ${esc(r.longestSet.m.opponent)}`) : ''}
    ${r.mostPts ? rec('🏸', 'Match le plus disputé', `${r.mostPts.total} points échangés`, `contre ${esc(r.mostPts.m.opponent)} · ${fmtDateShortY(r.mostPts.m.date)}`) : ''}
    ${r.busiest ? rec('📅', 'Mois le plus actif', plural(r.busiest.n, 'match', 'matchs'), `${new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(+r.busiest.key.slice(0, 4), +r.busiest.key.slice(5) - 1, 1))} · ${r.busiest.w} V – ${r.busiest.l} D`) : ''}
    ${r.bestMonth ? rec('📈', 'Meilleur mois (3 matchs minimum)', pctText(r.bestMonth.pct), `${new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(+r.bestMonth.key.slice(0, 4), +r.bestMonth.key.slice(5) - 1, 1))} · ${r.bestMonth.n} matchs`) : ''}
    ${r.oldestBeaten ? rec('🧓', 'Adversaire le plus âgé battu', `${r.oldestBeaten.age} ans`, esc(r.oldestBeaten.m.opponent)) : ''}
    ${r.favouriteVictim ? rec('🎯', 'Adversaire le plus battu', esc(r.favouriteVictim.name), plural(r.favouriteVictim.w, 'victoire')) : ''}
  </div>`;
}

export function render() {
  const tabs = [['rank', 'Classement'], ['badges', 'Badges'], ['records', 'Records']];
  return `<section class="page">
    <header class="page-head"><h1>Défis</h1></header>
    <div class="seg seg-tabs" role="tablist">${tabs.map(([k, l]) => `<label><input type="radio" name="tab" value="${k}" ${F.tab === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div id="ch-body" class="stack">${body()}</div>
  </section>`;
}
function body() { return F.tab === 'badges' ? badgesTab() : F.tab === 'records' ? recordsTab() : rankTab(); }

export function mount(root, params, signal) {
  const box = root.querySelector('#ch-body');
  if (!box) return;
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'tab') F.tab = t.value;
    else if (t.name === 'by') F.by = t.value;
    else if (t.id === 'scored-only') F.scoredOnly = t.checked;
    else return;
    box.innerHTML = body();
  }, { signal });
}
