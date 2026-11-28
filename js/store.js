/* ============================================================
   store.js — persistance locale (localStorage) + modèle de données.

   Schéma v1 :
   {
     app: 'ibad', schema: 1,
     settings: { theme, playerName, birthDate, age, strictScore },
     matches:       [{ id, date, opponent, partner?, category?, type:'single'|'double',
                       opponentAge?, sets:[{me,opp}], notes?, createdAt, updatedAt }],
     friends:       [{ id, name, createdAt }],
     tournaments:   [{ id, name, year, sessions:[{ n, date?, done }], createdAt }],
     (matches et friendMatches portent aussi category?, tournamentId?, tournamentSession?)
     friendMatches: [{ id, friendId, date, result:'win'|'loss', opponent?,
                       sets?:[{me,opp}] (du point de vue de l'ami), notes?, createdAt, updatedAt }],
     meta: { createdAt, lastExport }
   }
   Les champs dérivés (résultat, points…) ne sont jamais stockés pour mes
   propres matchs : ils sont recalculés à partir des sets.
   ============================================================ */
import { validateSets, isDateStr } from './stats.js';

export const SCHEMA = 1;
const KEY = 'ibad:data:v1';
const BACKUP_KEY = 'ibad:data:v1:backup';

let state = null;
let storageOK = true;
let lastError = null;
const listeners = new Set();

export const uid = () =>
  (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export function emptyState() {
  return {
    app: 'ibad', schema: SCHEMA,
    settings: { theme: 'dark', playerName: '', birthDate: '', age: null, strictScore: true },
    matches: [], friends: [], friendMatches: [], tournaments: [],
    meta: { createdAt: Date.now(), lastExport: null },
  };
}

/* ---------- Lecture / écriture ---------- */
export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageOK = false; lastError = e; }
  if (raw) {
    try {
      const { data } = normalize(JSON.parse(raw));
      state = data;
    } catch (e) {
      // Données corrompues : on conserve une copie pour récupération
      try { localStorage.setItem(KEY + ':corrupt', raw); } catch (_) { /* ignore */ }
      lastError = e;
      state = emptyState();
    }
  } else state = emptyState();
  return state;
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOK = true;
  } catch (e) {
    storageOK = false; lastError = e;
  }
}
function commit() {
  persist();
  listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } });
}
export const get = () => state;
export const isStorageOK = () => storageOK;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/* ---------- Réglages ---------- */
export function setSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  commit();
}

/* ---------- Mes matchs ---------- */
export function addMatch(data) {
  const now = Date.now();
  const m = { ...data, id: uid(), createdAt: now, updatedAt: now };
  state.matches.push(m);
  commit();
  return m;
}
export function updateMatch(id, data) {
  const i = state.matches.findIndex((m) => m.id === id);
  if (i < 0) return null;
  state.matches[i] = { ...state.matches[i], ...data, id, updatedAt: Date.now() };
  commit();
  return state.matches[i];
}
export function deleteMatch(id) {
  state.matches = state.matches.filter((m) => m.id !== id);
  commit();
}
export const getMatch = (id) => state.matches.find((m) => m.id === id) || null;

/* ---------- Amis ---------- */
export function addFriend(name) {
  const f = { id: uid(), name: name.trim(), createdAt: Date.now() };
  state.friends.push(f);
  commit();
  return f;
}
export function renameFriend(id, name) {
  const f = state.friends.find((x) => x.id === id);
  if (f) { f.name = name.trim(); commit(); }
}
export function deleteFriend(id) {
  state.friends = state.friends.filter((f) => f.id !== id);
  state.friendMatches = state.friendMatches.filter((m) => m.friendId !== id);
  commit();
}
export const getFriend = (id) => state.friends.find((f) => f.id === id) || null;
export const getFriendMatch = (id) => state.friendMatches.find((m) => m.id === id) || null;
export const friendMatchesOf = (id) => state.friendMatches.filter((m) => m.friendId === id);

export function addFriendMatch(data) {
  const now = Date.now();
  const m = { ...data, id: uid(), createdAt: now, updatedAt: now };
  state.friendMatches.push(m);
  commit();
  return m;
}
export function updateFriendMatch(id, data) {
  const i = state.friendMatches.findIndex((m) => m.id === id);
  if (i < 0) return null;
  state.friendMatches[i] = { ...state.friendMatches[i], ...data, id, updatedAt: Date.now() };
  commit();
  return state.friendMatches[i];
}
export function deleteFriendMatch(id) {
  state.friendMatches = state.friendMatches.filter((m) => m.id !== id);
  commit();
}

/* ---------- Tournois (éditions) ---------- */
export const getTournament = (id) => state.tournaments.find((t) => t.id === id) || null;
export function addTournament({ name, year, sessions }) {
  const t = { id: uid(), name: name.trim(), year, sessions, createdAt: Date.now() };
  state.tournaments.push(t);
  commit();
  return t;
}
export function updateTournament(id, patch) {
  const i = state.tournaments.findIndex((t) => t.id === id);
  if (i < 0) return null;
  state.tournaments[i] = { ...state.tournaments[i], ...patch, id };
  commit();
  return state.tournaments[i];
}
/** Supprime un tournoi ; les matchs sont conservés, simplement détachés du tournoi. */
export function deleteTournament(id) {
  state.tournaments = state.tournaments.filter((t) => t.id !== id);
  for (const m of [...state.matches, ...state.friendMatches]) {
    if (m.tournamentId === id) { delete m.tournamentId; delete m.tournamentSession; }
  }
  commit();
}

/* ---------- Export / import / reset ---------- */
export function exportData() {
  state.meta.lastExport = Date.now();
  commit();
  return { ...state, exportedAt: new Date().toISOString() };
}

/** Identifiants autorisés : jamais de caractères HTML / de navigation (défense contre le XSS par import). */
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v) => (v === null || v === '' || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Nettoie et valide une sauvegarde importée. Ne lève une erreur que si le format est inexploitable. */
export function normalize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Fichier invalide : ce n’est pas une sauvegarde iBad.');
  if (input.app && input.app !== 'ibad') throw new Error('Ce fichier ne provient pas d’iBad.');
  if (input.schema && Number(input.schema) > SCHEMA) throw new Error('Cette sauvegarde provient d’une version plus récente de l’application.');
  if (!Array.isArray(input.matches) && !Array.isArray(input.friends) && !Array.isArray(input.friendMatches) && !input.settings) {
    throw new Error('Fichier invalide : aucune donnée iBad trouvée.');
  }
  const base = emptyState();
  const dropped = { matches: 0, friendMatches: 0, friends: 0 };
  const s = input.settings && typeof input.settings === 'object' ? input.settings : {};
  const age = num(s.age);
  base.settings = {
    theme: s.theme === 'light' ? 'light' : 'dark',
    playerName: str(s.playerName, 40),
    birthDate: isDateStr(s.birthDate) ? s.birthDate : '',
    age: age && age > 0 && age < 120 ? Math.round(age) : null,
    strictScore: s.strictScore !== false,
  };
  const ids = new Set();
  const freshId = (id) => {
    let v = typeof id === 'string' && SAFE_ID.test(id) && !ids.has(id) ? id : uid();
    ids.add(v);
    return v;
  };

  const tIds = new Map(); // id -> nombre de séances
  for (const t of Array.isArray(input.tournaments) ? input.tournaments : []) {
    if (!t || !str(t.name)) continue;
    const raw = Array.isArray(t.sessions) ? t.sessions.slice(0, 12) : [];
    const sessions = raw.map((x, i) => ({ n: i + 1, date: x && isDateStr(x.date) ? x.date : undefined, done: !!(x && x.done) }));
    if (!sessions.length) continue;
    const year = num(t.year);
    const id = freshId(t.id);
    tIds.set(t.id, { id, n: sessions.length });
    base.tournaments.push({ id, name: str(t.name, 40), year: year && year > 1990 && year < 2200 ? Math.round(year) : new Date().getFullYear(), sessions, createdAt: num(t.createdAt) || Date.now() });
  }
  const tLink = (m) => {
    const t = tIds.get(m.tournamentId);
    if (!t) return {};
    const s = num(m.tournamentSession);
    return { tournamentId: t.id, tournamentSession: s && s >= 1 && s <= t.n ? Math.round(s) : undefined };
  };

  for (const m of Array.isArray(input.matches) ? input.matches : []) {
    if (!m || !isDateStr(m.date) || !str(m.opponent)) { dropped.matches++; continue; }
    const v = validateSets(m.sets, { strict: false });
    if (!v.ok) { dropped.matches++; continue; }
    const oa = num(m.opponentAge);
    base.matches.push({
      id: freshId(m.id), date: m.date, opponent: str(m.opponent, 60), partner: str(m.partner, 60) || undefined, category: str(m.category, 40) || undefined, ...tLink(m),
      type: m.type === 'double' ? 'double' : 'single',
      opponentAge: oa !== null && oa > 0 && oa < 120 ? Math.round(oa) : undefined,
      sets: v.sets, notes: str(m.notes, 1000) || undefined,
      createdAt: num(m.createdAt) || Date.now(), updatedAt: num(m.updatedAt) || Date.now(),
    });
  }
  const friendIds = new Set();
  for (const f of Array.isArray(input.friends) ? input.friends : []) {
    if (!f || !str(f.name)) { dropped.friends++; continue; }
    const id = freshId(f.id);
    friendIds.add(f.id);
    base.friends.push({ id, name: str(f.name, 40), createdAt: num(f.createdAt) || Date.now(), _old: f.id });
  }
  const idMap = new Map(base.friends.map((f) => [f._old, f.id]));
  base.friends.forEach((f) => delete f._old);
  for (const m of Array.isArray(input.friendMatches) ? input.friendMatches : []) {
    if (!m || !isDateStr(m.date) || !idMap.has(m.friendId) || (m.result !== 'win' && m.result !== 'loss')) { dropped.friendMatches++; continue; }
    let sets = [];
    if (Array.isArray(m.sets) && m.sets.length) {
      const v = validateSets(m.sets, { strict: false, optional: true });
      if (v.ok && !v.empty) {
        if ((v.win ? 'win' : 'loss') !== m.result) { dropped.friendMatches++; continue; } // score contradictoire
        sets = v.sets;
      }
    }
    base.friendMatches.push({
      id: freshId(m.id), friendId: idMap.get(m.friendId), date: m.date, result: m.result,
      opponent: str(m.opponent, 60) || undefined, sets, notes: str(m.notes, 1000) || undefined, category: str(m.category, 40) || undefined, ...tLink(m),
      createdAt: num(m.createdAt) || Date.now(), updatedAt: num(m.updatedAt) || Date.now(),
    });
  }
  base.meta = { createdAt: num(input.meta && input.meta.createdAt) || Date.now(), lastExport: num(input.meta && input.meta.lastExport) };
  return { data: base, dropped };
}

function snapshotBackup() {
  try { localStorage.setItem(BACKUP_KEY, JSON.stringify(state)); } catch (_) { /* ignore */ }
}
export function hasBackup() {
  try { return !!localStorage.getItem(BACKUP_KEY); } catch (_) { return false; }
}
export function restoreBackup() {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return false;
    state = normalize(JSON.parse(raw)).data;
    commit();
    return true;
  } catch (_) { return false; }
}

/** mode 'replace' : remplace tout ; 'merge' : ajoute ce qui n'existe pas (par identifiant) */
export function importData(json, mode = 'replace') {
  const { data, dropped } = normalize(json);
  snapshotBackup();
  if (mode === 'merge') {
    const have = new Set([...state.matches, ...state.friendMatches, ...state.friends, ...state.tournaments].map((x) => x.id));
    let added = { matches: 0, friends: 0, friendMatches: 0 };
    const friendIds = new Set(state.friends.map((f) => f.id));
    const tHave = new Set(state.tournaments.map((t) => t.id));
    for (const t of data.tournaments) if (!tHave.has(t.id) && !have.has(t.id)) state.tournaments.push(t);
    for (const f of data.friends) if (!have.has(f.id)) { state.friends.push(f); friendIds.add(f.id); added.friends++; }
    for (const m of data.matches) if (!have.has(m.id)) { state.matches.push(m); added.matches++; }
    for (const m of data.friendMatches) if (!have.has(m.id) && friendIds.has(m.friendId)) { state.friendMatches.push(m); added.friendMatches++; }
    commit();
    return { dropped, added };
  }
  state = data;
  commit();
  return { dropped, added: { matches: data.matches.length, tournaments: data.tournaments.length, friends: data.friends.length, friendMatches: data.friendMatches.length } };
}

export function resetAll() {
  snapshotBackup();
  const keep = { theme: state.settings.theme };
  state = emptyState();
  state.settings.theme = keep.theme;
  commit();
}
