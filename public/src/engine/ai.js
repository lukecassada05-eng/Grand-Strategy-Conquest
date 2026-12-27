// AI for every nation the player isn't controlling.
// Strategic layer (monthly, staggered): economy, tech, recruiting, alliances, colonies, war & peace.
// Tactical layer (every few days per army): fight, siege, retreat, go home.
// Target choice is weighted by open missions and historical momentum, which keeps the world on a
// plausible historical course without scripting outcomes.
import { CONFIG } from '../data/config.js';
import { km } from './util.js';
import { devOf, isLand, provsOf, mod, alive, atWar, atWarWith, enemiesOf, warsOf, opinion, armyStrength, potentialStrength, neighbours, distTags, subjectsOf, log, areaShare } from './core.js';
import { recruit, moveArmy, menOf, canEnter, canRecruit, unitStats, newArmy, supplyLimit, fortLevel } from './military.js';
import { aiMerchants } from './economy.js';
import { techCost, devCost, forceLimit, regimentsOf, upkeep, startColony, coloniesActive, colonistsOf, BUILDINGS, buildingCost, canBuild, advisorPrice, startBuilding } from './economy.js';
import { personalityOf, expectedSides } from './alliances.js';
import { casusBelli, declareWar, hasTruce, warScore, buildDemand, acceptsPeace, makePeace, makeAlliance, breakAlliance, aiAcceptsAlliance } from './diplomacy.js';
import { missionTargets, missionTagTargets } from './missions.js';
import { aiStatecraft, mercCost } from './statecraft.js';
import { hreForbidsWar, shogunForbidsWar } from './realms.js';
import { aiNavy } from './navy.js';

const COL_PREF = {
  POR: ['west_africa_coast', 'guinea_coast', 'cape', 'brazil_coast', 'swahili_coast', 'goa', 'malacca'],
  CAS: ['caribbean', 'mexico', 'yucatan', 'la_plata', 'peru'], ENG: ['chesapeake', 'new_england', 'caribbean', 'hudson'],
  FRA: ['quebec', 'louisiana', 'caribbean'], NED: ['caribbean', 'cape', 'java'], MOS: ['west_siberia', 'east_siberia'],
};

export function aiNationMonth(S, n) {
  if (n.tag === S.player || !n.alive) return;
  economy(S, n);
  if (n.dev >= 80 || S.date.m % 3 === 0) aiStatecraft(S, n);
  aiNavy(S, n);
  if (S.date.m === 2 && n.dev > 40) aiMerchants(S, n);
  military(S, n);
  if (S.rng() < 0.15) diplomacy(S, n);
  colonize(S, n);
  peace(S, n);
  war(S, n);
}

function economy(S, n) {
  // advisors: spend up to ~20% of income (more if rich)
  n.adv = n.adv || { adm: 0, dip: 0, mil: 0 };
  // advisor types: what fits the realm's situation
  n.advType = { adm: (n.inflation || 0) > 5 ? 'master_of_mint' : (n.overext || 0) > 50 ? 'theologian' : n.prestige < 0 ? 'philosopher' : 'treasurer',
    dip: (n.income?.trade || 0) > (n.income?.tax || 0) ? 'trader' : n.subjects?.length || Object.values(S.nations).some(m => m.subjectOf === n.tag) ? 'statesman' : 'diplomat',
    mil: S.date.y > 1560 ? 'commandant' : atWar(S, n.tag) ? 'army_reformer' : 'recruitmaster' };
  const gross = n.income?.gross || 0, rich = n.treasury > gross * 24;
  for (const c of ['adm', 'mil', 'dip']) {
    const total = () => ['adm', 'dip', 'mil'].reduce((s, k) => s + advisorPrice(S, n.adv[k]), 0);
    if ((n.income?.net ?? 0) < -1 && n.adv[c] > 0) n.adv[c]--;
    else if (n.adv[c] < 3) { n.adv[c]++; if (total() > gross * (rich ? 0.45 : 0.2)) n.adv[c]--; }
  }
  // tech
  const order = atWar(S, n.tag) ? ['mil', 'adm', 'dip'] : ['adm', 'mil', 'dip'];
  for (const c of order) { const cost = techCost(S, n, c); if (n.pts[c] >= cost && n.tech[c] < 32) { n.pts[c] -= cost; n.tech[c]++; } }
  if (n.stab < 1 && n.pts.adm >= 150) { n.pts.adm -= Math.round((100 + 20 * Math.max(0, n.stab)) * (1 + mod(n, 'stabCost'))); n.stab++; }
  for (const c of ['adm', 'dip', 'mil']) if (n.pts[c] >= 990) {
    let best = null, bc = 1e9; for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; if (p.colony || p.ctrl !== n.tag) continue; if (devOf(p) >= (n.gov === 'tribal' ? 6 : 10 + n.tech.adm)) continue; const cost = devCost(p, n) - (p.coast ? 5 : 0); if (cost < bc) { bc = cost; best = p; } }
    if (best && n.pts[c] >= devCost(best, n) && devCost(best, n) <= 160) { n.pts[c] -= devCost(best, n); best.d[{ adm: 0, dip: 1, mil: 2 }[c]]++; }
  }
  // loans
  if (n.loans.length && n.treasury > n.loans[0].amt + 50) { n.treasury -= n.loans[0].amt; n.loans.shift(); }
  // build
  const monthly = n.income?.net || 0;
  for (let k = 0; k < (n.treasury > 600 ? 3 : 1); k++) if (n.treasury > CONFIG.economy.buildingCost + 60 && monthly > 0.5) {
    let best = null, bv = 0;
    for (const id of provsOf(S, n.tag)) {
      const p = S.provinces[id]; if (p.colony || p.ctrl !== n.tag) continue;
      const opts = [['temple', p.d[0]], ['workshop', p.d[1] * 0.8], ['marketplace', devOf(p) * 0.3], ['barracks', p.d[2] * 0.6], ['cathedral', p.d[0] * 0.5], ['manufactory', p.d[1] * 0.45], ['trade_depot', devOf(p) * 0.15], ['training_fields', p.d[2] * 0.3]];
      for (const [b, v] of opts) if (canBuild(n, p, b) && n.treasury > buildingCost(b, n) + 60 && v > bv) { bv = v; best = [p, b]; }
    }
    if (best && bv >= 2.5) startBuilding(S, n, best[0], best[1]);
  }
}

function military(S, n) {
  const fl = forceLimit(S, n), r = regimentsOf(S, n.tag), have = r.inf + r.cav + r.art;
  const fighting = atWar(S, n.tag);
  const rich = n.treasury > (n.income?.gross || 0) * 24;
  const want = Math.round(fl * (fighting || rich ? 1.0 : 0.75));
  const budget = (n.income?.gross || 0) * (fighting || rich ? 1.0 : 0.55);
  if (!fighting && (n.loans.length >= 3 || (n.income?.net ?? 0) < -0.5) && have > 2) { // broke: disband the weakest regiment
    const a = Object.values(S.armies).find(x => x.owner === n.tag && !x.battle); if (a) { a.regs.pop(); if (!a.regs.length) delete S.armies[a.id]; } return;
  }
  if (fighting && n.manpower < n.maxManpower * 0.15 && have < want && n.treasury > mercCost(n, 4) * 2) {
    const loc = n.capital; if (S.provinces[loc].ctrl === n.tag) { const c = Math.min(6, want - have); n.treasury -= mercCost(n, c); const reg = Array.from({ length: c }, (_, i) => ({ type: i % 4 === 3 ? 'cav' : 'inf', str: 1000, morale: 3, merc: true })); const ex = Object.values(S.armies).find(x => x.owner === n.tag && x.loc === loc && !x.battle); if (ex) ex.regs.push(...reg); else newArmy(S, n.tag, loc, reg); S._agg = null; return; }
  }
  if (have >= want || upkeep(S, n) > budget || n.manpower < Math.max(2000, n.maxManpower * (fighting ? 0.15 : 0.45))) return;
  const g = n.techGroup, cavShare = g === 'nomadic' ? 0.5 : ['north_american', 'mesoamerican', 'andean'].includes(g) ? 0 : 0.18;
  const artShare = canRecruit(n, 'art') ? Math.min(0.25, (n.tech.mil - 6) * 0.02) : 0;
  const total = have + 1;
  const type = r.art < total * artShare ? 'art' : r.cav < total * cavShare ? 'cav' : 'inf';
  // recruit near the action: capital unless occupied
  let loc = n.capital; if (S.provinces[loc].ctrl !== n.tag) loc = provsOf(S, n.tag).find(id => S.provinces[id].ctrl === n.tag && !S.provinces[id].colony);
  if (loc) recruit(S, n, loc, type, Math.min(3, want - have));
}

// realms that historically rarely fought each other after 1444 (Castile and Portugal kept the peace, Treaty of Windsor…)
const HIST_FRIENDS = { 'CAS|POR': 0.12, 'POR|CAS': 0.12, 'ENG|POR': 0.3, 'POR|ENG': 0.3, 'ARA|CAS': 0.4, 'CAS|ARA': 0.4 };
function targetsOf(S, n) { // nations owning land we have missions/momentum/claims on (cached ~a month)
  S._tgt ||= new Map(); const c = S._tgt.get(n.tag); if (c && S.day - c.day < 30) return c.t;
  const t = new Set(); S._tgt.set(n.tag, { day: S.day, t }); const areas = new Set([...missionTargets(S, n).keys(), ...Object.keys(n.ai.momentum || {})]);
  for (const a of areas) for (const id of S.areas[a] || []) { const o = S.provinces[id].own; if (o && o !== n.tag) t.add(o); }
  for (const tag of missionTagTargets(S, n).keys()) t.add(tag);
  for (const x of [...t]) if (hreForbidsWar(S, n.tag, x) || shogunForbidsWar(S, n.tag, x)) t.delete(x);
  return t;
}
function diplomacy(S, n) {
  const prey = targetsOf(S, n);
  for (const a of n.allies.slice()) if (n.rivals.includes(a) || opinion(S, n.tag, a) < -50 || prey.has(a)) breakAlliance(S, n.tag, a);
  if (n.subjectOf || n.allies.length >= CONFIG.diplomacy.maxAllies) return;
  // look for an ally against our biggest threat
  const threats = [...neighbours(S, n.tag)].filter(t => S.nations[t].score > n.score * 1.3 || n.rivals.includes(t));
  if (!threats.length && S.rng() < 0.75) return; // content realms rarely go shopping for allies
  const cands = alive(S).filter(m => m.tag !== n.tag && !m.subjectOf && !n.allies.includes(m.tag) && !n.rivals.includes(m.tag) && !threats.includes(m.tag) && !prey.has(m.tag) && !targetsOf(S, m).has(n.tag) && distTags(S, n.tag, m.tag) < 1600 && m.tag !== S.player);
  cands.sort((a, b) => (threats.some(t => b.rivals.includes(t)) ? 1 : 0) - (threats.some(t => a.rivals.includes(t)) ? 1 : 0) || b.score - a.score);
  for (const c of cands.slice(0, 4)) if (aiAcceptsAlliance(S, n.tag, c.tag) && aiAcceptsAlliance(S, c.tag, n.tag)) { makeAlliance(S, n.tag, c.tag); break; }
}

function colonize(S, n) {
  const slots = colonistsOf(S, n) - coloniesActive(S, n.tag);
  if (slots <= 0 || n.treasury < 30) return;
  const own = provsOf(S, n.tag).map(id => S.provinces[id]);
  const coastal = own.filter(p => p.coast);
  const range = 2500 + 250 * n.tech.dip + mod(n, 'colonialRange') * 500;
  const prefs = COL_PREF[n.tag] || ['caribbean', 'chesapeake', 'brazil_coast'];
  const pref = new Set(prefs.flatMap(a => S.areas[a] || []));
  const overland = n.tag === 'MOS';
  let best = null, bv = -1;
  for (const p of S.provinces) {
    if (!isLand(p) || p.own) continue;
    const [lon, lat] = p.ll;
    if (lon < -30 && S.date.y < 1492) continue;
    if (((lon > 20 && lat < -5) || lon > 45) && S.date.y < 1498 && n.techGroup === 'western') continue;
    const adj = p.adj.some(j => S.provinces[j]?.own === n.tag);
    if (overland ? !adj : !(p.coast || adj)) continue;
    let d = 1e9; for (const q of (overland ? own : coastal)) { const x = km(q.ll, p.ll); if (x < d) d = x; if (d < 300) break; }
    if (d > range) continue;
    const v = (pref.has(p.id) ? 5 : 1) + (adj ? 3 : 0) - (p.nat || 0) / 2000 - d / 3000;
    if (v > bv) { bv = v; best = p; }
  }
  if (best) startColony(S, n, best.id);
}

// ---------- war ----------
function sideStrength(S, tag, vs, defensive) {
  const n = S.nations[tag]; let s = potentialStrength(S, tag);
  for (const t of subjectsOf(S, tag)) s += potentialStrength(S, t);
  if (n.subjectOf) s += potentialStrength(S, n.subjectOf) * 0.8;
  for (const a of n.allies) if (a !== vs && !atWar(S, a)) s += potentialStrength(S, a) * (defensive ? 0.65 : 0.35) * Math.max(0.2, 1 - distTags(S, a, vs || tag) / 2500);
  if (defensive) {
    if ((S.coalitions[vs] || []).includes(tag)) for (const c of S.coalitions[vs]) if (c !== tag) s += potentialStrength(S, c) * 0.7;
    const emp = alive(S).find(m => m.emperor);
    if (emp && n.hre && !S.nations[vs].hre && emp.tag !== vs) s += potentialStrength(S, emp.tag) * 0.6;
  }
  return s;
}

function war(S, n) {
  if (n.subjectOf || atWar(S, n.tag)) return;
  // realms recover between wars: stability, low war exhaustion, manpower, no debt spiral, and a few years of peace
  if (n.stab < 0 || n.warExhaustion > 3 || n.manpower < n.maxManpower * 0.5 || n.treasury < 0 || n.loans.length > 2) return;
  // a conservative AI: six years of peace after a war, rarely a new war within eight years of the last
  if (S.day - (n.ai.lastPeace || -9999) < 365 * 6) return;
  // EU4's AI stops expanding while it digests: no new war above 25% overextension, and only for a rival above 10%
  if ((n.overextension || 0) > 25) return;
  const digesting = (n.overextension || 0) > 10;
  if (S.day - (n.ai.lastWar || -9999) < 365 * 8 && S.rng() < 0.9) return;
  const mt = missionTargets(S, n), mom = n.ai.momentum || {};
  const areaW = new Map(mt); for (const [a, w] of Object.entries(mom)) areaW.set(a, (areaW.get(a) || 0) + w * CONFIG.ai.historicalWeight);
  const wantProv = new Map();
  for (const [a, w] of areaW) for (const id of S.areas[a] || []) wantProv.set(id, Math.max(wantProv.get(id) || 0, w));
  for (const [tag, w] of missionTagTargets(S, n)) for (const id of provsOf(S, tag)) wantProv.set(id, Math.max(wantProv.get(id) || 0, w));
  const cands = new Set(neighbours(S, n.tag));
  for (const id of wantProv.keys()) { const o = S.provinces[id].own; if (o) cands.add(o); }
  let best = null, bv = 0;
  const pers = personalityOf(n);
  for (const t of cands) {
    const T = S.nations[t]; if (!T?.alive || t === n.tag) continue;
    if (n.allies.includes(t) || T.subjectOf === n.tag || n.subjectOf === t || hasTruce(S, n.tag, t)) continue;
    if (n.subjectOf && !['tributary', 'union'].includes(n.subjectType) && !(n.subjectType === 'appanage' && T.subjectOf === n.subjectOf && T.subjectType === 'appanage')) continue; // subjects only fight their own wars if tributaries, or appanages among themselves
    const target = T.subjectOf ? T.subjectOf : t; // attacking a subject means fighting its overlord
    if (target !== t && (n.allies.includes(target) || hasTruce(S, n.tag, target))) continue;
    const cb = casusBelli(S, n.tag, t);
    if (!cb) continue;
    if (digesting && !n.rivals.includes(t)) continue;
    let value = 0;
    for (const id of provsOf(S, t)) {
      const p = S.provinces[id]; const d = devOf(p);
      if (wantProv.has(id)) value += d * wantProv.get(id) * CONFIG.ai.missionWeight;
      else if (p.claims.includes(n.tag) || p.cores.includes(n.tag)) value += d * 1.5;
      else if (p.adj.some(j => S.provinces[j].own === n.tag)) value += d * 0.25;
    }
    if (value <= 0) continue;
    // the AI counts everyone likely to come in on each side (allies weighing their call, guarantors, the Emperor,
    // coalitions, great powers, subjects and overlords) before it declares, and plays it safe
    const ex = expectedSides(S, n.tag, target), ratio = ex.att / Math.max(0.5, ex.def);
    const sengoku = cb === 'sengoku';
    const need = CONFIG.ai.warRatio * pers.war * (sengoku ? 0.6 : 1) * (mod(n, 'siege') > 0 ? 0.85 : 1) * (t === S.player ? 1.15 : 1) * ((n.ae && Object.values(S.nations).some(x => x.alive && (x.ae?.[n.tag] || 0) > 35)) ? 1.3 : 1);
    if (ratio < need) continue;
    if ([...ex.defenders.keys()].some(d => S.nations[d]?.rank && S.nations[d].rank <= 3 && ex.defenders.get(d) > 0.5) && ratio < need * 1.5) continue;   // a great power likely to defend: only with a clear edge
    const v = value * (sengoku ? 4 : 1) * Math.min(3, ratio) / (1 + distTags(S, n.tag, t) / 1500) * (HIST_FRIENDS[n.tag + '|' + t] ?? 1) * (S.histFriends?.[n.tag + '|' + t] ? 0.2 : 1) * (S.histRivals?.[n.tag + '|' + t] ? 1.5 : 1) * (n.rivals.includes(t) || n.rivals.includes(target) ? 1.6 : 1) * (T.allies.some(a => n.rivals.includes(a)) ? 1.2 : 1);
    if (v > bv) { bv = v; best = { t, cb }; }
  }
  if (best && bv > 18 && !hreForbidsWar(S, n.tag, best.t) && !shogunForbidsWar(S, n.tag, best.t)) declareWar(S, n.tag, best.t, best.cb);
}

function peace(S, n) {
  for (const w of warsOf(S, n.tag)) {
    const side = w.att[0] === n.tag ? 'att' : w.def[0] === n.tag ? 'def' : null; if (!side) continue;
    const ws = warScore(S, w) * (side === 'att' ? 1 : -1);
    const enemyLeader = side === 'att' ? w.def[0] : w.att[0];
    const years = (S.day - w.start) / 365;
    // wars run until one side is clearly beaten: no quick deals in the first year unless crushing
    // big realms fight longer wars: no land deal in the first two years unless crushing
    const big = (S.nations[w.att[0]]?.dev || 0) > 150 && (S.nations[w.def[0]]?.dev || 0) > 150;
    if ((ws >= 25 && years >= (big ? 2 : 1)) || ws >= 60 || (ws >= 15 && years > (big ? 5 : 4))) {
      let demand = buildDemand(S, w, side, Math.min(100, ws));
      // a war for a throne ends in a personal union when it goes well
      if (w.cb === 'union_claim' && ws >= 60) { const T = S.nations[enemyLeader]; if (T?.gov === 'monarchy' && !T.subjectOf) demand = { provinces: [], items: [{ type: 'union', tag: enemyLeader, cost: 60 }], cost: 60 }; }
      if (!demand.provinces.length && ws < 50) continue;
      if (enemyLeader === S.player) { if ((w.lastOffer || 0) + 180 < S.day) { w.lastOffer = S.day; S.popups.push({ type: 'peace', war: w.id, side, demand, title: 'Peace Offer', text: `${n.name} demands peace: ${demand.provinces.length ? demand.provinces.map(d => S.provinces[d.id].name).join(', ') : 'nothing but a white peace'} (cost ${demand.cost}% warscore).` }); } continue; }
      if (acceptsPeace(S, w, side === 'att' ? 'def' : 'att', demand.cost) || ws >= 95) makePeace(S, w, side, demand);
    } else if (years > 7 && Math.abs(ws) < 10 && enemyLeader !== S.player && S.rng() < 0.08) {
      makePeace(S, w, side, null);
    } else if (ws <= -40 && enemyLeader === S.player && (w.lastOffer || 0) + 180 < S.day) {
      w.lastOffer = S.day; const winSide = side === 'att' ? 'def' : 'att';
      const demand = buildDemand(S, w, winSide, Math.abs(ws));
      if (demand.provinces.length) S.popups.push({ type: 'peace', war: w.id, side: winSide, demand, offer: true, title: 'Peace Offer', text: `${n.name} offers to surrender ${demand.provinces.map(d => S.provinces[d.id].name).join(', ')} for peace.` });
    }
  }
}

// ---------- armies ----------
export function aiArmies(S) {
  S._rebelOwners = new Set(Object.values(S.armies).filter(b => b.owner.startsWith('REB')).map(b => b.owner.slice(4)));
  const byLoc = new Map(); for (const b of Object.values(S.armies)) { if (!byLoc.has(b.loc)) byLoc.set(b.loc, []); byLoc.get(b.loc).push(b); }
  S._byLoc = byLoc; S._claims = new Map();
  for (const a of Object.values(S.armies)) {
    if (a.owner === S.player || a.battle || S.day < a.next) continue;
    a.next = S.day + 5 + (a.id % 5);
    if (a.retreat && a.path.length) continue;
    if (a.owner.startsWith('REB')) { rebelArmy(S, a); continue; }
    if (a.noPath && a.noPath > S.day) continue;
    commandArmy(S, a);
  }
}

function rebelArmy(S, a) {
  const owner = a.owner.slice(4); if (!S.nations[owner]?.alive) { delete S.armies[a.id]; return; }
  const p = S.provinces[a.loc];
  if (p.own === owner && p.ctrl === owner) return; // sieging
  const target = p.adj.find(j => S.provinces[j]?.own === owner && S.provinces[j].ctrl === owner);
  if (target) moveArmy(S, a, target);
}

const claim = (S, a, c) => { S._claims ||= new Map(); const k = a.owner + ':' + c; S._claims.set(k, (S._claims.get(k) || 0) + a.regs.length); };
// strength of our other armies in or next to province c (they join a battle there)
function support(S, a, c, st, n) { let s = 0; const near = [c, ...S.provinces[c].adj];
  for (const j of near) for (const b of S._byLoc.get(j) || []) if (b !== a && b.owner === a.owner && !b.battle) s += menOf(b) * (1 + 0.06 * n.tech.mil) * st.morale * (j === c ? 1 : 0.8); return s; }
// peacetime: the capital if it has room in its supply limit, else the nearest own province (forts preferred) with room
function homeSpot(S, a, n) { const P = S.provinces, used = id => (S._claims?.get(a.owner + ':' + id) || 0);
  const fits = id => used(id) + a.regs.length <= supplyLimit(S, P[id], a.owner);
  if (fits(n.capital) || a.loc === n.capital && used(a.loc) === 0) return n.capital;
  const dist = new Map([[n.capital, 0]]), q = [n.capital]; let best = null, bv = -1;
  while (q.length) { const c = q.shift(), d = dist.get(c); if (d > 6) break;
    if (P[c].own === a.owner && fits(c)) { const v = (fortLevel(S, P[c]) + 1) * supplyLimit(S, P[c], a.owner) / (d + 1); if (v > bv) { bv = v; best = c; } }
    for (const j of P[c].adj) if (!dist.has(j) && P[j]?.k === 'l' && P[j].own === a.owner) { dist.set(j, d + 1); q.push(j); } }
  return best ?? a.loc; }
function commandArmy(S, a) {
  const n = S.nations[a.owner]; if (!n) return;
  // keep stacks within supply: split anything well over this province's limit
  if (!a.battle && !a.owner.startsWith('REB') && S.provinces[a.loc]?.k === 'l' && !a.path.length) { const cap = Math.max(8, supplyLimit(S, S.provinces[a.loc], a.owner));
    if (a.regs.length > cap * 1.25) { const extra = a.regs.splice(cap); const b = newArmy(S, a.owner, a.loc, extra); b.next = S.day; b.general = null;
      const spread = S.provinces[a.loc].adj.find(j => S.provinces[j]?.own === a.owner && !(S._byLoc.get(j) || []).some(x => x.owner === a.owner)); if (spread != null && !enemiesOf(S, a.owner).size) moveArmy(S, b, spread); } }
  const foes = enemiesOf(S, a.owner);
  const rebels = S._rebelOwners?.has(a.owner);
  if (!foes.size && !rebels) { if (!a.path.length) { const h = homeSpot(S, a, n); if (h !== a.loc) moveArmy(S, a, h); else claim(S, a, h); } return; }
  const st = unitStats(n), my = menOf(a) * (1 + 0.06 * n.tech.mil) * st.morale;
  // wars we lead (or are the main target of) matter most; allies' wars only near home
  const main = new Set(), mainTargets = new Set();
  for (const w of S.wars) { if (w.att[0] === a.owner) { w.def.forEach(t => main.add(t)); mainTargets.add(w.def[0]); } else if (w.def[0] === a.owner) w.att.forEach(t => main.add(t)); else if (w.def.includes(a.owner) && w.def[0] !== a.owner) {} }
  const capLL = S.provinces[n.capital].ll;
  const relevant = (tag, p) => main.has(tag) || km(capLL, p.ll) < 700;
  // BFS
  const dist = new Map([[a.loc, 0]]), q = [a.loc], found = [];
  const hostile = b => (b.owner.startsWith('REB') ? b.owner === 'REB:' + a.owner : foes.has(b.owner));
  while (q.length) {
    const c = q.shift(), d = dist.get(c); if (d > 14) break;
    found.push(c);
    for (const j of S.provinces[c].adj) if (!dist.has(j) && isLand(S.provinces[j]) && canEnter(S, a.owner, j)) { dist.set(j, d + 1); q.push(j); }
  }
  let best = null, bv = 0, danger = false;
  for (const c of found) {
    const d = dist.get(c), p = S.provinces[c];
    const ea = S._byLoc.get(c)?.filter(hostile);
    if (ea && ea.length && ea.some(b => relevant(b.owner.startsWith('REB') ? a.owner : b.owner, p))) {
      const theirs = ea.reduce((s, b) => { const o = S.nations[b.owner]; return s + menOf(b) * (1 + 0.06 * (o?.tech.mil ?? 3)) * (o ? unitStats(o).morale : 2.5); }, 0);
      // count our own stacks already there or next door: they will join the battle
      const help = support(S, a, c, st, n);
      if (theirs > (my + help) * 1.3 && d <= 2) danger = true;
      if (my + help > theirs * 1.15) { const v = (theirs / 1000 + 5) / (d + 1) * 2 * (help ? 1.3 : 1); if (v > bv) { bv = v; best = c; } }
      continue;
    }
    const hostileCtrl = p.ctrl && (foes.has(p.ctrl) || p.ctrl === 'REB:' + a.owner);
    if (p.own && foes.has(p.own) && hostileCtrl && relevant(p.own, p)) {
      const fort = fortLevel(S, p);
      if (menOf(a) < 1000 * (fort + 1)) continue;
      // spread sieges: skip a province other stacks of ours already fill to its supply limit
      const claimed = (S._claims?.get(a.owner + ':' + c) || 0); if (claimed && claimed + a.regs.length > supplyLimit(S, p, a.owner)) continue;
      const capital = S.nations[p.own]?.capital === c;
      const v = (mainTargets.has(p.own) ? 4 : 1) * (devOf(p) + (capital ? 40 : 0) + (p.claims.includes(a.owner) ? 10 : 0) + (n.ai.momentum && Object.keys(n.ai.momentum).some(ar => (S.areas[ar] || []).includes(c)) ? 15 : 0)) / (d + 1) / (1 + fort * 0.5);
      if (v > bv) { bv = v; best = c; }
    } else if (p.own === a.owner && p.ctrl !== a.owner) {
      const v = (devOf(p) + 8) / (d + 1); if (v > bv) { bv = v; best = c; }
    }
  }
  if (danger) { // fall back on the nearest friendly stack to combine; failing that, the capital
    let join = null, jd = 99; for (const c of found) { const d = dist.get(c); if (d > 6 || d >= jd || c === a.loc) continue; if ((S._byLoc.get(c) || []).some(b => b !== a && b.owner === a.owner && !b.battle)) { join = c; jd = d; } }
    const to = join ?? n.capital; if (a.loc !== to) moveArmy(S, a, to); return; }
  if (best == null && !a.path.length) { // nothing reachable by land: ship out to the nearest enemy province
    let far = null, fd = 1e9; const here = S.provinces[a.loc].ll;
    for (const t of (main.size ? main : foes)) for (const id of provsOf(S, t)) { const p = S.provinces[id]; if (!foes.has(p.ctrl)) continue; const d = Math.hypot(p.ll[0] - here[0], p.ll[1] - here[1]) / (1 + devOf(p) / 30); if (d < fd) { fd = d; far = id; } }
    if (far != null && !moveArmy(S, a, far)) a.noPath = S.day + 90;
    return;
  }
  if (best != null) { S._claims ||= new Map(); const k = a.owner + ':' + best; S._claims.set(k, (S._claims.get(k) || 0) + a.regs.length); }
  if (best != null && best !== a.loc && a.path[a.path.length - 1] !== best) moveArmy(S, a, best);
}
