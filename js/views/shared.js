/* Composants partagés entre vues : formulaire de sets, carte de match */
import { validateSets } from '../stats.js';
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
  const href = link ? `href="#/match/${m.id}"` : '';
  return `<${tag} class="match-card ${win ? 'win' : 'loss'}" ${href}>
    <div class="mc-badge">${win ? 'V' : 'D'}</div>
    <div class="mc-main">
      <div class="mc-top"><b class="mc-opp">${esc(m.opponent)}</b>${m.type === 'double' ? '<span class="chip">Double</span>' : ''}${m.category ? `<span class="chip chip-cat">${esc(m.category)}</span>` : ''}</div>
      <div class="mc-sub">${fmtDateShortY(m.date)}${Number.isFinite(m.opponentAge) ? ` · ${m.opponentAge} ans` : ''}</div>
      <div class="mc-sets">${m.sets.map((s) => `<span class="${s.me > s.opp ? 'sw' : 'sl'}">${s.me}-${s.opp}</span>`).join('')}</div>
    </div>
    <div class="mc-right"><div class="mc-res">${m.mySets}<small>–</small>${m.oppSets}</div><div class="mc-pts">+${m.rankPts} pt${m.rankPts > 1 ? 's' : ''}</div></div>
  </${tag}>`;
}

export const scoreLine = scoreText;
