// Armies, movement, EU4-style battles (fire/shock phases, dice, morale, combat width),
// sieges, attrition and reinforcement. Includes the late-game artillery rebalance.
import { CONFIG } from '../data/config.js';
import { km, findPath } from './util.js';
import { devOf, isLand, mod, log, setCtrl, atWarWith, enemiesOf, friendsOf, provsOf } from './core.js';
import { addWarScore } from './diplomacy.js';
import { rebelKind, doomVictory } from './realms.js';
import { transportCap, seaBlocked, blockaded } from './navy.js';

import { MIL_TACTICS, LAND_MORALE, COMBAT_WIDTH } from '../data/technology.js';
const C = CONFIG.military;

export function unitStats(n) {
  const t = n.tech.mil, g = n.techGroup;
  const americas = ['north_american', 'mesoamerican', 'andean'].includes(g) ? 0.7 : 1;
  const s = {
    inf: { fire: Math.min(1.3, 0.35 + 0.035 * t) + (t >= C.lateInfantryFireTech ? 0.25 : 0), shock: 0.5 + 0.02 * t },
    cav: { fire: 0.15 + 0.01 * t, shock: Math.min(2.2, 0.8 + 0.05 * t) * (g === 'nomadic' ? 1.2 : 1) },
    art: { fire: t >= 7 ? Math.min(C.artFireCap, 0.6 + 0.08 * (t - 7)) : 0, shock: 0.05 },
  };
  for (const k in s) { s[k].fire *= americas; s[k].shock *= americas; }
  if (g === 'western') s.inf.fire *= 1.1;
  return {
    // military tactics, land morale and combat width by level (data/technology.js)
    units: s, tactics: MIL_TACTICS[Math.min(32, t)], discipline: 1 + mod(n, 'discipline'),
    morale: LAND_MORALE[Math.min(32, t)] * (1 + mod(n, 'morale') + (n.armyTradition || 0) / 200),
    width: COMBAT_WIDTH[Math.min(32, t)],
  };
}
export const canRecruit = (n, type) => type !== 'art' || n.tech.mil >= 7;

export function newArmy(S, owner, loc, regs) {
  const id = S.nextId++;
  const a = { id, owner, loc, path: [], prog: 0, regs, retreat: false, battle: null, next: 0 };
  S.armies[id] = a; S._agg = null; return a;
}
export function recruit(S, n, pid, type, count = 1) {
  const cost = C.cost[type] * count * (1 + n.inflation) * (1 + mod(n, 'recruitCost'));
  if (n.treasury < cost || n.manpower < 1000 * count || !canRecruit(n, type)) return false;
  const p = S.provinces[pid]; if (p.own !== n.tag || p.ctrl !== n.tag) return false;
  n.treasury -= cost; n.manpower -= 1000 * count;
  const st = unitStats(n);
  const regs = Array.from({ length: count }, () => ({ type, str: 1000, morale: st.morale * 0.5 }));
  const cap = n.tag === S.player ? 1e9 : supplyLimit(S, p, n.tag);
  let a = Object.values(S.armies).find(x => x.owner === n.tag && x.loc === pid && !x.battle && !x.path.length && x.regs.length + count <= cap);
  if (a) a.regs.push(...regs); else a = newArmy(S, n.tag, pid, regs); S._agg = null;
  return a;
}
export const menOf = a => a.regs.reduce((s, r) => s + r.str, 0);

export function canEnter(S, tag, pid) {
  const p = S.provinces[pid]; if (!isLand(p)) return false;
  if (!p.own || p.own === tag) return true;
  if (tag.startsWith('REB')) return true;
  const n = S.nations[tag], o = S.nations[p.own];
  if (!n || !o) return true;
  if (n.allies.includes(p.own) || n.access?.includes(p.own) || n.subjectOf === p.own || o.subjectOf === tag) return true;
  if (atWarWith(S, tag, p.own) || friendsOf(S, tag).has(p.own)) return true;
  return n.access?.includes(p.own) || false;
}
export function straitOpen(S, tag, x, y) { const P = S.provinces, ay = new Set(P[y].adj); return !P[x].adj.some(j => P[j]?.k === 's' && ay.has(j) && seaBlocked(S, tag, j)); }
export function moveArmy(S, a, dest) {
  if (a.battle) return false;
  if (S.provinces[dest]?.k === 'l' && !canEnter(S, a.owner, dest)) return false; // no entering foreign land without access
  const pass = id => canEnter(S, a.owner, id);
  pass.land = pass;
  const n = S.nations[a.owner];
  // crossing the sea needs transports (each carries 2 regiments) and no stronger hostile fleet in the way
  pass.sea = !!n && transportCap(S, a.owner) * 2 >= a.regs.length;
  pass.seaOk = id => !seaBlocked(S, a.owner, id);
  // a strait (e.g. Dover–Calais, the Bosporus) can be crossed on foot unless a stronger hostile fleet holds its sea zone
  pass.strait = (x, y) => straitOpen(S, a.owner, x, y);
  // zone of control: an army next to a hostile fort cannot march on to another province next to the same fort
  if (!a.owner.startsWith('REB')) {
    S._hf ||= new Map(); const key = a.owner + ':' + S.day; let hf = S._hf.get(key);
    if (!hf) { hf = new Set(); for (const p of S.provinces) if (p && p.k === 'l' && projectsZoc(S, p) && typeof p.ctrl === 'string' && !p.ctrl.startsWith('REB') && atWarWith(S, a.owner, p.ctrl)) hf.add(p.id); if (S._hf.size > 400) S._hf.clear(); S._hf.set(key, hf); }
    if (hf.size) pass.zoc = (cur, nx) => { if (hf.has(nx) || S.provinces[cur].k !== 'l') return false; const ca = S.provinces[cur].adj; for (const j of S.provinces[nx].adj) if (hf.has(j) && ca.includes(j)) return true; return false; };
  }
  const path = findPath(S, a.loc, dest, pass);
  if (!path) return false;
  a.path = path; a.prog = 0; return true;
}
// why can't this army go there? A plain-language reason for the player
export function moveProblem(S, a, dest) {
  const P = S.provinces, q = P[dest], n = S.nations[a.owner];
  if (!q) return 'That is not a province.';
  if (a.battle) return 'This army is in a battle and cannot move until it ends.';
  if (dest === a.loc) return 'The army is already there.';
  if (q.k === 's') return 'Armies cannot stop at sea. Click a coastal province: the army will board its transports.';
  if (q.k !== 'l') return `${q.name || 'That area'} is impassable wasteland.`;
  const base = id => canEnter(S, a.owner, id);
  if (!base(dest)) { const o = S.nations[q.own]; return `${q.name} belongs to ${o?.name || q.own}, and we have no military access. Ask for access in Diplomacy, or declare war.`; }
  const tryPath = (pass, sea, seaOk, zoc) => { pass.land = pass; pass.sea = sea; if (seaOk) pass.seaOk = seaOk; if (zoc) pass.zoc = zoc; return findPath(S, a.loc, dest, pass); };
  const all = id => true;
  // nothing at all reaches it, even ignoring borders and the sea
  if (!tryPath(all, true)) return `There is no route from ${P[a.loc].name} to ${q.name}.`;
  // only by sea
  if (!tryPath(all, false)) { const need = Math.ceil(a.regs.length / 2), have = transportCap(S, a.owner); if (have * 2 < a.regs.length) return `${q.name} can only be reached by sea. This army needs ${need} transport${need === 1 ? '' : 's'}; we have ${have}. Build transports in a coastal province (Navy tab).`; }
  { const st = id => true; st.strait = (x, y) => straitOpen(S, a.owner, x, y); st.seaOk = id => !seaBlocked(S, a.owner, id);
    if (!tryPath(st, transportCap(S, a.owner) * 2 >= a.regs.length)) return `An enemy fleet commands the waters on the way to ${q.name}: armies cannot cross a strait or sail past a stronger hostile fleet. Win control of that sea zone with our navy first.`; }
  // borders: whose land is in the way
  if (!tryPath(base, transportCap(S, a.owner) * 2 >= a.regs.length)) {
    const path = tryPath(all, transportCap(S, a.owner) * 2 >= a.regs.length) || [];
    const blockers = [...new Set(path.filter(id => id !== dest && P[id].k === 'l' && !base(id)).map(id => P[id].own))].map(t => S.nations[t]?.name || t);
    return `The route crosses ${blockers.join(', ') || 'foreign land'}, and we have no military access. Ask for access in Diplomacy, or go to war with them.`;
  }
  // zone of control and blockades
  if (!a.owner.startsWith('REB')) {
    const hf = new Set(); for (const p of P) if (p && p.k === 'l' && projectsZoc(S, p) && typeof p.ctrl === 'string' && !p.ctrl.startsWith('REB') && atWarWith(S, a.owner, p.ctrl)) hf.add(p.id);
    if (hf.size) { const near = [...hf].filter(id => P[id].adj.includes(a.loc) || P[id].adj.some(j => P[a.loc].adj.includes(j)));
      const f = near[0] ?? [...hf][0]; return `The enemy fort at ${P[f].name} (level ${fortLevel(S, P[f])}) blocks the way: hostile forts project a zone of control. Siege it first, or march into its province.`; }
  }
  if (!tryPath(base, true)) return 'An enemy fleet controls the sea crossing. Defeat it or wait for it to leave.';
  return `The army cannot reach ${q.name} right now.`;
}
function speed(S, a) {
  const art = a.regs.filter(r => r.type === 'art').length;
  const n = S.nations[a.owner];
  return C.speedKmPerDay * (art / Math.max(1, a.regs.length) > 0.25 ? 1 - C.artSpeedPenalty : 1) * (a.retreat ? 1.2 : 1) * (a.forced ? 1.5 : 1) * (1 + (n ? mod(n, 'movement') : 0));
}
const terrainCost = t => t === undefined ? 1 : (t === 'mountains' ? 1.6 : ['hills', 'forest', 'marsh', 'jungle'].includes(t) ? 1.25 : 1);

// ---------- daily ----------
export function militaryDay(S) {
  if (S.date.d === 1) for (const a of Object.values(S.armies)) { if (a.drilling && !a.path.length && !a.battle) a.drill = Math.min(100, (a.drill || 0) + 3); else if (a.path.length) a.drill = Math.max(0, (a.drill || 0) - 1); }
  for (const a of Object.values(S.armies)) {
    if (a.battle || !a.path.length) continue;
    a.prog += speed(S, a);
    const next = S.provinces[a.path[0]], d = km(S.provinces[a.loc].ll, next.ll) * terrainCost(next.t);
    if (a.prog >= d) {
      a.prog = 0; a.from = a.loc; a.loc = a.path.shift(); a.arrived = S.day;
      if (a.forced) { const o = S.nations[a.owner]; if (o) { o.pts.mil = Math.max(0, o.pts.mil - 2); if (o.pts.mil < 2) a.forced = false; } }
      if (!a.path.length) a.retreat = false;
    }
  }
  // detect new battles
  const byLoc = new Map();
  for (const a of Object.values(S.armies)) { if (!byLoc.has(a.loc)) byLoc.set(a.loc, []); byLoc.get(a.loc).push(a); }
  for (const [loc, list] of byLoc) {
    if (list.length < 2) continue;
    const existing = S.battles.find(b => b.loc === loc);
    if (S.provinces[loc].k !== 'l') continue;
    for (const a of list) {
      if (a.battle || a.retreat) continue;
      if (existing) { const side = existing.A.some(id => sameSide(S, S.armies[id]?.owner, a.owner)) ? 'A' : existing.D.some(id => sameSide(S, S.armies[id]?.owner, a.owner)) ? 'D' : null; if (side && hostileToSide(S, a, existing, side)) { existing[side].push(a.id); existing.start[side] += menOf(a); a.battle = existing.id; a.path = []; } continue; }
      const foe = list.find(b => b !== a && !b.battle && !b.retreat && atWarWith(S, a.owner, b.owner));
      if (foe) startBattle(S, loc, a, foe, list);
    }
  }
  for (const b of S.battles.slice()) battleDay(S, b);
  siegeDay(S);
}
const sameSide = (S, x, y) => x === y || (x && y && friendsOf(S, x).has(y) && !atWarWith(S, x, y));
function hostileToSide(S, a, b, side) { const other = side === 'A' ? b.D : b.A; return other.some(id => S.armies[id] && atWarWith(S, a.owner, S.armies[id].owner)); }

function startBattle(S, loc, att, def, list) {
  // whoever holds the fort here (or arrived first) defends
  const p = S.provinces[loc];
  if (fortLevel(S, p) && sameSide(S, p.ctrl, att.owner) && !sameSide(S, p.ctrl, def.owner)) [att, def] = [def, att];
  else if ((att.arrived || 0) < (def.arrived || 0) && !fortLevel(S, p)) [att, def] = [def, att];
  const recent = att.arrived >= S.day - 1;
  const cross = recent && att.from != null ? (S.provinces[att.from]?.k === 's' ? 2 : (S.riverX || {})[Math.min(att.from, loc) + '-' + Math.max(att.from, loc)] ? 1 : 0) : 0;
  const b = { id: S.nextId++, loc, A: [att.id], D: [def.id], day: 0, roll: [0, 0], phase: 'fire', start: { A: 0, D: 0 }, cross };
  for (const x of list) { if (x === att || x === def || x.battle || x.retreat) continue; if (sameSide(S, x.owner, att.owner) && atWarWith(S, x.owner, def.owner)) b.A.push(x.id); else if (sameSide(S, x.owner, def.owner) && atWarWith(S, x.owner, att.owner)) b.D.push(x.id); }
  for (const id of [...b.A, ...b.D]) { S.armies[id].battle = b.id; S.armies[id].path = []; }
  b.start.A = b.A.reduce((s, id) => s + menOf(S.armies[id]), 0); b.start.D = b.D.reduce((s, id) => s + menOf(S.armies[id]), 0);
  S.battles.push(b);
}

function deploy(S, ids) {
  const regs = []; let leader = null;
  for (const id of ids) { const a = S.armies[id]; if (!a) continue; if (!leader || menOf(a) > menOf(S.armies[leader])) leader = id; for (const r of a.regs) if (r.str > 0) regs.push(r); }
  const owner = S.armies[leader]?.owner; const n = S.nations[owner] || S.nations[owner?.slice(4)];
  const st = unitStats(n || { tech: { mil: 3 }, techGroup: 'western', mods: [] });
  const live = regs.filter(r => r.morale > 0);
  const inf = live.filter(r => r.type === 'inf'), cav = live.filter(r => r.type === 'cav'), art = live.filter(r => r.type === 'art');
  const w = st.width, cavSlots = Math.min(cav.length, Math.max(2, Math.floor(w / 3)));
  const front = [...inf.slice(0, w - cavSlots), ...cav.slice(0, cavSlots)];
  while (front.length < w && (inf.length + cav.length) > front.length) { const extra = [...inf, ...cav].find(r => !front.includes(r)); if (!extra) break; front.push(extra); }
  { const c = front.filter(r => r.type !== 'cav'), k = front.filter(r => r.type === 'cav'); front.length = 0; front.push(...k.filter((_, i) => i % 2 === 0), ...c, ...k.filter((_, i) => i % 2 === 1)); }
  const backArt = [];
  for (const r of art) { if (front.length < w) front.push(r); else backArt.push(r); }
  const general = S.armies[leader]?.general || null;
  // army drill (0–100): up to +10% damage dealt and −25% damage taken
  let drill = 0, men = 0; for (const id of ids) { const a = S.armies[id]; if (a) { drill += (a.drill || 0) * menOf(a); men += menOf(a); } } drill = men ? drill / men / 100 : 0;
  const dealt = (1 + 0.1 * drill) * (1 + (n ? mod(n, 'damageDealt') : 0)), taken = (1 - 0.25 * drill) * (1 + (n ? mod(n, 'damageTaken') : 0));
  return { regs, live, front, backArt, st, owner, n, general, dealt, taken };
}

function battleDay(S, b) {
  b.day++;
  const A = deploy(S, b.A), D = deploy(S, b.D);
  if (!A.front.length || !D.front.length) return endBattle(S, b, !A.front.length ? 'D' : 'A');
  if ((b.day - 1) % 3 === 0) { b.phase = ((b.day - 1) / 3) % 2 === 0 ? 'fire' : 'shock'; b.roll = [S.rng.dice(), S.rng.dice()]; }
  const p = S.provinces[b.loc];
  const terrain = (p.t === 'mountains' ? 2 : ['hills', 'forest', 'woods', 'jungle', 'marsh'].includes(p.t) ? 1 : 0) + (b.cross || 0); // river −1, landing from the sea −2
  const hitA = damage(S, A, D, b.roll[0] - Math.max(0, terrain - (A.general?.man || 0) + (D.general?.man || 0)) + (A.general?.[b.phase] || 0) - (D.general?.[b.phase] || 0) * 0.5, b.phase);
  const hitD = damage(S, D, A, b.roll[1] + (D.general?.[b.phase] || 0) - (A.general?.[b.phase] || 0) * 0.5, b.phase);
  apply(D, hitA, A.st.morale); apply(A, hitD, D.st.morale);
  const brokenA = A.front.every(r => r.morale <= 0 || r.str <= 0), brokenD = D.front.every(r => r.morale <= 0 || r.str <= 0);
  if (brokenA || brokenD) endBattle(S, b, brokenA && brokenD ? (morale(A) > morale(D) ? 'A' : 'D') : brokenA ? 'D' : 'A');
}
const morale = s => s.live.reduce((a, r) => a + r.morale, 0);

function damage(S, X, Y, roll, phase) {
  const r = Math.max(0, Math.min(12, roll));
  const base = 15 + 5 * r;
  const artCount = X.front.filter(u => u.type === 'art').length + X.backArt.length;
  const cap = C.artSoftCapShare * X.st.width;
  const artMult = artCount > cap ? cap / artCount + 0.3 * (1 - cap / artCount) : 1;
  let total = 0;
  const tm = t => 1 + (X.n ? mod(X.n, { inf: 'infantry', cav: 'cavalry', art: 'artillery' }[t]) : 0);
  // EU4 flanking: the line is centred; a regiment with nobody opposite can still strike if an enemy is within its
  // flanking range (infantry 1, cavalry 2, artillery 2; +1 with the 'flanking' modifier), otherwise it idles
  const nx = X.front.length, ny = Y.front.length, off = (nx - ny) / 2, fr = { inf: 1, cav: 2, art: 2 }, extra = X.n ? Math.round(mod(X.n, 'flanking') || 0) : 0;
  X.front.forEach((u, i) => { const gap = ny ? Math.max(0, off - i, i - (off + ny - 1)) : 99; if (gap > (fr[u.type] || 1) + extra) return;
    total += base * (u.str / 1000) * X.st.units[u.type][phase] * (u.type === 'art' ? artMult : 1) * tm(u.type); });
  if (phase === 'fire') for (const u of X.backArt) total += base * (u.str / 1000) * X.st.units.art.fire * C.artBackRowMult * artMult * tm('art');
  // military tactics = base tactics × discipline (reference/eu4_engine_internals_1444.Rmd)
  return total * X.st.discipline * X.dealt * Y.taken / (0.5 + Y.st.tactics * Y.st.discipline * 0.5) * 0.45;
}
function apply(Y, dmg, attackerMorale) {
  const front = Y.front.filter(r => r.str > 0); if (!front.length) return;
  const per = dmg / front.length;
  for (const r of front) {
    const d = per * (r.type === 'art' ? C.artFrontVulnerability : 1);
    r.str = Math.max(0, r.str - d);
    r.morale -= (d / 1000) * attackerMorale * 3 + 0.01 * Y.st.morale;
  }
  for (const r of Y.backArt) r.morale -= (per / 1000) * attackerMorale * 3 * 0.4;
  for (const r of Y.live) if (!Y.front.includes(r) && !Y.backArt.includes(r)) r.morale -= 0.01 * Y.st.morale;
}

function endBattle(S, b, winner) {
  const W = winner === 'A' ? b.A : b.D, L = winner === 'A' ? b.D : b.A;
  const wMen = W.reduce((s, id) => s + (S.armies[id] ? menOf(S.armies[id]) : 0), 0), lMen = L.reduce((s, id) => s + (S.armies[id] ? menOf(S.armies[id]) : 0), 0);
  const startL = winner === 'A' ? b.start.D : b.start.A, startW = winner === 'A' ? b.start.A : b.start.D;
  const wipe = b.day < C.stackwipeDays && wMen >= C.stackwipeRatio * Math.max(lMen, 1);
  const wTag = S.armies[W[0]]?.owner, lTag = S.armies[L[0]]?.owner, p = S.provinces[b.loc];
  if (S.nations[wTag]) S.nations[wTag].battlesWon = (S.nations[wTag].battlesWon || 0) + 1;
  for (const id of L) {
    const a = S.armies[id]; if (!a) continue; a.battle = null;
    a.regs = a.regs.filter(r => r.str > 50);
    if (wipe || !a.regs.length) { delete S.armies[id]; continue; }
    a.retreat = true; retreat(S, a);
  }
  for (const id of W) { const a = S.armies[id]; if (a) { a.battle = null; a.regs = a.regs.filter(r => r.str > 50); if (!a.regs.length) delete S.armies[id]; } }
  S.battles = S.battles.filter(x => x !== b);
  const lost = Math.max(0, startL - lMen) + (wipe ? lMen : 0);
  if (wTag && lTag) {
    addWarScore(S, wTag, lTag, Math.min(C.battleWarscoreCap, 1 + lost / 1500));
    const wn = S.nations[wTag]; if (wn) { wn.armyTradition = Math.min(100, (wn.armyTradition || 0) + 1 + lost / 5000); wn.prestige = Math.min(100, wn.prestige + lost / 4000); }
  }
  const big = startW + startL > 40000 || [wTag, lTag].includes(S.player);
  const nm = t => S.nations[t]?.name || (t?.startsWith('REB') ? 'Rebels' : t);
  doomVictory(S, wTag);
  log(S, `Battle of ${p.name}: ${nm(wTag)} defeated ${nm(lTag)}${wipe ? ' (army annihilated)' : ''}. Losses ${Math.max(0, Math.round((startW - wMen) / 1000))}k vs ${Math.round(lost / 1000)}k.`, wTag, big);
  if ([wTag, lTag].includes(S.player) && startW + startL > 15000) S.popups.push({ type: 'battle', title: `Battle of ${p.name}`, text: `${nm(wTag)} defeated ${nm(lTag)}. ${nm(wTag)} lost ${Math.round(startW - wMen).toLocaleString()} men, ${nm(lTag)} lost ${Math.round(lost).toLocaleString()}.${wipe ? ' The defeated army was annihilated!' : ''}`, won: wTag === S.player });
}

export function retreat(S, a) {
  const tag = a.owner.startsWith('REB') ? null : a.owner;
  if (!tag) { delete S.armies[a.id]; return; }
  // nearest own, controlled province at least 2 steps away
  const seen = new Map([[a.loc, 0]]), q = [a.loc]; let target = null;
  while (q.length) { const c = q.shift(), d = seen.get(c); const p = S.provinces[c];
    if (d >= 2 && p.own === tag && p.ctrl === tag) { target = c; break; }
    if (d > 15) break;
    for (const j of p.adj) if (!seen.has(j) && canEnter(S, tag, j)) { seen.set(j, d + 1); q.push(j); } }
  if (target == null || target === a.loc) { delete S.armies[a.id]; return; } // nowhere to run: shattered
  if (!moveArmy(S, a, target)) { delete S.armies[a.id]; }
}

function siegeDay(S) {
  const occupiers = new Map();
  for (const a of Object.values(S.armies)) {
    if (a.battle || a.path.length || a.retreat) continue;
    const p = S.provinces[a.loc]; if (p.k !== 'l' || !p.own) continue;
    const hostile = atWarWith(S, a.owner, p.ctrl) || (a.owner.startsWith('REB') && p.ctrl === a.owner.slice(4));
    const liberate = !hostile && p.ctrl !== p.own && friendsOf(S, a.owner).has(p.own) && atWarWith(S, a.owner, p.ctrl);
    if (!hostile && !liberate) continue;
    if (Object.values(S.armies).some(b => b.loc === a.loc && b !== a && !b.retreat && atWarWith(S, a.owner, b.owner))) continue;
    if (!occupiers.has(a.loc)) occupiers.set(a.loc, []); occupiers.get(a.loc).push(a);
  }
  for (const [loc, list] of occupiers) {
    const p = S.provinces[loc]; const men = list.reduce((s, a) => s + menOf(a), 0);
    const fort = fortLevel(S, p);
    if (men < 1000 * Math.max(1, fort)) continue; // too few men to invest the fort
    const owner = list[0].owner, by = S.nations[owner], def = S.nations[p.own];
    if (!p.siege || p.siege.by !== owner) p.siege = { by: owner, days: 0, progress: 0, status: 0, breach: 0, log: [] };
    const sg = p.siege; sg.days++;
    const capture = () => { const newCtrl = friendsOf(S, owner).has(p.own) && !owner.startsWith('REB') ? p.own : owner;
      setCtrl(S, loc, newCtrl); p.siege = null; if (owner.startsWith('REB')) { p.revolt = list[0].rebel || { type: 'peasant' }; p.rebelMonths = 0; }
      if (p.own === S.player || owner === S.player) log(S, `${p.name} ${newCtrl === p.own ? 'liberated' : 'occupied'} by ${S.nations[owner]?.name || 'rebels'}.`, owner); };
    if (fort === 0) { if (sg.days >= 15) capture(); continue; }
    // a siege phase every 30 days, faster with siege ability, slower against stout defenders
    const interval = Math.max(3, Math.round(Math.min(30, 15 * fort) / (1 + (by ? mod(by, 'siege') : 0)) * (1 + (def ? mod(def, 'fortDefense') : 0))));
    if (sg.days % interval) continue;
    sg.progress++;
    const art = list.reduce((s, a) => s + a.regs.filter(r => r.type === 'art').length, 0);
    const artBonus = art ? Math.min(5, Math.ceil(art / fort)) : 0;
    const gen = list.reduce((s, a) => Math.max(s, a.general?.siege || 0), 0);
    const coastal = p.coast && !blockaded(S, p, owner) ? -2 : 0;
    const die = 1 + Math.floor(S.rng() * 14);
    const total = die + sg.status + gen + artBonus - fort + coastal + sg.breach * 3 + (S.historyMode !== 'free' && by?.ai?.momentum ? 1 : 0);
    let what;
    if (total >= 20) { what = 'surrender'; capture(); }
    else if (die <= 4 && total < 12) { what = 'disease'; for (const a of list) for (const r of a.regs) r.str *= 0.95; }
    else if (total >= 14) { sg.breach = Math.min(3, sg.breach + 1); sg.status += 1; what = 'breach'; }
    else if (total >= 12) { sg.status += total - 10; what = total === 12 ? 'supplies shortage' : 'water shortage'; }
    else { sg.status += 1; what = 'status quo'; } // the noose tightens a little every phase
    if (p.siege) { sg.last = { die, total, what, artBonus, gen, coastal }; if (owner === S.player || p.own === S.player) sg.log = [...(sg.log || []).slice(-5), `Day ${sg.days}: rolled ${die}, total ${total} — ${what}`]; }
    // the AI storms a breached fort when it has the men
    if (p.siege && by && owner !== S.player && sg.breach >= 2 && men > fort * 6000) assault(S, p, list);
  }
  // a siege survives a relief battle as long as the besiegers are still in the province
  for (const p of S.provinces) if (p && p.siege && !occupiers.has(p.id) && !Object.values(S.armies).some(a => a.loc === p.id && a.owner === p.siege.by && !a.retreat)) p.siege = null;
}

// ---------- forts ----------
// level: 1 for a capital (no zone of control); a fortress building adds 2 / 4 / 6 / 8 with military technology
export function fortLevel(S, p) {
  if (!p || p.k !== 'l' || p.mothball) return 0;
  const n = S.nations[p.own]; const t = n ? n.tech.mil : 0;
  const bld = p.bld?.fort ? (t >= 24 ? 8 : t >= 19 ? 6 : t >= 14 ? 4 : 2) : 0;
  return (p.fort || 0) + bld + (n && bld ? Math.floor(mod(n, 'fort')) : 0);
}
export const projectsZoc = (S, p) => fortLevel(S, p) >= 2;
// storm the walls after a breach: costly, faster than waiting
export function assault(S, p, list) {
  const sg = p.siege; if (!sg || !sg.breach) return 'The walls must be breached first';
  const fort = fortLevel(S, p), men = list.reduce((s, a) => s + menOf(a), 0);
  for (const a of list) for (const r of a.regs) if (r.type === 'inf') r.str *= 0.8;
  const chance = Math.min(0.9, 0.15 + 0.15 * sg.breach + men / (fort * 20000));
  if (S.rng() < chance) { sg.status = 99; sg.days = sg.days - (sg.days % 30) + 29; return null; } // falls on the next phase
  sg.breach = Math.max(0, sg.breach - 1); return 'The assault was thrown back';
}

// ---------- supply ----------
// regiments a province can feed: grows with development; terrain and friendly land matter
export function supplyLimit(S, p, tag) {
  const t = p.t, tf = t === 'mountains' ? 0.7 : t === 'desert' || t === 'tundra' ? 0.6 : t === 'farmlands' ? 1.3 : t === 'grasslands' ? 1.1 : ['hills', 'forest', 'marsh', 'jungle'].includes(t) ? 0.85 : 1;
  if (!p || !p.d) return 99; /* at sea: no land supply limit */
  const friendly = p.own === tag || p.ctrl === tag || (p.own && S.nations[tag]?.allies?.includes(p.own));
  const n = S.nations[tag];
  return Math.max(4, Math.round((4 + devOf(p) * 0.35) * tf * (friendly ? 1.25 : 1) * (1 + (n ? mod(n, 'supplyLimit') + n.tech.mil * 0.01 : 0))));
}
function stackLoad(S) { const m = new Map(); for (const a of Object.values(S.armies)) { const k = a.loc + ':' + a.owner; m.set(k, (m.get(k) || 0) + a.regs.length); } return m; }

// ---------- monthly: reinforce, attrition, morale ----------
export function militaryMonth(S) {
  S._load = null;
  for (const a of Object.values(S.armies)) {
    const n = S.nations[a.owner]; const p = S.provinces[a.loc];
    if (!n) { // rebels: slowly dissolve if they hold nothing
      a.age = (a.age || 0) + 1; if (a.age > 36) delete S.armies[a.id]; continue;
    }
    const st = unitStats(n);
    const atSea = p.k === 's';
    const friendly = p.own === a.owner || p.ctrl === a.owner;
    const supply = atSea ? 999 : supplyLimit(S, p, a.owner), load = (S._load ||= stackLoad(S)).get(a.loc + ':' + a.owner) || a.regs.length;
    const over = Math.max(0, load - supply) / Math.max(1, supply);
    let attr = (atSea ? 0.01 : (friendly ? 0 : 0.01) + (over > 0 ? Math.min(0.05, 0.005 + over * 0.025) : 0)) * Math.max(0, 1 + mod(n, 'attrition')) + (!atSea && p.own && S.nations[p.own] && atWarWith(S, n.tag, p.own) ? mod(S.nations[p.own], 'enemyAttrition') * 0.01 : 0);
    if (!atSea && p.siege && p.siege.by === a.owner) attr = Math.max(attr, 0.01); // siege attrition
    a.attrition = attr;
    for (const r of a.regs) {
      r.str *= 1 - attr;
      if (!a.battle) {
        r.morale = Math.min(st.morale, r.morale + st.morale * (friendly ? 0.25 : 0.12) * (1 + mod(n, 'moraleRecovery')));
        const need = Math.min(1000 - r.str, (100 + (friendly ? 100 : 0)) * (1 + mod(n, 'reinforce')));
        if (need > 0 && r.merc) { const c = need / 1000 * 8 * Math.max(0.2, 1 + mod(n, 'mercUpkeep')); if (n.treasury > c) { n.treasury -= c; r.str += need; } }
        else if (need > 0 && n.manpower > need) { n.manpower -= need; r.str += need; }
      }
    }
    a.regs = a.regs.filter(r => r.str > 50);
    if (!a.regs.length) delete S.armies[a.id];
  }
  // merge armies of the same owner on the same idle spot (keeps the map tidy)
  const spot = new Map();
  for (const a of Object.values(S.armies)) {
    if (a.battle || a.path.length || a.retreat || a.owner === S.player) continue;
    // only while the merged stack still fits the province's supply limit (no AI doom stacks)
    const k = a.owner + ':' + a.loc; const b = spot.get(k);
    if (b && b.regs.length + a.regs.length <= supplyLimit(S, S.provinces[a.loc], a.owner)) { b.regs.push(...a.regs); delete S.armies[a.id]; } else if (!b) spot.set(k, a);
  }
  // rebels
  for (const p of S.provinces) {
    if (!isLand(p) || !p.own || p.unrest < 7 || p.colony || (p.lastRevolt || -1e9) > S.day - 1825) continue;
    if (S.rng() < (p.unrest - 6) * 0.0015) {
      p.lastRevolt = S.day; const tag = 'REB:' + p.own; const size = Math.max(2, Math.round(devOf(p) / 4));
      const kind = rebelKind(S, p);
      newArmy(S, tag, p.id, Array.from({ length: size }, () => ({ type: 'inf', str: 1000, morale: 2.5 }))).rebel = kind;
      const what = kind.type === 'separatist' ? `Separatists who want to restore ${S.nations[kind.tag]?.name}` : kind.type === 'pretender' ? 'Supporters of a pretender to the throne' : 'Peasant rebels';
      if (p.own === S.player) S.popups.push({ type: 'info', title: 'Revolt!', text: `${what} have risen in ${p.name} (${size}k men). If they hold the capital or a third of the realm for six months, the pretender takes the throne; separatists who hold land for a year break away.` });
    }
  }
  // rebel-held provinces: owner loses stability over time; rebels dissolve if province has been held long
  for (const p of S.provinces) if (isLand(p) && p.ctrl && p.ctrl.startsWith && p.ctrl.startsWith('REB')) { p.rebelMonths = (p.rebelMonths || 0) + 1; if (p.rebelMonths > 36 && p.revolt?.type !== 'separatist') { setCtrl(S, p.id, p.own); p.rebelMonths = 0; const n = S.nations[p.own]; if (n) { n.stab = Math.max(-3, n.stab - 1); n.prestige -= 5; } } }
}
