/* boot.js — applique le thème avant le premier rendu (évite le flash).
   Script externe (et non inline) pour permettre une CSP sans 'unsafe-inline' sur script-src. */
try { document.documentElement.dataset.theme = localStorage.getItem('ibad:theme') === 'light' ? 'light' : 'dark'; } catch (e) { /* ignore */ }
