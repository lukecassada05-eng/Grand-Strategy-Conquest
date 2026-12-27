import { rankDiplomats } from './rank.js';
import { startCB } from './eu4start.js';
import { fortLevel } from './military.js';
import { ctaScore, addTrust, addFavors, favors, trust, personalityOf } from './alliances.js';
// Wars, call-to-arms, warscore, peace deals, aggressive expansion, coalitions,
// alliances, rivals, subjects, HRE, great power intervention.
import { CONFIG } from '../data/config.js';
import { km } from './util.js';
import { news } from './realms.js';
import { devOf, isLand, provsOf, log, setOwner, setCtrl, atWar, atWarWith, opinion, potentialStrength, alive, mod, distTags, subjectsOf, checkDeath, invalidate , armyAgg } from './core.js';

const D = CONFIG.diplomacy;
const yrs = y => Math.round(y * 365);

export function hasTruce(S, a, b) { return (S.nations[a]?.truces[b] || 0) > S.day; }

export function casusBelli(S, att, def) {
  { const A = S.nations[att], B = S.nations[def]; if (S.shogun && !S.shogun.unified && A?.daimyo && ((A.subjectType === 'appanage' && B?.subjectType === 'appanage' && A.subjectOf === B.subjectOf) || A.daimyo === B?.daimyo || (A.daimyo === def && S.shogun.authority < 40)) && S.shogun.authority < 80) return 'sengoku'; } // warring states: daimyos always have a reason to fight
  const A = S.nations[att], B = S.nations[def];
  const ids = provsOf(S, def);
  if (ids.some(id => S.provinces[id].cores.includes(att))) return 'reconquest';
  if (A.unionClaims?.includes(def) && (!B.subjectOf || B.subjectType === 'union')) return 'union_claim';
  if (A.flowerWars && B.techGroup === 'mesoamerican' && B.tag !== att) return 'flower_war';
  if (ids.some(id => S.provinces[id].claims.includes(att))) return 'claim';
  { const c = startCB(S, A, def); if (c) return c; } // casus belli held in 1444
  { const c = A.missionCBs?.[def]; if (c && c.until > S.day) return 'mission'; } // granted by a mission
  if (S.coalitions[def]?.includes(att) || S.coalitions[att]?.includes(def)) return 'coalition';
  const holy = { catholic: 'christian', orthodox: 'christian', protestant: 'christian', reformed: 'christian', coptic: 'christian', hussite: 'christian', sunni: 'muslim', shiite: 'muslim', ibadi: 'muslim' };
  if (holy[A.rel] && holy[B.rel] && holy[A.rel] !== holy[B.rel]) return 'holy_war';
  if (mod(A, 'holyWar') > 0 && A.rel !== B.rel && distTags(S, att, def) < 900) return 'holy_war'; // Deus Vult
  if (A.gov === 'tribal' && B.gov !== 'tribal' && A.techGroup === 'nomadic') return 'nomad';
  if (A.subjectOf === null && A.techGroup === 'western' && ['north_american', 'mesoamerican', 'andean', 'sub_saharan'].includes(B.techGroup) && S.date.y > 1490) return 'colonial';
  // Winds of Change casus belli
  const AMER = ['mesoamerican', 'andean', 'north_american'], euro = n => { const c = S.provinces[n.capital]?.ll; return c && c[0] > -11 && c[0] < 30 && c[1] > 35 && c[1] < 61; };
  if (AMER.includes(A.techGroup) && A.tech.mil >= 15 && euro(B) && ['western', 'eastern'].includes(B.techGroup)) return 'sunset_invasion';
  if (AMER.includes(A.techGroup) && A.tech.mil >= 15 && ['chinese', 'indian'].includes(B.techGroup)) return 'sunrise_invasion';
  if ((A.formed || []).includes('italy') && B.emperor) return 'dismantle_hre';
  if ((A.formed || []).includes('italy') && ['lombardy', 'north_italy', 'tuscany', 'rome', 'naples', 'sicily', 'emilia', 'savoy'].some(a => provsOf(S, def).some(id => (S.areas[a] || []).includes(id)))) return 'roman_ambition';
  if (A.tech.dip >= 23 && distTags(S, att, def) < 1500) return 'imperialism'; // global CB from diplomatic tech 23
  return null;
}

export function declareWar(S, att, def, cb = null) {
  const A = S.nations[att], B = S.nations[def];
  if (!A || !B || att === def || atWarWith(S, att, def)) return null;
  if (hasTruce(S, att, def)) return null; // truces cannot be broken
  cb = cb || casusBelli(S, att, def);
  if (!cb) { A.stab = Math.max(-3, A.stab - 2); A.prestige -= 10; A.warExhaustion = Math.min(20, (A.warExhaustion || 0) + 2); }   // EU4: −2 stability, +2 war exhaustion, +20 AE
  const w = { id: S.nextId++, name: `${A.name}–${B.name} War`, att: [att], def: [def], cb: cb || 'none', start: S.day, score: { A: 0, D: 0 }, tick: 0, promised: {} };
  S.wars.push(w); invalidate(S);
  // break alliances across the line
  A.allies = A.allies.filter(t => t !== def); B.allies = B.allies.filter(t => t !== att);
  // subjects and overlord
  const join = (side, tag) => { if (!tag || !S.nations[tag]?.alive || w.att.includes(tag) || w.def.includes(tag)) return; const n = S.nations[tag]; n.allies = n.allies.filter(t => !(side === 'att' ? w.def : w.att).includes(t)); w[side].push(tag); invalidate(S); };
  // tributaries fight their own wars; marches and vassals defend their overlord; appanages may fight each other
  const fights = t => S.nations[t]?.subjectType !== 'tributary';
  for (const s of subjectsOf(S, def)) if (fights(s) && !w.att.includes(s)) join('def', s);
  if (B.subjectOf && fights(def) && !w.att.includes(B.subjectOf)) join('def', B.subjectOf);
  for (const s of subjectsOf(S, att)) if (fights(s) && S.nations[s].subjectType !== 'march' && !w.def.includes(s)) join('att', s);
  // defensive allies
  // defensive allies are called at once; each weighs the call (trust, opinion, odds, distance, other wars)
  for (const t of B.allies.slice()) { if (w.att.includes(t) || w.def.includes(t) || hasTruce(S, t, att)) continue;
    if (t === S.player) { S.popups.push({ type: 'call', title: 'Call to Arms', text: `${B.name} calls us to defend against ${A.name}.`, war: w.id, side: 'def', tag: t, caller: def }); continue; }
    const c = ctaScore(S, t, def, att, true, { war: w });
    if (c.ok) { join('def', t); addTrust(S, def, t, 5); }
    else refuseCall(S, w, t, def, true, c); }
  // guarantors defend
  for (const g of Object.values(S.nations)) if (g.alive && g.guarantees?.includes(def) && !w.att.includes(g.tag) && !w.def.includes(g.tag) && g.tag !== S.player && S.rng() < 0.8) join('def', g.tag);
  // offensive allies (less reliable)
  // offensive allies: the AI calls them, promising land to those that border the target; the player calls its own
  // allies from the war panel (callToArms below)
  if (att !== S.player) for (const t of A.allies.slice()) { if (w.def.includes(t) || w.att.includes(t) || w.def.some(x => hasTruce(S, t, x))) continue;
    const promise = provsOf(S, def).some(id => S.provinces[id].adj.some(j => S.provinces[j]?.own === t));
    if (t === S.player) { S.popups.push({ type: 'call', title: 'Call to Arms', text: `${A.name} calls us to join its war on ${B.name}${promise ? ', and promises us land from it' : ''}.`, war: w.id, side: 'att', tag: t, caller: att, promise }); if (promise) w.promised[t] = true; continue; }
    const c = ctaScore(S, t, att, def, false, { promise, war: w });
    if (c.ok) { join('att', t); if (promise) w.promised[t] = true; addTrust(S, att, t, 3); } }
  // coalition against attacker
  if ((S.coalitions[att] || []).includes(def)) for (const t of S.coalitions[att]) if (t !== def && !w.att.includes(t) && !hasTruce(S, t, att)) join('def', t);
  // HRE: the emperor defends members from outsiders
  const emp = alive(S).find(n => n.emperor);
  if (emp && B.hre && !A.hre && emp.tag !== att && !w.def.includes(emp.tag) && !w.att.includes(emp.tag)) {
    if (emp.tag === S.player) S.popups.push({ type: 'call', title: 'Defend the Empire', text: `${A.name}, a foreign power, attacks ${B.name}, a prince of the Empire. As Emperor we are called to defend it. Answering wins +50 opinion with every prince and +100 with the electors.`, war: w.id, side: 'def', tag: emp.tag, defendEmpire: true });
    else { join('def', emp.tag); defendedEmpire(S, emp); } }
  // Japan: the Shogun defends its daimyos from attackers outside the shogunate (daimyo feuds are left to the Sengoku)
  const sg = S.shogun && S.nations[S.shogun.tag];
  if (sg?.alive && (B.daimyo === sg.tag || B.tag === sg.tag) && A.daimyo !== sg.tag && sg.tag !== att && !w.def.includes(sg.tag) && !w.att.includes(sg.tag)) {
    if (sg.tag === S.player) S.popups.push({ type: 'call', title: 'Defend the Shogunate', text: `${A.name}, from outside the shogunate, attacks our daimyo ${B.name}. As Shogun we are called to defend it.`, war: w.id, side: 'def', tag: sg.tag, caller: def });
    else join('def', sg.tag); }
  // every liege up the chain defends its subjects (personal unions included); tributaries are on their own
  for (let cur = B, guard = 0; cur.subjectOf && fights(cur.tag) && guard < 4; cur = S.nations[cur.subjectOf], guard++) { if (!S.nations[cur.subjectOf]) break; if (!w.att.includes(cur.subjectOf)) join('def', cur.subjectOf); }
  // great power intervention when a GP attacks a minor
  if (A.rank && A.rank <= 3 && (!B.rank || B.rank > 8)) for (const g of S.gp) { if (g === att || w.def.includes(g) || w.att.includes(g) || g === S.player) continue; const G = S.nations[g]; if (G.rivals.includes(att) && S.rng() < D.gpInterventionChance) { join('def', g); log(S, `${G.name} intervenes as a Great Power against ${A.name}.`, g, true); } }
  // opinion / AE for declaring
  for (const n of alive(S)) if (n.tag !== att && distTags(S, n.tag, att) < D.aeRadiusKm && !cb) n.ae[att] = (n.ae[att] || 0) + 20;
  const msg = `${A.name} declares war on ${B.name}${cb ? '' : ' without a casus belli'}.`;
  log(S, msg, att, true);
  if (w.def.includes(S.player) || w.att.includes(S.player)) S.popups.push({ type: 'info', title: 'War!', text: `${msg} ${w.att.length > 1 ? 'Joining them: ' + w.att.slice(1).map(t => S.nations[t].name).join(', ') + '. ' : ''}${w.def.length > 1 ? 'Defending: ' + w.def.slice(1).map(t => S.nations[t].name).join(', ') + '.' : ''}` });
  A.ai.lastWar = S.day;
  return w;
}
// an ally that turns down a call: a defensive refusal ends the alliance and costs prestige (EU4), and either way
// the caller trusts it less
export function refuseCall(S, w, ally, caller, defensive, c) {
  const A = S.nations[ally], C = S.nations[caller]; if (!A || !C) return;
  addTrust(S, caller, ally, defensive ? -20 : -5);
  if (defensive) { breakAlliance(S, ally, caller); A.prestige = Math.max(-100, A.prestige - 25); }
  const why = c?.reasons?.filter(r => r.v < 0).sort((a, b) => a.v - b.v).slice(0, 2).map(r => r.text.toLowerCase()).join(', ');
  log(S, `${A.name} refuses ${C.name}'s call to arms${why ? ` (${why})` : ''}${defensive ? ' and the alliance ends' : ''}.`, ally, caller === S.player || ally === S.player);
}
// the player (or a war leader) calls an ally into a war: optionally promising land or calling in favours
export function callToArms(S, warId, caller, ally, opts = {}) {
  const w = S.wars.find(x => x.id === warId); if (!w) return 'No such war';
  const side = w.att.includes(caller) ? 'att' : w.def.includes(caller) ? 'def' : null; if (!side) return 'We are not in that war';
  if (w[side][0] !== caller) return 'Only the war leader can call allies';
  const A = S.nations[ally]; if (!A?.alive || !S.nations[caller].allies.includes(ally)) return 'Not our ally';
  if (w.att.includes(ally) || w.def.includes(ally)) return 'Already in the war';
  if ((w.called ||= {})[ally]) return 'Already called; they refused';
  const enemy = side === 'att' ? w.def[0] : w.att[0], defensive = side === 'def';
  const c = ctaScore(S, ally, caller, enemy, defensive, { ...opts, war: w }); w.called[ally] = true;
  if (opts.favor && favors(S, caller, ally) >= 10) addFavors(S, caller, ally, -10);
  if (!c.ok) { refuseCall(S, w, ally, caller, defensive, c); return `${A.name} refuses: ${c.reasons.filter(r => r.v < 0).map(r => r.text).join(', ')}`; }
  joinWar(S, warId, ally, side); if (opts.promise && !defensive) w.promised[ally] = true; addTrust(S, caller, ally, 5);
  log(S, `${A.name} answers ${S.nations[caller].name}'s call to arms in the ${w.name}.`, ally, true);
  return null;
}
export function joinWar(S, warId, tag, side) { const w = S.wars.find(x => x.id === warId); if (!w || w.att.includes(tag) || w.def.includes(tag)) return; w[side].push(tag); invalidate(S); const n = S.nations[tag]; n.allies = n.allies.filter(t => !(side === 'att' ? w.def : w.att).includes(t)); }

export function addWarScore(S, winner, loser, pts) {
  for (const w of S.wars) {
    if (w.att.includes(winner) && w.def.includes(loser)) w.score.A = Math.min(D.battleCap ?? CONFIG.military.battleWarscoreCap, w.score.A + pts);
    else if (w.def.includes(winner) && w.att.includes(loser)) w.score.D = Math.min(CONFIG.military.battleWarscoreCap, w.score.D + pts);
  }
}

// warscore from the attacker's side (-100..100)
export function warScore(S, w) {
  let attDev = 0, defDev = 0, occAtt = 0, occDef = 0;
  const A = new Set(w.att), Dd = new Set(w.def);
  for (const p of S.provinces) {
    if (!isLand(p) || !p.own) continue;
    const d = devOf(p);
    if (A.has(p.own)) { attDev += d; if (Dd.has(p.ctrl)) occAtt += d; }
    else if (Dd.has(p.own)) { defDev += d; if (A.has(p.ctrl)) occDef += d; }
  }
  const occ = (occDef / Math.max(defDev, 1) - occAtt / Math.max(attDev, 1)) * 100;
  // battles count for at most 40%, the ticking war goal for 25%; holding all enemy land for five years wins the war
  if (w.fullOcc && S.day - w.fullOcc.since >= 1826) return w.fullOcc.side === 'att' ? 100 : -100;
  return Math.max(-100, Math.min(100, occ * 1.1 + Math.max(-40, Math.min(40, w.score.A - w.score.D)) + Math.max(-25, Math.min(25, w.tick))));
}

// does `tag` border p, or own a coast on a sea zone that p also touches?
const CB_COST = cb => cb === 'reconquest' || cb === 'holy_war' || cb === 'imperialism' ? 0.75 : cb === 'nationalism' ? 0.5 : 1;
export function canReach(S, p, tag, cache = new Map()) {
  if (p.adj.some(j => S.provinces[j]?.own === tag)) return true;
  if (!p.coast) return false;
  let z = cache.get(tag);
  if (!z) { z = new Set(); for (const id of provsOf(S, tag)) { const q = S.provinces[id]; if (q.coast) for (const j of q.adj) if (S.provinces[j]?.k === 's') z.add(j); } cache.set(tag, z); }
  return p.adj.some(j => z.has(j));
}
export function provinceCost(S, p, loserSideDev) { return Math.max(1, Math.round(Math.max(devOf(p) / Math.max(loserSideDev, 1) * 100 * 0.8, devOf(p) * 0.55) + 1)); }

// Build the AI's peace demand for `winnerSide` ('att'|'def'). Returns {provinces:[{id, to}], cost}
export function buildDemand(S, w, winnerSide, budget, only = null) {
  const win = new Set(winnerSide === 'att' ? w.att : w.def), lose = only || (winnerSide === 'att' ? w.def : w.att);
  const loserDev = lose.reduce((s, t) => s + (S.nations[t]?.dev || 0), 0);
  const cands = [], seas = new Map();
  const leader = winnerSide === 'att' ? w.att[0] : w.def[0];
  for (const t of lose) for (const id of provsOf(S, t)) {
    const p = S.provinces[id];
    const occ = win.has(p.ctrl);
    // a province can only go to a realm that borders it, or reaches it over the same sea zone
    const ok = x => canReach(S, p, x, seas);
    // the occupier takes what it holds; otherwise the leader (or an ally with a claim or core). Whether it is
    // connected to the receiver's land, or to other land taken in this deal, is checked below
    const to = occ && S.nations[p.ctrl]?.alive ? p.ctrl : [leader, ...win].find(x => occ || p.claims.includes(x) || p.cores.includes(x) || ok(x));
    if (!to) continue;
    const want = (p.claims.includes(to) ? 3 : 0) + (p.cores.includes(to) ? 4 : 0) + (p.adj.some(j => S.provinces[j].own === to) ? 2 : 0) + devOf(p) / 10 + (occ ? 1 : 0);
    cands.push({ id, to, want, cost: Math.max(1, Math.round(provinceCost(S, p, loserDev) * (occ ? 1 : 1.5) * (1 + mod(S.nations[leader] || { mods: [] }, 'warscoreCost')) * CB_COST(w.cb))) });
  }
  cands.sort((a, b) => b.want / b.cost - a.want / a.cost);
  // keep borders sensible: take land next to the receiver's realm (or next to land already taken in this deal);
  // across the sea only coasts within ~600 km of the receiver's own land
  const km = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]) * 111;
  const near = new Map(); const nearOwn = (id, to) => { const k = id + ':' + to; if (!near.has(k)) { const ll = S.provinces[id].ll; near.set(k, provsOf(S, to).some(j => km(S.provinces[j].ll, ll) < 600)); } return near.get(k); };
  const taken = new Map(); const out = []; let cost = 0, grew = true;
  while (grew) { grew = false;
    for (const c of cands) { if (taken.has(c.id) || cost + c.cost > budget) continue; const p = S.provinces[c.id];
      const touches = p.adj.some(j => S.provinces[j]?.own === c.to || taken.get(j) === c.to);
      if (!touches && !(p.coast && nearOwn(c.id, c.to))) continue;
      out.push(c); taken.set(c.id, c.to); cost += c.cost; grew = true; break; } }
  return { provinces: out, cost };
}

// willingness of losing side's leader to accept a demand
export function acceptsPeace(S, w, loserSide, cost) {
  const ws = warScore(S, w) * (loserSide === 'def' ? 1 : -1); // from winner's perspective
  const L = S.nations[loserSide === 'att' ? w.att[0] : w.def[0]];
  const years = (S.day - w.start) / 365;
  let willing = ws + (L?.warExhaustion || 0) * 1.5 + Math.max(0, years - 2) * 2;
  // a realm whose capital still stands is far less willing to give up land
  if (L && ws < 80) { const cap = S.provinces[L.capital]; const W2 = new Set(loserSide === 'att' ? w.def : w.att); if (cap && !W2.has(cap.ctrl)) willing -= 30; }
  // a loser whose army still outnumbers the winner's will not give up land until it is truly beaten
  const W = S.nations[loserSide === 'att' ? w.def[0] : w.att[0]];
  if (L && W && ws < 60) { const a = armyAgg(S).get(L.tag), b = armyAgg(S).get(W.tag); const men = e => e ? e.inf + e.cav + e.art : 0;
    if (men(a) > men(b) * 1.2 && L.manpower > L.maxManpower * 0.25) return false; }
  return willing >= cost;
}

// aggressive expansion that observer n gains against taker for taking province p (×1.5 for land of the Empire, seen by princes)
// aggressive expansion on an observer (EU4 1.37, Formulas & Core Mechanics §13): development (up to 30) × 0.6 per
// province taken × the casus belli (conquest 100%, imperialism and holy war 75%, reconquest 25%) × (1 + AE impact)
// × the observer's view: same religion +50%, other religious group −50%; same culture +50%; both in the Empire
// +50%; falling off with distance; an ally feels two thirds of it, a subject a tenth
const RGROUP = { catholic: 'c', protestant: 'c', reformed: 'c', orthodox: 'c', coptic: 'c', hussite: 'c', sunni: 'm', shiite: 'm', ibadi: 'm' };
export function aeFor(S, n, taker, p, from, cb) {
  const T = S.nations[taker]; if (!T || n.tag === taker) return 0;
  const d = km(S.provinces[n.capital].ll, p.ll); if (d > D.aeRadiusKm) return 0;
  const cbm = cb === 'reconquest' ? 0.25 : ['holy_war', 'imperialism'].includes(cb) ? 0.75 : cb === 'nationalism' ? 0.5 : 1;
  const rel = n.rel === T.rel ? 1.5 : RGROUP[n.rel] && RGROUP[n.rel] === RGROUP[T.rel] ? 1 : 0.5;
  const cul = n.culture && p.cul && n.culture === p.cul ? 1.5 : 1;
  const hre = n.hre && p.hreLand ? 1.5 : 1;
  const dist = 1 - Math.min(400, Math.round(d / 100) * 100 / 3) / 400 * 0.75;   // falls off with distance, rounded to 100s
  let ae = Math.min(30, devOf(p)) * 0.6 * cbm * rel * cul * hre * dist * Math.max(0.1, 1 + mod(T, 'ae'));
  if (n.allies.includes(taker)) ae *= 2 / 3;
  if (n.subjectOf === taker) ae *= 0.1;
  return ae;
}
export function aePreview(S, w, winnerSide, items) {
  const winners = winnerSide === 'att' ? w.att : w.def, total = new Map();
  for (const it of items) if (it.type === 'prov' || !it.type) { const p = S.provinces[it.id]; for (const n of alive(S)) { if (winners.includes(n.tag)) continue; const a = aeFor(S, n, it.to, p, p.own, w.cb); if (a > 0.05) total.set(n.tag, (total.get(n.tag) || 0) + a); } }
  return [...total].sort((a, b) => b[1] - a[1]);
}
export function makePeace(S, w, winnerSide, demand) {
  const winners = winnerSide === 'att' ? w.att : w.def, losers = winnerSide === 'att' ? w.def : w.att;
  const takers = new Set();
  for (const { id, to } of demand?.provinces || []) {
    const p = S.provinces[id]; const from = p.own; const target = S.nations[to]?.alive ? to : winners[0];
    setOwner(S, id, target); takers.add(target);
    // aggressive expansion
    for (const n of alive(S)) { if (winners.includes(n.tag)) continue; const ae = aeFor(S, n, target, p, from, w.cb); if (ae > 0) n.ae[target] = (n.ae[target] || 0) + ae; }
    if (S.doom && S.doom[target] !== undefined) S.doom[target] = Math.max(0, S.doom[target] - 5); // conquest feeds the gods
  }
  // other terms: gold, vassalisation, personal union, release
  const W0 = S.nations[winners[0]], L0 = S.nations[losers[0]];
  for (const it of demand?.items || []) {
    if (it.type === 'gold' && L0) { const g = Math.min(Math.max(0, L0.treasury), it.amt); L0.treasury -= g; W0.treasury += g; }
    if (it.type === 'vassal' && S.nations[it.tag]?.alive) { const T = S.nations[it.tag]; T.subjectOf = W0.tag; T.subjectType = 'vassal'; T.subjectSince = 0; T.allies = []; }
    if (it.type === 'union' && S.nations[it.tag]?.alive) { const T = S.nations[it.tag]; T.subjectOf = W0.tag; T.subjectType = 'union'; T.subjectSince = 0; T.allies = []; log(S, `${W0.name} has enforced a personal union over ${T.name}.`, W0.tag, true); }
    if (it.type === 'release') { const T = S.nations[it.tag]; const ids = provsOf(S, L0.tag).filter(id => S.provinces[id].cores.includes(it.tag)); if (T && ids.length) { for (const id of ids) setOwner(S, id, it.tag); T.alive = true; T.capital = ids[0]; T.subjectOf = null; T.subjectType = null; T.treasury = 20; } }
  }
  // forcing a vassal (0.5 per development) or a union (0.2) also alarms the neighbours (EU4)
  for (const it of demand?.items || []) if ((it.type === 'vassal' || it.type === 'union') && S.nations[it.tag]) { const T = S.nations[it.tag], cap = S.provinces[T.capital], k = it.type === 'vassal' ? 0.5 / 0.6 : 0.2 / 0.6;
    for (const n of alive(S)) { if (winners.includes(n.tag) || n.tag === it.tag) continue; const ae = aeFor(S, n, W0.tag, { ...cap, d: [Math.min(30, T.dev), 0, 0] }, T.tag, w.cb) * k; if (ae > 0) n.ae[W0.tag] = (n.ae[W0.tag] || 0) + ae; } }
  // allies promised land and given none trust the war leader less
  if (w.promised) for (const t of Object.keys(w.promised)) if (winners.includes(t) && !(demand?.provinces || []).some(x => x.to === t)) { addTrust(S, t, winners[0], -20); log(S, `${S.nations[t]?.name} was promised land by ${W0?.name} and received none.`, t, t === S.player || winners[0] === S.player); }
  for (const t of winners.slice(1)) if (S.nations[t] && S.nations[winners[0]]) addTrust(S, winners[0], t, 5);
  // restore control everywhere
  for (const t of [...winners, ...losers]) for (const id of provsOf(S, t)) { setCtrl(S, id, t); S.provinces[id].siege = null; }
  // truces & exhaustion & prestige
  for (const t of [...w.att, ...w.def]) if (S.nations[t]) S.nations[t].ai.lastPeace = S.day;
  const truceY = 5 + 0.1 * Math.min(100, demand?.cost || 0); // 5 years after a white peace, 15 after taking 100% warscore
  for (const a of winners) for (const b of losers) { if (!S.nations[a] || !S.nations[b]) continue; S.nations[a].truces[b] = S.day + yrs(truceY); S.nations[b].truces[a] = S.day + yrs(truceY); }
  for (const t of winners) { const n = S.nations[t]; if (n) n.prestige = Math.min(100, n.prestige + 5 + (demand?.cost || 0) / 10); }
  for (const t of losers) { const n = S.nations[t]; if (n) { n.prestige -= 5; n.stab = Math.max(-3, n.stab - (demand?.cost > 40 ? 1 : 0)); } }
  S.wars = S.wars.filter(x => x !== w); invalidate(S);
  // armies standing in now-foreign land go home
  for (const a of Object.values(S.armies)) { const p = S.provinces[a.loc]; if (p.own && p.own !== a.owner && !a.owner.startsWith('REB')) { const n = S.nations[a.owner]; if (n && !n.allies.includes(p.own) && !atWarWith(S, a.owner, p.own)) { a.loc = n.capital; a.path = []; a.retreat = false; } } }
  for (const t of losers) checkDeath(S, t);
  const W = S.nations[winners[0]], L = S.nations[losers[0]];
  const extra = (demand?.items || []).map(it => it.type === 'gold' ? `${it.amt} ducats` : it.type === 'vassal' ? `the vassalage of ${S.nations[it.tag]?.name}` : it.type === 'union' ? `a personal union over ${S.nations[it.tag]?.name}` : it.type === 'release' ? `the release of ${S.nations[it.tag]?.name}` : '').filter(Boolean);
  const txt = demand?.provinces?.length || extra.length ? `${W?.name} won the ${w.name}${demand?.provinces?.length ? `, taking ${demand.provinces.length} province${demand.provinces.length > 1 ? 's' : ''}` : ''}${extra.length ? `${demand?.provinces?.length ? ' and' : ','} gaining ${extra.join(', ')}` : ''}.` : `The ${w.name} ended in a white peace.`;
  log(S, txt, winners[0], true);
  if ([...winners, ...losers].includes(S.player)) S.popups.push({ type: 'info', title: 'Peace', text: txt });
}

// ---------- monthly diplomacy upkeep ----------
export function diplomacyMonth(S) {
  // war upkeep: exhaustion, ticking warscore, auto-ends
  for (const w of S.wars.slice()) {
    if (!w.att.length || !w.def.length || !S.nations[w.att[0]]?.alive || !S.nations[w.def[0]]?.alive) { S.wars = S.wars.filter(x => x !== w); invalidate(S); for (const t of [...w.att, ...w.def]) if (S.nations[t]) for (const id of provsOf(S, t)) setCtrl(S, id, t); continue; }
    for (const t of [...w.att, ...w.def]) { const n = S.nations[t]; if (n) n.warExhaustion = Math.max(0, Math.min(20, n.warExhaustion + 0.05 + (provsOf(S, t).some(id => S.provinces[id].ctrl !== t) ? 0.1 : 0) + mod(n, 'warExhaustion'))); }
    // ticking warscore (max ±25): +1 a month for holding the enemy leader's capital, +0.25 for each enemy fort
    // (level 2+) held; the defender ticks back the same way; with nothing held it drifts toward zero
    { const A = new Set(w.att), D = new Set(w.def); let t = 0;
      const dl = S.nations[w.def[0]], al = S.nations[w.att[0]];
      if (dl && A.has(S.provinces[dl.capital]?.ctrl)) t += 1; if (al && D.has(S.provinces[al.capital]?.ctrl)) t -= 1;
      for (const p of S.provinces) { if (!p || p.k !== 'l' || !p.own || fortLevel(S, p) < 2) continue; if (D.has(p.own) && A.has(p.ctrl)) t += 0.25; else if (A.has(p.own) && D.has(p.ctrl)) t -= 0.25; }
      w.tick = t ? Math.max(-25, Math.min(25, w.tick + t)) : w.tick - Math.sign(w.tick) * Math.min(Math.abs(w.tick), 0.5); }
    { // full occupation timer
      let dd = 0, od = 0, ad = 0, oa = 0; const A = new Set(w.att), B = new Set(w.def);
      for (const p of S.provinces) { if (!isLand(p) || !p.own) continue; const v = devOf(p); if (B.has(p.own)) { dd += v; if (A.has(p.ctrl)) od += v; } else if (A.has(p.own)) { ad += v; if (B.has(p.ctrl)) oa += v; } }
      const side = dd && od >= dd * 0.999 ? 'att' : ad && oa >= ad * 0.999 ? 'def' : null;
      if (!side) w.fullOcc = null; else if (!w.fullOcc || w.fullOcc.side !== side) w.fullOcc = { side, since: S.day }; }
    // very long stalemates end
    if (S.day - w.start > yrs(12) && Math.abs(warScore(S, w)) < 15 && ![...w.att, ...w.def].includes(S.player)) makePeace(S, w, 'att', null);
  }
  for (const n of alive(S)) {
    for (const k in n.ae) { n.ae[k] -= D.aeDecayPerYear / 12 * (1 + mod(n, 'improveRelations') + Math.max(0, n.prestige) / 200); if (n.ae[k] <= 0 || !S.nations[k]?.alive) delete n.ae[k]; }
    for (const k in n.truces) if (n.truces[k] < S.day) delete n.truces[k];
  }
}

export function diplomacyYear(S) {
  // coalitions
  S.coalitions = {};
  for (const t of alive(S)) {
    const leaderPenalty = t.rank === 1 ? 10 : 0;
    const members = alive(S).filter(n => n.tag !== t.tag && (n.ae[t.tag] || 0) >= D.coalitionThreshold - leaderPenalty && opinion(S, n.tag, t.tag) < 0 && !hasTruce(S, n.tag, t.tag) && !n.allies.includes(t.tag) && n.subjectOf !== t.tag && !n.subjectOf).map(n => n.tag);
    if (members.length >= D.coalitionMin) {
      S.coalitions[t.tag] = members;
      for (const m of members) S.nations[m].allies = S.nations[m].allies.filter(x => x !== t.tag);
      if (t.tag === S.player || members.includes(S.player)) S.popups.push({ type: 'info', title: 'Coalition', text: `A coalition has formed against ${t.name}: ${members.map(m => S.nations[m].name).join(', ')}.` });
    }
  }
  // subjects: the AI annexes them over time (see below)
  for (const n of alive(S)) {
    if (!n.subjectOf) continue; n.subjectSince = (n.subjectSince || 0) + 1;
    const o = S.nations[n.subjectOf]; if (!o?.alive) { n.subjectOf = null; continue; }
    if (o.tag === S.player || n.tag === S.player) continue;
    if (['tributary', 'march', 'colony'].includes(n.subjectType)) continue; // colonial nations cannot be annexed
    // AI overlords want their subjects: vassals and appanages after 10 years, personal unions after 50 (EU4 rules)
    const limit = n.subjectType === 'union' ? 50 : 10;
    // steadier, like EU4's AI: one annexation at a time, not every year, and large vassals are kept as vassals for longer
    const big = n.dev > o.dev * 0.35 ? 2 : 1;
    if (n.subjectSince >= limit * big && !atWar(S, o.tag) && freeDiplomats(o) > 0 && o.pts.dip > 60 && !(o.annexes?.length) && S.rng() < 0.4) startAnnex(S, o, n.tag);
  }
}

export function integrate(S, overlord, subject) {
  const O = S.nations[overlord], N = S.nations[subject]; if (!O || !N) return;
  for (const id of provsOf(S, subject)) { setOwner(S, id, overlord); const p = S.provinces[id]; if (!p.cores.includes(overlord)) p.cores.push(overlord); p.coreProgress = null; }
  for (const a of Object.values(S.armies)) if (a.owner === subject) a.owner = overlord;
  log(S, `${O.name} has integrated ${N.name}.`, overlord, true);
  checkDeath(S, subject);
}

export function makeAlliance(S, a, b) { const A = S.nations[a], B = S.nations[b]; if (!A.allies.includes(b)) A.allies.push(b); if (!B.allies.includes(a)) B.allies.push(a); }
export function breakAlliance(S, a, b) { S.nations[a].allies = S.nations[a].allies.filter(t => t !== b); S.nations[b].allies = S.nations[b].allies.filter(t => t !== a); }

// alliance acceptance (EU4 Diplomacy PDF): attitude (friendly or protective +50, threatened +20, neutral −20,
// hostile −100), rivalry or a subject on either side −1000, common rival +10, royal marriage +10, trust (none below 30),
// relative strength, diplomatic reputation and distance
export function aiAcceptsAlliance(S, from, to) {
  const F = S.nations[from], T = S.nations[to];
  if (T.allies.length >= D.maxAllies + (T.rank && T.rank <= 8 ? 1 : 0) + mod(T, 'allies') || atWarWith(S, from, to)) return false;
  if (T.rivals.includes(from) || F.rivals.includes(to) || F.subjectOf || T.subjectOf) return false;
  if (trust(S, to, from) < 30) return false;
  const op = opinion(S, to, from);
  const threatened = alive(S).some(x => x.tag !== from && (T.ae?.[x.tag] || 0) >= 25 && potentialStrength(S, x.tag) > potentialStrength(S, to));
  let v = op >= 100 ? 50 : op >= 50 ? 20 : op <= -50 ? -100 : -20;
  if (threatened) v += 20;
  if (F.rivals.some(r => T.rivals.includes(r))) v += 10;
  if (T.marriages?.includes(from)) v += 10;
  v += (trust(S, to, from) - 50) / 2;
  v += Math.min(30, potentialStrength(S, from) / Math.max(1, potentialStrength(S, to)) * 20);
  v += mod(F, 'diploRep') * 10 - distTags(S, from, to) / 60 + personalityOf(T).ally;
  return v > 0;
}

// Imperial elections (EU4): every elector backs a candidate at all times (shown in the Empire window), and the
// candidate with most votes when the Emperor dies is elected. Candidates: Catholic monarchies of the Empire that
// are not subjects. Electors may not vote for themselves. The player, when an elector, chooses their own vote.
export const imperialCandidates = S => alive(S).filter(n => n.hre && !n.subjectOf && n.gov === 'monarchy' && n.rel === 'catholic');
export function electorScore(S, e, c) {
  let v = opinion(S, e.tag, c.tag) + c.dev / 10 + Math.max(0, c.prestige) / 4;
  if (e.allies.includes(c.tag)) v += 50;
  if (e.marriages?.includes(c.tag)) v += 25;
  if (e.subjectOf === c.tag) v += 100;
  if (e.rivals?.includes(c.tag) || c.rivals?.includes(e.tag)) v -= 100;
  if (atWarWith(S, e.tag, c.tag)) v -= 200;
  if (c.emperor) v += (S.hre?.ia || 0) / 2;          // a strong incumbent keeps the electors' loyalty
  if (c.rel !== e.rel) v -= 50;
  if (c.tag === 'HAB' && S.historyMode !== 'free' && S.date.y < 1740) v += 60;
  return v;
}
export function electorVotesFor(S) {
  S.hre ||= { ia: 30, reforms: [] }; S.hre.votes ||= {};
  const cands = imperialCandidates(S), V = S.hre.votes;
  for (const e of alive(S).filter(n => n.elector && n.hre)) {
    const ok = c => c.tag !== e.tag;
    if (e.tag === S.player && V[e.tag] && cands.some(c => c.tag === V[e.tag] && ok(c))) continue;   // the player's choice stands
    let best = null, bv = -1e9;
    for (const c of cands) if (ok(c)) { const v = electorScore(S, e, c); if (v > bv) { bv = v; best = c.tag; } }
    V[e.tag] = best;
  }
  for (const t of Object.keys(V)) if (!S.nations[t]?.alive || !S.nations[t].elector) delete V[t];
  const tally = {}; for (const c of Object.values(V)) if (c) tally[c] = (tally[c] || 0) + 1;
  return tally;
}
export function setElectorVote(S, voter, cand) {
  const e = S.nations[voter]; if (!e?.elector) return 'Only electors vote';
  if (cand === voter) return 'Electors may not vote for themselves';
  if (!imperialCandidates(S).some(c => c.tag === cand)) return 'Not an eligible candidate (a Catholic monarchy of the Empire, not a subject)';
  S.hre ||= { ia: 30, reforms: [] }; (S.hre.votes ||= {})[voter] = cand; return null;
}
export function emperorElection(S) {
  const cands = imperialCandidates(S); if (!cands.length) return;
  const tally = electorVotesFor(S);
  const prev = alive(S).find(n => n.emperor)?.tag;
  let winner = Object.entries(tally).sort((a, b) => b[1] - a[1] || (b[0] === prev) - (a[0] === prev) || S.nations[b[0]].dev - S.nations[a[0]].dev)[0]?.[0];
  if (!winner || !S.nations[winner]?.alive) winner = (cands.find(c => c.tag === prev) || cands.sort((a, b) => b.dev - a.dev)[0]).tag;
  for (const n of alive(S)) n.emperor = n.tag === winner;
  const k = tally[winner] || 0, tot = Object.values(tally).reduce((a, b) => a + b, 0);
  if (prev) news(S, 'A New Emperor', `The electors have chosen ${S.nations[winner].name} as Holy Roman Emperor (${k} of ${tot} votes).`, winner); else log(S, `${S.nations[winner].name} has been elected Holy Roman Emperor.`, winner, true);
}

// ---------- peace negotiation (EU4-style: pick terms, see the warscore cost and the AE) ----------
export function peaceOptions(S, w, side, only = null) {
  const lose = only || (side === 'att' ? w.def : w.att), L = S.nations[lose[0]], W = S.nations[side === 'att' ? w.att[0] : w.def[0]];
  const loserDev = lose.reduce((s, t) => s + (S.nations[t]?.dev || 0), 0);
  const provs = buildDemand(S, w, side, 1e9, only).provinces;
  const items = [];
  if (L && L.treasury > 20) items.push({ type: 'gold', amt: Math.round(L.treasury * 0.5), cost: 10, label: `Take ${Math.round(L.treasury * 0.5)} ducats` });
  for (const t of lose) { const T = S.nations[t]; if (!T?.alive || T.subjectOf) continue;
    const share = T.dev / Math.max(1, loserDev);
    if (W && T.dev < W.dev * 0.75 && T.gov !== 'tribal') items.push({ type: 'vassal', tag: t, cost: Math.round(40 + 60 * share), label: `Make ${T.name} our vassal` });
    if (W && w.cb === 'union_claim' && t === lose[0] && T.gov === 'monarchy' && W.gov === 'monarchy') items.push({ type: 'union', tag: t, cost: 60, label: `Enforce a personal union over ${T.name}` });
    // release nations whose cores the loser holds
    const rel = new Set(); for (const id of provsOf(S, t)) for (const c of S.provinces[id].cores) if (c !== t && S.nations[c] && !S.nations[c].alive) rel.add(c);
    for (const c of rel) items.push({ type: 'release', tag: c, cost: 15, label: `Release ${S.nations[c].name}` });
  }
  return { provinces: provs, items, warscore: warScore(S, w) * (side === 'att' ? 1 : -1) };
}
export function peaceAcceptance(S, w, side, cost) {
  const ws = warScore(S, w) * (side === 'att' ? 1 : -1);
  const L = S.nations[side === 'att' ? w.def[0] : w.att[0]], years = (S.day - w.start) / 365;
  let willing = ws + (L?.warExhaustion || 0) * 1.5 + Math.max(0, years - 2) * 2;
  const W = new Set(side === 'att' ? w.att : w.def), cap = L && S.provinces[L.capital];
  const capitalHeld = cap && W.has(cap.ctrl); if (L && ws < 80 && !capitalHeld) willing -= 30;
  return { ok: willing >= cost, willing: Math.round(willing), ws: Math.round(ws), capitalHeld: !!capitalHeld };
}

// ---------- diplomats ----------
// Every realm has 2 diplomats (+ modifiers). Each annexation, claim fabrication and improve-relations mission
// keeps one busy until it is done.
export const maxDiplomats = n => rankDiplomats(n) + Math.round(mod(n, 'diplomats'));
export const dipBusy = n => (n.dipTasks?.length || 0) + (n.annexes?.length || 0);
export const freeDiplomats = n => maxDiplomats(n) - dipBusy(n);
export function sendDiplomat(S, n, kind, target, months) { n.dipTasks ||= []; if (freeDiplomats(n) <= 0) return `All ${maxDiplomats(n)} diplomats are busy`; n.dipTasks.push({ kind, target, until: S.day + Math.round(months * 30.4) }); return null; }
// diplomatic relations: alliances, royal marriages, guarantees, vassals and marches. Base 4.
export const relationsLimit = (n, S) => 4 + Math.round(mod(n, 'diploRelations')) + (nobleDiplomacy(n) && (!S || subjectCount(S, n) >= 2) ? 2 : 0);
// Nobility privilege 'Strong Duchies': +2 diplomatic relations while we have 2 or more subjects
export const nobleDiplomacy = n => !!n.estates?.nobility?.priv?.includes('strong_duchies');
export const subjectCount = (S, n) => alive(S).filter(m => m.subjectOf === n.tag).length;
export function relationsUsed(S, n) { let k = (n.allies?.length || 0) + (n.marriages?.length || 0) + (n.guarantees?.length || 0); for (const m of alive(S)) if (m.subjectOf === n.tag && ['vassal', 'march'].includes(m.subjectType) && !m.imperialVassal) k++; return k; }
export function diplomatsMonth(S) {
  for (const n of alive(S)) {
    if (n.dipTasks?.length) n.dipTasks = n.dipTasks.filter(t => { if (S.day < t.until) return true;
      if (t.kind === 'claim') { const p = S.provinces[t.target]; if (p?.own && p.own !== n.tag && !p.claims.includes(n.tag)) { p.claims.push(n.tag); if (n.tag === S.player) log(S, `Our diplomat has fabricated a claim on ${p.name}.`, n.tag);
        // the forgery may be found out (less likely with a good spy network): the owner is outraged
        const O = S.nations[p.own]; if (O && S.rng() < Math.max(0.02, 0.15 * (1 - mod(n, 'spyNetwork')) * (1 + mod(O, 'spyDetection')))) { O.ae ||= {}; O.ae[n.tag] = (O.ae[n.tag] || 0) + 10; n.prestige -= 5; log(S, `${O.name} has discovered that ${n.name} forged a claim on ${p.name}.`, n.tag, n.tag === S.player || O.tag === S.player); } } }
      return false; });
    // each relation over the limit costs 1 diplomatic power a month
    const over = relationsUsed(S, n) - relationsLimit(n, S); if (over > 0) n.pts.dip = Math.max(0, n.pts.dip - over);
  }
}
// ---------- annexing subjects takes time ----------
// 8 diplomatic power per development (with modifiers), paid month by month over half a month per development
// (6 to 60 months). Without the power that month, the annexation pauses. One annexation at a time.
export const annexPlan = (n, T) => { const total = Math.round(T.dev * 8 * Math.max(0.0125, 1 + mod(n, 'annexCost'))); const months = Math.max(6, Math.min(60, Math.round(T.dev / 2))); return { total, months, monthly: Math.ceil(total / months) }; };
export function startAnnex(S, n, tag) {
  const T = S.nations[tag]; if (!T?.alive || T.subjectOf !== n.tag) return 'Not our subject';
  n.annexes ||= []; if (n.annexes.some(a => a.tag === tag)) return `Already annexing ${T.name}`;
  if (freeDiplomats(n) <= 0) return `All ${maxDiplomats(n)} diplomats are busy: each annexation needs one`;
  if (atWar(S, T.tag) && !S.wars.some(w => (w.att.includes(n.tag) && w.att.includes(T.tag)) || (w.def.includes(n.tag) && w.def.includes(T.tag)))) return 'Not while they are at war without us';
  const plan = annexPlan(n, T); n.annexes.push({ tag, done: 0, months: plan.months, monthly: plan.monthly, start: S.day });
  if (n.tag === S.player) log(S, `We begin annexing ${T.name}: ${plan.months} months, ${plan.monthly} diplomatic power a month.`, n.tag);
  return null;
}
export function annexMonth(S) {
  for (const n of alive(S)) { if (n.annexing) { n.annexes = [n.annexing]; n.annexing = null; } if (!n.annexes?.length) continue;
   for (const A of [...n.annexes]) { const T = S.nations[A.tag]; const drop = () => { n.annexes = n.annexes.filter(x => x !== A); };
    if (!T?.alive || T.subjectOf !== n.tag) { drop(); continue; }
    if (n.pts.dip < A.monthly) { A.stalled = true; continue; }
    n.pts.dip -= A.monthly; A.done++; A.stalled = false;
    if (A.done >= A.months) { drop(); integrate(S, n.tag, T.tag); invalidate(S); log(S, `${n.name} has annexed ${T.name}.`, n.tag, true); }
   }
  }
}

// ---------- the Emperor's diplomatic actions ----------
// opinion from the Emperor's favour decays by 1 a month
export function defendedEmpire(S, emp) { for (const m of alive(S)) if (m.hre && m.tag !== emp.tag) { m.grace ||= {}; m.grace[emp.tag] = Math.min(100, (m.grace[emp.tag] || 0) + (m.elector ? 100 : 50)); } }
export function bestowGrace(S, emp, tag) {
  const T = S.nations[tag]; if (!emp?.emperor) return 'Only the Emperor can bestow Imperial Grace';
  if (!T?.hre || T.tag === emp.tag) return 'Only princes of the Empire'; if ((S.hre?.ia || 0) < 1) return 'Needs 1 imperial authority';
  T.grace ||= {}; if ((T.grace[emp.tag] || 0) >= 50) return 'They already enjoy our grace';
  S.hre.ia -= 1; T.grace[emp.tag] = 50; return null;
}
// Demand Unlawful Territory: a foreign realm holding imperial land must return it to the prince with a core on it
// (or the Emperor). A realm much weaker than the Emperor gives it up; otherwise the Emperor gains a claim on it.
export function demandUnlawful(S, emp, pid) {
  const p = S.provinces[pid]; if (!emp?.emperor) return 'Only the Emperor can demand unlawful territory';
  if (!p?.hreLand || !p.own || S.nations[p.own]?.hre) return 'Not imperial land held by a foreign realm';
  const O = S.nations[p.own]; if (atWarWith(S, emp.tag, O.tag)) return 'Already at war with them';
  const heir = alive(S).find(m => m.hre && p.cores.includes(m.tag)) || emp;
  if (O.tag !== S.player && O.dev * 2 < emp.dev && S.rng() < 0.7) { setOwner(S, pid, heir.tag); setCtrl(S, pid, heir.tag); invalidate(S); log(S, `${O.name} returns ${p.name} to ${heir.name} at the Emperor's demand.`, emp.tag, true); defendedEmpire(S, emp); return null; }
  if (!p.claims.includes(emp.tag)) p.claims.push(emp.tag); O.ae[emp.tag] = (O.ae[emp.tag] || 0); log(S, `${O.name} refuses to return ${p.name}. The Emperor now holds a claim on it.`, emp.tag, true); return null;
}
export function graceMonth(S) { for (const n of alive(S)) if (n.grace) for (const k in n.grace) { n.grace[k] -= 1; if (n.grace[k] <= 0) delete n.grace[k]; } }

// where a claim can be fabricated (EU4): a province bordering us or one of our subjects, or a coastal province
// within 600 km of our own coast
export function claimReach(S, n, p) {
  const ours = t => t === n.tag || S.nations[t]?.subjectOf === n.tag;
  if (p.adj.some(j => ours(S.provinces[j]?.own))) return null;
  if (p.coast) { for (const q of S.provinces) if (q?.own === n.tag && q.coast && Math.hypot((q.ll[0] - p.ll[0]) * Math.cos(p.ll[1] * Math.PI / 180), q.ll[1] - p.ll[1]) * 111 < 600) return null; }
  return 'Must border us or a subject, or be a coastal province within 600 km of our coast';
}

// a chosen set of provinces is valid if every one touches the receiver's realm, or another province going to the
// same receiver in this deal, or is a coast within 600 km of the receiver's land
export function connectedDeal(S, provinces) {
  const ok = new Set(), left = [...provinces]; let grew = true;
  const km = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]) * 111;
  while (grew) { grew = false; for (const c of left) { if (ok.has(c.id)) continue; const p = S.provinces[c.id];
    if (p.adj.some(j => S.provinces[j]?.own === c.to || provinces.some(x => x.id === j && x.to === c.to && ok.has(j))) || (p.coast && provsOf(S, c.to).some(j => km(S.provinces[j].ll, p.ll) < 600))) { ok.add(c.id); grew = true; } } }
  const bad = provinces.find(c => !ok.has(c.id)); return bad ? `${S.provinces[bad.id].name} is not connected to our land or to other land in this deal` : null;
}

// ---------- separate peace ----------
// `leaving` (a member of one side, never a war leader) makes peace on its own and leaves the war with its subjects
const sideOf = (w, t) => w.att.includes(t) ? 'att' : w.def.includes(t) ? 'def' : null;
function occFrac(S, w, tag) { const other = new Set(sideOf(w, tag) === 'att' ? w.def : w.att); let a = 0, b = 0; for (const id of provsOf(S, tag)) { const p = S.provinces[id], d = devOf(p); b += d; if (other.has(p.ctrl)) a += d; } return b ? a / b : 0; }
// how much the leaving member will give up (warscore points it accepts paying)
export function separateWillingness(S, w, tag) {
  const T = S.nations[tag], other = new Set(sideOf(w, tag) === 'att' ? w.def : w.att), years = (S.day - w.start) / 365;
  const ws = warScore(S, w) * (sideOf(w, tag) === 'att' ? -1 : 1); // the other side's warscore
  let v = occFrac(S, w, tag) * 100 + Math.max(0, ws) * 0.3 + (T.warExhaustion || 0) * 1.5 + Math.max(0, years - 1) * 2;
  const cap = S.provinces[T.capital]; const capitalHeld = cap && other.has(cap.ctrl); if (!capitalHeld && v < 80) v -= 30;
  return { willing: Math.round(v), capitalHeld: !!capitalHeld };
}
export function separatePeace(S, w, leaving, demand) {
  const side = sideOf(w, leaving); if (!side) return 'Not in this war';
  if ((side === 'att' ? w.att[0] : w.def[0]) === leaving) return 'The war leader must make a full peace';
  const otherSide = side === 'att' ? 'def' : 'att', group = [leaving, ...w[side].filter(t => S.nations[t]?.subjectOf === leaving)], other = w[otherSide];
  for (const { id, to } of demand?.provinces || []) { const p = S.provinces[id]; if (!group.includes(p.own)) continue; const from = p.own, target = S.nations[to]?.alive ? to : other[0]; setOwner(S, id, target);
    for (const n of alive(S)) { if (other.includes(n.tag)) continue; const ae = aeFor(S, n, target, p, from, w.cb); if (ae > 0) n.ae[target] = (n.ae[target] || 0) + ae; } }
  const W0 = S.nations[other[0]], L0 = S.nations[leaving];
  for (const it of demand?.items || []) {
    if (it.type === 'gold') { const g = Math.min(Math.max(0, L0.treasury), it.amt); L0.treasury -= g; W0.treasury += g; }
    if (it.type === 'vassal' && it.tag === leaving) { L0.subjectOf = W0.tag; L0.subjectType = 'vassal'; L0.subjectSince = 0; L0.allies = []; }
  }
  // give back what each side holds of the other's land, set truces, leave the war
  for (const id of provsOf(S, leaving)) { const p = S.provinces[id]; if (other.includes(p.ctrl)) { setCtrl(S, id, p.own); p.siege = null; } }
  for (const t of group) for (const id of provsOf(S, t)) { const p = S.provinces[id]; if (other.includes(p.ctrl)) { setCtrl(S, id, p.own); p.siege = null; } }
  for (const o of other) for (const id of provsOf(S, o)) { const p = S.provinces[id]; if (group.includes(p.ctrl)) { setCtrl(S, id, o); p.siege = null; } }
  const truceY = 5 + 0.1 * Math.min(100, demand?.cost || 0);
  for (const a of group) for (const b of other) { if (!S.nations[a] || !S.nations[b]) continue; S.nations[a].truces[b] = S.day + yrs(truceY); S.nations[b].truces[a] = S.day + yrs(truceY); }
  for (const t of w[side]) if (!group.includes(t)) addTrust(S, t, leaving, -10);   // EU4: −10 trust with everyone left in the war
  w[side] = w[side].filter(t => !group.includes(t));
  log(S, `${L0.name} makes a separate peace with ${W0.name}${demand?.cost ? '' : ' (white peace)'} and leaves the ${w.name}.`, leaving, true);
  if (!w[side].length) S.wars = S.wars.filter(x => x !== w);
  invalidate(S); return null;
}

// subjects follow their overlord into its wars (marches and vassals defend it; tributaries stay out; marches skip
// its offensive wars), and an overlord takes up the defensive wars of a realm that has just become its subject
export function subjectWarsMonth(S) {
  // subjects keep no alliances or guarantees of their own
  for (const n of alive(S)) if (n.subjectOf && ['vassal', 'union', 'appanage'].includes(n.subjectType) && (n.allies.length || n.guarantees?.length)) { for (const a of n.allies) { const A = S.nations[a]; if (A) A.allies = A.allies.filter(x => x !== n.tag); } n.allies = []; n.guarantees = []; }
  for (const w of [...S.wars]) for (const side of ['att', 'def']) {
    for (const t of [...w[side]]) for (const s of subjectsOf(S, t)) {
      const T = S.nations[s]; if (!T?.alive || T.subjectType === 'tributary' || w.att.includes(s) || w.def.includes(s)) continue;
      if (T.subjectType === 'march' && side === 'att') continue;
      T.allies = T.allies.filter(a => !(side === 'att' ? w.def : w.att).includes(a)); w[side].push(s); invalidate(S);
      if (s === S.player) S.popups.push({ type: 'info', title: 'Called by Our Overlord', text: `As a subject of ${S.nations[t].name} we are bound to join the ${w.name}.` });
    }
    if (side === 'def') for (const t of [...w.def]) { const T = S.nations[t], o = T?.subjectOf && S.nations[T.subjectOf];
      if (!o?.alive || T.subjectType === 'tributary' || w.att.includes(o.tag) || w.def.includes(o.tag)) continue;
      w.def.push(o.tag); o.allies = o.allies.filter(a => !w.att.includes(a)); invalidate(S); log(S, `${o.name} joins the ${w.name} to defend its subject ${T.name}.`, o.tag, o.tag === S.player); }
  }
}
