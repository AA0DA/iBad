import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/stats.js';

const mk = (id, date, opp, sets, extra = {}) => ({ id, date, opponent: opp, sets: sets.map(([me, o]) => ({ me, opp: o })), createdAt: Number(id.replace(/\D/g, '')) || 0, type: 'single', ...extra });

test('validateSets : victoire 2-0', () => {
  const r = S.validateSets([{ me: 15, opp: 10 }, { me: 15, opp: 8 }, {}]);
  assert.equal(r.ok, true); assert.equal(r.win, true); assert.equal(r.mySets, 2); assert.equal(r.sets.length, 2);
});
test('validateSets : défaite en 3 sets', () => {
  const r = S.validateSets([{ me: 15, opp: 12 }, { me: 9, opp: 15 }, { me: 11, opp: 15 }]);
  assert.equal(r.ok, true); assert.equal(r.win, false); assert.equal(r.sets.length, 3);
});
test('validateSets : 3e set requis à 1-1', () => {
  const r = S.validateSets([{ me: 15, opp: 12 }, { me: 9, opp: 15 }]);
  assert.equal(r.ok, false); assert.equal(r.needThird, true);
  assert.equal(r.errors[0].kind, 'missing');
});
test('validateSets : 3e set interdit après 2-0', () => {
  const r = S.validateSets([{ me: 15, opp: 12 }, { me: 15, opp: 3 }, { me: 15, opp: 1 }]);
  assert.equal(r.ok, false);
});
test('validateSets : scores incohérents', () => {
  assert.equal(S.validateSets([{ me: 14, opp: 10 }, { me: 15, opp: 5 }]).ok, false); // < 15
  assert.equal(S.validateSets([{ me: 15, opp: 15 }, { me: 15, opp: 5 }]).ok, false); // égalité
  assert.equal(S.validateSets([{ me: 15, opp: 14 }, { me: 15, opp: 5 }]).ok, false); // écart de 1
  assert.equal(S.validateSets([{ me: 15, opp: 14 }, { me: 15, opp: 5 }], { strict: false }).ok, true);
  assert.equal(S.validateSets([{ me: 17, opp: 15 }, { me: 15, opp: 5 }]).ok, true);   // prolongation
  assert.equal(S.validateSets([{ me: 18, opp: 15 }, { me: 15, opp: 5 }]).ok, false);  // écart 3 > 15
  assert.equal(S.validateSets([{ me: 21, opp: 20 }, { me: 15, opp: 5 }]).ok, true);   // plafond 21
  assert.equal(S.validateSets([{ me: 21, opp: 19 }, { me: 15, opp: 5 }]).ok, true);
  assert.equal(S.validateSets([{ me: 22, opp: 20 }, { me: 15, opp: 5 }]).ok, false);  // > 21
  assert.equal(S.validateSets([{ me: 21, opp: 18 }, { me: 15, opp: 5 }]).ok, false);
  assert.equal(S.validateSets([{ me: '', opp: 10 }, { me: 15, opp: 5 }]).ok, false);
  assert.equal(S.validateSets([{ me: 15.5, opp: 10 }, { me: 15, opp: 5 }]).ok, false);
  assert.equal(S.validateSets([{ me: 15, opp: 10 }, {}, { me: 15, opp: 10 }]).ok, false);
});
test('validateSets : score facultatif (amis)', () => {
  assert.equal(S.validateSets([], { optional: true }).ok, true);
  assert.equal(S.validateSets([], { optional: true }).empty, true);
  assert.equal(S.validateSets([{ me: 15, opp: 10 }], { optional: true }).ok, false); // partiel => refusé
  assert.equal(S.validateSets([{ me: 15, opp: 10 }, { me: 15, opp: 1 }], { optional: true }).ok, true);
});

const data = [
  mk('1', '2026-01-10', 'Alice', [[15, 10], [15, 12]], { opponentAge: 30 }),
  mk('2', '2026-01-17', 'alice ', [[10, 15], [12, 15]], { opponentAge: 30 }),
  mk('3', '2026-02-03', 'Bob', [[15, 5], [8, 15], [15, 13]]),
  mk('4', '2026-02-10', 'Bob', [[15, 3], [15, 4]]),
  mk('5', '2026-02-11', 'Chloé', [[15, 9], [15, 9]], { opponentAge: 12 }),
];
const list = S.prepare(data);

test('summary : totaux et pourcentages', () => {
  const s = S.summary(list);
  assert.equal(s.n, 5); assert.equal(s.w, 4); assert.equal(s.l, 1);
  assert.equal(s.winPct, 80);
  assert.equal(s.points, 4 * 3 + 1);
  assert.equal(s.setsW, 2 + 0 + 2 + 2 + 2); // m1:2 m2:0 m3:2 m4:2 m5:2
  assert.equal(s.setsL, 0 + 2 + 1 + 0 + 0);
  assert.equal(s.w2, 3); assert.equal(s.w3, 1);
  assert.equal(s.bestWin, 3);
  assert.deepEqual(s.streak, { type: 'W', n: 3 });
  assert.equal(s.avgPoints, 13 / 5);
});
test('summary : liste vide ne produit pas de zéros trompeurs', () => {
  const s = S.summary([]);
  assert.equal(s.winPct, null); assert.equal(s.avgPoints, null); assert.equal(s.setPct, null); assert.equal(s.avgFor, null);
});
test('plus longue période sans défaite, en séances', () => {
  // séances : 10/01 (V), 17/01 (D), 03/02 (V+V), 10/02 (V), 11/02 (V) → 3 séances propres en cours
  const u = S.longestUnbeaten(list);
  assert.equal(u.sessions, 3); assert.equal(u.matches, 3); assert.equal(u.from, '2026-02-03'); assert.equal(u.to, '2026-02-11'); assert.equal(u.ongoing, true);
  // une défaite dans une séance l'exclut même si on y a aussi gagné
  const mixed = S.prepare([mk('1', '2026-03-06', 'A', [[15, 1], [15, 1]]), mk('2', '2026-03-06', 'B', [[1, 15], [1, 15]]), mk('3', '2026-03-13', 'C', [[15, 1], [15, 1]])]);
  assert.equal(S.longestUnbeaten(mixed).sessions, 1);
  assert.equal(S.longestUnbeaten([]), null);
});
test('adversaires : regroupement insensible casse/accents/espaces', () => {
  const o = S.opponents(list);
  const alice = o.find((x) => x.key === 'alice');
  assert.equal(alice.n, 2); assert.equal(alice.w, 1); assert.equal(alice.l, 1);
  assert.equal(o.length, 3);
  const r = S.opponentRankings(list);
  assert.equal(r.toughest[0].key, 'alice');
});
test('âge : données manquantes exclues', () => {
  const a = S.ageAnalysis(list, { birthDate: '1996-02-10' }); // 29 ans en janv., 30 ans le 10/02
  assert.equal(a.knownCount, 3); assert.equal(a.unknownCount, 2);
  assert.equal(a.avgAge, (30 + 30 + 12) / 3);
  // Alice (30) vs moi 29 : plus âgée (2 matchs : 1V 1D) ; Chloé (12) : plus jeune
  assert.equal(a.older.n, 2); assert.equal(a.younger.n, 1); assert.equal(a.same.n, 0);
  assert.equal(a.same.pct, null);
  assert.equal(a.brackets.find((b) => b.id === '30').n, 2);
  assert.equal(a.brackets.find((b) => b.id === 'u18').n, 1);
  assert.equal(a.brackets.find((b) => b.id === '40').pct, null);
});
test('âge : sans mon âge, pas de comparaison', () => {
  const a = S.ageAnalysis(list, {});
  assert.equal(a.refCount, 0); assert.equal(a.noRefCount, 3); assert.equal(a.younger.n, 0); assert.equal(a.hasMyAge, false);
});
test('ageOn', () => {
  assert.equal(S.ageOn('2000-06-15', '2026-06-14'), 25);
  assert.equal(S.ageOn('2000-06-15', '2026-06-15'), 26);
  assert.equal(S.ageOn('', '2026-06-15'), null);
});
test('mensuel', () => {
  const m = S.monthly(list);
  assert.equal(m.length, 2); assert.equal(m[0].key, '2026-01'); assert.equal(m[0].pct, 50); assert.equal(m[1].pct, 100);
});
test('amis : résultat sans score', () => {
  const fm = [
    { id: 'a1', date: '2026-03-01', result: 'win', sets: [], createdAt: 1 },
    { id: 'a2', date: '2026-03-02', result: 'loss', sets: [{ me: 10, opp: 15 }, { me: 15, opp: 13 }, { me: 9, opp: 15 }], createdAt: 2 },
    { id: 'a3', date: '2026-03-03', result: 'win', createdAt: 3 },
  ];
  const f = S.friendSummary(fm);
  assert.equal(f.n, 3); assert.equal(f.w, 2); assert.equal(f.points, 7); assert.equal(f.withScore, 1); assert.equal(f.withoutScore, 2);
  assert.equal(f.complete, false); assert.equal(f.setsW, 1); assert.equal(f.setsL, 2);
  assert.deepEqual(f.streak, { type: 'W', n: 1 });
  assert.equal(S.friendSummary([]).winPct, null);
});
test('badges et niveaux', () => {
  const b = S.badgeStatus(list, {});
  const get = (id) => b.find((x) => x.id === id);
  assert.equal(get('first').done, true); assert.equal(get('win10').done, false); assert.equal(get('win10').value, 4);
  assert.equal(get('streak3').done, true); assert.equal(get('streak5').done, false);
  assert.equal(get('comeback').done, false); // m3 : 1er set gagné → pas une remontada
});
test('niveau', () => {
  assert.equal(S.levelFor(0).name, 'Débutant');
  assert.equal(S.levelFor(50).name, 'Confirmé');
  assert.equal(S.levelFor(9999).next, null);
});
test('filtre période', () => {
  assert.equal(S.filterByPeriod(list, '30d', '2026-02-20').length, 3);
  assert.equal(S.filterByPeriod(list, 'all').length, 5);
});

test('catégories : regroupement et filtre', () => {
  const l = S.prepare([
    mk('1', '2026-03-06', 'A', [[15, 1], [15, 1]], { category: 'Tournoi' }),
    mk('2', '2026-03-13', 'B', [[15, 1], [15, 1]], { category: ' tournoi ' }),
    mk('3', '2026-03-20', 'C', [[15, 1], [15, 1]], { category: 'Entraînement' }),
    mk('4', '2026-03-27', 'D', [[15, 1], [15, 1]]),
  ]);
  const c = S.categories(l);
  assert.equal(c.length, 2); assert.equal(c.find((x) => x.key === 'tournoi').n, 2);
  assert.equal(S.filterByCategory(l, 'tournoi').length, 2);
  assert.equal(S.filterByCategory(l, 'entrainement').length, 1);
  assert.equal(S.filterByCategory(l, S.NO_CAT).length, 1);
  assert.equal(S.filterByCategory(l, 'all').length, 4);
});
