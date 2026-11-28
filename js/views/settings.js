/* Vue : réglages, sauvegarde, import/export */
import * as store from '../store.js';
import { isDateStr, todayStr, ageOn, myAgeAt } from '../stats.js';
import { dateField, bindDateFields, esc, icon, toast, confirmDialog, openSheet, closeSheet, plural, fmtDate } from '../ui.js';
import { applyTheme } from '../theme.js';

export const APP_VERSION = '1.0.0';

function counts(d) {
  return `<b>${plural(d.matches.length, 'match', 'matchs')}</b>, <b>${plural(d.friends.length, 'ami')}</b> et <b>${plural(d.friendMatches.length, 'résultat', 'résultats')}</b> d'amis`;
}

export function render() {
  const st = store.get();
  const s = st.settings;
  const now = myAgeAt(s, todayStr());
  const last = st.meta.lastExport;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  return `<section class="page">
    <header class="page-head"><a class="icon-btn" href="#/home" aria-label="Retour">${icon('back')}</a><h1>Réglages</h1></header>

    ${!store.isStorageOK() ? `<div class="notice warn">${icon('alert', 18)}<span><b>Stockage indisponible.</b> Vos données ne peuvent pas être enregistrées sur cet appareil (navigation privée ?). Exportez-les régulièrement.</span></div>` : ''}

    <div class="card stack">
      <h2 class="card-h">Profil</h2>
      <label class="field"><span class="field-label">Mon prénom ou pseudo <em>(facultatif)</em></span>
        <input id="s-name" type="text" maxlength="40" value="${esc(s.playerName)}" placeholder="Moi" autocapitalize="words"></label>
      <label class="field"><span class="field-label">Date de naissance</span>
        ${dateField({ id: 's-birth', value: s.birthDate, max: todayStr(), label: 'Date de naissance' })}</label>
      <label class="field"><span class="field-label">…ou mon âge <em>(si pas de date de naissance)</em></span>
        <input id="s-age" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="—" value="${s.age ?? ''}" ${s.birthDate ? 'disabled' : ''}></label>
      <p class="hint" id="age-now">${now !== null ? `Âge utilisé pour les comparaisons : <b>${now} ans</b>${s.birthDate ? ' (mis à jour automatiquement)' : ' (âge fixe)'}.` : 'Renseignez-le pour comparer avec l’âge de vos adversaires.'}</p>
    </div>

    <div class="card stack">
      <h2 class="card-h">Apparence</h2>
      <div class="seg" role="radiogroup" aria-label="Thème">
        <label><input type="radio" name="theme" value="dark" ${s.theme !== 'light' ? 'checked' : ''}><span>${icon('moon', 18)} Sombre</span></label>
        <label><input type="radio" name="theme" value="light" ${s.theme === 'light' ? 'checked' : ''}><span>${icon('sun', 18)} Clair</span></label>
      </div>
    </div>

    <div class="card stack">
      <h2 class="card-h">Règles de score</h2>
      <label class="switch-row"><span>Exiger 2 points d'écart<small>Un set se joue à 15 points, avec 2 points d'écart (16-14, 17-15… jusqu'à 21-19 ou 21-20). Désactivez pour accepter par exemple 15-14.</small></span>
        <input type="checkbox" class="switch" id="s-strict" ${s.strictScore ? 'checked' : ''}></label>
    </div>

    <div class="card stack">
      <h2 class="card-h">Sauvegarde</h2>
      <p class="muted small">Vos données sont enregistrées automatiquement sur cet appareil (${counts(st)}). Aucun compte, aucun serveur : exportez régulièrement un fichier de sauvegarde.</p>
      <p class="hint">${last ? `Dernier export : ${fmtDate(new Date(last).toISOString().slice(0, 10))}` : 'Aucun export effectué.'}</p>
      <div class="btn-row">
        <button class="btn btn-primary" id="export">${icon('download', 18)} Exporter (JSON)</button>
        <button class="btn btn-ghost" id="copy">Copier</button>
      </div>
      <button class="btn btn-ghost btn-block" id="import-btn">${icon('upload', 18)} Importer une sauvegarde</button>
      <input type="file" id="import-file" accept=".json,application/json,text/plain" hidden>
      ${store.hasBackup() ? `<button class="btn btn-ghost btn-block" id="restore">Annuler le dernier import / la dernière réinitialisation</button>` : ''}
    </div>

    <div class="card stack">
      <h2 class="card-h">Installer sur l'iPhone</h2>
      ${standalone ? '<p class="muted small">✅ L’application est installée et s’exécute en plein écran.</p>' : `<ol class="steps">
        <li>Ouvrez cette page dans <b>Safari</b>.</li><li>Touchez <b>Partager</b> <span class="kbd">⬆︎</span> puis <b>Sur l’écran d’accueil</b>.</li><li>Lancez iBad depuis l’icône : plein écran et utilisable hors connexion.</li></ol>`}
    </div>

    <div class="card stack danger-zone">
      <h2 class="card-h">Zone sensible</h2>
      <button class="btn btn-danger-ghost btn-block" id="reset">${icon('trash', 18)} Réinitialiser toutes les données</button>
    </div>
    <p class="muted center small">iBad v${APP_VERSION} · données stockées localement</p>
  </section>`;
}

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function mount(root, params, signal) {
  const $ = (sel) => root.querySelector(sel);
  if (!$('#s-name')) return;
  bindDateFields(root, signal);

  /* Profil */
  const refreshAge = () => {
    const s = store.get().settings;
    const now = myAgeAt(s, todayStr());
    $('#age-now').innerHTML = now !== null ? `Âge utilisé pour les comparaisons : <b>${now} ans</b>${s.birthDate ? ' (mis à jour automatiquement)' : ' (âge fixe)'}.` : 'Renseignez-le pour comparer avec l’âge de vos adversaires.';
    $('#s-age').disabled = !!s.birthDate;
  };
  const silent = (patch) => { store.setSettings(patch); };
  $('#s-name').addEventListener('change', (e) => silent({ playerName: e.target.value.trim() }), { signal });
  $('#s-birth').addEventListener('change', (e) => {
    const v = e.target.value;
    if (v && (!isDateStr(v) || v > todayStr())) { toast('Date de naissance invalide', { kind: 'loss' }); e.target.value = store.get().settings.birthDate; return; }
    if (v && ageOn(v, todayStr()) === null) { toast('Date de naissance invalide', { kind: 'loss' }); e.target.value = ''; return; }
    silent({ birthDate: v }); refreshAge();
  }, { signal });
  $('#s-age').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); }, { signal });
  $('#s-age').addEventListener('change', (e) => {
    const n = e.target.value === '' ? null : Number(e.target.value);
    if (n !== null && (n < 3 || n > 99)) { toast('Âge entre 3 et 99 ans', { kind: 'loss' }); e.target.value = store.get().settings.age ?? ''; return; }
    silent({ age: n }); refreshAge();
  }, { signal });

  /* Thème & règles */
  root.addEventListener('change', (e) => {
    if (e.target.name === 'theme') { silent({ theme: e.target.value }); applyTheme(e.target.value); }
    if (e.target.id === 's-strict') silent({ strictScore: e.target.checked });
  }, { signal });

  /* Export */
  const payload = () => JSON.stringify(store.exportData(), null, 2);
  $('#export').addEventListener('click', async () => {
    const text = payload();
    const name = `ibad-sauvegarde-${todayStr()}.json`;
    try {
      const file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Sauvegarde iBad' });
        toast('Sauvegarde exportée');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    download(name, text);
    toast('Sauvegarde téléchargée');
  }, { signal });
  $('#copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(payload()); toast('JSON copié dans le presse-papiers'); }
    catch (_) { toast('Copie impossible : utilisez “Exporter”', { kind: 'loss' }); }
  }, { signal });

  /* Import */
  const fileIn = $('#import-file');
  $('#import-btn').addEventListener('click', () => { fileIn.value = ''; fileIn.click(); }, { signal });
  fileIn.addEventListener('change', async () => {
    const file = fileIn.files && fileIn.files[0];
    if (!file) return;
    let parsed;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('Fichier trop volumineux.');
      parsed = store.normalize(JSON.parse(await file.text()));
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Ce fichier n’est pas un JSON valide' : err.message, { kind: 'loss', duration: 4200 });
      return;
    }
    const { data, dropped } = parsed;
    const dropN = dropped.matches + dropped.friendMatches + dropped.friends;
    openSheet(`<h3 class="sheet-title">Importer cette sauvegarde ?</h3>
      <p class="muted">Contenu : ${counts(data)}.</p>
      ${dropN ? `<div class="notice warn">${icon('alert', 18)}<span>${plural(dropN, 'élément invalide ignoré', 'éléments invalides ignorés')}.</span></div>` : ''}
      <div class="stack-sm">
        <button class="btn btn-primary btn-block" data-mode="merge">Fusionner avec mes données</button>
        <button class="btn btn-danger-ghost btn-block" data-mode="replace">Remplacer toutes mes données</button>
        <button class="btn btn-ghost btn-block" data-sheet-close>Annuler</button>
      </div>
      <p class="muted small">Un état précédent est conservé : vous pourrez annuler l’import.</p>`, {
      onMount: (p) => p.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
        try {
          const raw = JSON.parse(JSON.stringify(data));
          const r = store.importData(raw, b.dataset.mode);
          closeSheet();
          toast(b.dataset.mode === 'merge' ? `${r.added.matches + r.added.friendMatches} élément(s) ajouté(s)` : 'Sauvegarde importée', { kind: 'win' });
          applyTheme(store.get().settings.theme);
          document.dispatchEvent(new Event('ibad:refresh'));
        } catch (err) { toast(err.message, { kind: 'loss' }); }
      })),
    });
  }, { signal });

  const restore = $('#restore');
  if (restore) restore.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Revenir en arrière ?', message: 'Les données seront remplacées par l’état précédent le dernier import ou la dernière réinitialisation.', confirmText: 'Restaurer' });
    if (ok && store.restoreBackup()) { applyTheme(store.get().settings.theme); toast('État précédent restauré', { kind: 'win' }); document.dispatchEvent(new Event('ibad:refresh')); }
  }, { signal });

  /* Reset */
  $('#reset').addEventListener('click', async () => {
    const st = store.get();
    const ok = await confirmDialog({
      title: 'Tout effacer ?',
      message: `Vous allez supprimer ${counts(st)}. Cette action est <b>définitive</b> : pensez à exporter une sauvegarde avant.`,
      confirmText: 'Tout effacer', danger: true,
    });
    if (ok) { store.resetAll(); toast('Données réinitialisées'); location.hash = '#/home'; }
  }, { signal });
}
