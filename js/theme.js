/* theme.js — thème sombre (défaut) / clair */
const COLORS = { dark: '#0A0E13', light: '#F1F4F8' };
export function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', COLORS[t]);
  try { localStorage.setItem('ibad:theme', t); } catch (_) { /* ignore */ }
}
