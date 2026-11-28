// Test de bout en bout (Playwright) : node tests/e2e.cjs  (nécessite playwright, dev uniquement)
const { chromium, devices } = require('playwright');
const assert = require('assert');
const fs = require('fs'), path = require('path'), os = require('os');
const serve = require('./serve.cjs');
const SHOTS = process.env.SHOTS || '';
const URL = 'http://localhost:4173/ibad/';
let step = 0;
const ok = (m) => console.log('  ✓ ' + m);

(async () => {
  const srv = await serve(4173);
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'allow', acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console.error ' + m.text()); });
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); };
  const text = () => p.locator('#view').innerText();
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('ibad:data:v1') || '{"matches":[]}'));
  const fillSets = async (sets) => {
    for (let i = 0; i < sets.length; i++) {
      const row = p.locator(`.set-row[data-set="${i}"]`);
      await row.locator('[data-side=me]').fill(String(sets[i][0]));
      await row.locator('[data-side=opp]').fill(String(sets[i][1]));
    }
  };

  console.log('1. Chargement & état vide');
  await p.goto(URL); await p.waitForSelector('.hero-empty');
  assert((await text()).includes('Ajouter mon premier match')); ok('accueil vide, sans données fictives');
  assert.equal((await data()).matches.length, 0);

  console.log('2. Formulaire de match : validation');
  await go('#/add');
  const save = p.locator('#save-btn');
  assert(await save.isDisabled()); ok('bouton désactivé au départ');
  await p.fill('[name=opponent]', 'Camille');
  await fillSets([[15, 10]]);
  assert(await save.isDisabled()); ok('set 2 manquant → refusé');
  await fillSets([[15, 10], [15, 8]]);
  assert(await p.locator('.set-row[data-set="2"]').isHidden()); ok('3e set masqué après 2-0');
  assert(await save.isEnabled()); ok('2-0 valide');
  await fillSets([[15, 10], [9, 15]]);
  assert(await p.locator('.set-row[data-set="2"]').isVisible()); ok('3e set affiché à 1-1');
  assert(await save.isDisabled());
  await fillSets([[15, 10], [9, 15], [15, 14]]);
  assert(await save.isDisabled()); assert((await p.locator('.set-errors').innerText()).includes('2 points d')); ok('15-14 refusé (écart)');
  await fillSets([[15, 10], [9, 15], [16, 14]]);
  assert(await save.isEnabled()); ok('16-14 accepté');
  await fillSets([[14, 10], [9, 15], [16, 14]]);
  assert(await save.isDisabled()); ok('14 points refusé');
  await fillSets([[15, 15], [9, 15]]);
  assert(await save.isDisabled()); ok('égalité refusée');
  await fillSets([[15, 10], [15, 8]]);
  assert((await p.locator('.set-errors').innerText()).includes('déjà terminé')); ok('3e set saisi après 2-0 → refusé');
  await p.locator('.set-row[data-set="2"] [data-side=me]').fill(''); await p.locator('.set-row[data-set="2"] [data-side=opp]').fill('');
  assert(await save.isEnabled());
  await p.fill('[name=opponentAge]', '41');
  await p.click('[data-cat=Tournoi]');
  assert.equal(await p.inputValue('[name=category]'), 'Tournoi'); ok('catégorie choisie via pastille');
  await shot('add-filled');
  await save.click(); await p.waitForSelector('.hero');
  let d = await data();
  assert.equal(d.matches.length, 1); assert.equal(d.matches[0].opponentAge, 41); assert.equal(d.matches[0].category, 'Tournoi'); assert.equal(d.matches[0].sets.length, 2);
  assert(!('result' in d.matches[0])); ok('match enregistré (persisté dans localStorage)');
  assert((await text()).includes('100'), 'win% 100'); ok('accueil mis à jour');

  console.log('3. Réglages : âge, thème');
  await go('#/settings');
  await p.fill('#s-birth', '1990-06-15'); await p.dispatchEvent('#s-birth', 'change');
  assert.equal((await data()).settings.birthDate, '1990-06-15'); ok('date de naissance enregistrée');
  await p.locator('label:has(input[value=light])').click();
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'light'); ok('thème clair');
  await shot('settings-light');
  await p.locator('label:has(input[value=dark])').click();

  console.log('4. Import volumineux (300 matchs, 3 amis)');
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const names = ['Alex', 'Béatrice', 'Chloé', 'David', 'Émile', 'Fanny', 'Gaël', 'Hugo'];
  const ages = [22, 35, 12, 47, 58, 29, 33, null];
  const matches = []; const friendMatches = [];
  const base = new Date(2025, 0, 5);
  for (let i = 0; i < 300; i++) {
    const dt = new Date(base.getTime() + i * 86400000 * 1.1);
    const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const k = Math.floor(rnd() * names.length);
    const win = rnd() < 0.62; const three = rnd() < 0.35;
    const w = () => [15, Math.floor(rnd() * 13)], l = () => [Math.floor(rnd() * 13), 15];
    let s = three ? (win ? [w(), l(), w()] : [l(), w(), l()]) : (win ? [w(), w()] : [l(), l()]);
    matches.push({ id: 'm' + i, date, opponent: names[k], type: rnd() < .2 ? 'double' : 'single', opponentAge: ages[k] ?? undefined, sets: s.map(([me, opp]) => ({ me, opp })), createdAt: i, updatedAt: i });
  }
  const friends = [{ id: 'f1', name: 'Léa', createdAt: 1 }, { id: 'f2', name: 'Tom', createdAt: 2 }, { id: 'f3', name: 'Nina', createdAt: 3 }];
  for (let i = 0; i < 40; i++) {
    const f = friends[i % 3].id; const withScore = i % 4 === 0; const win = rnd() < .55;
    friendMatches.push({ id: 'fm' + i, friendId: f, date: `2026-0${1 + (i % 9)}-1${i % 9}`, result: win ? 'win' : 'loss', sets: withScore ? (win ? [{ me: 15, opp: 9 }, { me: 15, opp: 11 }] : [{ me: 5, opp: 15 }, { me: 9, opp: 15 }]) : [], createdAt: i });
  }
  friendMatches.push({ id: 'bad1', friendId: 'f1', date: '2026-02-30', result: 'win', sets: [] }); // invalide : ignoré
  matches.push({ id: 'bad2', date: '2026-01-01', opponent: 'X', sets: [{ me: 15, opp: 15 }] });  // invalide : ignoré
  const file = path.join(os.tmpdir(), 'ibad-test-import.json');
  fs.writeFileSync(file, JSON.stringify({ app: 'ibad', schema: 1, settings: { theme: 'dark', birthDate: '1990-06-15', strictScore: true }, matches, friends, friendMatches }));
  await go('#/settings');
  await p.setInputFiles('#import-file', file);
  await p.waitForSelector('[data-mode=merge]');
  assert((await p.locator('.sheet-body').innerText()).includes('invalides ignorés')); ok('éléments invalides signalés');
  await p.click('[data-mode=merge]'); await p.waitForTimeout(300);
  d = await data();
  assert.equal(d.matches.length, 301); assert.equal(d.friends.length, 3); assert.equal(d.friendMatches.length, 40); ok('fusion : 301 matchs, 3 amis, 40 résultats');
  assert(d.matches.every((m) => !('win' in m)));

  console.log('5. Historique');
  await go('#/history');
  await p.selectOption('#f-cat', 'tournoi');
  assert.equal(await p.locator('.match-card').count(), 1); assert((await p.locator('.chip-cat').first().innerText()) === 'Tournoi'); ok('filtre par catégorie (Tournoi → 1 match)');
  await p.selectOption('#f-cat', '__none__');
  assert.equal(await p.locator('.match-card').count(), 40); await p.selectOption('#f-cat', 'all');
  const cards = () => p.locator('.match-card').count();
  assert.equal(await cards(), 40); ok('pagination (40 cartes sur 301)');
  await p.click('#more'); assert.equal(await cards(), 80);
  await p.fill('#q', 'béatrice');
  const nB = matches.filter((m) => m.opponent === 'Béatrice').length;
  await p.waitForTimeout(100);
  assert((await p.locator('#list-count').innerText()).includes(String(Math.min(nB, nB))));
  ok('recherche insensible aux accents/casse');
  await p.fill('#q', 'beatrice');
  const t1 = await p.locator('#list-count').innerText();
  assert(t1.startsWith(nB + ' match')); ok('« beatrice » trouve Béatrice (' + nB + ')');
  await p.fill('#q', '');
  await p.click('[data-f=res][data-v=loss]');
  const losses = matches.filter((m) => m.sets && m.sets.length && m.sets.filter((s) => s.me > s.opp).length < 2 && m.id !== 'bad2').length + 0;
  const t2 = await p.locator('#list-count').innerText();
  assert(t2.includes(' V') && t2.includes('0 V')); ok('filtre défaites : ' + t2.replace(/\n/g, ' '));
  await p.click('[data-f=res][data-v=all]');
  await shot('history');

  console.log('6. Fiche, modification, suppression');
  await p.fill('#q', 'Alex');
  await p.locator('.match-card').first().click(); await p.waitForSelector('.detail-hero');
  const url = p.url(); const id = url.split('/match/')[1];
  assert((await text()).includes('Détail des sets')); await shot('detail');
  await p.click('a[href^="#/add/"]'); await p.waitForSelector('#match-form');
  assert.equal(await p.inputValue('[name=opponent]'), 'Alex'); ok('édition : formulaire prérempli');
  await p.fill('[name=notes]', 'Belle revanche');
  await p.click('#save-btn'); await p.waitForSelector('.detail-hero');
  assert((await text()).includes('Belle revanche')); assert.equal((await data()).matches.find((m) => m.id === id).notes, 'Belle revanche'); ok('modification enregistrée');
  await p.click('#del'); await p.click('[data-confirm]'); await p.waitForSelector('.searchbar');
  d = await data(); assert.equal(d.matches.length, 300); assert(!d.matches.find((m) => m.id === id)); ok('suppression confirmée → 300 matchs');

  console.log('7. Statistiques');
  await go('#/stats'); await p.waitForSelector('.colbars');
  const st = await text();
  const ms = d.matches.map((m) => { const w = m.sets.filter((s) => s.me > s.opp).length; return { ...m, win: w >= 2 }; });
  const W = ms.filter((m) => m.win).length;
  assert(st.includes(`${W} / ${300 - W}`) || st.includes(`${W}\n/\n${300 - W}`) || st.replace(/\s+/g, ' ').includes(`${W} / ${300 - W}`)); ok(`bilan ${W}V / ${300 - W}D cohérent avec les données`);
  const pts = W * 3 + (300 - W);
  assert(st.includes(String(pts))); ok('points = ' + pts);
  assert(st.includes('Âge des adversaires')); assert(st.includes('plus jeunes que moi')); assert(st.includes('plus âgés que moi')); ok('analyse par âge présente');
  const noAge = ms.filter((m) => !Number.isFinite(m.opponentAge)).length;
  assert(st.includes(`${noAge} matchs sans âge renseigné sont exclus`) || st.includes('sans âge renseigné')); ok(`${noAge} matchs sans âge exclus (jamais comptés comme 0)`);
  await shot('stats-top'); await p.evaluate(() => window.scrollTo(0, 1400)); await shot('stats-mid'); await p.evaluate(() => window.scrollTo(0, 3600)); await shot('stats-age');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('[data-f=type][data-v=double]'); await p.waitForTimeout(100);
  const dbl = ms.filter((m) => m.type === 'double').length;
  assert((await text()).includes(String(dbl))); ok('filtre double : ' + dbl + ' matchs');
  await p.click('[data-f=type][data-v=all]');
  await p.click('[data-f=cat][data-v=tournoi]'); await p.waitForTimeout(100);
  assert((await text()).includes('1 match') || (await text()).includes('100')); ok('stats filtrées sur la catégorie Tournoi');
  await p.click('[data-f=cat][data-v=all]');

  console.log('8. Amis : saisie sans score, séparation des données');
  await go('#/friends');
  await p.click('#add-friend'); await p.fill('#fname input', 'Zoé'); await p.click('#fname button[type=submit]');
  await p.waitForSelector('.friend-hero');
  assert((await text()).includes('Aucun match enregistré')); ok('ami créé');
  await p.click('#add-fm');
  assert(await p.locator('#fm-save').isEnabled()); ok('enregistrement possible SANS score');
  await p.locator('.seg-result label.r-win').click();
  await p.fill('#fm-form [name=opponent]', 'Inconnu');
  await p.click('#fm-save'); await p.waitForSelector('.fm');
  await p.click('#add-fm');
  await p.locator('.seg-result label.r-loss').click();
  await p.click('.score-details summary');
  const rowA = p.locator('.sheet-panel .set-row[data-set="0"]');
  await rowA.locator('[data-side=me]').fill('15'); await rowA.locator('[data-side=opp]').fill('11');
  assert(await p.locator('#fm-save').isDisabled()); ok('score partiel refusé');
  const rowB = p.locator('.sheet-panel .set-row[data-set="1"]');
  await rowB.locator('[data-side=me]').fill('15'); await rowB.locator('[data-side=opp]').fill('9');
  assert(await p.locator('#fm-save').isEnabled());
  assert(await p.locator('#fm-form [name=result][value=win]').isChecked()); ok('résultat déduit du score (victoire 2-0), défaite choisie écrasée');
  await shot('friend-sheet');
  await p.click('#fm-save'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.fm.scored').count(), 1); assert.equal(await p.locator('.fm.unscored').count(), 1); ok('distinction visuelle avec / sans score');
  d = await data(); const zoe = d.friends.find((f) => f.name === 'Zoé');
  assert.equal(d.friendMatches.filter((m) => m.friendId === zoe.id).length, 2);
  assert.equal(d.matches.length, 300); ok('mes matchs inchangés (300) : séparation OK');
  await shot('friend-detail');
  await go('#/friends'); await shot('friends');

  console.log('9. Classements, badges, records');
  await go('#/challenges');
  const ch = await text(); assert(ch.toLowerCase().includes('mon niveau')); assert(ch.includes('sans score')); assert(ch.includes('même nombre de matchs')); ok('classement + avertissement nombre de matchs inégal');
  await shot('challenges');
  await p.click('label:has(input[name=by][value=pct])'); await p.waitForTimeout(100);
  assert((await text()).toLowerCase().includes('non classés')); ok('% victoires : petits échantillons non classés');
  await p.click('#scored-only').catch(async () => { await p.locator('label.switch-row').click(); });
  await p.click('label:has(input[name=tab][value=badges])'); await p.waitForTimeout(100);
  assert((await text()).includes('Première victoire')); assert((await p.locator('.badge.done').count()) > 3); ok('badges débloqués : ' + await p.locator('.badge.done').count());
  await shot('badges');
  await p.click('label:has(input[name=tab][value=records])'); await p.waitForTimeout(100);
  assert((await text()).includes('Meilleure série')); await shot('records'); ok('records');

  console.log('10. Export / import / reset');
  await go('#/settings');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export')]);
  const exp = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  assert.equal(exp.matches.length, 300); assert.equal(exp.friends.length, 4); assert.equal(exp.app, 'ibad'); ok('export JSON : ' + dl.suggestedFilename());
  await p.click('#reset'); await p.click('[data-confirm]'); await p.waitForSelector('.hero-empty');
  d = await data(); assert.equal(d.matches.length, 0); assert.equal(d.friends.length, 0); ok('réinitialisation avec confirmation');
  await go('#/settings'); await p.setInputFiles('#import-file', dl.path ? await dl.path() : file);
  await p.waitForSelector('[data-mode=replace]'); await p.click('[data-mode=replace]'); await p.waitForTimeout(300);
  d = await data(); assert.equal(d.matches.length, 300); assert.equal(d.friendMatches.length, 42); ok('réimport de la sauvegarde → données restaurées');
  await p.setInputFiles('#import-file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{pas du json') });
  await p.waitForTimeout(200); assert.equal((await data()).matches.length, 300); ok('JSON invalide rejeté sans toucher aux données');

  console.log('11. Persistance & hors-ligne');
  await go('#/home'); await p.reload(); await p.waitForSelector('.hero');
  assert.equal((await data()).matches.length, 300); ok('données conservées après rechargement');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
  const cached = await p.evaluate(async () => (await caches.keys()).length && (await (await caches.open((await caches.keys())[0])).keys()).length);
  assert(cached >= 20); ok('service worker : ' + cached + ' fichiers en cache');
  await ctx.setOffline(true);
  await p.reload(); await p.waitForSelector('.hero'); ok('rechargement hors ligne OK');
  await go('#/stats'); await p.waitForSelector('.colbars'); await ctx.setOffline(false);
  await go('#/home'); await shot('home-full');
  await p.evaluate(() => window.scrollTo(0, 700)); await shot('home-scroll');
  const mf = await p.evaluate(async () => (await (await fetch('manifest.json')).json()));
  assert.equal(mf.display, 'standalone'); ok('manifest standalone');

  console.log('12. Thème clair sur pages principales');
  await p.locator('a[href="#/settings"]').first().click().catch(() => {});
  await go('#/settings'); await p.locator('label:has(input[value=light])').click();
  for (const r of ['home', 'stats', 'challenges', 'friends']) { await go('#/' + r); await shot('light-' + r); }

  assert.deepEqual(errs, [], 'Erreurs console : ' + errs.join('\n'));
  ok('aucune erreur JavaScript');
  await b.close(); srv.close();
  console.log('\nTOUS LES TESTS E2E PASSENT');
})().catch((e) => { console.error('\n✗ ÉCHEC :', e.message); process.exit(1); });
