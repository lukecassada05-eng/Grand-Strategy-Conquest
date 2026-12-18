// Late-game systems: absolutism, governing capacity, crownland, ages and golden eras, hegemonies,
// coal and furnaces, mercantilism helpers and the Revolution.
import { alive, log, addMod, provsOf, devOf, mod, atWar, invalidate } from './core.js';
import { regimentsOf, forceLimit } from './economy.js';
import { shipCount } from './navy.js';
import { news } from './realms.js';
import { isTerritory } from './states.js';

// ---------------- ages ----------------
export const AGES = [
  { id: 'discovery', name: 'Age of Discovery', from: 1444, to: 1530 },
  { id: 'reformation', name: 'Age of Reformation', from: 1530, to: 1620 },
  { id: 'absolutism', name: 'Age of Absolutism', from: 1620, to: 1710 },
  { id: 'revolutions', name: 'Age of Revolutions', from: 1710, to: 1900 },
];
export const ageOf = y => AGES.find(a => y >= a.from && y < a.to) || AGES[AGES.length - 1];
const far = (S, n, km) => { const c = S.provinces[n.capital].ll; return provsOf(S, n.tag).filter(id => { const l = S.provinces[id].ll; return Math.hypot((l[0] - c[0]) * Math.cos(c[1] * Math.PI / 180), l[1] - c[1]) * 111 > km; }).length; };
const allies = (S, n) => (n.allies || []).length;
const regs = (S, n) => { const r = regimentsOf(S, n.tag); return r.inf + r.cav + r.art; };
export const OBJECTIVES = {
  discovery: [
    ['renaissance', 'Embrace the Renaissance', (S, n) => n.inst.includes('renaissance')],
    ['overseas', 'Hold 3 provinces over 3,000 km from the capital', (S, n) => far(S, n, 3000) >= 3],
    ['allies', 'Have 2 allies', (S, n) => allies(S, n) >= 2],
    ['income', 'Earn 15 ducats a month', (S, n) => (n.income?.gross || 0) >= 15],
    ['army', 'Field 30 regiments', (S, n) => regs(S, n) >= 30],
  ],
  reformation: [
    ['press', 'Embrace the Printing Press', (S, n) => n.inst.includes('printing_press')],
    ['prestige', 'Reach 50 prestige', (S, n) => n.prestige >= 50],
    ['states', 'Govern 10 states', (S, n) => (n.states || []).length >= 10],
    ['trade', 'Earn 10 ducats a month from trade', (S, n) => (n.income?.trade || 0) >= 10],
    ['navy', 'Own 25 ships', (S, n) => { const c = shipCount(S, n.tag); return c.heavy + c.light + c.galley >= 25; }],
  ],
  absolutism: [
    ['abs', 'Reach 60 absolutism', (S, n) => (n.absolutism || 0) >= 60],
    ['manu', 'Embrace Manufactories', (S, n) => n.inst.includes('manufactories')],
    ['bld', 'Own 5 manufactories', (S, n) => provsOf(S, n.tag).filter(id => S.provinces[id].bld.manufactory).length >= 5],
    ['fl', 'Field 60 regiments', (S, n) => regs(S, n) >= 60],
    ['dev', 'Reach 600 development', (S, n) => n.dev >= 600],
  ],
  revolutions: [
    ['enl', 'Embrace the Enlightenment', (S, n) => n.inst.includes('enlightenment')],
    ['furnace', 'Build 2 furnaces', (S, n) => provsOf(S, n.tag).filter(id => S.provinces[id].bld.furnace).length >= 2],
    ['income', 'Earn 80 ducats a month', (S, n) => (n.income?.gross || 0) >= 80],
    ['abs', 'Reach 90 absolutism', (S, n) => (n.absolutism || 0) >= 90],
    ['dev', 'Reach 1,000 development', (S, n) => n.dev >= 1000],
  ],
};
export const objectivesDone = (n, age) => (n.objectives?.[age] || []).length;
export const canGoldenEra = (S, n) => !n.goldenEraUsed && objectivesDone(n, ageOf(S.date.y).id) >= 3;
export function startGoldenEra(S, n) {
  if (n.goldenEraUsed) return 'A realm has only one golden era';
  if (!canGoldenEra(S, n)) return 'Complete 3 objectives of this age first';
  n.goldenEraUsed = true; n.goldenUntil = S.date.y + 50;
  addMod(S, n, 'Golden Era', 600, { morale: 0.1, navalMorale: 0.1, techCost: -0.1, ideaCost: -0.1, devCost: -0.1, production: 0.1 });
  const t = `${n.name} enters a golden era: fifty years of confidence, cheaper statecraft and busier workshops.`;
  if (n.tag === S.player) news(S, 'A Golden Era', t, n.tag); else log(S, t, n.tag, n.dev > 400);
  return null;
}

// ---------------- crownland & estates' land ----------------
export const ESTATE_LAND = { clergy: 15, nobility: 30, burghers: 15 };
export function crownland(n) { if (!n.estates) return 40; let s = 0; for (const k of Object.keys(ESTATE_LAND)) s += n.estates[k]?.land ?? ESTATE_LAND[k]; return Math.max(0, 100 - s); }
export function seizeLand(S, n) {
  if ((n.lastSeize || -1e9) + 1825 > S.day) return 'Land can be seized once every 5 years';
  let took = 0;
  for (const k of Object.keys(ESTATE_LAND)) { const e = n.estates[k]; e.land ??= ESTATE_LAND[k]; const t = Math.min(e.land, Math.round(e.land * 0.2)); e.land -= t; took += t; e.loyalty = Math.max(0, e.loyalty - 15); }
  if (!took) return 'The estates hold no land';
  n.lastSeize = S.day; lateMods(S, n); return null;
}
export function grantLand(S, n, estate) {
  const e = n.estates[estate]; if (!e) return 'Unknown estate'; e.land ??= ESTATE_LAND[estate];
  if (crownland(n) < 5) return 'Too little crownland left'; e.land += 5; e.loyalty = Math.min(100, e.loyalty + 10); lateMods(S, n); return null;
}

// ---------------- absolutism ----------------
export const maxAbsolutism = (S, n) => Math.max(0, Math.min(100, 30 + crownland(n) * 0.7 + (n.goldenEraUsed && (n.goldenUntil || 0) > S.date.y ? 5 : 0) + (n.courtCountry ? 20 : 0)
  - (n.estates ? Object.values(n.estates).reduce((s, e) => s + e.priv.length, 0) * 4 : 0)));
export const absolutismOpen = S => S.date.y >= 1620;

// ---------------- governing capacity ----------------
// base, technology and rank (larger realms have more bureaucracy): roughly dev × 0.75 + 200
export function govCap(S, n) { return Math.round((200 + mod(n, 'govCapFlat') + 20 * n.tech.adm + Math.min(n.dev, 1500) * 0.75) * (1 + mod(n, 'govCap') + (n.absolutism || 0) * 0.002)); }
export function govUsed(S, n) {
  let u = 0;
  for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; let c = devOf(p) * (isTerritory(S, p) || p.tc ? 0.25 : 1); if (p.bld.town_hall) c *= 0.5; else if (p.bld.courthouse) c *= 0.75; u += c; }
  return Math.round(u);
}

// ---------------- recomputed modifiers ----------------
export function lateMods(S, n) {
  const cl = crownland(n);
  if (cl < 20) addMod(S, n, 'Little crownland', 14, { tax: -0.1, unrest: 1 });
  else if (cl > 50) addMod(S, n, 'Ample crownland', 14, { tax: 0.05, unrest: -0.5 });
  else n.mods = n.mods.filter(m => m.name !== 'Little crownland' && m.name !== 'Ample crownland');
  const a = n.absolutism || 0;
  if (a > 0) addMod(S, n, 'Absolutism', 14, { coreCost: -0.003 * a, ae: -0.002 * a, warscoreCost: -0.002 * a, discipline: 0.0005 * a, coreTime: -0.005 * a });
  const cap = govCap(S, n), used = govUsed(S, n), over = Math.min(1, Math.max(0, used / Math.max(1, cap) - 1));
  n.gov_cap = { cap, used };
  if (over > 0) addMod(S, n, 'Over governing capacity', 14, { coreCost: over, ae: over * 0.5, advisorCost: over * 0.5, stabCost: over * 0.5 });
  else n.mods = n.mods.filter(m => m.name !== 'Over governing capacity');
  const furn = provsOf(S, n.tag).filter(id => S.provinces[id].bld.furnace).length;
  if (furn) addMod(S, n, 'Furnaces', 14, { production: Math.min(0.5, furn * 0.05) }); else n.mods = n.mods.filter(m => m.name !== 'Furnaces');
}

// ---------------- coal ----------------
// rough coal fields: [lonMin, lonMax, latMin, latMax]
const COAL = [[-4.5, -0.5, 51.3, 55.2], [6, 8.5, 50.7, 52], [3, 6, 50, 50.8], [15.5, 19.5, 49.8, 51.2], [12, 14.5, 50.4, 51.2], [36.5, 40.5, 47, 49], [-81, -75, 38.5, 41.5], [110.5, 114, 35.5, 39], [129.5, 131.5, 32.5, 34]];
export function spawnCoal(S) {
  let k = 0;
  for (const p of S.provinces) if (p && p.k === 'l' && !p.coal && COAL.some(([a, b, c, d]) => p.ll[0] >= a && p.ll[0] <= b && p.ll[1] >= c && p.ll[1] <= d)) { p.coal = true; k++; }
  if (k) news(S, 'Coal', `Coal seams are found in ${k} provinces. Owners who have embraced Industrialization can build furnaces there.`, null);
}

// ---------------- hegemonies ----------------
const HEGEMONIES = {
  economic: ['Economic Hegemon', { devCost: -0.1, interest: -0.01, buildCost: -0.1 }, n => n.income?.gross || 0, 90],
  military: ['Military Hegemon', { morale: 0.1, siege: 0.2, manpower: 0.1 }, (n, S) => regs(S, n), 100],
  naval: ['Naval Hegemon', { navalMorale: 0.1, navalForceLimit: 10, trade: 0.1 }, (n, S) => { const c = shipCount(S, n.tag); return c.heavy * 2 + c.light + c.galley; }, 120],
};
function hegemoniesYear(S) {
  if (S.date.y < 1650) return;
  S.hegemons ||= {};
  for (const [k, [name, fx, score, need]] of Object.entries(HEGEMONIES)) {
    let best = null, bv = 0; for (const n of alive(S)) { const v = score(n, S); if (v > bv) { bv = v; best = n; } }
    const prev = S.hegemons[k];
    if (best && bv >= need) {
      if (prev !== best.tag) { if (prev && S.nations[prev]) S.nations[prev].mods = S.nations[prev].mods.filter(m => m.name !== name); news(S, name, `${best.name} is now the ${name.toLowerCase()} of the world.`, best.tag); }
      S.hegemons[k] = best.tag; addMod(S, best, name, 14, fx);
    } else if (prev) { delete S.hegemons[k]; }
  }
}

// ---------------- the Revolution ----------------
function revolutionMonth(S) {
  if (S.date.y < 1750) return;
  for (const n of alive(S)) {
    if (n.gov === 'republic' && n.revolutionary) continue;
    const avgUnrest = (() => { const ids = provsOf(S, n.tag); return ids.reduce((s, id) => s + (S.provinces[id].unrest || 0), 0) / Math.max(1, ids.length); })();
    const push = (n.stab <= 0 ? 0.6 : -0.5) + (avgUnrest > 3 ? 0.6 : 0) + (n.loans.length >= 5 ? 0.4 : 0) + (n.warExhaustion > 8 ? 0.4 : 0) + ((n.absolutism || 0) > 70 && n.stab < 1 ? 0.3 : 0) + (S.revolutionCenter && S.revolutionCenter !== n.tag ? 0.1 : 0);
    n.revProgress = Math.max(0, (n.revProgress || 0) + (n.dev > 150 ? push : Math.min(0, push)));
    if (n.revProgress >= 100) {
      n.revProgress = 0; n.gov = 'republic'; n.revolutionary = true; n.absolutism = 0; n.stab = 0;
      addMod(S, n, 'Revolutionary Republic', 360, { morale: 0.2, manpower: 0.25, forceLimit: Math.round(forceLimit(S, n) * 0.25), unrest: -1 });
      if (!S.revolutionCenter) S.revolutionCenter = n.tag;
      news(S, 'The Revolution', `Revolution in ${n.name}! The old order falls and a revolutionary republic rises, its armies swollen with volunteers.`, n.tag);
      invalidate(S);
    }
  }
}
// Court and Country: an Absolutism-age crisis a strong crown can turn to its advantage
function courtCountryMonth(S, n) {
  if (S.date.y < 1620 || S.date.y > 1710 || n.courtCountry) return;
  const natUnrest = provsOf(S, n.tag).reduce((s, id) => s + (S.provinces[id].unrest || 0), 0) / Math.max(1, provsOf(S, n.tag).length);
  if (!n.cc && (n.absolutism || 0) >= 50 && natUnrest >= 1 && n.stab < 3 && S.rng() < 0.01) { n.cc = { months: 0 }; if (n.tag === S.player) S.popups.push({ type: 'info', title: 'Court and Country', text: 'Court and country quarrel over the crown\'s powers. Unrest rises for a time; hold absolutism at 65 or more to end it with a permanent +20 maximum absolutism.' }); }
  if (n.cc) { n.cc.months++; addMod(S, n, 'Court and Country', 2, { unrest: 2 });
    if (n.cc.months >= 60) { if ((n.absolutism || 0) >= 65) { n.courtCountry = true; log(S, `${n.name} ends Court and Country with the crown triumphant.`, n.tag, true); } n.cc = null; } }
}

// ---------------- hooks ----------------
// ---------------- disasters ----------------
function disastersMonth(S) {
  for (const n of alive(S)) {
    const d = n.disaster; if (!d) continue;
    addMod(S, n, d.name, 2, d.fx);
    const rebels = Object.values(S.armies).some(a => a.owner === 'REB:' + n.tag);
    if ((n.stab >= 1 && !rebels && S.day - d.since > 180) || S.day - d.since > 3650) { n.disaster = null; n.mods = n.mods.filter(m => m.name !== d.name); news(S, `The ${d.name} Ends`, `${n.name} has come through the ${d.name}.`, n.tag); }
  }
  // Unguarded Nomadic Frontier: Ming bordering an independent horde of 300+ development
  const M = S.celestial && S.nations[S.celestial.tag];
  if (M?.alive) {
    let horde = null;
    for (const id of provsOf(S, M.tag)) { for (const j of S.provinces[id].adj) { const q = S.provinces[j]; const H = q && S.nations[q.own];
      if (H && H.tag !== M.tag && !H.subjectOf && (H.techGroup === 'nomadic' || H.gov === 'tribal') && H.dev >= 300) { horde = H; break; } } if (horde) break; }
    const had = !!M.frontier; M.frontier = horde?.tag || null;
    if (horde) { S.celestial.mandate = Math.max(0, S.celestial.mandate - 0.3); addMod(S, M, 'Unguarded Nomadic Frontier', 2, { morale: -0.15 });
      if (!had) news(S, 'Unguarded Nomadic Frontier', `${horde.name} has grown strong on ${M.name}'s northern border. The Mandate of Heaven weakens every month until the horde is cut down or made a tributary.`, M.tag); }
  }
  // the League War decides the faith of the Empire
  const L = S.leagueWar;
  if (L && !L.done && S.day - L.start > 30 && !S.wars.some(w => (w.att.includes(L.cath) && w.def.includes(L.prot)) || (w.att.includes(L.prot) && w.def.includes(L.cath)))) {
    L.done = true; const C = S.nations[L.cath], P = S.nations[L.prot];
    const protWon = !C?.alive || (P?.alive && (P.prestige > C.prestige + 10 || !C.emperor));
    if (S.hre) S.hre.religion = protWon ? 'protestant' : 'catholic';
    news(S, 'The League War Ends', protWon ? 'The Protestant League has prevailed. The Empire will tolerate the reformed faith.' : 'The Catholic League has prevailed. The Empire stays Catholic.', null);
  }
}

export function lateMonth(S) {
  revolutionMonth(S); disastersMonth(S);
  for (const n of alive(S)) courtCountryMonth(S, n);
}
export function lateYear(S) {
  const age = ageOf(S.date.y);
  if (S.age !== age.id) { if (S.age) news(S, age.name, `The ${age.name} begins.`, null); S.age = age.id; }
  if (S.date.y >= 1700 && !S.coalSpawned) { S.coalSpawned = true; spawnCoal(S); }
  for (const n of alive(S)) {
    // absolutism
    if (absolutismOpen(S)) {
      const mx = maxAbsolutism(S, n);
      n.absolutism = Math.max(0, Math.min(mx, (n.absolutism || 0) + 2 + Math.max(0, n.stab) + mod(n, 'absolutism') * 10 - (n.stab < 0 ? 3 : 0) - (n.revolutionary ? 5 : 0)));
    }
    // age objectives
    n.objectives ||= {}; const done = n.objectives[age.id] ||= [];
    for (const [id, , test] of OBJECTIVES[age.id]) if (!done.includes(id) && test(S, n)) { done.push(id); if (n.tag === S.player) log(S, `Age objective complete: ${OBJECTIVES[age.id].find(o => o[0] === id)[1]}.`, n.tag); }
    if (n.tag !== S.player && canGoldenEra(S, n) && n.dev > 80 && S.date.y >= 1470) startGoldenEra(S, n);
    lateMods(S, n);
  }
  hegemoniesYear(S);
}
