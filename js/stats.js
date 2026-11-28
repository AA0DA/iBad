/* ============================================================
   stats.js — logique métier PURE (aucun accès DOM / stockage).
   Toutes les statistiques sont recalculées à partir des matchs.
   Les données manquantes (âge, score…) ne sont JAMAIS comptées
   comme des zéros : elles sont exclues des calculs concernés.
   ============================================================ */

export const WIN_PTS = 3;
export const LOSS_PTS = 1;
export const SET_TARGET = 15;
export const MAX_SET = 21; // plafond de la prolongation
export const MIN_RELIABLE = 5; // en-dessous : échantillon jugé insuffisant

/* ---------- Dates (toujours en heure locale, jamais en UTC) ---------- */
const pad = (n) => String(n).padStart(2, '0');
export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const todayStr = () => toDateStr(new Date());
export function isDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDate(s);
  return toDateStr(d) === s;
}
export function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // midi : évite les décalages d'heure d'été
}
export function daysBetween(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / 86400000);
}
export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}
export function ageOn(birthDate, onDate) {
  if (!isDateStr(birthDate) || !isDateStr(onDate)) return null;
  const b = parseDate(birthDate), d = parseDate(onDate);
  let age = d.getFullYear() - b.getFullYear();
  const m = d.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && d.getDate() < b.getDate())) age--;
  return age >= 0 && age < 120 ? age : null;
}
/** Âge du joueur à une date donnée (date de naissance prioritaire, sinon âge fixe) */
export function myAgeAt(settings, onDate) {
  if (settings && settings.birthDate) {
    const a = ageOn(settings.birthDate, onDate);
    if (a !== null) return a;
  }
  if (settings && Number.isFinite(settings.age) && settings.age > 0) return settings.age;
  return null;
}

/* ---------- Validation des scores ---------- */
function parseScore(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
}

/**
 * Vérifie un set. Retourne un message d'erreur ou null.
 * strict : 15 points, 2 points d'écart, prolongation (16-14, 17-15…) plafonnée à 21 (21-19 ou 21-20).
 */
export function checkSet(me, opp, strict = true) {
  if (!Number.isInteger(me) || !Number.isInteger(opp) || me < 0 || opp < 0) return 'Scores invalides';
  if (me > MAX_SET || opp > MAX_SET) return `Score maximum : ${MAX_SET}`;
  if (me === opp) return 'Égalité impossible : un set a un vainqueur';
  const w = Math.max(me, opp), l = Math.min(me, opp);
  if (w < SET_TARGET) return `Le vainqueur du set doit avoir au moins ${SET_TARGET} points`;
  if (strict) {
    if (w === SET_TARGET && l > SET_TARGET - 2) return `À ${w}-${l}, il faut 2 points d'écart (prolongation : 16-14, 17-15…)`;
    if (w > SET_TARGET && w < MAX_SET && w - l !== 2) return `Au-delà de ${SET_TARGET}, l'écart doit être exactement de 2 points (ex. ${w}-${w - 2})`;
    if (w === MAX_SET && l < MAX_SET - 2) return `À ${MAX_SET} points, le set s’arrête : ${MAX_SET}-${MAX_SET - 2} ou ${MAX_SET}-${MAX_SET - 1}`;
  }
  return null;
}

/**
 * Valide la liste de sets saisis (format { me, opp } ; chaînes ou nombres).
 * opts.optional : le score peut être entièrement vide (matchs d'amis).
 * opts.strict   : règle des 2 points d'écart.
 * Retourne { ok, sets, errors:[{set,msg,kind}], mySets, oppSets, win, needThird, empty }
 */
export function validateSets(raw, opts = {}) {
  const { optional = false, strict = true } = opts;
  const errors = [];
  const sets = [];
  const rows = [0, 1, 2].map((i) => raw && raw[i] ? raw[i] : { me: '', opp: '' });
  const parsed = rows.map((r) => ({ me: parseScore(r.me), opp: parseScore(r.opp) }));
  const blank = parsed.map((p) => p.me === null && p.opp === null);
  const allBlank = blank.every(Boolean);
  const res = { ok: false, sets: [], errors, mySets: 0, oppSets: 0, win: null, needThird: false, empty: allBlank };

  if (allBlank) {
    if (optional) res.ok = true;
    else errors.push({ set: 0, msg: 'Saisissez le score du set 1', kind: 'missing' });
    return res;
  }

  let wins = 0, losses = 0;
  for (let i = 0; i < 3; i++) {
    const p = parsed[i];
    if (i === 2 && !(wins === 1 && losses === 1)) {
      if (!blank[2]) errors.push({ set: 2, msg: 'Le match est déjà terminé : pas de 3e set', kind: 'rule' });
      break;
    }
    if (blank[i]) {
      errors.push({ set: i, msg: `Saisissez le score du set ${i + 1}`, kind: 'missing' });
      break;
    }
    if (p.me === null || p.opp === null || Number.isNaN(p.me) || Number.isNaN(p.opp)) {
      errors.push({ set: i, msg: `Set ${i + 1} : renseignez les deux scores (nombres entiers)`, kind: p.me === null || p.opp === null ? 'missing' : 'rule' });
      break;
    }
    const err = checkSet(p.me, p.opp, strict);
    if (err) {
      errors.push({ set: i, msg: `Set ${i + 1} : ${err}`, kind: 'rule' });
      break;
    }
    sets.push({ me: p.me, opp: p.opp });
    if (p.me > p.opp) wins++; else losses++;
    if (i === 1 && wins === 1 && losses === 1) res.needThird = true;
  }

  res.mySets = wins;
  res.oppSets = losses;
  res.sets = sets;
  const finished = wins === 2 || losses === 2;
  if (!errors.length && finished) {
    res.win = wins > losses;
    res.ok = true;
  }
  return res;
}

/* ---------- Enrichissement d'un match ---------- */
export function analyze(m) {
  let mySets = 0, oppSets = 0, ptsFor = 0, ptsAgainst = 0;
  const sets = Array.isArray(m.sets) ? m.sets : [];
  for (const s of sets) {
    if (s.me > s.opp) mySets++; else oppSets++;
    ptsFor += s.me;
    ptsAgainst += s.opp;
  }
  const win = mySets > oppSets;
  return { ...m, mySets, oppSets, win, ptsFor, ptsAgainst, rankPts: win ? WIN_PTS : LOSS_PTS, nSets: sets.length };
}
export function cmpChrono(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const ca = a.createdAt || 0, cb = b.createdAt || 0;
  if (ca !== cb) return ca - cb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
/** Matchs enrichis, triés du plus ancien au plus récent */
export function prepare(matches) {
  return matches.map(analyze).sort(cmpChrono);
}

/* ---------- Utilitaires ---------- */
export const pct = (w, n) => (n > 0 ? (w / n) * 100 : null);
export const avg = (sum, n) => (n > 0 ? sum / n : null);
export const reliable = (n) => n >= MIN_RELIABLE;
export function normName(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
const bilan = () => ({ n: 0, w: 0, l: 0 });
function addBilan(b, win) { b.n++; if (win) b.w++; else b.l++; return b; }
function finishBilan(b) { return { ...b, pct: pct(b.w, b.n), reliable: reliable(b.n) }; }

/* ---------- Séries ---------- */
export function streaks(list) {
  // list : trié du plus ancien au plus récent
  let cur = { type: null, n: 0 }, bestWin = 0, bestLoss = 0, run = 0, runType = null;
  for (const m of list) {
    const t = m.win ? 'W' : 'L';
    if (t === runType) run++; else { runType = t; run = 1; }
    if (t === 'W') bestWin = Math.max(bestWin, run); else bestLoss = Math.max(bestLoss, run);
  }
  if (list.length) cur = { type: runType, n: run };
  return { current: cur, bestWin, bestLoss };
}

/**
 * Plus longue période sans défaite, comptée en SÉANCES (dates de jeu distinctes).
 * Une séance est « propre » si aucun match perdu ce jour-là ; on cherche la plus longue
 * suite de séances propres consécutives (les jours sans jeu n'existent pas : seul le
 * rythme de jeu compte, ex. un vendredi par semaine).
 */
export function longestUnbeaten(list) {
  const byDate = new Map();
  for (const m of list) {
    if (!byDate.has(m.date)) byDate.set(m.date, { date: m.date, matches: 0, lost: false });
    const d = byDate.get(m.date);
    d.matches++;
    if (!m.win) d.lost = true;
  }
  const days = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  let best = null, cur = null;
  const close = (ongoing) => {
    if (cur && (!best || cur.sessions > best.sessions || (cur.sessions === best.sessions && cur.matches > best.matches))) best = { ...cur, ongoing };
  };
  days.forEach((d, i) => {
    if (d.lost) { close(false); cur = null; return; }
    if (!cur) cur = { sessions: 0, matches: 0, from: d.date, to: d.date };
    cur.sessions++; cur.matches += d.matches; cur.to = d.date;
    if (i === days.length - 1) close(true);
  });
  return best;
}

/* ---------- Résumé général ---------- */
export function summary(list) {
  const n = list.length;
  let w = 0, pts = 0, ptsFor = 0, ptsAgainst = 0, setsW = 0, setsL = 0, nSets = 0;
  let w2 = 0, w3 = 0, l2 = 0, l3 = 0;
  for (const m of list) {
    if (m.win) { w++; if (m.nSets === 2) w2++; else w3++; } else if (m.nSets === 2) l2++; else l3++;
    pts += m.rankPts;
    ptsFor += m.ptsFor; ptsAgainst += m.ptsAgainst;
    setsW += m.mySets; setsL += m.oppSets; nSets += m.nSets;
  }
  const st = streaks(list);
  return {
    n, w, l: n - w,
    winPct: pct(w, n),
    points: pts,
    avgPoints: avg(pts, n),
    ptsFor, ptsAgainst,
    setsW, setsL, nSets,
    setPct: pct(setsW, setsW + setsL),
    avgFor: avg(ptsFor, nSets),
    avgAgainst: avg(ptsAgainst, nSets),
    w2, w3, l2, l3,
    streak: st.current, bestWin: st.bestWin, bestLoss: st.bestLoss,
    unbeaten: longestUnbeaten(list),
    first: n ? list[0].date : null,
    last: n ? list[n - 1].date : null,
  };
}

/* ---------- Évolution ---------- */
export function cumulative(list) {
  let w = 0, l = 0;
  return list.map((m, i) => {
    if (m.win) w++; else l++;
    return { i, w, l, pct: (w / (i + 1)) * 100, date: m.date, opponent: m.opponent, win: m.win };
  });
}
export const monthKey = (d) => d.slice(0, 7);
export function monthLabel(key, long = false) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('fr-FR', long ? { month: 'long', year: 'numeric' } : { month: 'short' }).format(d).replace('.', '');
}
export function monthly(list) {
  const map = new Map();
  for (const m of list) {
    const k = monthKey(m.date);
    if (!map.has(k)) map.set(k, { key: k, ...bilan(), pts: 0 });
    const b = map.get(k);
    addBilan(b, m.win);
    b.pts += m.rankPts;
  }
  return [...map.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map((b) => ({ ...finishBilan(b), pts: b.pts }));
}

/* ---------- Adversaires ---------- */
export function opponents(list) {
  const map = new Map();
  for (const m of list) {
    const key = normName(m.opponent);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { key, name: m.opponent, ...bilan(), setsW: 0, setsL: 0, ptsFor: 0, ptsAgainst: 0, last: m.date });
    const o = map.get(key);
    addBilan(o, m.win);
    o.name = m.opponent; // dernière graphie utilisée (liste triée chronologiquement)
    o.setsW += m.mySets; o.setsL += m.oppSets;
    o.ptsFor += m.ptsFor; o.ptsAgainst += m.ptsAgainst;
    o.last = m.date;
  }
  return [...map.values()].map(finishBilan);
}
export function opponentRankings(list, limit = 5) {
  const all = opponents(list);
  const toughest = all
    .filter((o) => o.l > 0)
    .sort((a, b) => (a.pct - b.pct) || (b.l - a.l) || (b.n - a.n))
    .slice(0, limit);
  const mostWon = all.filter((o) => o.w > 0).sort((a, b) => (b.w - a.w) || (b.pct - a.pct)).slice(0, limit);
  const mostLost = all.filter((o) => o.l > 0).sort((a, b) => (b.l - a.l) || (a.pct - b.pct)).slice(0, limit);
  return { all, toughest, mostWon, mostLost };
}

/* ---------- Âge des adversaires ---------- */
export const AGE_BRACKETS = [
  { id: 'u18', label: '< 18', min: 0, max: 17 },
  { id: '18', label: '18-29', min: 18, max: 29 },
  { id: '30', label: '30-39', min: 30, max: 39 },
  { id: '40', label: '40-49', min: 40, max: 49 },
  { id: '50', label: '50+', min: 50, max: 200 },
];
export function ageAnalysis(list, settings) {
  const known = list.filter((m) => Number.isFinite(m.opponentAge));
  const unknown = list.length - known.length;
  const brackets = AGE_BRACKETS.map((b) => {
    const acc = bilan();
    for (const m of known) if (m.opponentAge >= b.min && m.opponentAge <= b.max) addBilan(acc, m.win);
    return { ...b, ...finishBilan(acc) };
  });
  const younger = bilan(), older = bilan(), same = bilan();
  let noRef = 0, diffSum = 0, diffN = 0;
  for (const m of known) {
    const mine = myAgeAt(settings, m.date);
    if (mine === null) { noRef++; continue; }
    const diff = m.opponentAge - mine;
    diffSum += diff; diffN++;
    addBilan(diff < 0 ? younger : diff > 0 ? older : same, m.win);
  }
  const ages = known.map((m) => m.opponentAge);
  return {
    knownCount: known.length,
    unknownCount: unknown,
    avgAge: ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : null,
    minAge: ages.length ? Math.min(...ages) : null,
    maxAge: ages.length ? Math.max(...ages) : null,
    brackets,
    younger: finishBilan(younger), older: finishBilan(older), same: finishBilan(same),
    refCount: diffN,
    noRefCount: noRef,
    avgDiff: diffN ? diffSum / diffN : null,
    hasMyAge: diffN > 0 || myAgeAt(settings, todayStr()) !== null,
  };
}

/* ---------- Amis ---------- */
export function friendSummary(matches) {
  const sorted = [...matches].sort(cmpChrono).map((m) => ({ ...m, win: m.result === 'win', hasScore: Array.isArray(m.sets) && m.sets.length > 0 }));
  const n = sorted.length;
  const w = sorted.filter((m) => m.win).length;
  const withScore = sorted.filter((m) => m.hasScore).length;
  const points = sorted.reduce((a, m) => a + (m.win ? WIN_PTS : LOSS_PTS), 0);
  const st = streaks(sorted);
  const scored = sorted.filter((m) => m.hasScore);
  let setsW = 0, setsL = 0;
  for (const m of scored) for (const s of m.sets) { if (s.me > s.opp) setsW++; else setsL++; }
  return {
    list: sorted, n, w, l: n - w, winPct: pct(w, n), points, avgPoints: avg(points, n),
    withScore, withoutScore: n - withScore, complete: n > 0 && withScore === n,
    streak: st.current, bestWin: st.bestWin,
    setsW, setsL, last: n ? sorted[n - 1].date : null,
  };
}

/* ---------- Niveaux ---------- */
export const LEVELS = [
  { min: 0, name: 'Débutant', icon: '🌱' },
  { min: 15, name: 'Amateur', icon: '🏸' },
  { min: 50, name: 'Confirmé', icon: '⚡' },
  { min: 120, name: 'Expert', icon: '🔥' },
  { min: 250, name: 'Élite', icon: '💎' },
  { min: 500, name: 'Légende', icon: '👑' },
];
export function levelFor(points) {
  let idx = 0;
  LEVELS.forEach((l, i) => { if (points >= l.min) idx = i; });
  const cur = LEVELS[idx], next = LEVELS[idx + 1] || null;
  return { ...cur, index: idx, next, progress: next ? (points - cur.min) / (next.min - cur.min) : 1, missing: next ? next.min - points : 0 };
}

/* ---------- Badges ---------- */
function maxStreak(list) { return streaks(list).bestWin; }
export const BADGES = [
  { id: 'first', icon: '🎉', title: 'Premier match', desc: 'Enregistrer un premier match', target: 1, val: (l) => l.length },
  { id: 'win1', icon: '🥇', title: 'Première victoire', desc: 'Remporter un match', target: 1, val: (l) => l.filter((m) => m.win).length },
  { id: 'win10', icon: '🏅', title: '10 victoires', desc: 'Cumuler 10 victoires', target: 10, val: (l) => l.filter((m) => m.win).length },
  { id: 'win25', icon: '🎖️', title: '25 victoires', desc: 'Cumuler 25 victoires', target: 25, val: (l) => l.filter((m) => m.win).length },
  { id: 'win50', icon: '🏆', title: '50 victoires', desc: 'Cumuler 50 victoires', target: 50, val: (l) => l.filter((m) => m.win).length },
  { id: 'win100', icon: '👑', title: '100 victoires', desc: 'Cumuler 100 victoires', target: 100, val: (l) => l.filter((m) => m.win).length },
  { id: 'streak3', icon: '🔥', title: 'Série de 3', desc: '3 victoires consécutives', target: 3, val: maxStreak },
  { id: 'streak5', icon: '⚡', title: 'Série de 5', desc: '5 victoires consécutives', target: 5, val: maxStreak },
  { id: 'streak10', icon: '🚀', title: 'Série de 10', desc: '10 victoires consécutives', target: 10, val: maxStreak },
  { id: 'played25', icon: '📅', title: 'Habitué', desc: 'Jouer 25 matchs', target: 25, val: (l) => l.length },
  { id: 'played100', icon: '💪', title: 'Infatigable', desc: 'Jouer 100 matchs', target: 100, val: (l) => l.length },
  { id: 'sweep', icon: '🧹', title: 'Rouleau compresseur', desc: 'Gagner un set en encaissant 5 points ou moins', target: 1,
    val: (l) => l.filter((m) => m.sets.some((s) => s.me > s.opp && s.opp <= 5)).length },
  { id: 'comeback', icon: '🔄', title: 'Remontada', desc: 'Gagner après avoir perdu le 1er set', target: 1,
    val: (l) => l.filter((m) => m.win && m.sets[0] && m.sets[0].me < m.sets[0].opp).length },
  { id: 'thriller', icon: '😮‍💨', title: 'Sur le fil', desc: 'Gagner un set avec seulement 2 points d’écart', target: 1,
    val: (l) => l.filter((m) => m.sets.some((s) => s.me > s.opp && s.me - s.opp === 2)).length },
  { id: 'elder', icon: '🧓', title: 'Respect des anciens', desc: 'Battre un adversaire de 10 ans de plus que moi', target: 1,
    val: (l, ctx) => l.filter((m) => m.win && Number.isFinite(m.opponentAge) && (myAgeAt(ctx, m.date) !== null) && m.opponentAge - myAgeAt(ctx, m.date) >= 10).length },
  { id: 'youth', icon: '🧒', title: 'Jeunesse impertinente', desc: 'Battre un adversaire de 10 ans de moins que moi', target: 1,
    val: (l, ctx) => l.filter((m) => m.win && Number.isFinite(m.opponentAge) && (myAgeAt(ctx, m.date) !== null) && myAgeAt(ctx, m.date) - m.opponentAge >= 10).length },
  { id: 'double', icon: '🤝', title: 'Esprit d’équipe', desc: 'Gagner un match en double', target: 1,
    val: (l) => l.filter((m) => m.win && m.type === 'double').length },
  { id: 'revenge', icon: '😈', title: 'Revanche', desc: 'Battre un adversaire qui m’avait battu avant', target: 1,
    val: (l) => {
      const lost = new Set(); let c = 0;
      for (const m of l) { const k = normName(m.opponent); if (m.win && lost.has(k)) c++; if (!m.win) lost.add(k); }
      return c;
    } },
  { id: 'rivals', icon: '🎯', title: 'Cercle de rivaux', desc: 'Affronter 10 adversaires différents', target: 10,
    val: (l) => new Set(l.map((m) => normName(m.opponent)).filter(Boolean)).size },
];
export function badgeStatus(list, settings) {
  return BADGES.map((b) => {
    const v = b.val(list, settings);
    return { ...b, value: Math.min(v, b.target), done: v >= b.target };
  });
}

/* ---------- Records ---------- */
export function records(list, settings) {
  if (!list.length) return null;
  const s = summary(list);
  let bigMargin = null, longestSet = null, mostPts = null, oldestBeaten = null;
  for (const m of list) {
    m.sets.forEach((set) => {
      const margin = set.me - set.opp;
      if (margin > 0 && (!bigMargin || margin > bigMargin.margin)) bigMargin = { margin, score: `${set.me}-${set.opp}`, m };
      const tot = set.me + set.opp;
      if (!longestSet || tot > longestSet.total) longestSet = { total: tot, score: `${set.me}-${set.opp}`, m };
    });
    const tot = m.ptsFor + m.ptsAgainst;
    if (!mostPts || tot > mostPts.total) mostPts = { total: tot, m };
    if (m.win && Number.isFinite(m.opponentAge) && (!oldestBeaten || m.opponentAge > oldestBeaten.age)) oldestBeaten = { age: m.opponentAge, m };
  }
  const months = monthly(list);
  const busiest = [...months].sort((a, b) => b.n - a.n)[0];
  const bestMonth = months.filter((x) => x.n >= 3).sort((a, b) => b.pct - a.pct || b.n - a.n)[0] || null;
  const opp = opponents(list).sort((a, b) => b.w - a.w)[0];
  return { summary: s, bigMargin, longestSet, mostPts, oldestBeaten, busiest, bestMonth, favouriteVictim: opp && opp.w > 0 ? opp : null };
}

/* ---------- Catégories (tournoi, entraînement…) ---------- */
export const DEFAULT_CATEGORIES = ['Tournoi', 'Entraînement', 'Amical'];
export const NO_CAT = '__none__';
export function categories(list) {
  const map = new Map();
  for (const m of list) {
    const key = normName(m.category);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { key, name: m.category, n: 0 });
    const c = map.get(key); c.n++; c.name = m.category;
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
export function filterByCategory(list, cat) {
  if (!cat || cat === 'all') return list;
  if (cat === NO_CAT) return list.filter((m) => !normName(m.category));
  return list.filter((m) => normName(m.category) === cat);
}

/* ---------- Tournois ---------- */
export function sessionInfo(t) {
  const done = t.sessions.filter((s) => s.done).length;
  const current = t.sessions.find((s) => !s.done) || null;
  return { total: t.sessions.length, done, remaining: t.sessions.length - done, current, finished: done === t.sessions.length };
}
/** Séance proposée par défaut pour un match joué à `date` */
export function defaultSession(t, date) {
  const byDate = t.sessions.find((s) => s.date === date);
  if (byDate) return byDate.n;
  const cur = t.sessions.find((s) => !s.done);
  return (cur || t.sessions[t.sessions.length - 1]).n;
}

/* ---------- Filtrage ---------- */
export function filterByPeriod(list, period, today = todayStr()) {
  if (!period || period === 'all') return list;
  const days = { '30d': 30, '90d': 90, '365d': 365 }[period];
  if (days) { const from = addDays(today, -days); return list.filter((m) => m.date >= from); }
  if (period === 'year') return list.filter((m) => m.date.slice(0, 4) === today.slice(0, 4));
  return list;
}
