/* ui.js — helpers d'interface : échappement, icônes, formats, toasts, feuilles modales */
import { MIN_RELIABLE, parseDate, isDateStr } from './stats.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  right: '<polyline points="9 18 15 12 9 6"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
};
export function icon(name, size = 22) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------- Formats ---------- */
/* Dates affichées au format JJ/MM/AAAA (stockage interne en AAAA-MM-JJ) */
const fmtWeek = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });
export const isoToFr = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
export const frToIso = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
export const fmtDate = isoToFr;
export const fmtDateShort = (s) => isoToFr(s).slice(0, 5);
export const fmtDateShortY = isoToFr;
export const fmtWeekday = (s) => fmtWeek.format(parseDate(s));
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const num1 = (v) => (v === null || v === undefined || Number.isNaN(v) ? '—' : nf1.format(v));
export const pctText = (v) => (v === null || v === undefined ? '—' : `${Math.round(v)} %`);
export const plural = (n, one, many) => `${n} ${n > 1 ? many || one + 's' : one}`;
export const initials = (s) => (String(s).trim()[0] || '?').toUpperCase();

/** Pastille de fiabilité (échantillon insuffisant) */
export function reliabilityTag(n) {
  if (n === 0) return '<span class="tag tag-muted">Aucune donnée</span>';
  if (n < MIN_RELIABLE) return `<span class="tag tag-warn" title="Moins de ${MIN_RELIABLE} matchs : tendance non fiable">⚠ ${plural(n, 'match')} · peu fiable</span>`;
  return '';
}

/* ---------- Toasts ---------- */
let toastTimer;
export function toast(msg, opts = {}) {
  const host = document.getElementById('toast');
  host.innerHTML = `<div class="toast-box ${opts.kind || ''}" role="status">${esc(msg)}${opts.action ? `<button class="toast-action" data-toast-action>${esc(opts.action)}</button>` : ''}</div>`;
  host.classList.add('show');
  clearTimeout(toastTimer);
  const btn = host.querySelector('[data-toast-action]');
  if (btn) btn.onclick = () => { host.classList.remove('show'); opts.onAction && opts.onAction(); };
  toastTimer = setTimeout(() => host.classList.remove('show'), opts.duration || 2600);
}

/* ---------- Feuille modale (bottom sheet) ---------- */
let sheetCleanup = null;
export function openSheet(contentHtml, { onMount, onClose, title } = {}) {
  closeSheet(true);
  const root = document.getElementById('sheet');
  root.innerHTML = `<div class="sheet-backdrop" data-sheet-close></div>
    <div class="sheet-panel" role="dialog" aria-modal="true" ${title ? `aria-label="${esc(title)}"` : ''}>
      <div class="sheet-grab"></div>
      <div class="sheet-body">${contentHtml}</div>
    </div>`;
  root.classList.add('open');
  document.body.classList.add('no-scroll');
  const panel = root.querySelector('.sheet-panel');
  const onClick = (e) => { if (e.target.closest('[data-sheet-close]')) closeSheet(); };
  root.addEventListener('click', onClick);
  const onKey = (e) => { if (e.key === 'Escape') closeSheet(); };
  document.addEventListener('keydown', onKey);
  sheetCleanup = () => {
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    onClose && onClose();
  };
  onMount && onMount(panel);
  return panel;
}
export function closeSheet(silent = false) {
  const root = document.getElementById('sheet');
  if (!root.classList.contains('open')) return;
  root.classList.remove('open');
  document.body.classList.remove('no-scroll');
  const done = sheetCleanup;
  sheetCleanup = null;
  done && done();
  if (!silent) setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 260);
}

/** Boîte de confirmation → Promise<boolean>. `message` est du HTML de confiance : y échapper (esc) toute donnée utilisateur. */
export function confirmDialog({ title, message, confirmText = 'Confirmer', danger = false, cancelText = 'Annuler' }) {
  return new Promise((resolve) => {
    let result = false;
    openSheet(
      `<h3 class="sheet-title">${esc(title)}</h3>
       <p class="muted">${message}</p>
       <div class="sheet-actions">
         <button class="btn btn-ghost" data-sheet-close>${esc(cancelText)}</button>
         <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${esc(confirmText)}</button>
       </div>`,
      {
        onMount: (p) => p.querySelector('[data-confirm]').addEventListener('click', () => { result = true; closeSheet(); }),
        onClose: () => resolve(result),
      }
    );
  });
}

/** Retour haptique léger (iOS ne supporte pas vibrate : sans effet) */
export const haptic = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (_) { /* ignore */ } };

/* ---------- Composants HTML ---------- */
export function emptyState({ emoji = '🏸', title, text, ctaHref, ctaLabel }) {
  return `<div class="empty card">
    <div class="empty-emoji">${emoji}</div>
    <h3>${esc(title)}</h3>
    <p class="muted">${text}</p>
    ${ctaHref ? `<a class="btn btn-primary" href="${ctaHref}">${esc(ctaLabel)}</a>` : ''}
  </div>`;
}
export function tile({ label, value, sub = '', tone = '', icon: ic = '' }) {
  return `<div class="tile ${tone}"><div class="tile-label">${ic}${esc(label)}</div><div class="tile-value">${value}</div>${sub ? `<div class="tile-sub">${sub}</div>` : ''}</div>`;
}
export function streakText(st) {
  if (!st || !st.n) return '—';
  return `${st.n} ${st.type === 'W' ? (st.n > 1 ? 'victoires' : 'victoire') : (st.n > 1 ? 'défaites' : 'défaite')}`;
}
export function streakShort(st) {
  if (!st || !st.n) return '—';
  return `${st.n}<small> ${st.type === 'W' ? 'V' : 'D'}</small>`;
}
export function scoreText(sets) {
  return sets.map((s) => `${s.me}-${s.opp}`).join(' · ');
}
/** Pastille de forme (derniers résultats) */
export function formDots(list, n = 10) {
  const last = list.slice(-n);
  return `<div class="form-dots" aria-label="Derniers résultats">${last.map((m) => `<span class="dot ${m.win ? 'w' : 'l'}">${m.win ? 'V' : 'D'}</span>`).join('')}</div>`;
}

/* ---------- Champ date JJ/MM/AAAA (saisie au clavier + calendrier natif) ----------
   Un <input type="hidden"> garde la valeur ISO sous le nom/id d'origine : le reste du code lit toujours « AAAA-MM-JJ ». */
export function dateField({ name = '', id = '', value = '', max = '', min = '1900-01-01', attrs = '', label = 'Date' } = {}) {
  const hid = `${name ? `name="${name}"` : ''} ${id ? `id="${id}"` : ''} ${attrs}`;
  return `<div class="datefield" data-max="${max}" data-min="${min}">
    <input type="text" class="date-text" inputmode="numeric" maxlength="10" placeholder="JJ/MM/AAAA" autocomplete="off" aria-label="${esc(label)}" value="${isoToFr(value)}">
    <span class="date-pick" aria-hidden="false">${icon('calendar', 20)}<input type="date" class="date-native" tabindex="-1" aria-label="Ouvrir le calendrier" value="${value}" ${max ? `max="${max}"` : ''} min="${min}"></span>
    <input type="hidden" ${hid} value="${value}">
  </div>`;
}
export function bindDateFields(root, signal) {
  const opts = signal ? { signal } : undefined;
  root.querySelectorAll('.datefield').forEach((box) => {
    const text = box.querySelector('.date-text'), nat = box.querySelector('.date-native'), hid = box.querySelector('input[type=hidden]');
    const max = box.dataset.max, min = box.dataset.min;
    const emit = (type) => hid.dispatchEvent(new Event(type, { bubbles: true }));
    const apply = (iso, { change }) => {
      const changed = hid.value !== iso;
      hid.value = iso; nat.value = iso;
      emit('input');
      if (change && changed) emit('change');
    };
    text.addEventListener('input', () => {
      const d = text.value.replace(/\D/g, '').slice(0, 8);
      let v = d;
      if (d.length > 4) v = `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
      else if (d.length > 2) v = `${d.slice(0, 2)}/${d.slice(2)}`;
      text.value = v;
      if (v === '') { text.classList.remove('invalid'); return apply('', { change: true }); }
      if (v.length < 10) { text.classList.remove('invalid'); return apply('', { change: false }); }
      const iso = frToIso(v);
      const ok = iso && isDateStr(iso) && (!max || iso <= max) && (!min || iso >= min);
      text.classList.toggle('invalid', !ok);
      apply(ok ? iso : '', { change: ok });
    }, opts);
    text.addEventListener('focus', () => text.select(), opts);
    nat.addEventListener('change', () => {
      text.value = isoToFr(nat.value);
      text.classList.remove('invalid');
      apply(nat.value, { change: true });
    }, opts);
  });
}
