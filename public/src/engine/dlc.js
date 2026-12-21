// Features from reference/eu4_all_other_dlcs.Rmd, eu4_winds_of_change_dlc.Rmd and eu4_engine_internals_1444.Rmd:
// national focus, forced march, trade companies, provoking revolts, concentrating development, razing (hordes),
// Celestial reforms, Golden Bulls, Tonalli (Aztec), Divine Authority (Inca), Arabic Trade Influence (Hormuz/Oman),
// the Council of Ten (Venice), Soyurghals and Mongol Brother Realms, Heathen Royal Marriage (Trebizond).
import { alive, addMod, log, provsOf, devOf, mod, atWar, areaShare, invalidate } from './core.js';
import { news } from './realms.js';
import { newArmy } from './military.js';

const yearsSince = (S, day) => (S.day - (day ?? -1e9)) / 365.25;

// ---------- National Focus: +2 to one kind of monarch power, −1 to the others; 25-year cooldown ----------
export function setFocus(S, n, c) {
  if (!['adm', 'dip', 'mil', null].includes(c)) return 'Unknown focus';
  if (n.focus && yearsSince(S, n.focusSince) < 25) return `The national focus can change in ${Math.ceil(25 - yearsSince(S, n.focusSince))} years`;
  n.focus = c; n.focusSince = S.day; return null;
}

// ---------- Forced March (admin tech 15): +50% speed, 2 military power per province entered ----------
export function forcedMarch(S, n, armyId) {
  const a = S.armies[armyId]; if (!a || a.owner !== n.tag) return 'Not our army';
  if (n.tech.adm < 15) return 'Forced march needs administrative technology 15';
  a.forced = !a.forced; return null;
}

// ---------- Trade companies: provinces far from the capital; full trade power and goods, little tax ----------
export const canTradeCompany = (S, n, p) => { if (!p || p.own !== n.tag || p.k !== 'l') return false; const c = S.provinces[n.capital].ll; return Math.hypot((p.ll[0] - c[0]) * Math.cos(c[1] * Math.PI / 180), p.ll[1] - c[1]) * 111 > 3500; };
export function toggleTradeCompany(S, n, pid) { const p = S.provinces[pid]; if (!canTradeCompany(S, n, p)) return 'Only provinces more than 3,500 km from the capital can join a trade company'; p.tc = !p.tc; invalidate(S); return null; }

// ---------- Provoke revolt: rebels rise now, 50% larger, then the province stays calm for 10 years ----------
export function provokeRevolt(S, n, pid) {
  const p = S.provinces[pid]; if (p?.own !== n.tag) return 'Not our province';
  if ((p.unrest || 0) < 3) return 'There is not enough unrest to provoke';
  const size = Math.max(3, Math.round(devOf(p) / 4 * 1.5));
  newArmy(S, 'REB:' + n.tag, pid, Array.from({ length: size }, () => ({ type: 'inf', str: 1000, morale: 2.5 }))).rebel = { type: 'peasant' };
  p.lastRevolt = S.day; p.recentUprising = S.day + 3652; return null;
}

// ---------- Concentrate development (Leviathan): a province gives half its development, the capital gains a quarter ----------
export function concentrateDev(S, n, pid) {
  const p = S.provinces[pid], c = S.provinces[n.capital]; if (p?.own !== n.tag || p.id === n.capital) return 'Pick one of our provinces other than the capital';
  if (devOf(p) < 6) return 'Too little development to move'; if (n.pts.adm < 50) return 'Needs 50 administrative power';
  const take = p.d.map(v => Math.floor((v - 1) / 2)); p.d = p.d.map((v, i) => v - take[i]); c.d = c.d.map((v, i) => v + Math.floor(take[i] / 2)); n.pts.adm -= 50; return null;
}

// ---------- Razing (hordes): turn a conquered province's development into monarch power and gold ----------
export const isHorde = n => n.techGroup === 'nomadic' || n.gov === 'tribal' && ['GOL', 'KAZ', 'NOG', 'CRI', 'SHY', 'UZB', 'CHG', 'OIR', 'MGK', 'KHA', 'TIM'].includes(n.tag);
export function raze(S, n, pid) {
  const p = S.provinces[pid]; if (!isHorde(n)) return 'Only hordes raze'; if (p?.own !== n.tag) return 'Not our province';
  if (p.cores.includes(n.tag)) return 'We do not raze our own heartland'; if (p.razed && yearsSince(S, p.razed) < 20) return 'Already razed';
  const lost = p.d.reduce((s, v) => s + Math.max(0, v - 1), 0) - p.d.reduce((s, v) => s + Math.max(0, Math.ceil(v / 3) - 1), 0);
  p.d = p.d.map(v => Math.max(1, Math.ceil(v / 3))); p.razed = S.day;
  for (const c of ['adm', 'dip', 'mil']) n.pts[c] += lost * 3; n.treasury += lost * 5; return null;
}

// ---------- Celestial reforms (Emperor of China): 70 mandate to pass, costs 30 ----------
export const CELESTIAL_REFORMS = [
  ['bureaucracy', 'Reform the Civil Registry', { coreCost: -0.1 }], ['examinations', 'Strengthen the Imperial Examinations', { advisorCost: -0.1, admPts: 1 }],
  ['tax', 'Single Whip Tax Reform', { tax: 0.15 }], ['tributes', 'Codify the Tributary System', { vassalIncome: 0.25, diploRep: 1 }],
  ['military', 'Reform the Imperial Army', { morale: 0.1, discipline: 0.025 }],
];
export function passCelestial(S, n) {
  const C = S.celestial; if (!C || C.tag !== n.tag) return 'Only the Emperor of China passes Celestial reforms';
  const done = C.reforms || []; const next = CELESTIAL_REFORMS.find(r => !done.includes(r[0])); if (!next) return 'All Celestial reforms are passed';
  if (C.mandate < 70) return 'Needs 70 mandate'; C.mandate -= 30; C.reforms = [...done, next[0]];
  news(S, 'Celestial Reform', `${n.name} passes a Celestial reform: ${next[1]}.`, n.tag); return null;
}

// ---------- Golden Bulls (Curia controller, one per pope) ----------
export const GOLDEN_BULLS = [['illius', 'Illius Qui Se Pro Divini', { devCost: -0.1 }], ['libertas', 'Libertas Ecclesiae', { techCost: -0.1, ideaCost: -0.1 }], ['christi', 'Christi Fidelis', { morale: 0.1, manpower: 0.1 }]];
export function issueBull(S, n, id) {
  const P = S.papacy; if (!P || P.controller !== n.tag) return 'Only the Curia controller can issue a Golden Bull';
  const b = GOLDEN_BULLS.find(x => x[0] === id); if (!b) return 'Unknown bull'; if (P.bull?.pope === P.since) return 'A bull has already been issued under this pope';
  P.bull = { id, pope: P.since, by: n.tag }; return null;
}

// ---------- Heathen royal marriage (Trebizond): marry across faiths ----------
export const heathenMarriage = n => n.tag === 'TRE';

// ---------- monthly ----------
export function dlcMonth(S) {
  for (const n of alive(S)) {
    // AI national focus
    if (n.tag !== S.player && !n.focus && n.dev > 60) setFocus(S, n, atWar(S, n.tag) ? 'mil' : 'adm');
  }
  // forced-march costs are charged in military.js; trade-company and Tonalli effects below
}

// ---------- yearly ----------
export function dlcYear(S) {
  const C = S.celestial;
  if (C && S.nations[C.tag]?.alive) { const n = S.nations[C.tag];
    for (const r of CELESTIAL_REFORMS) if ((C.reforms || []).includes(r[0])) addMod(S, n, 'Celestial: ' + r[1], 14, r[2]);
    if (n.tag !== S.player && C.mandate >= 85) passCelestial(S, n); }
  const P = S.papacy;
  if (P?.bull && P.bull.pope === P.since) { const b = GOLDEN_BULLS.find(x => x[0] === P.bull.id); for (const n of alive(S)) if (n.rel === 'catholic') addMod(S, n, 'Golden Bull: ' + b[1], 14, b[2]); }
  else if (P?.controller && P.controller !== S.player && S.nations[P.controller]) issueBull(S, S.nations[P.controller], GOLDEN_BULLS[Math.floor(S.rng() * 3)][0]);
  for (const n of alive(S)) {
    // Tonalli (Aztecs): grows with wars and sacrifices, empowering and centralising the empire
    if (n.tag === 'AZT' || (n.formed || []).includes('aztec')) {
      n.tonalli = Math.max(0, Math.min(100, (n.tonalli || 20) + (atWar(S, n.tag) ? 6 : -3) + (n.mods.some(m => m.name === 'The Great Sacrifice') ? 15 : 0)));
      const t = n.tonalli / 100; addMod(S, n, 'Tonalli', 14, { morale: 0.15 * t, coreCost: -0.15 * t, vassalIncome: 0.25 * t });
    }
    // Divine Authority (Inca): stability and holding Cusco raise it; the mummified rulers' estates resist
    if (n.tag === 'INC' || n.tag === 'CSU') {
      n.divineAuth = Math.max(0, Math.min(100, (n.divineAuth || 40) + n.stab * 2 + (S.provinces[n.capital]?.ctrl === n.tag ? 1 : -10) - 1));
      const a = n.divineAuth / 100; addMod(S, n, 'Divine Authority', 14, { govCap: 0.2 * a, unrest: 1 - 2 * a, manpower: 0.15 * a });
    }
    // Arabic Trade Influence (Hormuz, Oman): coastal holdings around the Arabian Sea project trade power
    if (['ORM', 'OMA'].includes(n.tag)) {
      const coast = provsOf(S, n.tag).filter(id => S.provinces[id].coast).length; const v = Math.min(1, coast / 15);
      addMod(S, n, 'Arabic Trade Influence', 14, { trade: 0.3 * v, steering: 0.2 * v, navalMorale: 0.1 * v });
    }
    // subject types from Winds of Change
    if (n.subjectType === 'soyurghal') addMod(S, n, 'Soyurghal', 14, { cavalry: 0.1 });
    if (n.subjectType === 'brother') addMod(S, n, 'Mongol Brother Realm', 14, { cavalry: 0.1, morale: 0.05 });
  }
  // Soyurghal overlords gain manpower from their grantees
  for (const n of alive(S)) if (n.subjectType === 'soyurghal' && S.nations[n.subjectOf]) addMod(S, S.nations[n.subjectOf], 'Soyurghal Levies', 14, { manpowerFlat: 1000 * provsOf(S, n.tag).length / 4 });
}
