/* Composants partagés entre vues : formulaire de sets, carte de match */
import { validateSets, normName, categories, DEFAULT_CATEGORIES, defaultSession } from '../stats.js';
import * as store from '../store.js';
import { esc, fmtDateShortY, icon, scoreText } from '../ui.js';

/* ---------- Formulaire de scores ---------- */
export function setsFormHtml({ left = 'Moi', right = 'Adversaire', sets = [] } = {}) {
  const row = (i) => {
    const s = sets[i] || {};
    return `<div class="set-row" data-set="${i}" ${i === 2 && !s.me && s.me !== 0 ? 'hidden' : ''}>
      <span class="set-name">Set ${i + 1}</span>
      <input type="text" class="score-in" data-side="me" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" enterkeyhint="next" aria-label="Set ${i + 1} : ${esc(left)}" value="${s.me ?? ''}">
      <span class="set-dash">–</span>
      <input type="text" class="score-in" data-side="opp" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" enterkeyhint="next" aria-label="Set ${i + 1} : ${esc(right)}" value="${s.opp ?? ''}">
      <span class="set-badge" aria-hidden="true"></span>
    </div>`;
  };
  return `<div class="sets" data-sets>
    <div class="sets-head"><span></span><span>${esc(left)}</span><span></span><span>${esc(right)}</span><span></span></div>
    ${row(0)}${row(1)}${row(2)}
    <div class="set-errors" aria-live="polite"></div>
  </div>`;
}

/**
 * Lie le formulaire de sets. onChange(validation) est appelé à chaque saisie.
 * Retourne { read, validate, setValues }
 */
export function bindSetsForm(root, { optional = false, strict = true, onChange } = {}) {
  const box = root.querySelector('[data-sets]');
  const rows = [...box.querySelectorAll('.set-row')];
  const errBox = box.querySelector('.set-errors');
  const inputs = [...box.querySelectorAll('input')];
  const read = () => rows.map((r) => ({ me: r.querySelector('[data-side=me]').value.trim(), opp: r.querySelector('[data-side=opp]').value.trim() }));

  const refresh = () => {
    const raw = read();
    const v = validateSets(raw, { optional, strict });
    // Le 3e set n'apparaît que si nécessaire (ou déjà rempli)
    const third = rows[2];
    const showThird = v.needThird || raw[2].me !== '' || raw[2].opp !== '';
    third.hidden = !showThird;
    if (!showThird) { third.querySelector('[data-side=me]').value = ''; third.querySelector('[data-side=opp]').value = ''; }
    // Badges de set + erreurs de règle (les "manquants" restent discrets)
    rows.forEach((r, i) => {
      const b = r.querySelector('.set-badge');
      const s = v.sets[i];
      const hasErr = v.errors.some((e) => e.set === i && e.kind === 'rule');
      r.classList.toggle('invalid', hasErr);
      r.classList.toggle('won', !!s && s.me > s.opp);
      r.classList.toggle('lost', !!s && s.me < s.opp);
      b.textContent = s ? (s.me > s.opp ? 'V' : 'D') : '';
    });
    const ruleErrs = v.errors.filter((e) => e.kind === 'rule');
    errBox.innerHTML = ruleErrs.map((e) => `<div class="err">${icon('alert', 14)} ${esc(e.msg)}</div>`).join('');
    onChange && onChange(v, raw);
    return v;
  };

  inputs.forEach((inp) => {
    inp.addEventListener('input', () => {
      const clean = inp.value.replace(/\D/g, '').slice(0, 2);
      if (clean !== inp.value) inp.value = clean;
      refresh();
      if (clean.length === 2) {
        const i = inputs.indexOf(inp);
        const next = inputs.slice(i + 1).find((x) => !x.closest('[hidden]'));
        if (next) next.focus();
      }
    });
    inp.addEventListener('focus', () => inp.select());
  });
  return {
    read,
    validate: refresh,
    setValues(sets) {
      rows.forEach((r, i) => {
        r.querySelector('[data-side=me]').value = sets[i] ? sets[i].me : '';
        r.querySelector('[data-side=opp]').value = sets[i] ? sets[i].opp : '';
      });
      refresh();
    },
  };
}

/* ---------- Carte de match (mes matchs) ---------- */
export function matchCard(m, { link = true } = {}) {
  const win = m.win;
  const tag = link ? 'a' : 'div';
  const href = link ? `href="#/match/${esc(m.id)}"` : '';
  return `<${tag} class="match-card ${win ? 'win' : 'loss'}" ${href}>
    <div class="mc-badge">${win ? 'V' : 'D'}</div>
    <div class="mc-main">
      <div class="mc-top"><b class="mc-opp">${esc(m.opponent)}</b>${m.type === 'double' ? '<span class="chip">Double</span>' : ''}${m.tournamentId ? `<span class="chip chip-trophy">🏆${m.tournamentSession ? ' S' + m.tournamentSession : ''}</span>` : m.category ? `<span class="chip chip-cat">${esc(m.category)}</span>` : ''}</div>
      <div class="mc-sub">${fmtDateShortY(m.date)}${Number.isFinite(m.opponentAge) ? ` · ${m.opponentAge} ans` : ''}</div>
      <div class="mc-sets">${m.sets.map((s) => `<span class="${s.me > s.opp ? 'sw' : 'sl'}">${s.me}-${s.opp}</span>`).join('')}</div>
    </div>
    <div class="mc-right"><div class="mc-res">${m.mySets}<small>–</small>${m.oppSets}</div><div class="mc-pts">+${m.rankPts} pt${m.rankPts > 1 ? 's' : ''}</div></div>
  </${tag}>`;
}

export const scoreLine = scoreText;

/* ---------- Champs « catégorie » et « tournoi » (formulaires de match, amis inclus) ---------- */
export function categoryFieldHtml(value = '') {
  const st = store.get();
  const known = categories([...st.matches, ...st.friendMatches]).map((c) => c.name);
  const sugg = [...new Map([...DEFAULT_CATEGORIES, ...known].map((c) => [normName(c), c])).values()];
  return `<div class="field"><span class="field-label">Catégorie <em>(facultatif)</em></span>
    <input name="category" type="text" maxlength="40" placeholder="Tournoi, amical, entraînement…" value="${esc(value)}" autocomplete="off">
    <div class="chips cat-chips" data-cat-chips>${sugg.map((c) => `<button type="button" class="chip-btn" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  </div>`;
}
export function bindCategoryField(root, signal) {
  const input = root.querySelector('[name=category]');
  const sync = () => root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('on', normName(b.dataset.cat) === normName(input.value)));
  root.querySelector('[data-cat-chips]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    input.value = normName(input.value) === normName(b.dataset.cat) ? '' : b.dataset.cat;
    sync();
  }, signal ? { signal } : undefined);
  input.addEventListener('input', sync, signal ? { signal } : undefined);
  sync();
  return input;
}

export function tournamentFieldHtml(value = '', session = null) {
  const ts = store.get().tournaments;
  if (!ts.length) return `<div class="field tournament-field"><span class="field-label">Tournoi <em>(facultatif)</em></span><a class="btn btn-ghost btn-sm" href="#/tournament">🏆 Créer un tournoi (ex. édition 2026)</a></div>`;
  const t = ts.find((x) => x.id === value);
  return `<div class="field tournament-field"><span class="field-label">Tournoi <em>(facultatif)</em></span>
    <select name="tournamentId"><option value="">Aucun</option>${ts.map((x) => `<option value="${esc(x.id)}" ${x.id === value ? 'selected' : ''}>🏆 ${esc(x.name)} ${x.year}</option>`).join('')}</select>
    <div class="chips" data-session-chips ${t ? '' : 'hidden'}>${t ? sessionChips(t, session) : ''}</div>
    <input type="hidden" name="tournamentSession" value="${session ?? ''}">
  </div>`;
}
function sessionChips(t, active) {
  return t.sessions.map((s) => `<button type="button" class="chip-btn ${s.n === active ? 'on' : ''}" data-session="${s.n}">Séance ${s.n}${s.done ? ' ✓' : ''}</button>`).join('');
}
/** getDate : () => 'YYYY-MM-DD' (pour proposer la séance correspondant à la date) */
export function bindTournamentField(root, { categoryInput, getDate, signal }) {
  const sel = root.querySelector('[name=tournamentId]');
  if (!sel) return;
  const chips = root.querySelector('[data-session-chips]');
  const hidden = root.querySelector('[name=tournamentSession]');
  const opts = signal ? { signal } : undefined;
  const draw = (active) => {
    const t = store.getTournament(sel.value);
    chips.hidden = !t;
    hidden.value = t && active ? active : '';
    chips.innerHTML = t ? sessionChips(t, active) : '';
  };
  sel.addEventListener('change', () => {
    const t = store.getTournament(sel.value);
    if (t) {
      draw(defaultSession(t, getDate()));
      if (categoryInput && !categoryInput.value.trim()) { categoryInput.value = 'Tournoi'; categoryInput.dispatchEvent(new Event('input', { bubbles: true })); }
    } else draw(null);
  }, opts);
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-session]');
    if (!b) return;
    draw(Number(b.dataset.session));
  }, opts);
}
export function readTournament(form) {
  const id = form.querySelector('[name=tournamentId]');
  if (!id || !id.value) return { tournamentId: undefined, tournamentSession: undefined };
  const s = Number(form.querySelector('[name=tournamentSession]').value);
  return { tournamentId: id.value, tournamentSession: s || undefined };
}
