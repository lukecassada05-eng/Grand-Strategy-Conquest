// Core queries and mutations shared by all systems.
import { fmtDate, km } from './util.js';

export const devOf = p => p.d[0] + p.d[1] + p.d[2];
export const isLand = p => p && p.k === 'l';
// per-tick caches (dropped whenever wars/nations change)
export function invalidate(S) { S._c = null; S._agg = null; }
function cache(S) {
  if (S._c) return S._c;
  const pairs = new Set(), friends = new Map(), enemies = new Map();
  for (const w of S.wars) for (const a of w.att) for (const b of w.def) { pairs.add(a + '|' + b); pairs.add(b + '|' + a); }
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set([k])); m.get(k).add(v); };
  for (const w of S.wars) { for (const s of [w.att, w.def]) for (const a of s) for (const b of s) add(friends, a, b); for (const a of w.att) for (const b of w.def) { add(enemies, a, b); add(enemies, b, a); } }
  for (const s of enemies.values()) for (const k of [...s]) { /* remove self-seed */ }
  return (S._c = { alive: Object.values(S.nations).filter(n => n.alive), pairs, friends, enemies });
}
export const alive = S => cache(S).alive;

export function indexOwners(S) {
  S.byOwner = new Map();
  for (const p of S.provinces) if (isLand(p) && p.own) { if (!S.byOwner.has(p.own)) S.byOwner.set(p.own, new Set()); S.byOwner.get(p.own).add(p.id); }
}
export const provsOf = (S, tag) => [...(S.byOwner.get(tag) || [])];
export const countOf = (S, tag) => (S.byOwner.get(tag)?.size || 0);

export function setOwner(S, pid, tag) {
  const p = S.provinces[pid], old = p.own;
  if (old === tag) return;
  p.since = S.day;
  if (old) S.byOwner.get(old)?.delete(pid);
  if (tag) { if (!S.byOwner.has(tag)) S.byOwner.set(tag, new Set()); S.byOwner.get(tag).add(pid); }
  p.own = tag; p.ctrl = tag; p.siege = null; p.coreProgress = null; p.colony = null;
  p.claims = p.claims.filter(c => c !== tag);
  if (tag && !p.cores.includes(tag) && tag !== S.player) p.coreProgress = { tag, months: 0 }; // the AI cores automatically; the player chooses (Unrest panel)
  markDirty(S, pid);
  if (old) checkDeath(S, old);
}
export function setCtrl(S, pid, tag) { const p = S.provinces[pid]; if (p.ctrl !== tag) { p.ctrl = tag; markDirty(S, pid); } }
export function markDirty(S, pid) { S.dirty.add(pid); }

export function checkDeath(S, tag) {
  const n = S.nations[tag]; if (!n || !n.alive) return;
  if (countOf(S, tag) > 0) {
    if (S.provinces[n.capital].own !== tag) { // move capital to best remaining province
      let best = null, bd = -1; for (const id of provsOf(S, tag)) { const d = devOf(S.provinces[id]); if (d > bd) { bd = d; best = id; } } n.capital = best;
    }
    return;
  }
  n.alive = false; invalidate(S);
  for (const a of Object.values(S.armies)) if (a.owner === tag) delete S.armies[a.id];
  for (const w of S.wars) { w.att = w.att.filter(t => t !== tag); w.def = w.def.filter(t => t !== tag); } invalidate(S);
  for (const m of Object.values(S.nations)) { m.allies = m.allies.filter(t => t !== tag); m.rivals = m.rivals.filter(t => t !== tag); if (m.subjectOf === tag) { m.subjectOf = null; m.subjectType = null; } }
  log(S, `${n.name} has ceased to exist.`, tag, true);
}

export function log(S, text, tag = null, major = false) {
  S.log.push({ date: fmtDate(S.date), text, tag, major });
  if (S.log.length > 400) S.log.splice(0, S.log.length - 400);
}

// modifiers: n.mods = [{ name, until (day), fx: { key: value } }]
export function mod(n, key) { let v = 0; for (const m of n.mods) if (m.fx[key]) v += m.fx[key]; return v; }
export function addMod(S, n, name, months, fx) {
  n.mods = n.mods.filter(m => m.name !== name);
  n.mods.push({ name, until: S.day + Math.round(months * 30.4), fx });
}

// ---------- wars ----------
export const warsOf = (S, tag) => S.wars.filter(w => w.att.includes(tag) || w.def.includes(tag));
export const atWar = (S, tag) => S.wars.some(w => w.att.includes(tag) || w.def.includes(tag));
export function atWarWith(S, a, b) {
  if (!a || !b || a === b) return false;
  if (a.startsWith('REB') || b.startsWith('REB')) { const ra = a.startsWith('REB') ? a : b, o = ra === a ? b : a; return ra === 'REB:' + o; }
  return cache(S).pairs.has(a + '|' + b);
}
export function enemiesOf(S, tag) { const e = cache(S).enemies.get(tag); if (!e) return new Set(); const s = new Set(e); s.delete(tag); return s; }
export function friendsOf(S, tag) { return cache(S).friends.get(tag) || new Set([tag]); }

export const subjectsOf = (S, tag) => alive(S).filter(n => n.subjectOf === tag).map(n => n.tag);
export const overlordOf = (S, tag) => S.nations[tag]?.subjectOf;

export function opinion(S, a, b) {
  const A = S.nations[a], B = S.nations[b]; if (!A || !B) return 0;
  let o = 0;
  if (A.rel === B.rel) o += 15; else o -= 10;
  if (A.allies.includes(b)) o += 60;
  o += A.grace?.[b] || 0;
  if (A.rel === B.rel && B.estates?.clergy?.priv?.includes('religious_diplomats')) o += 25;
  if (A.rivals.includes(b)) o -= 100;
  if (S.histRivals?.[a + '|' + b]) o -= 25;
  if (S.histFriends?.[a + '|' + b]) o += 40;
  if (A.subjectOf === b || B.subjectOf === a) o += 30;
  o -= A.ae[b] || 0;   // EU4: aggressive expansion is an opinion penalty, point for point
  if (atWarWith(S, a, b)) o -= 100;
  if (B.rank && B.rank <= 8 && (!A.rank || A.rank > 8)) o -= 10;
  if (B.rank === 1 && A.rank && A.rank <= 8) o -= 25;
  if (A.marriages?.includes(b)) o += 25;
  if (B.excommunicated && A.rel === 'catholic') o -= 40;
  if (A.insulted?.[b] > (S.day || 0)) o -= 50;
  o += A.gifts?.[b] || 0;
  o += (A.improved?.[b] || 0) * 0.5;
  return o;
}

// military strength estimate (thousands of "effective" men)
// per-tag army totals, rebuilt when armies change (S._agg is cleared every tick and on recruitment)
export function armyAgg(S) {
  if (S._agg) return S._agg;
  const m = new Map();
  for (const a of Object.values(S.armies)) { let e = m.get(a.owner); if (!e) m.set(a.owner, e = { str: 0, inf: 0, cav: 0, art: 0, merc: 0 }); for (const r of a.regs) { e.str += r.str / 1000; e[r.type]++; if (r.merc) e.merc++; } }
  return (S._agg = m);
}
export function armyStrength(S, tag) {
  const n = S.nations[tag]; if (!n) return 0;
  const s = armyAgg(S).get(tag)?.str || 0;
  return s * (1 + 0.06 * n.tech.mil) * (1 + mod(n, 'morale') + mod(n, 'discipline'));
}
export function potentialStrength(S, tag) { // armies + manpower that could be raised
  const n = S.nations[tag]; return armyStrength(S, tag) + Math.min(n.manpower / 1000, 30) * 0.5 * (1 + 0.06 * n.tech.mil);
}

export function capitalLL(S, tag) { const n = S.nations[tag]; return S.provinces[n.capital].ll; }
export function distTags(S, a, b) { return km(capitalLL(S, a), capitalLL(S, b)); }

export function neighbours(S, tag) {
  const out = new Set();
  for (const id of provsOf(S, tag)) for (const j of S.provinces[id].adj) { const q = S.provinces[j]; if (isLand(q) && q.own && q.own !== tag) out.add(q.own); }
  return out;
}

export function areaShare(S, tag, area) {
  const ids = S.areas[area] || []; if (!ids.length) return 0;
  let own = 0; for (const id of ids) { const o = S.provinces[id].own; if (o === tag || (o && S.nations[o]?.subjectOf === tag)) own++; }
  return own / ids.length;
}
