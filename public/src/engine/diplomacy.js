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
  if (A.unionClaims?.includes(def) && !B.subjectOf) return 'union_claim';
  if (A.flowerWars && B.techGroup === 'mesoamerican' && B.tag !== att) return 'flower_war';
  if (ids.some(id => S.provinces[id].claims.includes(att))) return 'claim';
  if (S.coalitions[def]?.includes(att) || S.coalitions[att]?.includes(def)) return 'coalition';
  const holy = { catholic: 'christian', orthodox: 'christian', protestant: 'christian', reformed: 'christian', coptic: 'christian', sunni: 'muslim', shiite: 'muslim' };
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
  if (!cb) { A.stab = Math.max(-3, A.stab - 2); A.prestige -= 10; }
  const w = { id: S.nextId++, name: `${A.name}–${B.name} War`, att: [att], def: [def], cb: cb || 'none', start: S.day, score: { A: 0, D: 0 }, tick: 0 };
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
  for (const t of B.allies.slice()) { if (w.att.includes(t) || hasTruce(S, t, att)) continue; if (t === S.player) { S.popups.push({ type: 'call', title: 'Call to Arms', text: `${B.name} calls us to defend against ${A.name}.`, war: w.id, side: 'def', tag: t }); continue; } if (S.rng() < D.allyCallChance && !atWarWith(S, t, def)) join('def', t); }
  // guarantors defend
  for (const g of Object.values(S.nations)) if (g.alive && g.guarantees?.includes(def) && !w.att.includes(g.tag) && !w.def.includes(g.tag) && g.tag !== S.player && S.rng() < 0.8) join('def', g.tag);
  // offensive allies (less reliable)
  for (const t of A.allies.slice()) { if (w.def.includes(t) || t === S.player || w.def.some(x => hasTruce(S, t, x))) continue; if (S.rng() < 0.5 && opinion(S, t, def) < 20) join('att', t); }
  // coalition against attacker
  if ((S.coalitions[att] || []).includes(def)) for (const t of S.coalitions[att]) if (t !== def && !w.att.includes(t) && !hasTruce(S, t, att)) join('def', t);
  // HRE: the emperor defends members from outsiders
  const emp = alive(S).find(n => n.emperor);
  if (emp && B.hre && !A.hre && emp.tag !== att && !w.def.includes(emp.tag) && S.rng() < 0.7 && emp.tag !== S.player) join('def', emp.tag);
  // great power intervention when a GP attacks a minor
  if (A.rank && A.rank <= 3 && (!B.rank || B.rank > 8)) for (const g of S.gp) { if (g === att || w.def.includes(g) || w.att.includes(g) || g === S.player) continue; const G = S.nations[g]; if (G.rivals.includes(att) && S.rng() < D.gpInterventionChance) { join('def', g); log(S, `${G.name} intervenes as a Great Power against ${A.name}.`, g, true); } }
  // opinion / AE for declaring
  for (const n of alive(S)) if (n.tag !== att && distTags(S, n.tag, att) < D.aeRadiusKm && !cb) n.ae[att] = (n.ae[att] || 0) + 5;
  const msg = `${A.name} declares war on ${B.name}${cb ? '' : ' without a casus belli'}.`;
  log(S, msg, att, true);
  if (w.def.includes(S.player) || w.att.includes(S.player)) S.popups.push({ type: 'info', title: 'War!', text: `${msg} ${w.att.length > 1 ? 'Joining them: ' + w.att.slice(1).map(t => S.nations[t].name).join(', ') + '. ' : ''}${w.def.length > 1 ? 'Defending: ' + w.def.slice(1).map(t => S.nations[t].name).join(', ') + '.' : ''}` });
  A.ai.lastWar = S.day;
  return w;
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
export function buildDemand(S, w, winnerSide, budget) {
  const win = new Set(winnerSide === 'att' ? w.att : w.def), lose = winnerSide === 'att' ? w.def : w.att;
  const loserDev = lose.reduce((s, t) => s + (S.nations[t]?.dev || 0), 0);
  const cands = [], seas = new Map();
  const leader = winnerSide === 'att' ? w.att[0] : w.def[0];
  for (const t of lose) for (const id of provsOf(S, t)) {
    const p = S.provinces[id];
    const occ = win.has(p.ctrl);
    // a province can only go to a realm that borders it, or reaches it over the same sea zone
    const ok = x => canReach(S, p, x, seas);
    const to = occ && ok(p.ctrl) ? p.ctrl : [leader, ...win].find(x => ok(x) && (occ || p.claims.includes(x) || p.cores.includes(x) || p.adj.some(j => S.provinces[j].own === x)));
    if (!to) continue;
    const want = (p.claims.includes(to) ? 3 : 0) + (p.cores.includes(to) ? 4 : 0) + (p.adj.some(j => S.provinces[j].own === to) ? 2 : 0) + devOf(p) / 10 + (occ ? 1 : 0);
    cands.push({ id, to, want, cost: Math.max(1, Math.round(provinceCost(S, p, loserDev) * (occ ? 1 : 1.5) * (1 + mod(S.nations[leader] || { mods: [] }, 'warscoreCost')) * CB_COST(w.cb))) });
  }
  cands.sort((a, b) => b.want / b.cost - a.want / a.cost);
  const out = []; let cost = 0;
  for (const c of cands) if (cost + c.cost <= budget) { out.push(c); cost += c.cost; }
  return { provinces: out, cost };
}

// willingness of losing side's leader to accept a demand
export function acceptsPeace(S, w, loserSide, cost) {
  const ws = warScore(S, w) * (loserSide === 'def' ? 1 : -1); // from winner's perspective
  const L = S.nations[loserSide === 'att' ? w.att[0] : w.def[0]];
  const years = (S.day - w.start) / 365;
  const willing = ws + (L?.warExhaustion || 0) * 1.5 + Math.max(0, years - 2) * 2;
  // a loser whose army still outnumbers the winner's will not give up land until it is truly beaten
  const W = S.nations[loserSide === 'att' ? w.def[0] : w.att[0]];
  if (L && W && ws < 60) { const a = armyAgg(S).get(L.tag), b = armyAgg(S).get(W.tag); const men = e => e ? e.inf + e.cav + e.art : 0;
    if (men(a) > men(b) * 1.2 && L.manpower > L.maxManpower * 0.25) return false; }
  return willing >= cost;
}

// aggressive expansion that observer n gains against taker for taking province p (×1.5 for land of the Empire, seen by princes)
export function aeFor(S, n, taker, p, from, cb) {
  const T = S.nations[taker]; if (!T || n.tag === taker) return 0;
  const d = km(S.provinces[n.capital].ll, p.ll); if (d > D.aeRadiusKm) return 0;
  let ae = devOf(p) * 0.5 * (1 - d / D.aeRadiusKm * 0.7) * (n.rel === T.rel ? 1.5 : 1) * (cb === 'none' ? 2 : cb === 'reconquest' ? 0.25 : cb === 'nationalism' ? 0.5 : ['holy_war', 'imperialism'].includes(cb) ? 0.75 : 1) * (1 + mod(T, 'ae'));
  if (S.nations[from]?.hre && n.hre && !T.emperor) ae *= 1.5;
  if (n.tag === from) ae *= 0.5;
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
  // restore control everywhere
  for (const t of [...winners, ...losers]) for (const id of provsOf(S, t)) { setCtrl(S, id, t); S.provinces[id].siege = null; }
  // truces & exhaustion & prestige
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
    // ticking warscore for holding the enemy capital
    const dl = S.nations[w.def[0]]; if (dl && w.att.includes(S.provinces[dl.capital].ctrl)) w.tick = Math.min(25, w.tick + 1); else w.tick = Math.max(-10, w.tick - (S.day - w.start > 365 ? 0.5 : 0));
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
  // subjects: unions integrate after 50 years, vassals are annexed after 20 if same religion (AI overlords)
  for (const n of alive(S)) {
    if (!n.subjectOf) continue; n.subjectSince = (n.subjectSince || 0) + 1;
    const o = S.nations[n.subjectOf]; if (!o?.alive) { n.subjectOf = null; continue; }
    if (o.tag === S.player || n.tag === S.player) continue;
    if (['tributary', 'march'].includes(n.subjectType)) continue;
    const limit = n.subjectType === 'union' ? 100 : 30;
    if (n.subjectSince >= limit && o.rel === n.rel && !atWar(S, o.tag) && o.pts.dip > 200) { o.pts.dip -= 200; integrate(S, o.tag, n.tag); }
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

export function aiAcceptsAlliance(S, from, to) {
  const F = S.nations[from], T = S.nations[to];
  if (T.allies.length >= D.maxAllies + (T.rank && T.rank <= 8 ? 1 : 0) + mod(T, 'allies') || T.rivals.includes(from) || atWarWith(S, from, to)) return false;
  const commonRival = F.rivals.some(r => T.rivals.includes(r));
  const op = opinion(S, to, from);
  const value = potentialStrength(S, from) / Math.max(1, potentialStrength(S, to));
  return op + (commonRival ? 40 : 0) + Math.min(30, value * 20) + mod(F, 'diploRep') * 10 - distTags(S, from, to) / 60 > 25;
}

export function emperorElection(S) {
  const electors = alive(S).filter(n => n.elector), cands = alive(S).filter(n => n.hre && !n.subjectOf && (n.gov === 'monarchy') && n.rel === 'catholic');
  if (!cands.length) return;
  const votes = new Map();
  for (const e of electors) {
    let best = null, bv = -1e9;
    for (const c of cands) { let v = opinion(S, e.tag, c.tag) + c.dev / 10 + (c.tag === e.tag ? 30 : 0); if (c.tag === 'HAB' && S.historyMode !== 'free' && S.date.y < 1740) v += 80; if (v > bv) { bv = v; best = c.tag; } }
    votes.set(best, (votes.get(best) || 0) + 1);
  }
  let winner = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] || cands[0].tag;
  const prev = alive(S).find(n => n.emperor)?.tag;
  for (const n of alive(S)) n.emperor = n.tag === winner;
  if (prev) news(S, 'A New Emperor', `The electors have chosen ${S.nations[winner].name} as Holy Roman Emperor.`, winner); else log(S, `${S.nations[winner].name} has been elected Holy Roman Emperor.`, winner, true);
}

// ---------- peace negotiation (EU4-style: pick terms, see the warscore cost and the AE) ----------
export function peaceOptions(S, w, side) {
  const lose = side === 'att' ? w.def : w.att, L = S.nations[lose[0]], W = S.nations[side === 'att' ? w.att[0] : w.def[0]];
  const loserDev = lose.reduce((s, t) => s + (S.nations[t]?.dev || 0), 0);
  const provs = buildDemand(S, w, side, 1e9).provinces;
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
  const willing = ws + (L?.warExhaustion || 0) * 2 + years * 2;
  return { ok: willing >= cost, willing: Math.round(willing), ws: Math.round(ws) };
}
