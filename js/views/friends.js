/* Vues : amis (liste + fiche d'un ami). Totalement séparées de mes propres matchs. */
import * as store from '../store.js';
import { friendSummary, todayStr, isDateStr, validateSets, MIN_RELIABLE } from '../stats.js';
import { dateField, bindDateFields, esc, icon, emptyState, initials, pctText, num1, plural, streakShort, fmtDate, fmtDateShortY, openSheet, closeSheet, confirmDialog, toast, scoreText, reliabilityTag, tile, haptic } from '../ui.js';
import { wlBar } from '../charts.js';
import { setsFormHtml, bindSetsForm, categoryFieldHtml, bindCategoryField, tournamentFieldHtml, bindTournamentField, readTournament } from './shared.js';
import { categories, normName, pct } from '../stats.js';

const hue = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const avatar = (name, size = 44) => `<span class="avatar" style="width:${size}px;height:${size}px;--h:${hue(name)}">${esc(initials(name))}</span>`;

/* ---------- Liste ---------- */
export const list = {
  render() {
    const st = store.get();
    const header = `<header class="page-head"><h1>Amis</h1><button class="btn btn-primary btn-sm" id="add-friend">${icon('plus', 18)} Ajouter</button></header>`;
    if (!st.friends.length) {
      return `<section class="page">${header}${emptyState({ emoji: '👥', title: 'Aucun ami pour l’instant', text: 'Ajoutez vos partenaires de jeu pour suivre leurs victoires et défaites — même sans connaître le score exact. Leurs matchs restent séparés des vôtres.' })}</section>`;
    }
    const rows = st.friends.map((f) => ({ f, s: friendSummary(store.friendMatchesOf(f.id)) })).sort((a, b) => b.s.points - a.s.points || a.f.name.localeCompare(b.f.name, 'fr'));
    return `<section class="page">${header}
      <a class="card row-card" href="#/challenges">
        <span class="rc-ic">🏆</span><span class="rc-txt"><b>Classements & défis</b><small>Comparer mes amis et moi</small></span>${icon('right', 18)}
      </a>
      <div class="stack-sm">${rows.map(({ f, s }) => `
        <a class="card friend-card" href="#/friend/${esc(f.id)}">
          ${avatar(f.name)}
          <div class="fc-main">
            <div class="fc-top"><b>${esc(f.name)}</b><span class="muted small">${s.n ? `${s.w} V – ${s.l} D` : 'Aucun match'}</span></div>
            ${s.n ? wlBar(s.w, s.l, { height: 6 }) : ''}
            <div class="fc-sub">${s.n ? `${pctText(s.winPct)} · ${s.points} pts · ${plural(s.n, 'match', 'matchs')}${s.withoutScore ? ` <span class="chip chip-dashed">${s.withoutScore} sans score</span>` : ''}` : '<span class="muted">Touchez pour ajouter un résultat</span>'}</div>
          </div>
          ${icon('right', 18)}
        </a>`).join('')}</div>
    </section>`;
  },
  mount(root, params, signal) {
    root.addEventListener('click', (e) => { if (e.target.closest('#add-friend')) friendNameSheet(); }, { signal });
  },
};

function friendNameSheet(friend) {
  openSheet(`<h3 class="sheet-title">${friend ? 'Renommer l’ami' : 'Nouvel ami'}</h3>
    <form id="fname" class="stack" autocomplete="off">
      <label class="field"><span class="field-label">Prénom ou pseudo</span>
        <input name="name" type="text" maxlength="40" required value="${esc(friend ? friend.name : '')}" placeholder="Ex. Léa" autocapitalize="words"></label>
      <div class="sheet-actions"><button type="button" class="btn btn-ghost" data-sheet-close>Annuler</button><button class="btn btn-primary" type="submit">${friend ? 'Enregistrer' : 'Ajouter'}</button></div>
    </form>`, {
    onMount: (p) => {
      const input = p.querySelector('input');
      setTimeout(() => input.focus(), 250);
      p.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) return;
        const dup = store.get().friends.find((f) => f.name.toLowerCase() === name.toLowerCase() && (!friend || f.id !== friend.id));
        if (dup) { toast('Un ami porte déjà ce nom', { kind: 'loss' }); return; }
        if (friend) { store.renameFriend(friend.id, name); toast('Ami renommé'); closeSheet(); }
        else { const f = store.addFriend(name); closeSheet(); toast(`${name} ajouté`); location.hash = `#/friend/${encodeURIComponent(f.id)}`; }
      });
    },
  });
}

/* ---------- Carte d'un match d'ami (distinction avec / sans score) ---------- */
function friendMatchRow(m) {
  const win = m.win;
  return `<button class="fm ${win ? 'win' : 'loss'} ${m.hasScore ? 'scored' : 'unscored'}" data-edit-fm="${esc(m.id)}">
    <div class="mc-badge">${win ? 'V' : 'D'}</div>
    <div class="mc-main">
      <div class="mc-top"><b>${win ? 'Victoire' : 'Défaite'}</b>${m.tournamentId ? `<span class="chip chip-trophy">🏆${m.tournamentSession ? ' S' + m.tournamentSession : ''}</span>` : m.category ? `<span class="chip chip-cat">${esc(m.category)}</span>` : ''}${m.opponent ? `<span class="muted"> contre ${esc(m.opponent)}</span>` : ''}</div>
      <div class="mc-sub">${fmtDateShortY(m.date)}${m.notes ? ' · ' + esc(m.notes).slice(0, 40) : ''}</div>
    </div>
    <div class="mc-right">${m.hasScore
      ? `<div class="mc-sets">${m.sets.map((s) => `<span class="${s.me > s.opp ? 'sw' : 'sl'}">${s.me}-${s.opp}</span>`).join('')}</div><span class="chip chip-score">Score</span>`
      : `<span class="chip chip-dashed">Sans score</span>`}</div>
  </button>`;
}

/* ---------- Fiche d'un ami ---------- */
function tournamentCards(friendId, s) {
  const ts = store.get().tournaments.filter((t) => s.list.some((m) => m.tournamentId === t.id));
  return ts.map((t) => {
    const l = s.list.filter((m) => m.tournamentId === t.id);
    const w = l.filter((m) => m.win).length;
    const info = t.sessions.map((x) => {
      const sl = l.filter((m) => m.tournamentSession === x.n);
      const sw = sl.filter((m) => m.win).length;
      return `<div class="kv"><span>Séance ${x.n}${x.done ? ' ✓' : ''}</span><b>${sl.length ? `${sw} V – ${sl.length - sw} D` : '—'}</b></div>`;
    }).join('');
    return `<div class="card t-card-friend"><div class="card-title"><h2>🏆 ${esc(t.name)} ${t.year}</h2><a class="link" href="#/tournament">Voir ${icon('right', 16)}</a></div>
      <div class="kv"><span>Bilan dans le tournoi</span><b>${w} V – ${l.length - w} D · ${pctText(pct(w, l.length))}</b></div>${wlBar(w, l.length - w)}${info}</div>`;
  }).join('');
}
const NONE = '__none__';
let catFilter = 'all';
let lastFriend = null;
export const detail = {
  render({ id }) {
    if (lastFriend !== id) { lastFriend = id; catFilter = 'all'; }
    const f = store.getFriend(id);
    if (!f) return `<section class="page"><header class="page-head"><a class="icon-btn" href="#/friends">${icon('back')}</a><h1>Ami</h1></header><div class="card empty"><h3>Ami introuvable</h3><a class="btn btn-primary" href="#/friends">Retour</a></div></section>`;
    const s = friendSummary(store.friendMatchesOf(id));
    const cats = categories(s.list);
    const shown = [...s.list].reverse().filter((m) => catFilter === 'all' || (catFilter === NONE ? !normName(m.category) : normName(m.category) === catFilter));
    const hist = shown;
    return `<section class="page">
      <header class="page-head"><a class="icon-btn" href="#/friends" aria-label="Retour">${icon('back')}</a><h1>${esc(f.name)}</h1>
        <button class="icon-btn" id="rename" aria-label="Renommer">${icon('edit', 20)}</button></header>
      <div class="card friend-hero">
        ${avatar(f.name, 64)}
        <div class="fh-main">
          <div class="fh-wl"><b class="c-win">${s.w}</b><span>V</span><b class="c-loss">${s.l}</b><span>D</span></div>
          <div class="muted small">${s.n ? `${pctText(s.winPct)} de victoires · ${plural(s.n, 'match', 'matchs')}` : 'Aucun match enregistré'}</div>
          ${reliabilityTag(s.n)}
        </div>
      </div>
      ${s.n ? `<div class="tiles tiles-3">
        ${tile({ label: 'Points', value: s.points, tone: 'accent', sub: `${num1(s.avgPoints)} / match` })}
        ${tile({ label: 'Série', value: streakShort(s.streak), tone: s.streak.type === 'W' ? 'tone-win' : 'tone-loss' })}
        ${tile({ label: 'Meilleure série', value: s.bestWin })}
      </div>
      <div class="card">
        <h2 class="card-h">Qualité des données</h2>
        <div class="kv"><span>Matchs avec score</span><b>${s.withScore}</b></div>
        <div class="kv"><span>Matchs sans score</span><b>${s.withoutScore}</b></div>
        ${s.withScore ? `<div class="kv"><span>Sets (matchs avec score)</span><b>${s.setsW} – ${s.setsL}</b></div>` : ''}
        <p class="muted small mt">Les résultats sans score comptent pour les victoires, défaites et points ; ils sont exclus des statistiques de sets.</p>
      </div>` : ''}
      ${tournamentCards(f.id, s)}
      <button class="btn btn-primary btn-lg btn-block" id="add-fm">${icon('plus', 20)} Ajouter un résultat</button>
      ${s.n ? `${cats.length ? `<div class="chips"><button type="button" class="chip-btn ${catFilter === 'all' ? 'on' : ''}" data-catf="all">Tous</button>${cats.map((c) => `<button type="button" class="chip-btn ${catFilter === c.key ? 'on' : ''}" data-catf="${esc(c.key)}">${esc(c.name)} (${c.n})</button>`).join('')}<button type="button" class="chip-btn ${catFilter === NONE ? 'on' : ''}" data-catf="${NONE}">Sans catégorie</button></div>` : ''}
      <div class="section-head"><h2>Historique</h2><span class="muted small"><span class="legend-dot solid"></span>avec score <span class="legend-dot dashed"></span>sans score</span></div>
        <div class="stack-sm">${hist.map(friendMatchRow).join('')}</div>` : ''}
      <button class="btn btn-danger-ghost btn-block" id="del-friend">${icon('trash', 18)} Supprimer cet ami</button>
    </section>`;
  },
  mount(root, { id }, signal) {
    const f = store.getFriend(id);
    if (!f) return;
    root.addEventListener('click', async (e) => {
      if (e.target.closest('#add-fm')) friendMatchSheet(f);
      const em = e.target.closest('[data-edit-fm]');
      if (em) friendMatchSheet(f, store.getFriendMatch(em.dataset.editFm));
      if (e.target.closest('#rename')) friendNameSheet(f);
      const cf = e.target.closest('[data-catf]');
      if (cf) { catFilter = cf.dataset.catf; document.dispatchEvent(new Event('ibad:refresh')); }
      if (e.target.closest('#del-friend')) {
        const n = store.friendMatchesOf(id).length;
        const ok = await confirmDialog({ title: `Supprimer ${f.name} ?`, message: `${n ? `Ses <b>${plural(n, 'match', 'matchs')}</b> seront aussi supprimés. ` : ''}Vos propres matchs ne sont pas concernés.`, confirmText: 'Supprimer', danger: true });
        if (ok) { store.deleteFriend(id); toast('Ami supprimé'); location.hash = '#/friends'; }
      }
    }, { signal });
  },
};

/* ---------- Saisie / édition d'un résultat d'ami ---------- */
function friendMatchSheet(friend, existing) {
  const m = existing || { date: todayStr(), result: 'win', opponent: '', sets: [], notes: '' };
  const hasScore = Array.isArray(m.sets) && m.sets.length > 0;
  const strict = store.get().settings.strictScore;
  openSheet(`<h3 class="sheet-title">${existing ? 'Modifier le résultat' : `Résultat de ${esc(friend.name)}`}</h3>
    <form id="fm-form" class="stack" novalidate autocomplete="off">
      <div class="seg seg-result" role="radiogroup" aria-label="Résultat">
        <label class="r-win"><input type="radio" name="result" value="win" ${m.result === 'win' ? 'checked' : ''}><span>Victoire</span></label>
        <label class="r-loss"><input type="radio" name="result" value="loss" ${m.result === 'loss' ? 'checked' : ''}><span>Défaite</span></label>
      </div>
      <div class="grid2">
        <label class="field"><span class="field-label">Date</span>${dateField({ name: 'date', value: m.date, max: todayStr() })}</label>
        <label class="field"><span class="field-label">Adversaire <em>(facultatif)</em></span><input type="text" name="opponent" maxlength="60" value="${esc(m.opponent || '')}" placeholder="Nom"></label>
      </div>
      ${categoryFieldHtml(m.category || '')}
      ${tournamentFieldHtml(m.tournamentId || '', m.tournamentSession || null)}
      <details class="score-details" ${hasScore ? 'open' : ''}>
        <summary>Ajouter le score <em>(facultatif)</em></summary>
        <p class="muted small">Score du point de vue de ${esc(friend.name)}. Laissez vide si vous ne le connaissez pas.</p>
        ${setsFormHtml({ left: friend.name.slice(0, 10), right: 'Adversaire', sets: m.sets })}
        <div id="fm-auto" class="hint"></div>
      </details>
      <label class="field"><span class="field-label">Notes <em>(facultatif)</em></span><input type="text" name="notes" maxlength="200" value="${esc(m.notes || '')}" placeholder="Tournoi, lieu…"></label>
      <div class="sheet-actions">
        ${existing ? `<button type="button" class="btn btn-danger-ghost" id="fm-del">${icon('trash', 18)}</button>` : ''}
        <button type="button" class="btn btn-ghost" data-sheet-close>Annuler</button>
        <button type="submit" class="btn btn-primary" id="fm-save">Enregistrer</button>
      </div>
      <div class="hint center" id="fm-hint"></div>
    </form>`, {
    onMount: (p) => {
      const form = p.querySelector('#fm-form');
      const save = p.querySelector('#fm-save');
      const hint = p.querySelector('#fm-hint');
      const auto = p.querySelector('#fm-auto');
      const radios = [...form.querySelectorAll('[name=result]')];
      let last = null;
      const sets = bindSetsForm(p, { optional: true, strict, onChange: (v) => { last = v; check(); } });
      bindDateFields(p);
      const catInput = bindCategoryField(p);
      bindTournamentField(p, { categoryInput: catInput, getDate: () => form.date.value });

      function check() {
        const v = last || sets.validate();
        let problem = '';
        const date = form.date.value;
        if (!isDateStr(date) || date > todayStr()) problem = 'Date invalide';
        if (!v.ok) problem = problem || v.errors.find((e) => e.kind === 'missing')?.msg || 'Score à corriger';
        if (v.ok && !v.empty) {
          radios.forEach((r) => { r.checked = r.value === (v.win ? 'win' : 'loss'); r.disabled = true; });
          auto.textContent = `Résultat déduit du score : ${v.win ? 'victoire' : 'défaite'} ${v.mySets}–${v.oppSets}.`;
        } else {
          radios.forEach((r) => { r.disabled = false; });
          auto.textContent = v.ok ? '' : 'Un score partiel est refusé : complétez-le ou videz-le.';
        }
        save.disabled = !!problem;
        hint.textContent = problem;
      }
      form.addEventListener('input', check);
      form.addEventListener('change', check);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = sets.validate();
        if (!v.ok || save.disabled) return;
        const result = v.empty ? radios.find((r) => r.checked).value : v.win ? 'win' : 'loss';
        const data = {
          friendId: friend.id, date: form.date.value, result,
          opponent: form.opponent.value.trim() || undefined,
          category: form.category.value.trim() || undefined,
          ...readTournament(form),
          sets: v.empty ? [] : v.sets,
          notes: form.notes.value.trim() || undefined,
        };
        haptic();
        if (existing) store.updateFriendMatch(existing.id, data); else store.addFriendMatch(data);
        closeSheet();
        toast(existing ? 'Résultat modifié' : `${result === 'win' ? 'Victoire' : 'Défaite'} enregistrée pour ${friend.name}`, { kind: result });
      });
      const del = p.querySelector('#fm-del');
      if (del) del.addEventListener('click', async () => {
        closeSheet();
        const ok = await confirmDialog({ title: 'Supprimer ce résultat ?', message: 'Les statistiques de cet ami seront recalculées.', confirmText: 'Supprimer', danger: true });
        if (ok) { store.deleteFriendMatch(existing.id); toast('Résultat supprimé'); }
      });
      check();
    },
  });
}
