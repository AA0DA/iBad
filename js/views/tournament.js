/* Vue : tournoi (éditions, séances, classement, matchs) */
import * as store from '../store.js';
import { prepare, summary, friendSummary, sessionInfo, MIN_RELIABLE, todayStr, isDateStr } from '../stats.js';
import { dateField, bindDateFields, esc, icon, emptyState, tile, pctText, num1, plural, fmtDate, fmtDateShort, openSheet, closeSheet, confirmDialog, toast, haptic } from '../ui.js';
import { wlBar } from '../charts.js';
import { matchCard } from './shared.js';
import { avatar } from './friends.js';
import { setPreset } from '../preset.js';

const F = { tab: 'overview', by: 'points', scored: false, tid: null };

function current() {
  const ts = store.get().tournaments;
  if (!ts.length) return null;
  return ts.find((t) => t.id === F.tid) || [...ts].sort((a, b) => b.year - a.year || b.createdAt - a.createdAt)[0];
}
function data(t) {
  const st = store.get();
  const mine = prepare(st.matches).filter((m) => m.tournamentId === t.id);
  const fm = st.friendMatches.filter((m) => m.tournamentId === t.id);
  return { mine, fm };
}

/* ---------- Pastilles des séances ---------- */
function sessionDots(t) {
  const info = sessionInfo(t);
  return `<div class="sess-dots">${t.sessions.map((s) => {
    const cls = s.done ? 'done' : info.current && info.current.n === s.n ? 'now' : '';
    return `<div class="sess-dot ${cls}"><span>${s.done ? '✓' : s.n}</span><em>S${s.n}</em></div>`;
  }).join('<i class="sess-line"></i>')}</div>`;
}
const sessionLabel = (t, s) => s.done ? 'Terminée' : sessionInfo(t).current?.n === s.n ? 'En cours' : 'À venir';

/* ---------- Onglets ---------- */
function overview(t) {
  const { mine, fm } = data(t);
  const info = sessionInfo(t);
  const s = summary(mine);
  const cur = info.current;
  const parts = new Set(); fm.forEach((m) => parts.add(m.friendId));
  return `
    <div class="card hero tournament-hero">
      <div class="eyebrow">Édition ${t.year}</div>
      <h2 class="t-title">🏆 ${esc(t.name)}</h2>
      ${sessionDots(t)}
      <p class="t-status">${info.finished ? 'Tournoi terminé 🎉' : `<b>${plural(info.remaining, 'séance')} restante${info.remaining > 1 ? 's' : ''}</b> sur ${info.total}${cur ? ` · prochaine : séance ${cur.n}${cur.date ? ' le ' + fmtDate(cur.date) : ' (date à définir)'}` : ''}`}</p>
      ${cur ? `<button class="btn btn-primary btn-lg" data-add="${cur.n}">${icon('plus', 20)} Ajouter un match (séance ${cur.n})</button>` : ''}
    </div>
    <div class="tiles">
      ${tile({ label: 'Mes matchs', value: s.n, sub: s.n ? `${s.w} V – ${s.l} D` : 'aucun pour l’instant' })}
      ${tile({ label: 'Victoires', value: pctText(s.winPct), tone: 'tone-win' })}
      ${tile({ label: 'Points', value: s.points, tone: 'accent', sub: s.n ? `${num1(s.avgPoints)} / match` : '' })}
      ${tile({ label: 'Série', value: s.n ? (s.streak.n + ' ' + (s.streak.type === 'W' ? 'V' : 'D')) : '—', sub: s.n ? `meilleure : ${s.bestWin} V` : '' })}
    </div>
    ${s.n ? `<div class="card"><h2 class="card-h">Sets</h2>
      <div class="kv"><span>Sets gagnés / perdus</span><b>${s.setsW} – ${s.setsL}</b></div>${wlBar(s.setsW, s.setsL, { height: 8 })}
      <div class="kv mt"><span>Points marqués / encaissés</span><b>${s.ptsFor} / ${s.ptsAgainst}</b></div></div>` : ''}
    <div class="card">
      <div class="kv"><span>Amis engagés dans le tournoi</span><b>${parts.size}</b></div>
      <div class="kv"><span>Résultats d'amis enregistrés</span><b>${fm.length}</b></div>
    </div>
    <div class="btn-row"><button class="btn btn-ghost" data-edit-t>${icon('edit', 18)} Modifier le tournoi</button><button class="btn btn-danger-ghost" data-del-t>${icon('trash', 18)}</button></div>`;
}

function sessionsTab(t) {
  const { mine, fm } = data(t);
  const groups = t.sessions.map((s) => ({ s, mine: mine.filter((m) => m.tournamentSession === s.n), fm: fm.filter((m) => m.tournamentSession === s.n) }));
  const orphan = { mine: mine.filter((m) => !m.tournamentSession), fm: fm.filter((m) => !m.tournamentSession) };
  const card = ({ s, mine: ms, fm: fs }) => {
    const sm = summary(ms);
    const fw = fs.filter((m) => m.result === 'win').length;
    return `<div class="card sess-card ${s.done ? 'is-done' : ''}">
      <div class="sess-head">
        <div><h2>Séance ${s.n}</h2><span class="muted small">${s.date ? fmtDate(s.date) : 'Date à définir'}</span></div>
        <span class="tag ${s.done ? 'tag-ok' : sessionLabel(t, s) === 'En cours' ? 'tag-now' : 'tag-muted'}">${sessionLabel(t, s)}</span>
      </div>
      ${ms.length ? `<div class="kv"><span>Mon bilan</span><b>${sm.w} V – ${sm.l} D · ${sm.points} pts</b></div>${wlBar(sm.w, sm.l)}
        <div class="stack-sm mt">${[...ms].reverse().map((m) => matchCard(m)).join('')}</div>` : '<p class="muted small">Aucun match enregistré pour cette séance.</p>'}
      ${fs.length ? `<div class="kv mt"><span>Résultats d'amis</span><b>${fw} V – ${fs.length - fw} D</b></div>` : ''}
      <div class="btn-row mt"><button class="btn btn-ghost" data-add="${s.n}">${icon('plus', 18)} Ajouter un match</button>
        <button class="btn btn-ghost" data-toggle="${s.n}">${s.done ? 'Rouvrir' : '✓ Terminer'}</button></div>
    </div>`;
  };
  return groups.map(card).join('') + (orphan.mine.length || orphan.fm.length ? `<div class="card"><h2 class="card-h">Sans séance</h2><p class="muted small">Ces matchs sont rattachés au tournoi mais pas à une séance précise.</p><div class="stack-sm mt">${orphan.mine.map((m) => matchCard(m)).join('')}</div></div>` : '');
}

function rankingTab(t) {
  const st = store.get();
  const { mine, fm } = data(t);
  const ms = summary(mine);
  const list = [{ id: 'me', me: true, name: st.settings.playerName || 'Moi', n: ms.n, w: ms.w, l: ms.l, points: ms.points, winPct: ms.winPct, withScore: ms.n, withoutScore: 0, complete: ms.n > 0, href: '#/stats' }];
  const ids = [...new Set(fm.map((m) => m.friendId))];
  for (const id of ids) {
    const f = store.getFriend(id);
    if (!f) continue;
    let arr = fm.filter((m) => m.friendId === id);
    if (F.scored) arr = arr.filter((m) => Array.isArray(m.sets) && m.sets.length);
    const s = friendSummary(arr);
    list.push({ id, me: false, name: f.name, n: s.n, w: s.w, l: s.l, points: s.points, winPct: s.winPct, withScore: s.withScore, withoutScore: s.withoutScore, complete: s.complete, href: `#/friend/${encodeURIComponent(id)}` });
  }
  const active = list.filter((e) => e.n > 0);
  const maxN = Math.max(0, ...active.map((e) => e.n));
  let ranked, unranked = [];
  if (F.by === 'points') ranked = [...active].sort((a, b) => b.points - a.points || b.n - a.n);
  else { ranked = active.filter((e) => e.n >= MIN_RELIABLE).sort((a, b) => b.winPct - a.winPct || b.n - a.n); unranked = active.filter((e) => e.n < MIN_RELIABLE); }
  const row = (e, rank) => {
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank ?? '–';
    return `<a class="rank-row ${e.me ? 'me' : ''}" href="${esc(e.href)}"><span class="rk">${medal}</span>${avatar(e.name, 40)}
      <span class="rk-main"><span class="rk-name">${esc(e.name)}${e.me ? ' <span class="chip chip-me">Moi</span>' : ''}</span>
        <span class="rk-sub">${plural(e.n, 'match', 'matchs')} · ${e.w} V – ${e.l} D · ${num1(e.points / e.n)} pt/match</span>
        <span class="rk-tags">${e.complete ? '<span class="chip chip-score">Données complètes</span>' : `<span class="chip chip-dashed">${e.withoutScore} sans score</span>`}${maxN > e.n ? `<span class="chip chip-warn">${maxN - e.n} match${maxN - e.n > 1 ? 's' : ''} de moins</span>` : ''}</span></span>
      <span class="rk-val"><b>${F.by === 'points' ? e.points : pctText(e.winPct)}</b>${F.by === 'points' ? '<small>pts</small>' : ''}</span></a>`;
  };
  return `<div class="filters">
      <div class="seg" role="radiogroup"><label><input type="radio" name="by" value="points" ${F.by === 'points' ? 'checked' : ''}><span>Points</span></label>
        <label><input type="radio" name="by" value="pct" ${F.by === 'pct' ? 'checked' : ''}><span>% victoires</span></label></div>
      <label class="switch-row"><span>Matchs avec score uniquement<small>Exclut les résultats d'amis sans score</small></span><input type="checkbox" class="switch" id="scored-only" ${F.scored ? 'checked' : ''}></label>
    </div>
    ${active.length < 2 ? `<div class="notice">${icon('info', 18)}<span>Le classement du tournoi apparaît dès que vous et au moins un ami avez un match enregistré dans ce tournoi.</span></div>` : ''}
    ${new Set(active.map((e) => e.n)).size > 1 ? `<div class="notice warn">${icon('alert', 18)}<span>Les joueurs n'ont pas le même nombre de matchs (de ${Math.min(...active.map((e) => e.n))} à ${maxN}) : comparez aussi les points par match.</span></div>` : ''}
    ${F.by === 'pct' ? `<p class="muted small">Le % de victoires n'est classé qu'à partir de ${MIN_RELIABLE} matchs.</p>` : ''}
    <div class="stack-sm">${ranked.map((e, i) => row(e, i + 1)).join('')}</div>
    ${unranked.length ? `<h3 class="month-sep plain">Moins de ${MIN_RELIABLE} matchs — non classés</h3><div class="stack-sm">${unranked.map((e) => row(e, null)).join('')}</div>` : ''}`;
}

function matchesTab(t) {
  const { mine, fm } = data(t);
  const friends = store.get().friends;
  const byFriend = friends.map((f) => ({ f, list: fm.filter((m) => m.friendId === f.id) })).filter((x) => x.list.length);
  return `<div class="section-head"><h2>Mes matchs</h2><span class="muted small">${plural(mine.length, 'match', 'matchs')}</span></div>
    <div class="stack-sm">${mine.length ? [...mine].reverse().map((m) => matchCard(m)).join('') : '<div class="card empty small-empty"><p class="muted">Aucun match de tournoi pour l’instant.</p></div>'}</div>
    ${byFriend.length ? `<div class="section-head"><h2>Amis</h2></div><div class="stack-sm">${byFriend.map(({ f, list }) => {
      const w = list.filter((m) => m.result === 'win').length;
      return `<a class="card friend-card" href="#/friend/${f.id}">${avatar(f.name)}<div class="fc-main"><div class="fc-top"><b>${esc(f.name)}</b><span class="muted small">${w} V – ${list.length - w} D</span></div>${wlBar(w, list.length - w, { height: 6 })}</div>${icon('right', 18)}</a>`;
    }).join('')}</div>` : ''}`;
}

/* ---------- Rendu ---------- */
export function render() {
  const t = current();
  if (!t) {
    return `<section class="page"><header class="page-head"><h1>Tournoi</h1></header>
      ${emptyState({ emoji: '🏆', title: 'Aucun tournoi', text: 'Créez l’édition de votre tournoi : séances, matchs, classement et bilan par séance.' })}
      <button class="btn btn-primary btn-lg btn-block" id="new-t">${icon('plus', 20)} Créer le tournoi ${new Date().getFullYear()}</button></section>`;
  }
  const ts = store.get().tournaments;
  const tabs = [['overview', 'Aperçu'], ['sessions', 'Séances'], ['ranking', 'Classement'], ['matches', 'Matchs']];
  return `<section class="page">
    <header class="page-head"><h1>Tournoi</h1>
      ${ts.length > 1 ? `<select id="t-select" class="t-select" aria-label="Édition">${ts.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)} ${x.year}</option>`).join('')}</select>` : ''}
      <button class="btn btn-ghost btn-sm" id="new-t">${icon('plus', 16)} Édition</button></header>
    <div class="seg seg-tabs" role="tablist">${tabs.map(([k, l]) => `<label><input type="radio" name="ttab" value="${k}" ${F.tab === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div id="t-body" class="stack">${body(t)}</div>
  </section>`;
}
function body(t) { return F.tab === 'sessions' ? sessionsTab(t) : F.tab === 'ranking' ? rankingTab(t) : F.tab === 'matches' ? matchesTab(t) : overview(t); }

/* ---------- Création / édition ---------- */
function tournamentSheet(t) {
  const editing = !!t;
  const base = t || { name: 'Tournoi', year: new Date().getFullYear(), sessions: [{ n: 1, done: true }, { n: 2, done: false }, { n: 3, done: false }] };
  let sessions = base.sessions.map((s) => ({ ...s }));
  const rows = () => sessions.map((s, i) => `<div class="sess-row" data-i="${i}"><span class="sr-n">S${i + 1}</span>
      ${dateField({ attrs: 'data-date', value: s.date || '', label: `Date de la séance ${i + 1}` })}
      <label class="sr-done"><input type="checkbox" data-done ${s.done ? 'checked' : ''}><span>Terminée</span></label></div>`).join('');
  openSheet(`<h3 class="sheet-title">${editing ? 'Modifier le tournoi' : 'Nouveau tournoi'}</h3>
    <form id="t-form" class="stack" autocomplete="off" novalidate>
      <div class="grid2">
        <label class="field"><span class="field-label">Nom</span><input name="name" type="text" maxlength="40" value="${esc(base.name)}" required></label>
        <label class="field"><span class="field-label">Édition (année)</span><input name="year" type="text" inputmode="numeric" maxlength="4" value="${base.year}"></label>
      </div>
      <label class="field"><span class="field-label">Nombre de séances</span>
        <select name="count">${[1, 2, 3, 4, 5, 6].map((n) => `<option ${n === sessions.length ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="field"><span class="field-label">Séances <em>(date facultative — cochez celles déjà jouées)</em></span><div class="stack-sm" id="sess-rows">${rows()}</div></div>
      <div class="sheet-actions"><button type="button" class="btn btn-ghost" data-sheet-close>Annuler</button><button class="btn btn-primary" type="submit">${editing ? 'Enregistrer' : 'Créer'}</button></div>
      <div class="hint center" id="t-hint"></div>
    </form>`, {
    onMount: (p) => {
      const form = p.querySelector('#t-form');
      const box = p.querySelector('#sess-rows');
      const hint = p.querySelector('#t-hint');
      bindDateFields(p);
      const sync = () => { sessions = [...box.querySelectorAll('.sess-row')].map((r, i) => ({ n: i + 1, date: r.querySelector('[data-date]').value || undefined, done: r.querySelector('[data-done]').checked })); };
      box.addEventListener('change', sync);
      form.count.addEventListener('change', () => {
        sync();
        const n = Number(form.count.value);
        while (sessions.length < n) sessions.push({ n: sessions.length + 1, done: false });
        sessions = sessions.slice(0, n).map((s, i) => ({ ...s, n: i + 1 }));
        box.innerHTML = rows();
        bindDateFields(box);
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sync();
        const name = form.name.value.trim();
        const year = Number(form.year.value);
        if (!name) { hint.textContent = 'Indiquez un nom'; return; }
        if (!Number.isInteger(year) || year < 1990 || year > 2200) { hint.textContent = 'Année invalide'; return; }
        if (sessions.some((s) => s.date && !isDateStr(s.date))) { hint.textContent = 'Date invalide'; return; }
        haptic();
        if (editing) {
          store.updateTournament(t.id, { name, year, sessions });
          // Matchs rattachés à une séance supprimée : détachés de la séance
          const n = sessions.length;
          const st = store.get();
          st.matches.filter((m) => m.tournamentId === t.id && m.tournamentSession > n).forEach((m) => store.updateMatch(m.id, { tournamentSession: undefined }));
          st.friendMatches.filter((m) => m.tournamentId === t.id && m.tournamentSession > n).forEach((m) => store.updateFriendMatch(m.id, { tournamentSession: undefined }));
          toast('Tournoi modifié');
        } else {
          const nt = store.addTournament({ name, year, sessions });
          F.tid = nt.id; F.tab = 'overview';
          toast(`${name} ${year} créé`, { kind: 'win' });
        }
        closeSheet();
        document.dispatchEvent(new Event('ibad:refresh'));
      });
    },
  });
}

export function mount(root, params, signal) {
  const box = root.querySelector('#t-body');
  const draw = () => { const t = current(); if (t) box.innerHTML = body(t); };
  root.addEventListener('click', async (e) => {
    if (e.target.closest('#new-t')) return tournamentSheet(null);
    const t = current();
    if (!t) return;
    if (e.target.closest('[data-edit-t]')) return tournamentSheet(t);
    const add = e.target.closest('[data-add]');
    if (add) { setPreset({ tournamentId: t.id, session: Number(add.dataset.add) }); location.hash = '#/add'; return; }
    const tg = e.target.closest('[data-toggle]');
    if (tg) {
      const n = Number(tg.dataset.toggle);
      store.updateTournament(t.id, { sessions: t.sessions.map((s) => (s.n === n ? { ...s, done: !s.done } : s)) });
      toast(t.sessions[n - 1].done ? `Séance ${n} rouverte` : `Séance ${n} terminée ✓`, { kind: t.sessions[n - 1].done ? '' : 'win' });
      return;
    }
    if (e.target.closest('[data-del-t]')) {
      const { mine, fm } = data(t);
      const ok = await confirmDialog({ title: `Supprimer ${t.name} ${t.year} ?`, message: `Le tournoi et ses séances seront supprimés. Les <b>${mine.length + fm.length} match(s)</b> associés sont <b>conservés</b> mais ne seront plus rattachés au tournoi.`, confirmText: 'Supprimer le tournoi', danger: true });
      if (ok) { store.deleteTournament(t.id); F.tid = null; toast('Tournoi supprimé'); }
    }
  }, { signal });
  if (!box) return;
  root.addEventListener('change', (e) => {
    const x = e.target;
    if (x.name === 'ttab') F.tab = x.value;
    else if (x.name === 'by') F.by = x.value;
    else if (x.id === 'scored-only') F.scored = x.checked;
    else if (x.id === 't-select') { F.tid = x.value; document.dispatchEvent(new Event('ibad:refresh')); return; }
    else return;
    draw();
  }, { signal });
}
