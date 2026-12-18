// Armies, movement, EU4-style battles (fire/shock phases, dice, morale, combat width),
// sieges, attrition and reinforcement. Includes the late-game artillery rebalance.
import { CONFIG } from '../data/config.js';
import { km, findPath } from './util.js';
import { devOf, isLand, mod, log, setCtrl, atWarWith, enemiesOf, friendsOf, provsOf } from './core.js';
import { addWarScore } from './diplomacy.js';
import { rebelKind, doomVictory } from './realms.js';
import { transportCap, seaBlocked, blockaded } from './navy.js';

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
    units: s, tactics: 0.5 + 0.06 * t, discipline: 1 + mod(n, 'discipline'),
    morale: (2 + 0.12 * t) * (1 + mod(n, 'morale') + (n.armyTradition || 0) / 200),
    width: Math.min(40, 15 + Math.floor(t * 0.8)),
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
  let a = Object.values(S.armies).find(x => x.owner === n.tag && x.loc === pid && !x.battle && !x.path.length);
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
export function moveArmy(S, a, dest) {
  if (a.battle) return false;
  const pass = id => canEnter(S, a.owner, id);
  pass.land = pass;
  const n = S.nations[a.owner];
  // crossing the sea needs transports (each carries 2 regiments) and no stronger hostile fleet in the way
  pass.sea = !!n && transportCap(S, a.owner) * 2 >= a.regs.length;
  pass.seaOk = id => !seaBlocked(S, a.owner, id);
  // zone of control: an army next to a hostile fort cannot march on to another province next to the same fort
  if (!a.owner.startsWith('REB')) {
    S._hf ||= new Map(); const key = a.owner + ':' + S.day; let hf = S._hf.get(key);
    if (!hf) { hf = new Set(); for (const p of S.provinces) if (p && p.k === 'l' && ((p.fort || 0) + (p.bld?.fort ? 1 : 0)) > 0 && typeof p.ctrl === 'string' && !p.ctrl.startsWith('REB') && atWarWith(S, a.owner, p.ctrl)) hf.add(p.id); if (S._hf.size > 400) S._hf.clear(); S._hf.set(key, hf); }
    if (hf.size) pass.zoc = (cur, nx) => { if (hf.has(nx) || S.provinces[cur].k !== 'l') return false; const ca = S.provinces[cur].adj; for (const j of S.provinces[nx].adj) if (hf.has(j) && ca.includes(j)) return true; return false; };
  }
  const path = findPath(S, a.loc, dest, pass);
  if (!path) return false;
  a.path = path; a.prog = 0; return true;
}
function speed(S, a) {
  const art = a.regs.filter(r => r.type === 'art').length;
  const n = S.nations[a.owner];
  return C.speedKmPerDay * (art / Math.max(1, a.regs.length) > 0.25 ? 1 - C.artSpeedPenalty : 1) * (a.retreat ? 1.2 : 1) * (1 + (n ? mod(n, 'movement') : 0));
}
const terrainCost = t => t === undefined ? 1 : (t === 'mountains' ? 1.6 : ['hills', 'forest', 'marsh', 'jungle'].includes(t) ? 1.25 : 1);

// ---------- daily ----------
export function militaryDay(S) {
  for (const a of Object.values(S.armies)) {
    if (a.battle || !a.path.length) continue;
    a.prog += speed(S, a);
    const next = S.provinces[a.path[0]], d = km(S.provinces[a.loc].ll, next.ll) * terrainCost(next.t);
    if (a.prog >= d) {
      a.prog = 0; a.loc = a.path.shift(); if (S.provinces[a.loc].siege && S.provinces[a.loc].siege.by !== a.owner && !atWarWith(S, a.owner, S.provinces[a.loc].siege.by)) {}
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
  const b = { id: S.nextId++, loc, A: [att.id], D: [def.id], day: 0, roll: [0, 0], phase: 'fire', start: { A: 0, D: 0 } };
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
  const backArt = [];
  for (const r of art) { if (front.length < w) front.push(r); else backArt.push(r); }
  const general = S.armies[leader]?.general || null;
  return { regs, live, front, backArt, st, owner, n, general };
}

function battleDay(S, b) {
  b.day++;
  const A = deploy(S, b.A), D = deploy(S, b.D);
  if (!A.front.length || !D.front.length) return endBattle(S, b, !A.front.length ? 'D' : 'A');
  if ((b.day - 1) % 3 === 0) { b.phase = ((b.day - 1) / 3) % 2 === 0 ? 'fire' : 'shock'; b.roll = [S.rng.dice(), S.rng.dice()]; }
  const p = S.provinces[b.loc];
  const terrain = p.t === 'mountains' ? 2 : ['hills', 'forest', 'jungle', 'marsh'].includes(p.t) ? 1 : 0;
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
  for (const u of X.front) total += base * (u.str / 1000) * X.st.units[u.type][phase] * (u.type === 'art' ? artMult : 1) * tm(u.type);
  if (phase === 'fire') for (const u of X.backArt) total += base * (u.str / 1000) * X.st.units.art.fire * C.artBackRowMult * artMult * tm('art');
  return total * X.st.discipline / (0.5 + Y.st.tactics * 0.5) * 0.45;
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
    const fort = p.fort + (p.bld.fort ? 1 : 0) + (p.own && S.nations[p.own] ? mod(S.nations[p.own], 'fort') : 0);
    if (men < 1000 * (fort + 1)) continue;
    if (!p.siege || p.siege.by !== list[0].owner) p.siege = { by: list[0].owner, days: 0, progress: 0 };
    p.siege.days++;
    const need = fort === 0 ? 15 : 30;
    if (p.siege.days % need === 0) {
      const art = list.reduce((s, a) => s + a.regs.filter(r => r.type === 'art').length, 0);
      const by = S.nations[list[0].owner];
      const momentum = (by ? mod(by, 'siege') : 0) + list.reduce((s, a) => Math.max(s, (a.general?.siege || 0) * 0.03), 0);
      const chance = fort === 0 ? 1 : Math.min(0.8, 0.1 + 0.08 * p.siege.progress + 0.03 * Math.min(art, 12) / fort + momentum - 0.03 * fort + (blockaded(S, p, list[0].owner) ? 0.08 : 0));
      p.siege.progress++;
      if (S.rng() < chance) {
        const owner = list[0].owner; const newCtrl = friendsOf(S, owner).has(p.own) && !owner.startsWith('REB') ? p.own : owner;
        setCtrl(S, loc, newCtrl); p.siege = null; if (owner.startsWith('REB')) { p.revolt = list[0].rebel || { type: 'peasant' }; p.rebelMonths = 0; }
        if (p.own === S.player || owner === S.player) log(S, `${p.name} ${newCtrl === p.own ? 'liberated' : 'occupied'} by ${S.nations[owner]?.name || 'rebels'}.`, owner);
      }
    }
  }
  for (const p of S.provinces) if (p && p.siege && !occupiers.has(p.id)) p.siege = null;
}

// ---------- supply ----------
// regiments a province can feed: grows with development; terrain and friendly land matter
export function supplyLimit(S, p, tag) {
  const t = p.t, tf = t === 'mountains' ? 0.7 : t === 'desert' || t === 'tundra' ? 0.6 : t === 'farmlands' ? 1.3 : t === 'grasslands' ? 1.1 : ['hills', 'forest', 'marsh', 'jungle'].includes(t) ? 0.85 : 1;
  const friendly = p.own === tag || p.ctrl === tag || (p.own && S.nations[tag]?.allies?.includes(p.own));
  return Math.max(4, Math.round((5 + devOf(p) * 0.75) * tf * (friendly ? 1.4 : 1)));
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
    let attr = (atSea ? 0.01 : (friendly ? 0 : 0.01) + (over > 0 ? Math.min(0.04, 0.005 + over * 0.02) : 0)) * Math.max(0, 1 + mod(n, 'attrition'));
    a.attrition = attr;
    for (const r of a.regs) {
      r.str *= 1 - attr;
      if (!a.battle) {
        r.morale = Math.min(st.morale, r.morale + st.morale * (friendly ? 0.25 : 0.12));
        const need = Math.min(1000 - r.str, (100 + (friendly ? 100 : 0)) * (1 + mod(n, 'reinforce')));
        if (need > 0 && r.merc) { const c = need / 1000 * 8; if (n.treasury > c) { n.treasury -= c; r.str += need; } }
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
    const k = a.owner + ':' + a.loc; if (spot.has(k)) { spot.get(k).regs.push(...a.regs); delete S.armies[a.id]; } else spot.set(k, a);
  }
  // rebels
  for (const p of S.provinces) {
    if (!isLand(p) || !p.own || p.unrest < 5 || p.colony) continue;
    if (S.rng() < (p.unrest - 4) * 0.004) {
      const tag = 'REB:' + p.own; const size = Math.max(2, Math.round(devOf(p) / 3));
      const kind = rebelKind(S, p);
      newArmy(S, tag, p.id, Array.from({ length: size }, () => ({ type: 'inf', str: 1000, morale: 2.5 }))).rebel = kind;
      const what = kind.type === 'separatist' ? `Separatists who want to restore ${S.nations[kind.tag]?.name}` : kind.type === 'pretender' ? 'Supporters of a pretender to the throne' : 'Peasant rebels';
      if (p.own === S.player) S.popups.push({ type: 'info', title: 'Revolt!', text: `${what} have risen in ${p.name} (${size}k men). If they hold the capital or a third of the realm for six months, the pretender takes the throne; separatists who hold land for a year break away.` });
    }
  }
  // rebel-held provinces: owner loses stability over time; rebels dissolve if province has been held long
  for (const p of S.provinces) if (isLand(p) && p.ctrl && p.ctrl.startsWith && p.ctrl.startsWith('REB')) { p.rebelMonths = (p.rebelMonths || 0) + 1; if (p.rebelMonths > 36 && p.revolt?.type !== 'separatist') { setCtrl(S, p.id, p.own); p.rebelMonths = 0; const n = S.nations[p.own]; if (n) { n.stab = Math.max(-3, n.stab - 1); n.prestige -= 5; } } }
}
