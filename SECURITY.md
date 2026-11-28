# Sécurité

iBad est 100 % local (aucun serveur, aucune donnée envoyée). Les protections en place :

- Content-Security-Policy stricte (`script-src 'self'`, pas de scripts inline, `object-src 'none'`).
- Toute donnée utilisateur est échappée (`esc()`) avant insertion dans le HTML.
- L'import JSON est assaini (`normalize`) : identifiants limités à `[A-Za-z0-9_-]{1,64}`, textes tronqués, dates et scores validés.

Pour signaler une vulnérabilité : ouvrez un « Security advisory » privé dans l'onglet Security du dépôt GitHub.
