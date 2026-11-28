# 🏸 iBad — suivi de performances au badminton

Application web installable (PWA) pour suivre vos matchs, vos statistiques et ceux de vos amis.
**100 % locale** : aucun compte, aucun serveur, aucune dépendance. HTML + CSS + JavaScript (modules ES).

## Fonctionnalités

- **Accueil** : victoires/défaites, % de victoires, points (3 / 1), séries, forme récente, niveau, graphique d'évolution interactif.
- **Ajouter / modifier un match** : adversaire, date, âge (facultatif), simple/double, notes, scores de 2 ou 3 sets
  (sets à 15 points, 2 points d'écart, prolongation plafonnée à 21). Le résultat est déduit du score, la cohérence est vérifiée avant l'enregistrement.
- **Historique** : recherche (insensible aux accents), filtres (résultat, type, période, adversaire), pagination, fiche détaillée, modification, suppression.
- **Statistiques** : général, mensuel, séries (dont plus longue période sans défaite en séances), sets, adversaires (plus difficiles, bilans), **analyse par âge**
  (plus jeunes / plus âgés que moi, tranches d'âge) avec indicateur « échantillon insuffisant » (< 5 matchs). Les données absentes ne sont jamais comptées comme 0.
- **Amis** : résultats victoire/défaite **sans score obligatoire**, score facultatif (le résultat en est alors déduit), distinction visuelle avec/sans score, stats individuelles.
  Totalement séparés de vos propres statistiques.
- **Tournoi** : éditions (ex. Tournoi 2026) en N séances (dates facultatives, séances « terminées »), aperçu, bilan par séance, classement du tournoi (moi + amis), liste des matchs. Les matchs (les miens comme ceux des amis) peuvent être rattachés à une séance.
- **Catégories** : chaque match peut porter une étiquette (Tournoi, Amical, Entraînement ou libre), filtrable dans l'historique, les stats et la fiche d'un ami.
- **Défis** : niveau personnel, classement (points / % victoires) vous + amis avec avertissements (nombre de matchs inégal, données sans score), 18 badges, records.
- **Réglages** : âge ou date de naissance, thème sombre (défaut) / clair, règle des 2 points d'écart, export / import JSON (fusion ou remplacement, annulation possible), réinitialisation avec confirmation.
- **PWA** : manifest, service worker, icônes, plein écran, fonctionne hors ligne après le premier chargement.

## Déploiement sur GitHub Pages

1. Le code doit être sur la branche `main`.
2. Dépôt GitHub → **Settings → Pages → Build and deployment → Deploy from a branch** → branche `main`, dossier `/ (root)`.
3. L'application est servie sur `https://<utilisateur>.github.io/<depot>/`. Tous les chemins sont relatifs : aucun réglage supplémentaire.

> **Mise à jour** : après modification d'un fichier de l'application, incrémentez `VERSION` dans `sw.js`
> (sinon les appareils déjà installés gardent l'ancienne version en cache). Un bandeau « Nouvelle version disponible » propose alors de recharger.

## Installation sur iPhone

Ouvrez l'URL dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil**. L'app s'ouvre en plein écran et fonctionne hors ligne.

⚠️ Les données sont stockées dans le navigateur de l'appareil (localStorage). Safari peut effacer les données d'un site peu utilisé ;
l'app installée sur l'écran d'accueil est mieux protégée, mais **exportez régulièrement une sauvegarde JSON** (Réglages → Exporter).

## Architecture

```
index.html            coquille HTML + navigation
manifest.json, sw.js  PWA (manifest, cache hors ligne)
css/styles.css        design (thèmes sombre/clair, mobile d'abord, grille tablette/PC)
js/
  app.js              routeur (hash) + initialisation + enregistrement du service worker
  store.js            persistance localStorage, modèle de données, import/export/normalisation
  stats.js            logique métier PURE : validation des scores, statistiques, badges, âge… (testée)
  charts.js           graphiques SVG/CSS maison (aucune bibliothèque)
  ui.js, theme.js     helpers (icônes, formats, toasts, feuilles modales, thème)
  views/              une vue par écran (home, add, history, stats, friends, challenges, settings)
icons/                icônes PWA (générées par scripts/make-icons.cjs)
tests/                tests unitaires (node:test) et de bout en bout (Playwright)
```

### Modèle de données (`schema` 1)

```jsonc
{
  "app": "ibad", "schema": 1,
  "settings": { "theme": "dark", "playerName": "", "birthDate": "1990-06-15", "age": null, "strictScore": true },
  "matches":       [{ "id", "date": "YYYY-MM-DD", "opponent", "partner?", "type": "single|double", "opponentAge?", "sets": [{ "me": 15, "opp": 9 }], "notes?" }],
  "friends":       [{ "id", "name" }],
  "friendMatches": [{ "id", "friendId", "date", "result": "win|loss", "opponent?", "sets?": [{ "me", "opp" }], "notes?" }],
  "meta":          { "createdAt", "lastExport" }
}
```
Les résultats, points et statistiques ne sont **jamais stockés** : ils sont recalculés depuis les sets, ce qui évite toute incohérence.

## Développement et tests

```bash
npm run serve        # http://localhost:4173/ibad/ (sous-chemin, comme GitHub Pages)
npm test             # tests unitaires de la logique (aucune dépendance)
npm run test:e2e     # parcours complet sur un viewport iPhone, hors ligne inclus (nécessite playwright)
```
