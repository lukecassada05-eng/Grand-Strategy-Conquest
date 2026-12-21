// Navies: ships, fleets on sea zones, naval battles, blockades and transports.
import { eu4Ships } from './eu4start.js';
import { alive, log, mod, devOf, provsOf, atWarWith, atWar, friendsOf, addMod, isLand } from './core.js';
import { km } from './util.js';

export const SHIPS = {
  heavy:     { name: 'Heavy ship', cost: 40, upkeep: 0.45, hull: 30, fire: 3, tech: 2 },
  light:     { name: 'Light ship', cost: 18, upkeep: 0.18, hull: 14, fire: 1, tech: 2 },
  galley:    { name: 'Galley', cost: 12, upkeep: 0.14, hull: 12, fire: 1.4, tech: 2 },
  transport: { name: 'Transport', cost: 10, upkeep: 0.1, hull: 10, fire: 0.2, tech: 2 },
};
const INLAND = new Set(['Mediterranean', 'Baltic', 'Black Sea', 'Adriatic', 'Aegean', 'North Sea', 'Caspian']);
const SPEED = 70; // km per day

export function fleetsOf(S, tag) { // cached per day; fleets created or sunk today show up tomorrow (or call S._fl = null)
  if (!S._fl || S._fl.day !== S.day) { const m = new Map(); for (const f of Object.values(S.fleets || {})) (m.get(f.owner) || m.set(f.owner, []).get(f.owner)).push(f); S._fl = { day: S.day, m }; }
  return (S._fl.m.get(tag) || []).filter(f => S.fleets[f.id]);
}
export const shipCount = (S, tag) => { const c = { heavy: 0, light: 0, galley: 0, transport: 0 }; for (const f of fleetsOf(S, tag)) for (const s of f.ships) c[s.type]++; return c; };
export const transportCap = (S, tag) => shipCount(S, tag).transport;
export function navalForceLimit(S, n) {
  let coastDev = 0; for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; if (p.coast) coastDev += devOf(p); }
  return Math.round(coastDev ? (6 + coastDev / 11) * (1 + Math.max(-0.9, mod(n, 'navalForceLimitPct'))) + mod(n, 'navalForceLimit') : 0);
}
export function navalUpkeep(S, n) {
  const c = shipCount(S, n.tag), fl = navalForceLimit(S, n), total = c.heavy + c.light + c.galley + c.transport;
  const over = total > fl ? 1 + 3 * (total - fl) / Math.max(fl, 1) : 1;
  return Object.entries(c).reduce((s, [k, v]) => s + v * SHIPS[k].upkeep, 0) * over * (1 + n.inflation);
}
// sea zones next to a coastal province
export const seaNext = (S, pid) => S.provinces[pid].adj.filter(j => S.provinces[j]?.k === 's');

export function buildShips(S, n, pid, type, count = 1) {
  const p = S.provinces[pid], T = SHIPS[type]; if (!T) return 'Unknown ship';
  if (p.own !== n.tag || !p.coast) return 'Ships are built in our own coastal provinces';
  if (p.ctrl !== n.tag) return 'The port is occupied';
  const cost = Math.round(T.cost * count * (1 + n.inflation) * (1 + mod(n, 'shipCost')));
  if (n.treasury < cost) return `Needs ${cost} ducats`;
  const sea = seaNext(S, pid)[0]; if (sea == null) return 'No open sea next to this port';
  n.treasury -= cost;
  const ships = Array.from({ length: count }, () => ({ type, hull: T.hull, morale: 1 }));
  const f = fleetsOf(S, n.tag).find(x => x.loc === sea && !x.battle && !x.path.length);
  if (f) f.ships.push(...ships); else newFleet(S, n.tag, sea, ships);
  return null;
}
export function newFleet(S, owner, loc, ships) { S.fleets ||= {}; S._fl = null; const id = S.nextId++; S.fleets[id] = { id, owner, loc, path: [], prog: 0, ships, battle: null, home: loc }; return S.fleets[id]; }

// path over sea zones (A*), avoiding zones with a stronger hostile fleet
export function seaPath(S, owner, from, to) {
  if (from === to) return [];
  const P = S.provinces, g = new Map([[from, 0]]), came = new Map(), open = [[0, from]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]); const [, cur] = open.shift();
    if (cur === to) { const path = [cur]; let c = cur; while (came.has(c)) { c = came.get(c); path.push(c); } path.pop(); return path.reverse(); }
    for (const j of P[cur].adj) { const q = P[j]; if (!q || q.k !== 's') continue;
      const ng = g.get(cur) + km(P[cur].ll, q.ll); if (ng < (g.get(j) ?? Infinity)) { g.set(j, ng); came.set(j, cur); open.push([ng + km(q.ll, P[to].ll), j]); } }
    if (g.size > 4000) break;
  }
  return null;
}
export function moveFleet(S, f, dest) {
  if (f.battle) return 'The fleet is in battle';
  const P = S.provinces; if (P[dest].k !== 's') { const near = seaNext(S, dest)[0]; if (near == null) return 'Fleets move on the sea'; dest = near; }
  const path = seaPath(S, f.owner, f.loc, dest); if (!path) return 'No sea route';
  f.path = path; f.prog = 0; return null;
}
// is a sea zone held by a hostile fleet stronger than ours? (blocks army crossings)
export function seaBlocked(S, tag, sea) {
  let foe = 0, own = 0;
  for (const f of Object.values(S.fleets || {})) { if (f.loc !== sea) continue; const pw = power(f); if (atWarWith(S, tag, f.owner)) foe += pw; else if (friendsOf(S, tag).has(f.owner)) own += pw; }
  return foe > own;
}
const power = f => f.ships.reduce((s, x) => s + SHIPS[x.type].fire * (x.hull / SHIPS[x.type].hull), 0);

export function navyDay(S) {
  if (!S.fleets) return;
  for (const f of Object.values(S.fleets)) {
    if (f.battle || !f.path.length) continue;
    f.prog += SPEED * (1 + mod(S.nations[f.owner] || { mods: [] }, 'shipSpeed'));
    const next = S.provinces[f.path[0]], d = km(S.provinces[f.loc].ll, next.ll);
    if (f.prog >= d) { f.prog = 0; f.loc = f.path.shift(); }
  }
  // battles
  const by = new Map(); for (const f of Object.values(S.fleets)) (by.get(f.loc) || by.set(f.loc, []).get(f.loc)).push(f);
  for (const [loc, list] of by) {
    if (list.length < 2) continue;
    const a = list.find(f => list.some(g => atWarWith(S, f.owner, g.owner))); if (!a) continue;
    const A = list.filter(f => !atWarWith(S, a.owner, f.owner)), D = list.filter(f => atWarWith(S, a.owner, f.owner));
    navalBattleDay(S, loc, A, D);
  }
}
function navalBattleDay(S, loc, A, D) {
  const sea = S.provinces[loc], inland = INLAND.has(sea.name?.replace(/^(The )?/, '').split(' (')[0]);
  const side = list => ({ list, ships: list.flatMap(f => f.ships), n: S.nations[list[0].owner] });
  const a = side(A), d = side(D);
  for (const f of [...A, ...D]) { f.battle = loc; f.path = []; f.days = (f.days || 0) + 1; }
  const hit = (x, y) => {
    const tech = x.n ? 1 + x.n.tech.dip * 0.04 + mod(x.n, 'navalMorale') : 1;
    const dice = S.rng() * 9 + 1;
    let dmg = x.ships.reduce((s, sh) => s + SHIPS[sh.type].fire * (sh.type === 'galley' && inland ? 2 : 1) * Math.max(0.3, sh.morale), 0) * tech * dice / 12;
    const targets = y.ships.filter(s => s.hull > 0); if (!targets.length) return;
    for (let k = 0; k < 6 && dmg > 0; k++) { const t = targets[Math.floor(S.rng() * targets.length)]; const dd = Math.min(t.hull, dmg / 3); t.hull -= dd; dmg -= dd; t.morale -= 0.04 + dd / 60; }
  };
  hit(a, d); hit(d, a);
  for (const f of [...A, ...D]) f.ships = f.ships.filter(s => s.hull > 0.5);
  const broken = s => !s.ships.length || s.ships.reduce((m, x) => m + x.morale, 0) / s.ships.length < 0.25;
  const days = A[0].days;
  if (broken(a) || broken(d) || days > 12) {
    const loser = broken(a) && !broken(d) ? A : broken(d) && !broken(a) ? D : power(A[0]) < power(D[0]) ? A : D, winner = loser === A ? D : A;
    for (const f of [...A, ...D]) { f.battle = null; f.days = 0; }
    for (const f of loser) { retreatFleet(S, f); for (const s of f.ships) s.morale = Math.max(0.1, s.morale); }
    const wn = S.nations[winner[0].owner], ln = S.nations[loser[0].owner];
    if (wn && ln && (wn.tag === S.player || ln.tag === S.player || wn.rank <= 8)) log(S, `Naval battle off ${sea.name}: ${wn.name} defeated ${ln.name}.`, wn.tag);
    if (wn) wn.prestige = Math.min(100, wn.prestige + 2);
  }
  for (const f of [...A, ...D]) if (!f.ships.length) delete S.fleets[f.id];
}
function retreatFleet(S, f) {
  const n = S.nations[f.owner]; const cap = n && S.provinces[n.capital];
  // nearest sea zone next to one of our ports
  let best = null, bd = 1e9;
  for (const id of n ? provsOf(S, n.tag) : []) { const p = S.provinces[id]; if (!p.coast || p.ctrl !== n.tag) continue; for (const s of seaNext(S, id)) { const d = km(S.provinces[f.loc].ll, S.provinces[s].ll); if (d < bd) { bd = d; best = s; } } }
  if (best != null && best !== f.loc) { const path = seaPath(S, f.owner, f.loc, best); if (path) f.path = path; }
}

export function navyMonth(S) {
  if (!S.fleets) S.fleets = {};
  for (const f of Object.values(S.fleets)) {
    const n = S.nations[f.owner]; if (!n?.alive) { delete S.fleets[f.id]; continue; }
    // repair and recover morale next to a friendly port
    const nearPort = S.provinces[f.loc].adj.some(j => S.provinces[j]?.ctrl === n.tag);
    for (const s of f.ships) { const T = SHIPS[s.type]; if (!f.battle) { s.morale = Math.min(1, s.morale + (nearPort ? 0.3 : 0.08)); if (nearPort) s.hull = Math.min(T.hull, s.hull + T.hull * 0.2); } }
    // ships far from port slowly wear down
    if (!nearPort && !f.battle) for (const s of f.ships) s.hull -= SHIPS[s.type].hull * 0.01;
    f.ships = f.ships.filter(s => s.hull > 0.5); if (!f.ships.length) delete S.fleets[f.id];
  }
  // light ships protect trade: +3% trade per light ship, up to +30%
  for (const n of alive(S)) { const c = shipCount(S, n.tag); if (c.light) addMod(S, n, 'Protecting Trade', 2, { trade: Math.min(0.3, c.light * 0.03) }); }
}
// a hostile fleet next to a besieged coastal province: blockade (siege bonus)
export function blockaded(S, p, by) {
  if (!p.coast || !S.fleets) return false;
  const seas = new Set(seaNext(S, p.id));
  return Object.values(S.fleets).some(f => seas.has(f.loc) && f.owner !== p.own && (f.owner === by || friendsOf(S, by).has(f.owner)) && atWarWith(S, f.owner, p.own));
}

// starting navies (heavy, light, galleys, transports): close to the EU4 1444 fleets for the naval powers
const NAVY_1444 = { ENG: [3, 8, 0, 8], FRA: [2, 6, 2, 6], CAS: [3, 6, 4, 6], POR: [2, 8, 0, 5], ARA: [2, 4, 10, 6], NAP: [1, 2, 8, 3], VEN: [2, 6, 16, 4], GEN: [1, 4, 8, 3],
  TUR: [2, 6, 18, 8], MAM: [0, 4, 10, 4], DAN: [3, 8, 0, 6], SWE: [1, 4, 4, 4], NOR: [0, 3, 0, 2], SCO: [0, 3, 0, 3], BYZ: [0, 2, 4, 2], KNI: [0, 2, 4, 1], LUB: [1, 4, 0, 2],
  BUR: [1, 6, 0, 4], HLL: [1, 4, 0, 2], MNG: [6, 10, 0, 10], KOR: [2, 6, 0, 4], JAP: [0, 4, 0, 4], TUN: [0, 2, 6, 2], MOR: [0, 3, 4, 2], TEU: [0, 2, 0, 2], ADE: [0, 3, 2, 2], OMA: [0, 4, 0, 2], GUJ: [0, 4, 0, 3], VIJ: [0, 4, 0, 3] };
// starting navies for coastal realms
export function initNavies(S) {
  S.fleets ||= {};
  for (const n of alive(S)) {
    const fl = navalForceLimit(S, n); if (S.eu4 ? !eu4Ships(S, n, false)?.some(x => x) : fl < 6 || n.gov === 'tribal') continue;
    const cap = S.provinces[n.capital]; const port = cap.coast ? cap.id : provsOf(S, n.tag).find(id => S.provinces[id].coast);
    if (port == null) continue; const sea = seaNext(S, port)[0]; if (sea == null) continue;
    const med = cap.ll[1] < 46 && cap.ll[0] > -6 && cap.ll[0] < 42;
    const k = Math.min(1.5, fl / 20), T = (S.eu4 ? eu4Ships(S, n, med) : null) || NAVY_1444[n.tag];
    const [hv, lt, gl, tr] = T || [Math.round(2 * k), Math.round(5 * k), med ? Math.round(6 * k) : 0, Math.round(5 * k)];
    const ships = [...Array(hv).fill('heavy'), ...Array(lt).fill('light'), ...Array(gl).fill('galley'), ...Array(tr).fill('transport')]
      .map(type => ({ type, hull: SHIPS[type].hull, morale: 1 }));
    if (ships.length) newFleet(S, n.tag, sea, ships);
  }
}

// AI: keep transports for its army and a battle fleet sized to the naval force limit
export function aiNavy(S, n) {
  const fl = navalForceLimit(S, n); if (fl < 4 || n.treasury < 60) return;
  const c = shipCount(S, n.tag), total = c.heavy + c.light + c.galley + c.transport;
  if (total >= fl) return;
  const port = provsOf(S, n.tag).find(id => { const p = S.provinces[id]; return p.coast && p.ctrl === n.tag; }); if (port == null) return;
  const want = c.transport < fl * 0.3 ? 'transport' : c.heavy < fl * 0.3 ? 'heavy' : c.light < fl * 0.25 ? 'light' : (S.provinces[port].ll[1] < 46 ? 'galley' : 'heavy');
  if (n.treasury > SHIPS[want].cost * 2 + 40) buildShips(S, n, port, want, 1);
  // move battle fleets against enemy fleets nearby when at war
}
export function aiFleets(S) {
  for (const f of Object.values(S.fleets || {})) {
    const n = S.nations[f.owner]; if (!n || n.tag === S.player || f.battle || f.path.length) continue;
    if ((S.day + f.id) % 15 || !atWar(S, f.owner)) continue;
    // hunt weaker enemy fleets within reach; otherwise go home
    let target = null, bd = 1e9;
    for (const g of Object.values(S.fleets)) { if (!atWarWith(S, f.owner, g.owner) || power(g) > power(f) * 0.9) continue; const d = km(S.provinces[f.loc].ll, S.provinces[g.loc].ll); if (d < bd && d < 1500) { bd = d; target = g; } }
    if (target) moveFleet(S, f, target.loc);
  }
}
