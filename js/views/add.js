/* Vue : ajouter / modifier un match */
import * as store from '../store.js';
import { todayStr, isDateStr, normName, myAgeAt, analyze, categories, DEFAULT_CATEGORIES } from '../stats.js';
import { esc, icon, toast, haptic } from '../ui.js';
import { setsFormHtml, bindSetsForm } from './shared.js';

export function render({ id }) {
  const s = store.get();
  const editing = id ? store.getMatch(id) : null;
  if (id && !editing) return `<section class="page"><div class="card empty"><h3>Match introuvable</h3><a class="btn btn-primary" href="#/history">Retour à l'historique</a></div></section>`;
  const m = editing || { type: 'single', date: todayStr(), opponent: '', sets: [] };
  const names = [...new Map(s.matches.map((x) => [normName(x.opponent), x.opponent])).values()].sort((a, b) => a.localeCompare(b, 'fr'));
  const cats = categories(s.matches).map((c) => c.name);
  const suggestions = [...new Map([...DEFAULT_CATEGORIES, ...cats].map((c) => [normName(c), c])).values()];
  return `<section class="page">
    <header class="page-head">
      <a class="icon-btn" href="${editing ? '#/match/' + editing.id : '#/home'}" aria-label="Retour">${icon('back')}</a>
      <h1>${editing ? 'Modifier le match' : 'Nouveau match'}</h1>
    </header>
    <form id="match-form" class="stack" novalidate autocomplete="off">
      <div class="card stack">
        <div class="seg" role="radiogroup" aria-label="Type de match">
          <label><input type="radio" name="type" value="single" ${m.type !== 'double' ? 'checked' : ''}><span>Simple</span></label>
          <label><input type="radio" name="type" value="double" ${m.type === 'double' ? 'checked' : ''}><span>Double</span></label>
        </div>
        <label class="field"><span class="field-label" id="opp-label">${m.type === 'double' ? 'Adversaires' : 'Adversaire'}</span>
          <input name="opponent" type="text" list="opp-names" maxlength="60" placeholder="Nom ou pseudo" value="${esc(m.opponent)}" required autocapitalize="words" enterkeyhint="next">
          <datalist id="opp-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        </label>
        <label class="field" id="partner-field" ${m.type === 'double' ? '' : 'hidden'}><span class="field-label">Mon partenaire <em>(facultatif)</em></span>
          <input name="partner" type="text" maxlength="60" placeholder="Partenaire" value="${esc(m.partner || '')}">
        </label>
        <div class="grid2">
          <label class="field"><span class="field-label">Date</span>
            <input name="date" type="date" value="${m.date}" max="${todayStr()}" required></label>
          <label class="field"><span class="field-label">Âge adversaire</span>
            <input name="opponentAge" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="Facultatif" value="${Number.isFinite(m.opponentAge) ? m.opponentAge : ''}"></label>
        </div>
        <div id="age-hint" class="hint"></div>
        <div class="field"><span class="field-label">Catégorie <em>(facultatif)</em></span>
          <input name="category" type="text" maxlength="40" placeholder="Tournoi, entraînement…" value="${esc(m.category || '')}" autocomplete="off">
          <div class="chips cat-chips" id="cat-chips">${suggestions.map((c) => `<button type="button" class="chip-btn" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        </div>
      </div>

      <div class="card stack">
        <div class="card-title"><h2>Score</h2><span class="muted small">2 sets gagnants · 15 points</span></div>
        ${setsFormHtml({ left: 'Moi', right: 'Adversaire', sets: m.sets })}
        <div id="result-preview" class="result-preview" aria-live="polite"></div>
      </div>

      <div class="card">
        <label class="field"><span class="field-label">Notes <em>(facultatif)</em></span>
          <textarea name="notes" rows="3" maxlength="1000" placeholder="Conditions, ressenti, points à travailler…">${esc(m.notes || '')}</textarea></label>
      </div>

      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-lg" id="save-btn" disabled>${icon('check', 20)} ${editing ? 'Enregistrer les modifications' : 'Enregistrer le match'}</button>
        <div class="hint center" id="form-hint"></div>
      </div>
    </form>
  </section>`;
}

export function mount(root, { id }, signal) {
  const form = root.querySelector('#match-form');
  if (!form) return;
  const settings = store.get().settings;
  const btn = root.querySelector('#save-btn');
  const preview = root.querySelector('#result-preview');
  const hint = root.querySelector('#form-hint');
  let last = null;

  const sets = bindSetsForm(root, { strict: settings.strictScore, onChange: (v) => { last = v; check(); } });

  function fieldState() {
    const f = new FormData(form);
    const opponent = String(f.get('opponent') || '').trim();
    const date = String(f.get('date') || '');
    const ageRaw = String(f.get('opponentAge') || '').trim();
    const age = ageRaw === '' ? null : Number(ageRaw);
    return { f, opponent, date, ageRaw, age };
  }
  function check() {
    const { opponent, date, ageRaw, age } = fieldState();
    const problems = [];
    if (!opponent) problems.push('Indiquez le nom de l’adversaire');
    if (!isDateStr(date)) problems.push('Date invalide');
    else if (date > todayStr()) problems.push('La date ne peut pas être dans le futur');
    if (ageRaw !== '' && !(Number.isInteger(age) && age >= 3 && age <= 99)) problems.push('Âge : entre 3 et 99 ans');
    const v = last || sets.validate();
    if (!v.ok) problems.push(v.errors.find((e) => e.kind === 'missing')?.msg || 'Score à corriger');
    // Aperçu du résultat
    if (v.ok) {
      const win = v.win;
      preview.className = `result-preview ${win ? 'win' : 'loss'} show`;
      preview.innerHTML = `<b>${win ? 'Victoire' : 'Défaite'} ${v.mySets}–${v.oppSets}</b><span>+${win ? 3 : 1} point${win ? 's' : ''}</span>`;
    } else {
      preview.className = 'result-preview';
      preview.innerHTML = '';
    }
    // Aide âge
    const ageHint = root.querySelector('#age-hint');
    if (Number.isInteger(age) && age >= 3) {
      const mine = myAgeAt(settings, isDateStr(date) ? date : todayStr());
      if (mine !== null) {
        const d = age - mine;
        ageHint.textContent = d === 0 ? 'Même âge que vous.' : `${Math.abs(d)} an${Math.abs(d) > 1 ? 's' : ''} de ${d > 0 ? 'plus' : 'moins'} que vous.`;
      } else ageHint.innerHTML = 'Renseignez votre âge dans les <a href="#/settings">réglages</a> pour comparer.';
    } else ageHint.textContent = '';
    btn.disabled = problems.length > 0;
    hint.textContent = problems.length ? problems[0] : '';
    return problems.length === 0;
  }

  const catInput = form.querySelector('[name=category]');
  const syncChips = () => root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('on', normName(b.dataset.cat) === normName(catInput.value)));
  root.querySelector('#cat-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    catInput.value = normName(catInput.value) === normName(b.dataset.cat) ? '' : b.dataset.cat;
    syncChips();
  }, { signal });
  catInput.addEventListener('input', syncChips, { signal });
  syncChips();
  form.addEventListener('input', check, { signal });
  form.addEventListener('change', (e) => {
    if (e.target.name === 'type') {
      const dbl = e.target.value === 'double';
      root.querySelector('#partner-field').hidden = !dbl;
      root.querySelector('#opp-label').textContent = dbl ? 'Adversaires' : 'Adversaire';
    }
    check();
  }, { signal });
  form.querySelector('[name=opponentAge]').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); }, { signal });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!check()) return;
    const { f, opponent, date, age } = fieldState();
    const v = sets.validate();
    if (!v.ok) return;
    const type = f.get('type') === 'double' ? 'double' : 'single';
    const data = {
      date, opponent, type, sets: v.sets,
      category: String(f.get('category') || '').trim() || undefined,
      partner: type === 'double' ? String(f.get('partner') || '').trim() || undefined : undefined,
      opponentAge: age === null ? undefined : age,
      notes: String(f.get('notes') || '').trim() || undefined,
    };
    haptic();
    let saved;
    if (id) saved = store.updateMatch(id, data);
    else saved = store.addMatch(data);
    const a = analyze(saved);
    toast(id ? 'Match modifié' : `${a.win ? 'Victoire' : 'Défaite'} enregistrée · +${a.rankPts} pt${a.rankPts > 1 ? 's' : ''}`, { kind: a.win ? 'win' : 'loss' });
    location.hash = id ? `#/match/${id}` : '#/home';
  }, { signal });

  sets.validate();
  check();
  if (!id) setTimeout(() => form.querySelector('[name=opponent]').focus({ preventScroll: true }), 120);
}
