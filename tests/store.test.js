import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../js/store.js';

const base = { app: 'ibad', schema: 1, settings: {}, friends: [{ id: 'f1', name: 'Léa' }] };
const sets = [{ me: 15, opp: 9 }, { me: 15, opp: 7 }];

test('normalize : tournoi, séances et rattachement des matchs', () => {
  const { data } = normalize({
    ...base,
    tournaments: [{ id: 't1', name: 'Tournoi', year: 2026, sessions: [{ done: true }, { date: '2026-12-04' }, { date: 'nimporte' }] }],
    matches: [
      { id: 'a', date: '2026-11-27', opponent: 'X', sets, category: 'Tournoi', tournamentId: 't1', tournamentSession: 1 },
      { id: 'b', date: '2026-11-28', opponent: 'Y', sets, tournamentId: 'inconnu', tournamentSession: 2 },
      { id: 'c', date: '2026-11-29', opponent: 'Z', sets, tournamentId: 't1', tournamentSession: 9 },
    ],
    friendMatches: [{ id: 'fm', friendId: 'f1', date: '2026-11-27', result: 'win', category: 'Amical', tournamentId: 't1', tournamentSession: 2 }],
  });
  assert.equal(data.tournaments.length, 1);
  const t = data.tournaments[0];
  assert.equal(t.sessions.length, 3); assert.equal(t.sessions[0].done, true); assert.equal(t.sessions[1].date, '2026-12-04'); assert.equal(t.sessions[2].date, undefined);
  const [a, b, c] = data.matches;
  assert.equal(a.tournamentId, t.id); assert.equal(a.tournamentSession, 1); assert.equal(a.category, 'Tournoi');
  assert.equal(b.tournamentId, undefined);          // tournoi inexistant : lien ignoré
  assert.equal(c.tournamentId, t.id); assert.equal(c.tournamentSession, undefined); // séance hors limites
  const fm = data.friendMatches[0];
  assert.equal(fm.category, 'Amical'); assert.equal(fm.tournamentId, t.id); assert.equal(fm.tournamentSession, 2);
});

test('normalize : ancienne sauvegarde sans tournoi', () => {
  const { data } = normalize({ ...base, matches: [{ id: 'a', date: '2026-11-27', opponent: 'X', sets }] });
  assert.deepEqual(data.tournaments, []); assert.equal(data.matches.length, 1);
});

test('normalize : identifiants dangereux (XSS) remplacés par des ids sûrs', () => {
  const evil = '"><img src=x onerror=alert(1)>';
  const { data } = normalize({
    ...base,
    friends: [{ id: evil, name: 'Al' }],
    matches: [{ id: evil, date: '2026-11-27', opponent: 'X', sets }, { id: 'a'.repeat(200), date: '2026-11-28', opponent: 'Y', sets }],
    friendMatches: [{ id: 'ok-1_', friendId: evil, date: '2026-11-27', result: 'win' }],
  });
  const ids = [...data.matches, ...data.friends, ...data.friendMatches].map((x) => x.id);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{1,64}$/);
  assert.equal(data.friendMatches.length, 1); // le lien ami -> match reste cohérent
  assert.equal(data.friendMatches[0].friendId, data.friends[0].id);
  assert.equal(data.friendMatches[0].id, 'ok-1_');
});
