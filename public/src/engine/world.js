import { succession } from './dynasty.js';
// Great powers, rulers, historical anchors ("momentum"), spawns, religion spread.
import { integrate } from './diplomacy.js';
import { CONFIG } from '../data/config.js';
import { refreshIdeaMods, initStatecraft } from './statecraft.js';
import { SPAWNS, HISTORY_ANCHORS, HISTORY_DECLINE } from '../data/events.js';
import { alive, areaShare, addMod, log, provsOf, setOwner, devOf, isLand, distTags, invalidate, mod } from './core.js';
import { makeNation, newRuler, resolveArea } from './state.js';
import { newArmy } from './military.js';
import { declareWar, emperorElection } from './diplomacy.js';
import { hreSuccession, news } from './realms.js';

export function rankGreatPowers(S) {
  const list = alive(S).filter(n => !n.subjectOf);
  for (const n of alive(S)) { n.score = n.dev * (1 + (n.tech.adm + n.tech.dip + n.tech.mil) / 90); n.rank = 0; }
  // great power score: a realm's own score plus half the score of its subjects
  { const own = new Map(alive(S).map(n => [n.tag, n.score])); for (const n of alive(S)) if (n.subjectOf && S.nations[n.subjectOf]?.alive) S.nations[n.subjectOf].score += own.get(n.tag) * 0.5; }
  list.sort((a, b) => b.score - a.score);
  list.forEach((n, i) => { n.rank = i + 1; });
  const prev = S.gp.join(',');
  S.gp = list.slice(0, CONFIG.gp.count).map(n => n.tag);
  if (prev && prev !== S.gp.join(',')) {
    const old = new Set(prev.split(','));
    for (const t of S.gp) if (!old.has(t)) log(S, `${S.nations[t].name} has become a Great Power.`, t, true);
    for (const t of old) if (!S.gp.includes(t) && S.nations[t]) log(S, `${S.nations[t].name} is no longer a Great Power.`, t, true);
  }
}

export function pickRivals(S) {
  for (const n of alive(S)) {
    if (n.tag === S.player || n.subjectOf) continue;
    n.rivals = n.rivals.filter(t => S.nations[t]?.alive);
    if (n.rivals.length >= 3) continue;
    const cands = alive(S).filter(m => m.tag !== n.tag && !m.subjectOf && !n.allies.includes(m.tag) && !n.rivals.includes(m.tag) && m.score > n.score * 0.5 && m.score < n.score * 2.5 && distTags(S, n.tag, m.tag) < 1800);
    cands.sort((a, b) => distTags(S, n.tag, a.tag) - distTags(S, n.tag, b.tag));
    if (cands[0]) n.rivals.push(cands[0].tag);
  }
}

export function rulersMonth(S) {
  for (const n of alive(S)) {
    const r = n.ruler; if (S.date.m === 1) r.age++;
    const p = 0.0006 + Math.max(0, r.age - 40) * 0.00025;
    if (S.rng() < p) {
      const how = succession(S, n, r);
      if (n.tag === S.player) S.popups.push({ type: 'info', title: 'The Ruler is Dead', text: `${r.name} has died. ${how}. Long live ${n.ruler.name} of ${n.ruler.dynasty || n.name}! (${n.ruler.adm}/${n.ruler.dip}/${n.ruler.mil}, age ${n.ruler.age})` });
      if (n.emperor && hreSuccession(S)) emperorElection(S);
      // unions may break when the senior ruler dies
      for (const j of alive(S)) if (j.subjectOf === n.tag && j.subjectType === 'union' && S.rng() < 0.15 && j.tag !== S.player) { j.subjectOf = null; j.subjectType = null; log(S, `The union between ${n.name} and ${j.name} has broken.`, j.tag, true); }
    }
  }
}

// Historical momentum: an AI nation that is "behind history" gets help catching up.
export function historyYear(S) {
  if (S.historyMode === 'free') return;
  const k = S.historyMode === 'historical' ? 2 : 1;
  for (const d of HISTORY_DECLINE) {
    const n = S.nations[d.tag]; if (!n?.alive || S.date.y < d.from || S.date.y >= d.to) continue;
    if (n.tag === S.player && S.historyMode !== 'historical') continue;
    const fx = {}; for (const [kk, v] of Object.entries(d.fx)) fx[kk] = v * k;
    addMod(S, n, d.name, 13, fx);
  }
  for (const a of HISTORY_ANCHORS) {
    const n = S.nations[a.tag]; if (!n?.alive || n.tag === S.player) continue;
    const overdue = S.date.y - a.by;
    if (overdue < -3 || (a.until && S.date.y > a.until)) continue;
    if (areaShare(S, a.tag, a.area) >= 0.6) continue;
    const s = Math.min(1, Math.max(0.3, (overdue + 3) / 20)) * k;
    addMod(S, n, 'Historical Momentum', 14, { morale: 0.1 * s, siege: 0.1 * s, ae: -0.4 * s, discipline: 0.03 * s });
    n.ai.momentum = n.ai.momentum || {}; n.ai.momentum[a.area] = 2 + 3 * s;
    // claims so the AI has a legal reason to go there
    for (const id of S.areas[a.area] || []) { const p = S.provinces[id]; if (p.own && p.own !== a.tag && !p.claims.includes(a.tag)) p.claims.push(a.tag); }
  }
}

export function spawnsYear(S) {
  for (const sp of SPAWNS) {
    if (S.date.y < sp.year || S.flags['spawn_' + sp.tag]) continue;
    let from = sp.from;
    if (sp.cond) { if (S.date.y > sp.until) { S.flags['spawn_' + sp.tag] = true; continue; } const r = sp.cond(S); if (!r) continue; from = r; }
    S.flags['spawn_' + sp.tag] = true;
    if (S.historyMode === 'free' && S.rng() < 0.5) continue;
    const ids = resolveArea(S, sp.area).filter(id => S.provinces[id].own && (!from || from.includes(S.provinces[id].own)));
    if (!ids.length) continue;
    ids.sort((a, b) => devOf(S.provinces[b]) - devOf(S.provinces[a]));
    const take = ids.slice(0, Math.max(1, Math.ceil(ids.length * 0.4)));
    const victims = new Set(take.map(id => S.provinces[id].own));
    if (victims.has(S.player) && S.historyMode !== 'historical') { // still spawn, but only next to the player
    }
    const n = makeNation(S, { tag: sp.tag, name: sp.name, color: sp.color, capital: take[0], rel: sp.rel, gov: sp.gov || 'monarchy' });
    n.techGroup = S.nations[[...victims][0]]?.techGroup || n.techGroup; n.tech = { ...S.nations[[...victims][0]].tech };
    n.treasury = 200; n.manpower = 20000; n.stab = 2;
    S.nations[sp.tag] = n; invalidate(S);
    for (const id of take) { setOwner(S, id, sp.tag); S.provinces[id].cores.push(sp.tag); S.provinces[id].coreProgress = null; }
    S.provinces[take[0]].fort = Math.max(1, S.provinces[take[0]].fort);
    let enemyRegs = 0; for (const v of victims) for (const a of Object.values(S.armies)) if (a.owner === v) enemyRegs += a.regs.length;
    const size = Math.max(sp.army, Math.round(enemyRegs * 0.9));
    newArmy(S, sp.tag, take[0], Array.from({ length: size }, (_, i) => ({ type: i % 4 === 3 ? 'cav' : i % 8 === 6 && n.tech.mil >= 7 ? 'art' : 'inf', str: 1000, morale: 5 })));
    addMod(S, n, 'Rising Power', 240, { morale: 0.2, discipline: 0.05, ae: -0.5 });
    if (sp.tag === 'NED') { // Dutch, Flemish and Frisian minors join the new Republic
      for (const t of ['HLL', 'BAB', 'FLA', 'FIE', 'UTR', 'GEL', 'ZEE']) { const x = S.nations[t]; if (x?.alive && t !== S.player && (!x.subjectOf || victims.has?.(x.subjectOf) || [...victims].includes(x.subjectOf))) { x.subjectOf = null; integrate(S, 'NED', t); } } }
    if (sp.tag === 'NED') { for (const id of take) S.provinces[id].r = 'protestant'; news(S, 'The Dutch Revolt', `The provinces of the Low Countries have risen against ${[...victims].map(v => S.nations[v]?.name).join(' and ')} and proclaimed the Republic of the Netherlands.`, 'NED'); }
    log(S, `${sp.name} has risen in ${S.provinces[take[0]].name}!`, sp.tag, true);
    for (const v of victims) if (S.nations[v]?.alive) { declareWar(S, sp.tag, v, 'independence'); }
  }
}

// EU4 centres of reformation: after 1517 three Protestant centres appear in the Empire, and from 1536 three Reformed
// ones around Switzerland and France. Each converts Catholic provinces within reach, nearest and least developed first,
// and lasts until nothing near it is left to turn (or a hundred years). Rulers follow once most of their land has turned.
const COR_RANGE = 7; // degrees, about 600–700 km in Europe
function pickCentres(S, rel, near, k, r, hre) {
  const out = [], cand = S.provinces.filter(p => isLand(p) && p.r === 'catholic' && p.own && (!hre || p.hre) && Math.hypot(p.ll[0] - near[0], p.ll[1] - near[1]) < r)
    .sort((a, b) => (devOf(b) - 3 * Math.hypot(b.ll[0] - near[0], b.ll[1] - near[1])) - (devOf(a) - 3 * Math.hypot(a.ll[0] - near[0], a.ll[1] - near[1])));
  for (const p of cand) { if (out.length >= k) break; if (out.some(q => Math.hypot(q.ll[0] - p.ll[0], q.ll[1] - p.ll[1]) < 4)) continue; out.push(p); }
  for (const p of out) { p.r = rel; (S.cors ||= []).push({ id: p.id, rel, from: S.date.y }); }
  return out;
}
export function religionMonth(S) {
  if (!S.flags.reformation) return;
  S.cors ||= [];
  if (!S.flags.corProt) { S.flags.corProt = true; pickCentres(S, 'protestant', [11.5, 51.5], 3, 5, true); }
  if (!S.flags.corRef && S.date.y >= 1536) { S.flags.corRef = true; pickCentres(S, 'reformed', [6.5, 47], 3, 4.5, false); log(S, 'Calvin\'s teaching takes hold: centres of the Reformed faith appear.', null, true); }
  const conv = [];
  for (const c of S.cors) {
    if (c.done) continue; const P = S.provinces[c.id];
    if (P.r !== c.rel || S.date.y - c.from > 100) { c.done = true; continue; }
    const near = S.provinces.filter(p => isLand(p) && p.r === 'catholic' && p.own && Math.hypot(p.ll[0] - P.ll[0], p.ll[1] - P.ll[1]) < COR_RANGE);
    if (!near.length) { c.done = true; continue; }
    // a few tries a month; low development and nearness make a province easier to turn, a Catholic owner with a strong church harder
    for (let k = 0; k < 6; k++) { const p = near[Math.floor(S.rng() * near.length)], d = Math.hypot(p.ll[0] - P.ll[0], p.ll[1] - P.ll[1]);
      const own = S.nations[p.own], resist = own && own.rel === 'catholic' && own.tag !== S.player ? (own.emperor || own.tag === S.papacy?.controller ? 0.4 : 0.75) : 1;
      if (S.rng() < 0.3 * (1 - d / COR_RANGE) * (12 / (6 + devOf(p))) * resist) conv.push([p, c.rel]); }
  }
  for (const [p, rel] of conv) p.r = rel;
  if (S.date.m === 1) for (const n of alive(S)) {
    if (n.rel !== 'catholic' || n.tag === S.player || n.emperor) continue;
    const ids = provsOf(S, n.tag); const by = { protestant: 0, reformed: 0 }; let td = 0;
    for (const id of ids) { const q = S.provinces[id]; td += devOf(q); if (q.r in by) by[q.r] += devOf(q); }
    for (const rel of ['protestant', 'reformed']) if (by[rel] > td * 0.5 && S.rng() < 0.3) { n.rel = rel; log(S, `${n.name} has converted to the ${rel === 'protestant' ? 'Protestant' : 'Reformed'} faith.`, n.tag, true); break; }
  }
}

// National and group ideas are recalculated yearly (and whenever they change).
export function ideasYear(S) {
  for (const n of alive(S)) { initStatecraft(n); n.mods = n.mods.filter(m => !m.ideas); refreshIdeaMods(S, n); n.prestige = Math.min(100, n.prestige + mod(n, 'prestigeYearly')); }
}
