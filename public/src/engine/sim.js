import * as GV from './government.js';
import { initDynasties, heirsYear } from './dynasty.js';
// Game loop + the player's action API. Pure logic: runs in the browser and in Node (tests).
import { CONFIG } from '../data/config.js';
import { addDay, makeRng } from './util.js';
import { indexOwners, alive, log, devOf, atWarWith, setOwner, provsOf, invalidate, mod, addMod } from './core.js';
import { economyMonth, techCost, devCost, startColony, colonistsOf, coloniesActive, buildingCost, canBuild, startBuilding, buildMonths, BUILDINGS, buildingsMonth, forceLimit } from './economy.js';
import * as ECO from './economy.js';
import { militaryDay, militaryMonth, recruit, moveArmy, newArmy, menOf } from './military.js';
import * as MIL from './military.js';
import * as LG from './lategame.js';
import * as ST from './statics.js';
import * as DLC from './dlc.js';
import { ALLIANCES_1444, MARRIAGES_1444, GUARANTEES_1444, RIVALS_1444, FRIENDS_1444 } from '../data/diplomacy1444.js';
import { initStatecraft } from './statecraft.js';
import { makeNation } from './state.js';
import { coloniesMonth } from './colonies.js';
import { claimReach, connectedDeal, separatePeace, separateWillingness, subjectWarsMonth, startAnnex, annexMonth, sendDiplomat, diplomatsMonth, defendedEmpire, bestowGrace, demandUnlawful, graceMonth } from './diplomacy.js';
import { initRanks, ranksMonth, raiseRank } from './rank.js';
import { diplomacyMonth, diplomacyYear, declareWar, casusBelli, makePeace, buildDemand, acceptsPeace, aiAcceptsAlliance, makeAlliance, breakAlliance, joinWar, warScore, hasTruce, emperorElection, integrate, peaceOptions, peaceAcceptance, setElectorVote, refuseCall, callToArms } from './diplomacy.js';
import { addTrust, trustMonth } from './alliances.js';
import { aiNationMonth, aiArmies } from './ai.js';
import { missionsMonth, completeMission, goalMet, treeOf } from './missions.js';
import { eventsMonth, resolveEvent } from './events.js';
import { rankGreatPowers, pickRivals, rulersMonth, historyYear, spawnsYear, religionMonth, ideasYear } from './world.js';
import * as SC from './statecraft.js';
import * as RL from './realms.js';
import * as DC from './decisions.js';
import * as NV from './navy.js';
import * as STATES from './states.js';
import * as EU from './eu4start.js';
import { techFx } from '../data/technology.js';

export function initGame(S) {
  indexOwners(S);
  for (const n of Object.values(S.nations)) if (!S.byOwner.get(n.tag)?.size) n.alive = false; // realms the map left without land
  for (const n of Object.values(S.nations)) SC.initStatecraft(n);
  for (const p of S.provinces) if (p && p.own) p.orig = p.own;
  const eu4 = !!S.eu4; // world.json built from the EU4 1444 data: owners, cores, subjects and diplomacy come from there
  if (eu4) EU.eu4Subjects(S);
  for (const n of Object.values(S.nations)) { const c = S.provinces[n.capital]; if (c && n.alive && provsOf(S, n.tag).reduce((s, id) => s + devOf(S.provinces[id]), 0) >= 40) c.bld.fort = true; } // larger realms start with a castle (level 2) in the capital
  // France claims the English holdings on the continent as its own (cores)
  if (!eu4) {
  const isle = new Set([...(S.areas.england || []), ...(S.areas.england_north || []), ...(S.areas.scotland || []), ...(S.areas.ireland || [])]);
  for (const p of S.provinces) if (p && p.own === 'ENG' && !isle.has(p.id) && p.ll[0] > -5 && p.ll[1] < 51.3 && p.ll[0] < 9 && !p.cores.includes('FRA')) p.cores.push('FRA');
  // Constantinople: the Byzantine capital keeps its name whatever the nearest modern town is
  { const B = S.nations.BYZ, c = B && S.provinces[B.capital]; if (c && c.name !== 'Constantinople' && !S.provinces.some(p => p && p.name === 'Constantinople' && p.own === 'BYZ')) { const old = S.provinces.find(p => p && p.name === 'Constantinople'); if (old) old.name = 'Pera'; c.name = 'Constantinople'; } }
  // corrections to the 1444 map where the owner colours were misread (key cities and stray far-off provinces)
  { const byName = nm => S.provinces.find(p => p && p.k === 'l' && p.name === nm);
    const OWNER_FIX = [['Moscow', 'MOS'], ['Solnechnogorsk', 'MOS'], ['Paris', 'FRA'], ['Amsterdam', 'HLL'], ['The Hague', 'HLL'], ['Utrecht', 'UTR'], ['Namur', 'BUR'], ['Milan', 'MLO'], ['North Turnovo', 'TUR'], ['Liège', 'LIE'], ['Constantinople', 'BYZ'], ['Florence', 'FLO'], ['Zaragoza', 'ARA']];
    for (const [nm, tag] of OWNER_FIX) { const p = byName(nm); if (p && S.nations[tag]) { setOwner(S, p.id, tag); p.cores = [...new Set([...(p.cores || []).filter(c => S.nations[c]?.alive && c !== 'TAF' && c !== 'YAR'), tag])]; } }
    const CAPITAL_FIX = { MOS: 'Moscow', FRA: 'Paris', HLL: 'Amsterdam', MLO: 'Milan', UTR: 'Utrecht', WAI: 'Blenheim', HAB: 'Vienna', POL: 'Kraków', BYZ: 'Constantinople', VEN: 'Venice', ARA: 'Zaragoza', FLO: 'Florence' };
    for (const [tag, nm] of Object.entries(CAPITAL_FIX)) { const p = byName(nm); if (p && S.nations[tag] && p.own === tag) S.nations[tag].capital = p.id; }
    // small realms do not hold land thousands of km from their capital in 1444 (except Portugal's islands and Genoa's Black Sea ports)
    const km = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]) * 111;
    const count = {}; for (const p of S.provinces) if (p?.own) count[p.own] = (count[p.own] || 0) + 1;
    for (const p of S.provinces) { if (!p || p.k !== 'l' || !p.own || ['POR', 'GEN'].includes(p.own)) continue; const n = S.nations[p.own], c = S.provinces[n?.capital];
      if (c && count[p.own] < 15 && km(p.ll, c.ll) > 2200) { setOwner(S, p.id, null); p.cores = (p.cores || []).filter(t => t !== n.tag); } }
    for (const n of Object.values(S.nations)) if (n.alive && S.provinces[n.capital]?.own !== n.tag) { const mine = S.provinces.filter(p => p && p.own === n.tag); if (mine.length) n.capital = mine.sort((a, b) => devOf(b) - devOf(a))[0].id; else n.alive = false; } }
  // 1444 personal unions and subjects, as listed in reference/eu4_1444_vassals_and_pus.Rmd
  { const ath = S.provinces.filter(p => p && p.k === 'l' && p.own === 'BYZ').sort((a, b) => Math.hypot(a.ll[0] - 23.7, a.ll[1] - 38.0) - Math.hypot(b.ll[0] - 23.7, b.ll[1] - 38.0))[0];
  if (!S.nations.ATH && ath && Math.hypot(ath.ll[0] - 23.7, ath.ll[1] - 38.0) < 1.6) { // the Duchy of Athens
    S.nations.ATH = makeNation(S, { tag: 'ATH', name: 'Athens', color: '#5b7fa6', capital: ath.id, rel: 'catholic', gov: 'monarchy', techGroup: 'western' }); setOwner(S, ath.id, 'ATH'); ath.cores = [...new Set([...(ath.cores || []), 'ATH', 'BYZ'])]; } }
  const SUBJECTS_1444 = [
    ['DAN', 'union', ['SWE', 'NOR']], ['DAN', 'vassal', ['HOL']],
    ['BUR', 'union', ['BAB', 'FLA', 'HLL']], ['BUR', 'vassal', ['NEV']],
    ['ARA', 'union', ['NAP']], ['PRO', 'union', ['LOR']],
    ['FRA', 'appanage', ['ARM', 'AUV', 'BOU', 'FOI', 'ORL']],
    ['MOS', 'vassal', ['BEL', 'PER', 'PSK', 'ROS', 'YAR']], ['POL', 'vassal', ['MSO']], ['TUR', 'vassal', ['RAM']], ['BYZ', 'vassal', ['ATH']],
    ['BOH', 'vassal', ['GLO', 'OPO']], ['SCO', 'vassal', ['ILE']],
    ['TIM', 'soyurghal', ['AFG', 'FAR', 'KHN', 'SIS', 'TAN']], ['QAR', 'vassal', ['BIT', 'HIA']], ['MAM', 'vassal', ['HEJ', 'MED']],
    ['MOR', 'vassal', ['FZA', 'MRR', 'SUS', 'TAF']],
    ['MNG', 'tributary', ['KOR', 'DAI', 'AYU', 'CHA', 'OIR']], ['OIR', 'brother', ['MGK']], ['AYU', 'vassal', ['LIG', 'SUK']],
    ['DLH', 'vassal', ['SIR']], ['BAH', 'vassal', ['TEL']], ['VIJ', 'vassal', ['JFN']],
  ];
  for (const [over, type, list] of SUBJECTS_1444) for (const t of list) { const x = S.nations[t]; if (!x?.alive || !S.nations[over]?.alive) continue;
    x.subjectOf = over; x.subjectType = type; x.subjectSince = 0; x.allies = (x.allies || []).filter(a => a === over); x.union = undefined; }
  if (!eu4 && S.nations.CAS && S.nations.GRA) { const end = (1448 - 1444) * 365 + 51; S.nations.CAS.truces.GRA = end; S.nations.GRA.truces.CAS = end; } // truce until 1448
  for (const p of S.provinces) if (p?.own && S.nations[p.own]?.hre) p.hreLand = true; // the Empire's lands in 1444
  }
  // the diplomatic situation in 1444 (data/diplomacy1444.js; rivals and friendships in either case)
  if (eu4) EU.eu4Diplomacy(S);
  { const live = t => S.nations[t]?.alive;
    for (const n of Object.values(S.nations)) initStatecraft(n);
    for (const [a, b] of ALLIANCES_1444) if (live(a) && live(b) && !S.nations[a].allies.includes(b) && !(eu4 && (S.nations[a].subjectOf || S.nations[b].subjectOf))) { S.nations[a].allies.push(b); S.nations[b].allies.push(a); }
    for (const [a, b] of MARRIAGES_1444) if (live(a) && live(b)) { S.nations[a].marriages.includes(b) || S.nations[a].marriages.push(b); S.nations[b].marriages.includes(a) || S.nations[b].marriages.push(a); }
    for (const [g, t] of GUARANTEES_1444) if (live(g) && live(t) && !S.nations[g].guarantees.includes(t)) S.nations[g].guarantees.push(t);
    for (const [a, b] of RIVALS_1444) if (live(a) && live(b)) { S.histRivals ||= {}; S.histRivals[a + '|' + b] = S.histRivals[b + '|' + a] = true;
      for (const [x, y] of [[a, b], [b, a]]) { const X = S.nations[x]; if (x !== S.player && X.rivals.length < 3 && !X.rivals.includes(y)) X.rivals.push(y); } }
    for (const [a, b] of FRIENDS_1444) { S.histFriends ||= {}; S.histFriends[a + '|' + b] = S.histFriends[b + '|' + a] = true; } }
  // strength adjustments: a stronger Lancastrian England and Habsburg Austria, a Bohemia in interregnum
  { const E = S.nations.ENG, A = S.nations.HAB, B = S.nations.BOH;
    { const Sc = S.nations.SCO; if (Sc) addMod(S, Sc, 'Clan Feuds', 360, { manpower: -0.25, tax: -0.1, morale: -0.1, forceLimit: -4 }); }
    if (E) { addMod(S, E, 'Lancastrian Kingdom', 600, { morale: 0.1, manpower: 0.2, infantry: 0.1, forceLimit: 5 }); E.ruler = { ...E.ruler, adm: Math.max(E.ruler?.adm || 0, 2), dip: Math.max(E.ruler?.dip || 0, 2), mil: Math.max(E.ruler?.mil || 0, 2) }; }
    if (A) { addMod(S, A, 'House of Habsburg', 600, { tax: 0.1, manpower: 0.15, diploRep: 1, morale: 0.05, forceLimit: 4 }); A.ruler = { ...A.ruler, adm: 3, dip: 3, mil: 1 }; A.treasury += 100; }
    if (B) { addMod(S, B, 'Bohemian Interregnum', 180, { tax: -0.15, manpower: -0.2, morale: -0.1, stabCost: 0.1 }); for (const id of provsOf(S, 'BOH')) { const p = S.provinces[id]; p.d = p.d.map(v => Math.max(1, Math.round(v * 0.85))); } } }
  initDynasties(S); initRanks(S); GV.initGovernments(S); if (eu4) EU.eu4Government(S); ST.initStatics(S);
  STATES.initStates(S);
  RL.hreMonth(S); RL.papacyMonth(S); RL.mandateMonth(S);
  NV.initNavies(S); RL.shogunInit(S);
  invalidate(S);
  ideasYear(S); economyMonth(S); rankGreatPowers(S); pickRivals(S); historyYear(S);
  const startGold = Object.fromEntries(alive(S).map(n => [n.tag, n.treasury]));
  // starting armies: the EU4 1444 sizes (regiments of 1,000) for the major realms, else ~60% of force limit
  const ARMY_1444 = { FRA: 22, ENG: 18, SCO: 8, CAS: 18, POR: 10, ARA: 14, NAP: 8, HAB: 14, BOH: 10, HUN: 20, POL: 16, LIT: 16, MOS: 14, NOV: 10, TUR: 30, BYZ: 4, VEN: 6, GEN: 4, MLO: 10, DAN: 8, SWE: 8, NOR: 4, BUR: 14, MAM: 22, TIM: 20, QAR: 14, AKK: 10, MNG: 60, KOR: 12, VIJ: 22, BAH: 18, DLH: 12, JNP: 14, GUJ: 12, ETH: 14, MAL: 14, TEU: 8, LVO: 5, BRA: 6, SAX: 6, BAV: 5, PAL: 5, PAP: 5, FLO: 5, SAV: 6, GRA: 7, MOR: 7, TUN: 7, TLE: 5, CRI: 8, GOL: 12, KAZ: 9, OIR: 14, JAP: 8 };
  for (const n of alive(S)) {
    n.manpower = n.maxManpower * 0.8; n.treasury = Math.round(eu4 ? EU.eu4Treasury(S, n) ?? 50 : 50 + (n.income.gross || 0) * 12);
    const regs = eu4 ? EU.eu4Regiments(S, n) ?? 1 : ARMY_1444[n.tag] ?? Math.max(2, Math.round(forceLimit(S, n) * 0.6));
    if (!regs) continue;
    const cav = n.techGroup === 'nomadic' ? 0.5 : ['north_american', 'mesoamerican', 'andean'].includes(n.techGroup) ? 0 : 0.2;
    newArmy(S, n.tag, n.capital, Array.from({ length: regs }, (_, i) => ({ type: i < regs * cav ? 'cav' : 'inf', str: 1000, morale: 3 })));
  }
  // recompute this month's books with the armies in place (display only)
  const tr = Object.fromEntries(alive(S).map(n => [n.tag, n.treasury])); economyMonth(S); for (const n of alive(S)) n.treasury = tr[n.tag];
  // the Hundred Years War and the Ottoman crusade of 1444 are still on
  // (with the EU4 data both have ended: the Truce of Tours and the defeat at Varna leave truces in place)
  if (!eu4) {
  if (S.nations.FRA && S.nations.ENG) declareWar(S, 'FRA', 'ENG', 'claim');
  if (S.nations.HUN && S.nations.TUR) declareWar(S, 'HUN', 'TUR', 'holy_war');
  }
  missionsMonth(S); // open the first missions on day one
  S.popups = S.popups.filter(p => p.type !== 'info');
  log(S, 'The year is 1444. The world awaits.', null, true);
}

export function tick(S) {
  addDay(S.date); S.day++; invalidate(S);
  militaryDay(S); NV.navyDay(S);
  aiArmies(S); NV.aiFleets(S);
  // AI nations act on a staggered day of the month
  for (const n of alive(S)) if ((n.tag.charCodeAt(0) + n.tag.charCodeAt(1) * 3 + n.tag.charCodeAt(2)) % 28 + 1 === S.date.d) aiNationMonth(S, n);
  if (S.date.d === 1) {
    economyMonth(S); militaryMonth(S); diplomacyMonth(S); missionsMonth(S); eventsMonth(S); rulersMonth(S); religionMonth(S);
    for (const n of alive(S)) { SC.estatesMonth(S, n); SC.missionaryMonth(S, n); SC.diplomacyExtrasMonth(S, n); }
    RL.hreMonth(S); RL.papacyMonth(S); RL.mandateMonth(S); RL.rebelsMonth(S); RL.shogunMonth(S); RL.doomMonth(S); DC.decisionsMonth(S); NV.navyMonth(S); LG.lateMonth(S); ST.staticsMonth(S); DLC.dlcMonth(S); annexMonth(S); diplomatsMonth(S); buildingsMonth(S); ranksMonth(S); graceMonth(S); GV.governmentMonth(S); subjectWarsMonth(S);
    trustMonth(S);
    for (const n of alive(S)) { const fx = techFx(n); if (Object.keys(fx).length) addMod(S, n, 'Technology', 2, fx); }   // national bonuses of the technology levels reached
    if (S.date.m % 6 === 1) for (const n of alive(S)) SC.refreshIdeaMods(S, n);
    if (S.date.m % 3 === 1) coloniesMonth(S); // colonial nations: founded at five colonies in a region, then given each new one
    if (S.date.m === 1) { ideasYear(S); STATES.statesYear(S); SC.generalsYear(S); diplomacyYear(S); rankGreatPowers(S); pickRivals(S); historyYear(S); spawnsYear(S); heirsYear(S); LG.lateYear(S); ST.staticsYear(S); DLC.dlcYear(S); }
  }
}

// ---------------- player actions ----------------
export const coreCost = (S, n, p) => Math.floor(10 * Math.min(30, devOf(p)) * Math.max(0.2, 1 + mod(n, 'coreCost')) * (p.claims?.includes(n.tag) ? 0.9 : 1)); // EU4: 10 adm per development up to 30, claims −10%, discount capped at −80%
export const act = {
  develop(S, pid, cat) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own !== n.tag) return 'Not ours'; const c = devCost(p, n), k = ['adm', 'dip', 'mil'][cat]; if (n.pts[k] < c) return `Need ${c} ${k.toUpperCase()}`; n.pts[k] -= c; p.d[cat]++; return null; },
  build(S, pid, b) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own !== n.tag || !canBuild(n, p, b)) return 'Cannot build here yet'; const c = buildingCost(b, n); if (n.treasury < c) return `Need ${c} ducats`; startBuilding(S, n, p, b); log(S, `Construction of a ${BUILDINGS[b].name} has begun in ${p.name} (${buildMonths(b, n)} months).`, n.tag); return null; },
  cancelBuild(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (!p.building || p.building.owner !== n.tag) return 'Nothing is being built here'; n.treasury += Math.round(p.building.cost / 2); p.building = null; return null; },
  recruit(S, pid, type, count = 1) { const n = S.nations[S.player]; return recruit(S, n, pid, type, count) ? null : 'Cannot recruit (money, manpower, tech or location)'; },
  tech(S, cat) { const n = S.nations[S.player], c = techCost(S, n, cat); if (n.pts[cat] < c) return `Need ${c}`; n.pts[cat] -= c; n.tech[cat]++; return null; },
  stability(S) { const n = S.nations[S.player], c = Math.round((100 + 20 * Math.max(0, n.stab)) * (1 + mod(n, 'stabCost'))); if (n.stab >= 3) return 'Max'; if (n.pts.adm < c) return `Need ${c} ADM`; n.pts.adm -= c; n.stab++; return null; },
  move(S, armyId, pid) { const a = S.armies[armyId]; if (!a || a.owner !== S.player) return 'No army selected'; return moveArmy(S, a, pid) ? null : MIL.moveProblem(S, a, pid); },
  split(S, armyId) { const a = S.armies[armyId]; if (!a || a.regs.length < 2 || a.battle) return 'Cannot split'; const half = a.regs.splice(0, Math.floor(a.regs.length / 2)); newArmy(S, a.owner, a.loc, half); return null; },
  mergeHere(S, armyId) { const a = S.armies[armyId]; for (const b of Object.values(S.armies)) if (b !== a && b.owner === a.owner && b.loc === a.loc && !b.battle && !a.battle) { a.regs.push(...b.regs); delete S.armies[b.id]; } return null; },
  disband(S, armyId) { delete S.armies[armyId]; return null; },
  declareWar(S, tag) { if (RL.hreForbidsWar(S, S.player, tag)) return 'The Perpetual Public Peace forbids war between princes of the Empire'; if (RL.shogunForbidsWar(S, S.player, tag)) return 'The Shogun is strong: daimyos may not fight each other while his authority is 60 or more'; if (hasTruce(S, S.player, tag)) return 'We have a truce with them'; if (atWarWith(S, S.player, tag)) return 'Already at war'; declareWar(S, S.player, tag); return null; },
  ally(S, tag) { const n = S.nations[S.player]; if (n.allies.includes(tag)) { breakAlliance(S, S.player, tag); return null; } if (!aiAcceptsAlliance(S, S.player, tag)) return `${S.nations[tag].name} refuses.`; makeAlliance(S, S.player, tag); return null; },
  rival(S, tag) { const n = S.nations[S.player]; if (n.rivals.includes(tag)) n.rivals = n.rivals.filter(t => t !== tag); else { if (n.rivals.length >= 3) return 'Max 3 rivals'; n.rivals.push(tag); } return null; },
  fabricate(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (!p.own || p.own === n.tag || p.claims.includes(n.tag)) return 'Not possible'; { const e = claimReach(S, n, p); if (e) return e; } if (n.dipTasks?.some(t => t.kind === 'claim' && t.target === pid)) return 'A diplomat is already working on it'; { const e = sendDiplomat(S, n, 'claim', pid, 12 * Math.max(0.25, 1 + mod(n, 'fabricateTime'))); if (e) return e; } log(S, `A diplomat is fabricating a claim on ${p.name} (${Math.round(12 * Math.max(0.25, 1 + mod(n, 'fabricateTime')))} months).`, n.tag); return null; },
  colonize(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own) return 'Already owned'; if (colonistsOf(S, n) - coloniesActive(S, n.tag) <= 0) return 'No free colonist'; if (!p.adj.some(j => S.provinces[j].own === n.tag) && !provsOf(S, n.tag).some(id => S.provinces[id].coast && Math.hypot(S.provinces[id].ll[0] - p.ll[0], S.provinces[id].ll[1] - p.ll[1]) < 12 + n.tech.dip)) return 'Out of range'; return startColony(S, n, pid) ? null : 'Cannot colonize'; },
  completeMission(S, id) { const n = S.nations[S.player], m = treeOf(n).find(x => x.id === id); if (!m || !n.mOpen.includes(id) || !goalMet(S, n, m)) return 'Not yet'; completeMission(S, n, m); return null; },
  // peace: player is leader of a side
  peaceDemand(S, warId, ids) {
    const w = S.wars.find(x => x.id === warId); if (!w) return 'No war';
    const side = w.att[0] === S.player ? 'att' : w.def[0] === S.player ? 'def' : null; if (!side) return 'Only the war leader can negotiate';
    const full = buildDemand(S, w, side, 100);
    const chosen = full.provinces.filter(c => ids.includes(c.id)); const cost = chosen.reduce((s, c) => s + c.cost, 0);
    if (!acceptsPeace(S, w, side === 'att' ? 'def' : 'att', cost)) return 'They refuse these terms';
    makePeace(S, w, side, { provinces: chosen, cost }); return null;
  },
  // target: the enemy we negotiate with. The war leader may make a full peace with the enemy leader or a separate
  // peace with any other enemy; a member that is not the leader may only make a separate peace (white or conceding)
  peaceDeal(S, warId, provIds, itemKeys, concede, target) {
    const w = S.wars.find(x => x.id === warId); if (!w) return 'No war';
    const mySide = w.att.includes(S.player) ? 'att' : w.def.includes(S.player) ? 'def' : null; if (!mySide) return 'We are not in this war';
    const leader = (mySide === 'att' ? w.att[0] : w.def[0]) === S.player, enemyLeader = mySide === 'att' ? w.def[0] : w.att[0];
    target = target || enemyLeader;
    if (!leader || target !== enemyLeader) {
      // separate peace: the leaving realm is us (not leader) or the enemy member we target
      const leaving = leader ? target : S.player, winSide = leader ? mySide : (mySide === 'att' ? 'def' : 'att');
      if (!leader && !concede && (provIds.length || itemKeys.length)) return 'Only the war leader can make demands: offer concessions or a white peace to leave the war';
      const o = peaceOptions(S, w, winSide, [leaving]);
      const provinces = o.provinces.filter(c => provIds.includes(c.id)), items = o.items.filter(it => itemKeys.includes(it.type + ':' + (it.tag || 'x')));
      const cost = provinces.reduce((s, c) => s + c.cost, 0) + items.reduce((s, it) => s + it.cost, 0);
      if (cost > 100) return 'Terms cost more than 100% warscore';
      const conn = connectedDeal(S, provinces); if (conn) return conn;
      const wl = separateWillingness(S, w, leaving).willing;
      if (leader) { if (cost > Math.max(0, wl) && !(cost === 0 && wl >= -10)) return `${S.nations[leaving].name} refuses: it would give up to ${Math.max(0, wl)}%`; }
      else { const need = Math.max(0, Math.round(wl * 0.6)); if (cost < need) return `${S.nations[enemyLeader].name} wants at least ${need}% from us to let us go`; }
      return separatePeace(S, w, leaving, { provinces, items, cost });
    }
    const side = concede ? (mySide === 'att' ? 'def' : 'att') : mySide; // concede: the enemy is the winner
    const o = peaceOptions(S, w, side);
    const provinces = o.provinces.filter(c => provIds.includes(c.id)), items = o.items.filter(it => itemKeys.includes(it.type + ':' + (it.tag || 'x')));
    const cost = provinces.reduce((s, c) => s + c.cost, 0) + items.reduce((s, it) => s + it.cost, 0);
    if (!provinces.length && !items.length) return 'Choose at least one term';
    if (cost > 100) return 'Terms cost more than 100% warscore';
    { const conn = connectedDeal(S, provinces); if (conn) return conn; }
    if (concede) { const acc = peaceAcceptance(S, w, side, 0); if (cost < Math.min(100, Math.max(0, acc.ws)) * 0.6) return 'They want more than that'; }
    else if (!peaceAcceptance(S, w, side, cost).ok) return 'They refuse these terms';
    makePeace(S, w, side, { provinces, items, cost }); return null;
  },
  whitePeace(S, warId) { const w = S.wars.find(x => x.id === warId); if (!w) return 'No war'; const side = w.att[0] === S.player ? 'att' : 'def'; const ws = warScore(S, w) * (side === 'att' ? 1 : -1); if (ws < -20) return 'They are winning and refuse'; if (ws < 5 && (S.day - w.start) < 365) return 'Too early, they refuse'; makePeace(S, w, side, null); return null; },
  pickGroup: (S, id) => SC.pickGroup(S, S.nations[S.player], id),
  buyIdea: (S, id) => SC.buyIdea(S, S.nations[S.player], id),
  togglePolicy: (S, id) => SC.togglePolicy(S, S.nations[S.player], id),
  grant: (S, e, id) => SC.grantPrivilege(S, S.nations[S.player], e, id),
  revoke: (S, e, id) => SC.revokePrivilege(S, S.nations[S.player], e, id),
  support: (S, e) => SC.estateSupport(S, S.nations[S.player], e),
  improve: (S, tag) => SC.improveRelations(S, S.nations[S.player], tag),
  marry: (S, tag) => SC.royalMarriage(S, S.nations[S.player], tag),
  guarantee: (S, tag) => SC.guarantee(S, S.nations[S.player], tag),
  access: (S, tag) => SC.requestAccess(S, S.nations[S.player], tag),
  gift: (S, tag) => SC.sendGift(S, S.nations[S.player], tag),
  insult: (S, tag) => SC.insult(S, S.nations[S.player], tag),
  supportRebels: (S, tag) => SC.supportRebels(S, S.nations[S.player], tag),
  breakMarriage: (S, tag) => SC.breakMarriage(S, S.nations[S.player], tag),
  sacrifice: S => RL.greatSacrifice(S, S.nations[S.player]),
  vassalize: (S, tag) => SC.diploVassalize(S, S.nations[S.player], tag),
  reform: S => RL.passReform(S, S.nations[S.player]),
  curia: S => RL.investCuria(S, S.nations[S.player]),
  excommunicate: (S, tag) => RL.excommunicate(S, S.nations[S.player], tag),
  decision: (S, id) => DC.takeDecision(S, S.nations[S.player], id),
  buildShip: (S, pid, type, count = 1) => NV.buildShips(S, S.nations[S.player], pid, type, count),
  moveFleet: (S, fid, pid) => { const f = S.fleets[fid]; if (!f || f.owner !== S.player) return 'No fleet'; return NV.moveFleet(S, f, pid); },
  splitFleet: (S, fid) => { const f = S.fleets[fid]; if (!f || f.ships.length < 2 || f.battle) return 'Cannot split'; NV.newFleet(S, f.owner, f.loc, f.ships.splice(0, Math.floor(f.ships.length / 2))); return null; },
  mergeFleets: (S, fid) => { const f = S.fleets[fid]; for (const g of Object.values(S.fleets)) if (g !== f && g.owner === f.owner && g.loc === f.loc && !g.battle) { f.ships.push(...g.ships); delete S.fleets[g.id]; } return null; },
  scuttle: (S, fid) => { const f = S.fleets[fid]; if (f?.owner === S.player) delete S.fleets[fid]; return null; },
  takeLoan: S => ECO.takeLoan(S, S.nations[S.player]),
  reduceInflation: S => ECO.reduceInflation(S, S.nations[S.player]),
  mercantilism: S => ECO.promoteMercantilism(S, S.nations[S.player]),
  hreVote: (S, cand) => setElectorVote(S, S.player, cand),
  callToArms: (S, warId, ally, promise, favor) => callToArms(S, +warId, S.player, ally, { promise: !!promise, favor: !!favor }),
  seizeLand: S => LG.seizeLand(S, S.nations[S.player]),
  grantLand: (S, e) => LG.grantLand(S, S.nations[S.player], e),
  goldenEra: S => LG.startGoldenEra(S, S.nations[S.player]),
  faith: (S, id) => ST.setFaith(S, S.nations[S.player], id),
  dismantleHRE: S => RL.dismantleHRE(S, S.nations[S.player]),
  slacken: S => ST.slacken(S, S.nations[S.player]),
  drill: (S, id) => { const a = S.armies[id]; if (!a || a.owner !== S.player) return 'Not our army'; a.drilling = !a.drilling; return null; },
  focus: (S, c) => DLC.setFocus(S, S.nations[S.player], c === 'none' ? null : c),
  forcedMarch: (S, id) => DLC.forcedMarch(S, S.nations[S.player], id),
  tradeCompany: (S, pid) => DLC.toggleTradeCompany(S, S.nations[S.player], pid),
  provoke: (S, pid) => DLC.provokeRevolt(S, S.nations[S.player], pid),
  concentrate: (S, pid) => DLC.concentrateDev(S, S.nations[S.player], pid),
  raze: (S, pid) => DLC.raze(S, S.nations[S.player], pid),
  celestial: S => DLC.passCelestial(S, S.nations[S.player]),
  bull: (S, id) => DLC.issueBull(S, S.nations[S.player], id),
  defender: S => ST.becomeDefender(S, S.nations[S.player]),
  parliament: (S, id) => GV.startDebate(S, S.nations[S.player], id),
  bribe: (S, k) => GV.bribe(S, S.nations[S.player], k),
  seat: (S, pid) => GV.toggleSeat(S, S.nations[S.player], pid),
  govType: (S, id) => GV.changeGovType(S, S.nations[S.player], id),
  govForm: (S, to) => GV.changeGovForm(S, S.nations[S.player], to),
  militarize: S => ST.militarize(S, S.nations[S.player]),
  papal: (S, id) => RL.papalBuff(S, S.nations[S.player], id),
  repayLoan: S => { const n = S.nations[S.player], l = n.loans[0]; if (!l) return 'No loans'; if (n.treasury < l.amt) return `Needs ${l.amt} ducats`; n.treasury -= l.amt; n.loans.shift(); return null; },
  core(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own !== n.tag) return 'Not our province'; if (p.cores.includes(n.tag)) return 'Already a core'; if (p.coreProgress) return 'Already coring'; if (p.ctrl !== n.tag) return 'The province is occupied';
    const c = coreCost(S, n, p); if (n.pts.adm < c) return `Needs ${c} ADM`; n.pts.adm -= c; p.coreProgress = { tag: n.tag, months: 0 }; return null; },
  assault(S, pid) { const p = S.provinces[pid]; if (!p.siege || p.siege.by !== S.player) return 'Not our siege'; return MIL.assault(S, p, Object.values(S.armies).filter(a => a.loc === pid && a.owner === S.player)); },
  barrage(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (!p.siege || p.siege.by !== S.player) return 'Not our siege'; const bc = Math.round(50 * (1 - 0.5 * (n.professionalism || 0) / 100)); if (n.pts.mil < bc) return `Needs ${bc} military power`;
    if (p.siege.barraged) return 'Already barraged this siege'; n.pts.mil -= bc; p.siege.barraged = true; p.siege.breach = Math.min(3, (p.siege.breach || 0) + 1); p.siege.status += 1; return null; },
  mothball(S, pid) { const p = S.provinces[pid]; if (p.own !== S.player || !p.bld.fort) return 'No fortress here'; if (S.nations[S.player].atWar && !p.mothball) return 'Cannot mothball during a war';
    p.mothball = !p.mothball; invalidate(S); return null; },
  suppress(S, pid) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own !== n.tag) return 'Not our province'; if ((p.suppressUntil || 0) > S.day) return 'Already being suppressed'; const c = Math.round(10 + p.unrest * 6); if (n.pts.mil < c) return `Needs ${c} MIL`; n.pts.mil -= c; p.suppressUntil = S.day + 365 * 2; p.unrest = Math.max(0, p.unrest - 5); return null; },
  makeState: (S, k) => STATES.makeState(S, S.nations[S.player], k),
  revokeState: (S, k) => STATES.revokeState(S, S.nations[S.player], k),
  embrace: (S, inst) => ECO.embrace(S, S.nations[S.player], inst),
  merchant: (S, node, mode) => ECO.setMerchant(S, S.nations[S.player], node, mode),
  general: (S, armyId) => SC.recruitGeneral(S, S.nations[S.player], S.armies[armyId]),
  mercs(S, pid, count) { const n = S.nations[S.player], p = S.provinces[pid]; if (p.own !== n.tag || p.ctrl !== n.tag) return 'Must be our province'; const c = SC.mercCost(n, count); if (n.treasury < c) return `Need ${c} ducats`; n.treasury -= c; const regs = Array.from({ length: count }, (_, i) => ({ type: i % 4 === 3 ? 'cav' : 'inf', str: 1000, morale: 3, merc: true })); const ex = Object.values(S.armies).find(x => x.owner === n.tag && x.loc === pid && !x.battle); if (ex) ex.regs.push(...regs); else newArmy(S, n.tag, pid, regs); S._agg = null; return null; },
  missionary: (S, pid) => SC.sendMissionary(S, S.nations[S.player], pid),
  annex(S, tag) { const n = S.nations[S.player], T = S.nations[tag]; if (!T || T.subjectOf !== n.tag) return 'Not our subject'; if (['tributary', 'march', 'colony'].includes(T.subjectType)) return 'Tributaries and marches cannot be annexed';
    { const yrs = T.subjectType === 'union' ? 50 : 10; if ((T.subjectSince || 0) < yrs) return `They must be our ${T.subjectType === 'union' ? 'union partner' : 'subject'} for ${yrs} years`; } return startAnnex(S, n, tag); },
  cancelAnnex(S, tag) { const n = S.nations[S.player]; if (!n.annexes?.some(a => a.tag === tag)) return 'Not annexing them'; n.annexes = n.annexes.filter(a => a.tag !== tag); return null; },
  raiseRank: S => raiseRank(S, S.nations[S.player]),
  grace: (S, tag) => bestowGrace(S, S.nations[S.player], tag),
  demandUnlawful: (S, pid) => demandUnlawful(S, S.nations[S.player], pid),
  recallDiplomat(S, k) { const n = S.nations[S.player]; if (!n.dipTasks?.[k]) return 'No such mission'; n.dipTasks.splice(k, 1); return null; },
  answerPopup(S, popup, choice) {
    if (popup.type === 'event') resolveEvent(S, popup, choice);
    if (popup.type === 'peace') { const w = S.wars.find(x => x.id === popup.war); if (w && choice === 0) makePeace(S, w, popup.side, popup.demand); }
    if (popup.type === 'call' && choice === 0) { joinWar(S, popup.war, S.player, popup.side); if (popup.defendEmpire) defendedEmpire(S, S.nations[S.player]); }
    if (popup.type === 'call' && choice === 0 && popup.promise) { const w = S.wars.find(x => x.id === popup.war); if (w) (w.promised ||= {})[S.player] = true; }
    if (popup.type === 'call' && choice === 0 && popup.caller) addTrust(S, popup.caller, S.player, 5);
    if (popup.type === 'call' && choice === 1) { const w = S.wars.find(x => x.id === popup.war); if (w) refuseCall(S, w, S.player, popup.caller || (popup.side === 'att' ? w.att[0] : w.def[0]), popup.side === 'def', null); }
  },
};

// ---------------- save / load ----------------
export function serialize(S) {
  const { rng, dirty, byOwner, ...rest } = S;
  for (const k of Object.keys(rest)) if (k.startsWith('_')) delete rest[k]; // per-tick caches
  return JSON.stringify({ ...rest, rngState: rng.state() });
}
export function deserialize(json) {
  const S = JSON.parse(json);
  S.rng = makeRng(1); S.rng.setState(S.rngState); delete S.rngState;
  S.dirty = new Set(); indexOwners(S);
  return S;
}
