import { ADVISOR_TYPES, advisorType } from '../data/advisors.js';
// Monthly economy: tax, production, trade nodes, upkeep, loans, manpower,
// monarch points, tech, institutions, coring, colonies, unrest.
import { CONFIG } from '../data/config.js';
import { TECH_GROUPS } from './state.js';
import { devOf, isLand, provsOf, mod, addMod, log, setOwner, alive, atWar, armyAgg, neighbours } from './core.js';
import { navalUpkeep } from './navy.js';
import { fortLevel } from './military.js';

import { BUILDING_TECH, techYear } from '../data/technology.js';
const E = CONFIG.economy;
export const BUILDINGS = {
  temple: { name: 'Temple', fx: 'tax +40%' }, workshop: { name: 'Workshop', fx: 'production +50%' },
  marketplace: { name: 'Marketplace', fx: 'trade power +50%' }, barracks: { name: 'Barracks', fx: 'manpower +50%' },
  fort: { name: 'Fortress', fx: 'Castle (level 2) → Bastion 4 at mil tech 14 → Star Fort 6 at 19 → Fortress 8 at 24; projects zone of control' },
  // tier 2 (adm tech 10+): cost 300
  cathedral: { name: 'Cathedral', fx: 'tax +40%', req: 'temple', tech: 10 }, manufactory: { name: 'Manufactory', fx: '+1 goods produced (about +5 production development), more trade value', req: 'workshop', tech: 10 },
  courthouse: { name: 'Courthouse', fx: 'governing capacity used here −25%', tech: 6 }, town_hall: { name: 'Town Hall', fx: 'governing capacity used here −50%', req: 'courthouse', tech: 15 },
  university: { name: 'University', fx: 'can spawn the Enlightenment; tech cost −1%', req: 'temple', tech: 18 },
  furnace: { name: 'Furnace', fx: '+5% goods produced nationwide (needs coal and Industrialization)', coal: true, tech: 20 },
  trade_depot: { name: 'Trade Depot', fx: 'trade power +50%', req: 'marketplace', tech: 10 }, training_fields: { name: 'Training Fields', fx: 'manpower +50%', req: 'barracks', tech: 10 },
};
export const buildingCost = (b, n) => Math.round((BUILDINGS[b]?.req ? 300 : CONFIG.economy.buildingCost) * (1 + (n ? mod(n, 'buildCost') : 0)));
// each building needs the technology that unlocks it (data/technology.js)
export const buildingTech = b => BUILDING_TECH[b] || ['adm', BUILDINGS[b]?.tech || 0];
export const canBuild = (n, p, b) => { const [c, lv] = buildingTech(b); return !p.bld[b] && !p.building && (!BUILDINGS[b].coal || (p.coal && n.inst.includes('industrialization'))) && n.tech[c] >= lv && (!BUILDINGS[b].req || p.bld[BUILDINGS[b].req]); };
// construction takes time: 12 months for most buildings, 60 for manufactories and furnaces (EU4 timings),
// scaled by the buildTime modifier. One building at a time per province; it is lost if the province changes hands.
export const buildMonths = (b, n) => Math.max(1, Math.round((['manufactory', 'furnace'].includes(b) ? 60 : 12) * Math.max(0.25, 1 + (n ? mod(n, 'buildTime') : 0))));
export function startBuilding(S, n, p, b) { const c = buildingCost(b, n); n.treasury -= c; p.building = { b, owner: n.tag, start: S.day, until: S.day + Math.round(buildMonths(b, n) * 30.4), cost: c }; }
export function buildingsMonth(S) {
  for (const p of S.provinces) { const B = p?.building; if (!B) continue;
    if (p.own !== B.owner) { p.building = null; continue; }
    if (S.day >= B.until) { p.bld[B.b] = true; (p.bldDay ||= {})[B.b] = S.day; p.building = null; if (B.owner === S.player) log(S, `${BUILDINGS[B.b].name} completed in ${p.name}.`, B.owner); S.dirty?.add?.(p.id); } }
}
export const INSTITUTIONS = [
  { id: 'feudalism', name: 'Feudalism', year: 1444, origin: [2.35, 48.85] },
  { id: 'renaissance', name: 'Renaissance', year: 1450, origin: [11.25, 43.77], where: p => p.ll[0] > 7 && p.ll[0] < 18.5 && p.ll[1] > 37.5 && p.ll[1] < 46.5 },
  { id: 'colonialism', name: 'Colonialism', year: 1500, origin: [-9.14, 38.72], where: (p, S) => p.coast && p.ll[0] > -10 && p.ll[0] < 7 && p.ll[1] > 36 && p.ll[1] < 56 },
  { id: 'printing_press', name: 'Printing Press', year: 1550, origin: [8.27, 50.0], where: (p, S) => p.r === 'protestant' || p.r === 'reformed' || (p.ll[0] > 6 && p.ll[0] < 15 && p.ll[1] > 47 && p.ll[1] < 54.5) },
  { id: 'global_trade', name: 'Global Trade', year: 1600, origin: [4.9, 52.3], topNode: true },
  { id: 'manufactories', name: 'Manufactories', year: 1650, origin: [-0.1, 51.5], where: p => p.bld.manufactory && devOf(p) >= 20 },
  { id: 'enlightenment', name: 'Enlightenment', year: 1700, origin: [2.35, 48.85], where: p => p.bld.university || devOf(p) >= 30 },
  { id: 'industrialization', name: 'Industrialization', year: 1750, origin: [-2.24, 53.48], where: p => p.coal && (p.bld.furnace || devOf(p) >= 15) },
];
// where an institution appears: the most developed province that meets its rule (nearest the historical origin as a fallback)
function institutionOrigin(S, inst) {
  let best = null, bv = -1;
  if (inst.topNode) { let ni = -1, nv = -1; S.nodes.forEach((nd, i) => { if ((nd.value || 0) > nv) { nv = nd.value || 0; ni = i; } }); for (const p of S.provinces) if (isLand(p) && p.own && p.node === ni && devOf(p) > bv) { bv = devOf(p); best = p; } }
  else if (inst.where) for (const p of S.provinces) if (isLand(p) && p.own && inst.where(p, S) && devOf(p) > bv) { bv = devOf(p); best = p; }
  if (best) return best;
  let bd = 1e9; for (const p of S.provinces) if (isLand(p) && p.own) { const d = Math.hypot(p.ll[0] - inst.origin[0], p.ll[1] - inst.origin[1]); if (d < bd) { bd = d; best = p; } }
  return best;
}

const FEUDAL_TECH = new Set(['western', 'eastern', 'ottoman', 'muslim', 'indian', 'chinese', 'anatolian']);
export const autonomy = (p, tag) => (p.cores.includes(tag) ? 0 : E.nonCoreAutonomy);
export const occupied = p => p.ctrl !== p.own;

export function provinceTax(S, p, n) { return p.d[0] * E.taxPerDev * (1 + (p.bld.temple ? 0.4 : 0) + (p.bld.cathedral ? 0.4 : 0) + (p.seat ? 0.1 : 0) + mod(n, 'tax')) * (1 - autonomy(p, n.tag)) / 12; }
export function provinceGoods(p) { return (p.d[1] * E.goodsPerProdDev + (p.bld.manufactory ? 1 : 0) + (p.bld.furnace ? 0.5 : 0)) * (1 + (p.bld.workshop ? 0.5 : 0)); }
export function provinceProd(S, p, n) {
  if (p.g === 'gold') return p.d[1] * 0.6 * (1 - autonomy(p, n.tag)) / 12;
  return provinceGoods(p) * (S.prices[p.g] || 2.5) * (1 + mod(n, 'production') + (p.seat ? 0.1 : 0)) * (1 - autonomy(p, n.tag)) / 12;
}
// EU4 centres of trade: level 1/2/3 give +5/+10/+25 provincial trade power (and level 2+ raise the goods produced there)
export const COT_POWER = [0, 5, 10, 25];
export function tradePower(S, p, n) { return (devOf(p) * 0.2 + (p.coast ? 1 : 0) + COT_POWER[p.cot || 0]) * (p.tc ? 2 : 1) * (1 + (p.bld.marketplace ? 0.5 : 0) + (p.bld.trade_depot ? 0.5 : 0)) * (1 + mod(n, 'trade')) * (occupied(p) ? 0.5 : 1); }

// EU4 land force limit: (6 + 0.1 per development + 0.5 per grain province, less autonomy) × modifiers; subjects −3;
// a vassal adds 1 + 10% of its own limit to its overlord's, a march 1 + 20% (cached monthly per nation)
function baseFL(S, n) {
  let f = n.subjectOf ? 3 : 6;
  for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; f += (devOf(p) * 0.1 + (p.g === 'grain' ? 0.5 : 0) + (p.bld.regiment_camp ? 1 : 0)) * (1 - autonomy(p, n.tag)); }
  return f * (1 + mod(n, 'forceLimitPct')) + mod(n, 'forceLimit');
}
export function forceLimit(S, n) {
  const k = S.day >> 5; S._flim ||= {}; const c = S._flim[n.tag]; if (c && c[0] === k) return c[1];
  let f = baseFL(S, n);
  for (const x of Object.values(S.nations)) if (x.alive && x.subjectOf === n.tag && ['vassal', 'march', 'appanage', 'client'].includes(x.subjectType)) f += 1 + baseFL(S, x) * (x.subjectType === 'march' ? 0.2 : 0.1);
  const v = Math.max(1, Math.round(f)); S._flim[n.tag] = [k, v]; return v;
}
export function regimentsOf(S, tag) { const e = armyAgg(S).get(tag); return e ? { inf: e.inf, cav: e.cav, art: e.art, merc: e.merc } : { inf: 0, cav: 0, art: 0, merc: 0 }; }
export function upkeep(S, n) { const c = regimentsOf(S, n.tag), u = CONFIG.military.upkeep, fl = forceLimit(S, n), regs = c.inf + c.cav + c.art; const over = regs > fl ? 1 + 3 * (regs - fl) / Math.max(fl, 1) : 1; return (c.inf * u.inf + c.cav * u.cav + c.art * u.art + c.merc * 0.25) * over * (1 + n.inflation) * (1 + mod(n, 'upkeep')); }

export function techCost(S, n, cat) {
  // reference/eu4_engine_internals_1444.Rmd: base 600; +10% per year ahead of time; −5% per level behind the most
  // advanced neighbour (max −75%); +1% per year since each unembraced institution appeared (max +50% each)
  const lvl = n.tech[cat] + 1, expectedYear = techYear(cat, lvl);
  const ahead = Math.max(0, expectedYear - S.date.y) * 0.1;
  let best = 0; for (const t of neighbours(S, n.tag)) { const x = S.nations[t]; if (x?.alive) best = Math.max(best, x.tech[cat]); }
  const behind = Math.min(0.75, Math.max(0, best - n.tech[cat]) * 0.05);
  const inst = S.institutions.filter(i => !n.inst.includes(i)).reduce((s, i) => s + Math.min(0.5, Math.max(0, S.date.y - (S.instYear?.[i] ?? INSTITUTIONS.find(x => x.id === i)?.year ?? S.date.y)) * 0.01), 0);
  return Math.round(600 * (TECH_GROUPS[n.techGroup] || 1) * (1 + inst) * (1 + ahead) * Math.max(0.25, 1 - behind + mod(n, 'techCost') + mod(n, cat + 'TechCost')));
}
// tolerance (EU4): heretics are faiths of the same group, heathens the rest; each point offsets half a point of religious unrest
const REL_GROUP = { catholic: 'christian', protestant: 'christian', reformed: 'christian', orthodox: 'christian', coptic: 'christian', sunni: 'muslim', shiite: 'muslim', ibadi: 'muslim' };
export const relTolerance = (n, r) => (REL_GROUP[r] && REL_GROUP[r] === REL_GROUP[n.rel] ? mod(n, 'toleranceHeretic') : mod(n, 'toleranceHeathen')) + mod(n, 'religiousUnity') * 2;
export const devCost = (p, n) => { const d = devOf(p), over = Math.max(0, d - 10); return Math.max(3, Math.round(E.devCost * (1 + 0.03 * over * (1 + Math.floor(over / 10) * 0.5)) * Math.max(0.1, 1 + (n ? mod(n, 'devCost') : 0)))); };

// ---------- trade ----------
function tradeMonth(S) {
  const N = S.nodes.length, local = new Float64Array(N), power = Array.from({ length: N }, () => new Map());
  for (const p of S.provinces) {
    if (!isLand(p) || p.node === undefined) continue;
    local[p.node] += p.g === 'gold' ? 0 : provinceGoods(p) * (1 + [0, 0, 0.1, 0.25][p.cot || 0]) * (S.prices[p.g] || 2.5) / 12;
    if (p.own) { const n = S.nations[p.own]; const t = tradePower(S, p, n) * (1 + (n.mercantilism ?? 10) * 0.005); power[p.node].set(p.own, (power[p.node].get(p.own) || 0) + t); }
  }
  for (const n of alive(S)) { const home = S.provinces[n.capital].node; power[home].set(n.tag, (power[home].get(n.tag) || 0) + 10 + n.tech.dip); n._trade = 0;
    // merchants: +2 power and +20% in their node
    for (const nd of Object.keys(n.merch || {})) { const i = +nd; if (power[i]) power[i].set(n.tag, ((power[i].get(n.tag) || 0) + 2) * 1.2); } }
  // provincial trade power reaches 20% into the nodes upstream
  if (!S._up) { S._up = Array.from({ length: N }, () => []); S.tradeOut.forEach((outs, u) => outs.forEach(o => S._up[o].push(u))); }
  for (let k = S.tradeOrder.length - 1; k >= 0; k--) { const i = S.tradeOrder[k]; for (const u of S._up[i]) for (const [tag, pw] of power[i]) if (pw > 0) power[u].set(tag, (power[u].get(tag) || 0) + pw * 0.2); }
  const incoming = new Float64Array(N);
  for (const i of S.tradeOrder) {
    const V = local[i] + incoming[i]; S.nodes[i].value = V; if (V <= 0) continue;
    let total = 0; for (const v of power[i].values()) total += v; if (total <= 0) { flowOut(S, i, V, null, incoming); continue; }
    const outs = S.tradeOut[i];
    let kept = 0; const steer = new Map();
    for (const [tag, pw] of power[i]) {
      const n = S.nations[tag]; const home = S.provinces[n.capital].node; const share = pw / total;
      if (home === i || !outs.length || n.merch?.[i] === 'collect') { const eff = home === i ? E.homeNodeBonus : 0.5; n._trade += V * share * eff; kept += share; (n._tradeBy ||= {})[i] = V * share * eff; }
      else { const hop = S.tradeNext[i][home] ?? outs[0]; steer.set(hop, (steer.get(hop) || 0) + share); }
    }
    let st = 0; for (const [tag, pw] of power[i]) st += (pw / total) * mod(S.nations[tag], 'steering');
    const pass = V * (1 - kept) * (1 + E.steerBonus + st);
    let steerTotal = 0; for (const v of steer.values()) steerTotal += v;
    if (steerTotal > 0) for (const [hop, s] of steer) incoming[hop] += pass * s / steerTotal;
    else flowOut(S, i, pass, null, incoming);
  }
}
function flowOut(S, i, V, _, incoming) { const outs = S.tradeOut[i]; if (!outs.length) return; for (const o of outs) incoming[o] += V / outs.length; }

// ---------- monthly ----------
export function economyMonth(S) {
  tradeMonth(S);
  // institutions appear and spread
  for (const inst of INSTITUTIONS) {
    if (S.date.y >= inst.year && !S.institutions.includes(inst.id)) {
      S.institutions.push(inst.id); (S.instYear ||= {})[inst.id] = S.date.y;
      const best = institutionOrigin(S, inst);
      if (inst.id === 'feudalism') { for (const p of S.provinces) if (isLand(p) && p.own && FEUDAL_TECH.has(S.nations[p.own]?.techGroup)) p.inst.push('feudalism'); continue; }
      if (best) best.inst.push(inst.id);
      log(S, `The ${inst.name} has appeared in ${best?.name}.`, null, true);
    }
  }
  if (S.institutions.length) {
    const spreads = [];
    for (const p of S.provinces) {
      if (!isLand(p) || !p.own) continue;
      for (const id of S.institutions) {
        if (p.inst.includes(id)) continue;
        let nb = 0; for (const j of p.adj) { const q = S.provinces[j]; if (isLand(q) && q.inst.includes(id)) nb++; }
        if (nb && S.rng() < 0.02 * nb * (1 + devOf(p) / 20)) spreads.push([p, id]);
      }
    }
    for (const [p, id] of spreads) p.inst.push(id);
  }
  for (const n of alive(S)) nationMonth(S, n);
}

function nationMonth(S, n) {
  const ids = provsOf(S, n.tag);
  let dev = 0, tax = 0, prod = 0, mp = E.baseManpower, gold = 0, forts = 0, instDev = {};
  for (const id of ids) {
    const p = S.provinces[id]; const d = devOf(p); dev += d;
    if (p.colony) continue;
    if (p.k !== 'l') continue;
    const terr = n.states && p.sa != null && p.sa >= 0 && !n.states.includes(p.sa) ? 0.5 : 1; // territories yield half
    if (!occupied(p)) { tax += provinceTax(S, p, n) * terr * (p.tc ? 0.1 : 1); prod += provinceProd(S, p, n) * (p.tc ? 1 : terr); } // trade companies: full goods, a tenth of the tax
    if (p.g === 'gold') gold++;
    mp += p.d[2] * E.manpowerPerDev * (1 + (p.cores.includes(n.tag) ? 0.75 : 0) + (p.bld.barracks ? 0.5 : 0) + (p.bld.training_fields ? 1 : 0) + (p.seat ? 0.1 : 0)) * (1 - autonomy(p, n.tag)) * terr;
    { const lv = fortLevel(S, p) - (p.fort || 0); if (lv > 0) forts += (lv / 2) * (p.mothball ? 0.5 : 1); }
    for (const i of p.inst) instDev[i] = (instDev[i] || 0) + d;
    // coring
    if (p.coreProgress && p.coreProgress.tag === n.tag && !occupied(p)) { if (++p.coreProgress.months >= Math.max(6, E.coreYears * 12 * (1 + mod(n, 'coreTime')))) { p.cores.push(n.tag); p.coreProgress = null; } }
    // unrest
    if (p.unrestBonus) p.unrestBonus = p.unrestBonus > 0.5 ? p.unrestBonus - 0.5 : 0; // event unrest (separatists) fades
    p.unrest = Math.max(0, (p.unrestBonus || 0) + (p.cores.includes(n.tag) ? 0 : 2) + (p.r !== n.rel ? Math.max(0, 2 - relTolerance(n, p.r) * 0.5) : 0) + n.warExhaustion * 0.5 - n.stab + mod(n, 'unrest') + (n.overextension || 0) * 0.05 - (terr < 1 ? 1 : 0) - ((p.suppressUntil || 0) > S.day ? 5 : 0) - ((p.recentUprising || 0) > S.day ? 100 : 0));
  }
  n.dev = dev; n.nprov = ids.length;
  n.overextension = Math.max(0, ids.filter(id => !S.provinces[id].cores.includes(n.tag)).reduce((a, id) => a + devOf(S.provinces[id]), 0) - 0) / Math.max(dev, 1) * 100;
  // institutions (EU4): can be embraced once present in 10% of our development, for ducats that shrink as it
  // spreads; at 100% presence it costs nothing and is taken up at once. The AI embraces when it can afford it.
  for (const i of S.institutions) { if (n.inst.includes(i)) continue; const pr = (instDev[i] || 0) / Math.max(1, dev);
    if (pr >= 0.999) { n.inst.push(i); if (n.tag === S.player) log(S, `The ${i.replace('_', ' ')} is everywhere in our lands: we have embraced it.`, n.tag); }
    else if (n.tag !== S.player && pr >= 0.1) { const c = embraceCost(S, n, i); if (n.treasury >= c * 1.1 + 20) { n.treasury -= c; n.inst.push(i); } } }
  // vassal tribute
  let tribute = 0;
  if (n.subjectOf && ['vassal', 'appanage', 'tributary', 'colony'].includes(n.subjectType)) { tribute = (n.subjectType === 'colony' ? tax + prod * 0.5 : tax) * (n.subjectType === 'tributary' ? 0.15 : n.subjectType === 'colony' ? 0.2 : 0.1); const o = S.nations[n.subjectOf]; if (o) o.treasury += tribute * (1 + mod(o, 'vassalIncome')); }
  const trade = (n._trade || 0) * Math.max(0.1, 1 + mod(n, 'tradeEfficiency'));
  const advisors = advisorCost(S, n), army = upkeep(S, n), navy = navalUpkeep(S, n), fortCost = forts * Math.max(0.2, 1 + mod(n, 'fortMaint')), interest = n.loans.reduce((a, l) => a + l.amt * l.rate / 12, 0);
  const court = 1 + n.tech.adm * 0.05; // crown estates & tolls: keeps one-province minors solvent
    // going over the force limit also strains the realm: manpower recovers slower and inflation creeps up
  const regsNow = regimentsOf(S, n.tag), overFrac = Math.max(0, (regsNow.inf + regsNow.cav + regsNow.art) / Math.max(1, forceLimit(S, n)) - 1);
  n.overLimit = overFrac;
  const inc = tax + prod + trade + court, exp = army + navy + fortCost + interest + tribute + advisors;
  n.income = { tax, prod, trade, court, advisors, army, navy, forts: fortCost, interest, tribute, net: inc - exp, gross: inc };
  n.startIncome ??= inc; // missions that ask for income growth measure from here
  n.treasury += inc - exp;
  // gold mines inflate in proportion to how much of the income they are (a mine-rich realm can reach a few % a year)
  let goldInc = 0; if (gold) for (const id of ids) { const p = S.provinces[id]; if (p.g === 'gold') goldInc += p.d[1] * 0.6 * (1 - autonomy(p, n.tag)) / 12; }
  n.inflation = Math.max(0, n.inflation + Math.min(0.004, goldInc / Math.max(1, inc) * 0.005) - 0.0005 + overFrac * 0.002 - mod(n, 'inflationReduction') / 1200);
  if (n.tag !== S.player && n.inflation > 0.05 && n.pts.adm >= 300) reduceInflation(S, n); // the AI spends spare power on it
  // loans & bankruptcy
  if (n.treasury < 0) {
    if (n.loans.length >= 10 || interest > n.income.gross) bankrupt(S, n);
    else { const amt = Math.max(50, Math.round(Math.abs(n.income.gross) * 12 * 0.4)); n.loans.push({ amt, rate: loanRate(n) }); n.treasury += amt; n.inflation += 0.001; }
  }
  // manpower
  n.maxManpower = (mp + mod(n, 'manpowerFlat')) * (1 + mod(n, 'manpower'));
  n.manpower = Math.min(n.maxManpower, n.manpower + n.maxManpower / E.manpowerRecoveryMonths * ((n.bankruptUntil || 0) > S.day ? 0 : 1) * (1 + mod(n, 'manpowerRecovery')) * (1 - n.warExhaustion * 0.03) * Math.max(0.2, 1 - overFrac * 2));
  // monarch points
  const r = n.ruler; n.adv = n.adv || { adm: 0, dip: 0, mil: 0 };
  // advisor type bonuses (an advisor of level 1+ in that seat)
  { const fx = {}; for (const c of ['adm', 'dip', 'mil']) if (n.adv[c] > 0) for (const [k, v] of Object.entries(ADVISOR_TYPES[c][advisorType(n, c)][1])) fx[k] = (fx[k] || 0) + v;
    if (Object.keys(fx).length) addMod(S, n, 'Advisors', 2, fx); else n.mods = n.mods.filter(m => m.name !== 'Advisors'); }
  const instPen = S.institutions.filter(i => !n.inst.includes(i)).reduce((s, i) => s + Math.min(50, Math.max(0, S.date.y - (S.instYear?.[i] ?? S.date.y))), 0);
  const cap = 999 + Math.floor(instPen / 10) * 100;
  for (const c of ['adm', 'dip', 'mil']) { const focus = n.focus ? (n.focus === c ? 2 : -1) : 0; n.pts[c] = Math.min(cap, n.pts[c] + Math.max(0, 3 + r[c] + n.adv[c] + focus + (mod(n, c + 'Pts') || 0))); }
  // vassals, appanages and the junior partners of personal unions have no foreign policy of their own: no diplomatic power
  if (n.subjectOf && ['vassal', 'union', 'appanage'].includes(n.subjectType)) n.pts.dip = 0;
  // war exhaustion & stability drift
  if (S.date.m === 1) n.armyTradition = Math.min(100, (n.armyTradition || 0) + mod(n, 'armyTraditionYearly'));
  n.warExhaustion = Math.max(0, n.warExhaustion - (atWar(S, n.tag) ? 0 : 0.1) - Math.max(0, -mod(n, 'warExhaustionMonthly')));
  n.prestige = Math.max(-100, Math.min(100, n.prestige * (1 - Math.max(0, (0.05 - (n.rank && n.rank <= 8 ? 0.01 : 0) + mod(n, 'prestigeDecay')) / 12)))); // EU4: 5% a year, Great Powers 4%
  // expire modifiers
  n.mods = n.mods.filter(m => m.until > S.day);
  // colonies
  for (const id of ids) {
    const p = S.provinces[id]; if (!p.colony) continue;
    p.colony.settlers += (20 + S.rng() * 20) * (1 + mod(n, 'colonistGrowth')) - (p.nat || 0) / 400;
    n.treasury -= 0.5;
    if (p.colony.settlers >= 1000) { p.colony = null; p.nat = 0; p.d = [1, 1, 1].map(v => v + Math.round(S.rng() * 2)); if (!p.cores.includes(n.tag)) p.cores.push(n.tag); p.coreProgress = null; }
  }
}

export function startColony(S, n, pid) {
  const p = S.provinces[pid];
  if (p.own || p.k !== 'l') return false;
  setOwner(S, pid, n.tag); p.colony = { settlers: 0 }; p.cores = [n.tag]; p.coreProgress = null; p.d = [1, 1, 1];
  n.treasury -= 20;
  return true;
}
export function coloniesActive(S, tag) { let c = 0; for (const id of provsOf(S, tag)) if (S.provinces[id].colony) c++; return c; }
export function colonistsOf(S, n) {
  // AI realms keep to their historical colonial start; the player can open it early with Exploration ideas
  const ai = n.tag !== S.player && S.historyMode !== 'free';
  if (n.colonialFrom == null && (ai || !mod(n, 'colonists'))) return 0;
  if (n.colonialFrom != null && S.date.y < n.colonialFrom && (ai || !mod(n, 'colonists'))) return 0;
  return 1 + Math.floor(Math.max(0, n.tech.dip - 9) / 4) + mod(n, 'colonists');
}

// Advisors: +level monarch points per month, cost grows with level² and with time (EU4-style).
export const advisorPrice = (S, lvl) => lvl * lvl * 1.2 * (1 + Math.max(0, S.date.y - 1444) / 90);
export const ADV_COST_KEY = { adm: 'admAdvisorCost', dip: 'dipAdvisorCost', mil: 'milAdvisorCost' };
export function advisorCost(S, n) { const a = n.adv || {}; return ['adm', 'dip', 'mil'].reduce((s, c) => s + advisorPrice(S, a[c] || 0) * Math.max(0.1, 1 + mod(n, ADV_COST_KEY[c])), 0) * Math.max(0.1, 1 + mod(n, 'advisorCost')); }

// ---------- player-facing trade, institutions ----------
// 2 merchants, plus ideas, policies, missions, and the trade institutions (+1 each for Colonialism and Global Trade)
export const maxMerchants = n => 2 + Math.round(mod(n, 'merchants')) + ['colonialism', 'global_trade'].filter(i => n.inst?.includes(i)).length; // and missions
export function setMerchant(S, n, node, mode) {
  n.merch ||= {};
  if (!mode || mode === 'recall') { delete n.merch[node]; return null; }
  if (!n.merch[node] && Object.keys(n.merch).length >= maxMerchants(n)) return `All ${maxMerchants(n)} merchants are busy`;
  n.merch[node] = mode === 'collect' ? 'collect' : 'steer'; return null;
}
// our trade power and share in every node where we have any
function tradeCache(S) { // one pass over all provinces, shared by every realm this month
  if (S._tv && S._tv.key === S.date.y * 12 + S.date.m) return S._tv;
  const tot = new Map(), by = new Map();
  for (const p of S.provinces) { if (!isLand(p) || p.node === undefined || !p.own) continue; const t = tradePower(S, p, S.nations[p.own]); tot.set(p.node, (tot.get(p.node) || 0) + t); let m = by.get(p.own); if (!m) by.set(p.own, m = new Map()); m.set(p.node, (m.get(p.node) || 0) + t); }
  return (S._tv = { key: S.date.y * 12 + S.date.m, tot, by });
}
export function tradeView(S, n) {
  const c = tradeCache(S), tot = c.tot, pw = new Map(c.by.get(n.tag) || []);
  const home = S.provinces[n.capital].node; pw.set(home, (pw.get(home) || 0) + 10 + n.tech.dip);
  for (const nd of Object.keys(n.merch || {})) pw.set(+nd, ((pw.get(+nd) || 0) + 2) * 1.2);
  return [...pw].map(([i, p]) => ({ i, name: (S.nodes[i].name || S.nodes[i].id || 'node').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), power: p, share: p / Math.max(p, (tot.get(i) || 0) + (i === home ? 10 : 0)), value: S.nodes[i].value || 0, home: i === home, merchant: n.merch?.[i] })).sort((a, b) => b.value * b.share - a.value * a.share);
}
export function aiMerchants(S, n) {
  const v = tradeView(S, n).filter(x => !x.home && x.share > 0.03).slice(0, maxMerchants(n)); n.merch = {};
  for (const x of v) n.merch[x.i] = 'steer';
}
export function instPresence(S, n, inst) {
  let d = 0, t = 0; for (const id of provsOf(S, n.tag)) { const p = S.provinces[id], x = devOf(p); t += x; if (p.inst.includes(inst)) d += x; }
  return t ? d / t : 0;
}
export const embraceCost = (S, n, inst) => Math.round(n.dev * 2.5 * (1 - instPresence(S, n, inst)) * (1 + n.inflation) * Math.max(0.2, 1 + mod(n, 'embraceCost')));
export function embrace(S, n, inst) {
  if (!S.institutions.includes(inst) || n.inst.includes(inst)) return 'Nothing to embrace';
  if (instPresence(S, n, inst) < 0.1) return 'It must be present in at least 10% of our development';
  const c = embraceCost(S, n, inst); if (n.treasury < c) return `Needs ${c} ducats`;
  n.treasury -= c; n.inst.push(inst); log(S, `We have embraced the ${inst.replace('_', ' ')}.`, n.tag); return null;
}

// ---------- loans ----------
export const loanRate = n => Math.max(0.01, E.loanInterest + mod(n, 'interest')); // floor 1%
// five cheap loans at 1% while the burghers hold the "Indebted to the Burghers" privilege
export function takeLoan(S, n) {
  if (n.loans.length >= 10) return 'No banker will lend more';
  const amt = Math.max(50, Math.round((n.income?.gross || 5) * 12 * 0.4));
  const cheap = (n.estates?.burghers?.priv.includes('burgher_loans') ? 5 : 0) + (n.estates?.clergy?.priv.includes('church_loans') ? 5 : 0) > n.loans.filter(l => l.burgher).length;
  n.loans.push(cheap ? { amt, rate: 0.01, burgher: true } : { amt, rate: loanRate(n) }); n.treasury += amt; return null;
}
// bankruptcy: five years of ruin — loans written off, morale halved, no manpower recovery, stability −3, monarch power lost
export function bankrupt(S, n) {
  n.loans = []; n.treasury = 0; n.stab = -3; n.pts = { adm: 0, dip: 0, mil: 0 }; n.bankruptUntil = S.day + 1826;
  addMod(S, n, 'Bankruptcy', 60, { morale: -0.5, tax: -0.25, production: -0.25 });
  for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; for (const [b, d] of Object.entries(p.bldDay || {})) if (d > S.day - 1826) { delete p.bld[b]; delete p.bldDay[b]; } }
  log(S, `${n.name} has declared bankruptcy!`, n.tag, true);
}
export function reduceInflation(S, n) { if (n.pts.adm < 75) return 'Needs 75 administrative power'; if (n.inflation <= 0) return 'No inflation'; n.pts.adm -= 75; n.inflation = Math.max(0, n.inflation - 0.02); return null; }
export function promoteMercantilism(S, n) { if (n.pts.dip < 50) return 'Needs 50 diplomatic power'; if ((n.mercantilism ?? 10) >= 100) return 'Already at 100'; n.pts.dip -= 50; n.mercantilism = Math.min(100, (n.mercantilism ?? 10) + 2); return null; }
