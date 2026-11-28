/* app.js — routeur (hash) + initialisation */
import * as store from './store.js';
import { applyTheme } from './theme.js';
import { toast, closeSheet, icon, esc } from './ui.js';
import * as home from './views/home.js';
import * as add from './views/add.js';
import * as history from './views/history.js';
import * as stats from './views/stats.js';
import * as friends from './views/friends.js';
import * as challenges from './views/challenges.js';
import * as settings from './views/settings.js';
import * as tournament from './views/tournament.js';

/* [motif, vue, onglet actif, rafraîchir quand les données changent ?] */
const ROUTES = [
  [/^#?\/?$|^#\/home$/, home, 'home', true],
  [/^#\/add(?:\/([^/]+))?$/, add, 'add', false],
  [/^#\/history$/, history, 'history', true],
  [/^#\/match\/([^/]+)$/, history.detail, 'history', true],
  [/^#\/stats$/, stats, 'stats', true],
  [/^#\/friends$/, friends.list, 'friends', true],
  [/^#\/friend\/([^/]+)$/, friends.detail, 'friends', true],
  [/^#\/challenges$/, challenges, 'challenges', true],
  [/^#\/tournament$/, tournament, 'tournament', true],
  [/^#\/settings$/, settings, 'settings', false],
];

const view = document.getElementById('view');
let ctrl = null;
let current = null;

function paramsFor(match) { return { id: match[1] ? decodeURIComponent(match[1]) : null }; }

function render({ keepScroll = false } = {}) {
  const hash = location.hash || '#/home';
  let found = null;
  for (const r of ROUTES) { const m = hash.match(r[0]); if (m) { found = { r, m }; break; } }
  if (!found) { location.hash = '#/home'; return; }
  const [, mod, tab, live] = found.r;
  const params = paramsFor(found.m);
  const y = keepScroll ? window.scrollY : 0;
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  closeSheet(true);
  current = { hash, live, mod, params };
  try {
    view.innerHTML = mod.render(params);
    view.className = 'view';
    mod.mount && mod.mount(view, params, ctrl.signal);
  } catch (err) {
    console.error(err);
    view.innerHTML = `<section class="page"><div class="card empty"><h3>Oups, une erreur est survenue</h3><p class="muted">${esc(String(err.message || err))}</p><a class="btn btn-primary" href="#/home">Accueil</a></div></section>`;
  }
  document.querySelectorAll('.tabbar [data-tab]').forEach((a) => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, y);
  if (!keepScroll) { view.classList.add('enter'); }
}

function init() {
  store.load();
  applyTheme(store.get().settings.theme);
  document.querySelectorAll('.tabbar [data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, 24); });
  window.addEventListener('hashchange', () => render());
  // Rafraîchit la vue courante quand les données changent (sauf formulaires)
  store.subscribe(() => { if (current && current.live) render({ keepScroll: true }); });
  document.addEventListener('ibad:refresh', () => render({ keepScroll: true }));
  render();
  if (!store.isStorageOK()) toast('Stockage local indisponible : exportez vos données', { kind: 'loss', duration: 5000 });

  // Demande un stockage persistant (limite l'éviction par iOS/Safari)
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) { /* ignore */ }
  // Sauvegarde finale à la fermeture
  window.addEventListener('pagehide', () => { try { store.get() && localStorage.setItem('ibad:data:v1', JSON.stringify(store.get())); } catch (_) { /* ignore */ } });

  registerSW();
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (nw) nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Nouvelle version disponible', { action: 'Recharger', duration: 12000, onAction: () => location.reload() });
        }
      });
    });
  }).catch((e) => console.warn('SW', e));
}

init();
