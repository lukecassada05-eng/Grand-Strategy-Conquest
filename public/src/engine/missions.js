// Mission trees: open, check, complete, reward. The AI completes automatically;
// the player clicks "Complete" in the mission window.
import { MISSIONS, GENERIC } from '../data/missions.js';
import { EU4_TREES, EU4_TREE_OF } from '../data/missions_1444.js';
import { areaShare, addMod, log, alive, provsOf, devOf, opinion, mod } from './core.js';
import { crownland, ageOf } from './lategame.js';
import { fleetsOf } from './navy.js';
import { regimentsOf, forceLimit, tradeView } from './economy.js';
import { navalForceLimit } from './navy.js';

// EU4 trees (data/missions_1444.js) in the engine's shape; a nation carries its tree key in n.mtree
const EU4_CACHE = {};
function eu4Tree(key) {
  return EU4_CACHE[key] ||= (EU4_TREES[key] || []).map(m => ({ id: m.id, col: Math.min(4, m.col), row: m.row, title: m.title, desc: '', goal: { c: m.cond }, reward: m.rew, req: m.req, year: 1444, ai: 2 }));
}
export const eu4TreeKey = tag => EU4_TREE_OF[tag] || null;
export const treeOf = n => n.mtree ? eu4Tree(n.mtree) : MISSIONS[n.tag] || GENERIC;
const nice = a => a.replace(/^[arsc]:/, '').replaceAll('_', ' ');

// ---- EU4 mission conditions ----
const TYPE = { tax: 'base tax', production: 'base production', manpower: 'base manpower' };
const ownsP = (S, n, id) => { const o = S.provinces[id]?.own; if (!o) return false; if (o === n.tag) return true; const x = S.nations[o]; return x?.subjectOf === n.tag && x.subjectType !== 'tributary'; };
const pname = (S, id) => S.provinces[id]?.name || '?';
const listN = a => a.length <= 3 ? a.join(', ') : `${a.slice(0, 3).join(', ')} and ${a.length - 3} more`;
const shipsOf = (S, n, type) => Object.values(S.fleets || {}).filter(f => f.owner === n.tag).reduce((s, f) => s + f.ships.filter(x => !type || x.type === type).length, 0);
const homeRegion = (S, n, pre) => { const R = S._eu4reg ||= {}; const cap = n.capital; const key = pre + cap;
  if (!(key in R)) { R[key] = null; for (const [k, ids] of Object.entries(S.areas)) if (k.startsWith(pre) && ids.includes(cap)) { R[key] = k; break; } } return R[key]; };
const PAGAN = new Set(['animism', 'shamanism', 'totemism', 'inti', 'nahuatl', 'mesoamerican_religion', 'norse_pagan_reformed', 'tengri_pagan_reformed', 'dreamtime', 'west_african_pagan_reformed', 'zun_pagan_reformed']);
const regsOf = (S, tag) => Object.values(S.armies).filter(a => a.owner === tag).flatMap(a => a.regs);
const whichText = f => f.map(([t, v]) => t === 'rel' ? 'follow our faith' : t === 'core' ? 'are cores' : t === 'dev' ? `have ${v}+ development` : t === 'goods' ? `produce ${v.map(nice).join(' or ')}` : t === 'bld' ? `have a ${v.map(nice).join(' or ')}` : t === 'coast' ? 'are ports' : t === 'in' ? `are in ${v.slice(2)}` : '').filter(Boolean).join(', ') || 'qualify';
export function condCheck(S, n, c) {
  const nm = t => S.nations[t]?.name || t, [k] = c;
  switch (k) {
    case 'own': { const ids = c[1].filter(id => S.provinces[id]); const have = ids.filter(id => ownsP(S, n, id) && (!c[2] || S.provinces[id].cores.includes(n.tag)));
      return { text: `${c[2] ? 'Own and core' : 'Own'} ${listN(ids.map(id => pname(S, id)))}${ids.length > 1 ? ` (${have.length}/${ids.length})` : ''}`, ok: have.length === ids.length }; }
    case 'ownAll': { const keys = c[2].map(a => c[1] + a), ids = keys.flatMap(a => S.areas[a] || []), have = ids.filter(id => ownsP(S, n, id)).length;
      return { text: `Own all of ${listN(c[2])} (${have}/${ids.length})`, ok: ids.length > 0 && have === ids.length }; }
    case 'ownN': { const ids = new Set([...c[3].flatMap(a => S.areas[c[2] + a] || []), ...(c[4] || [])]); const have = [...ids].filter(id => ownsP(S, n, id)).length;
      return { text: `Own ${c[1]} provinces in ${listN(c[3].concat((c[4] || []).map(id => pname(S, id))))} (now ${have})`, ok: have >= c[1] }; }
    case 'homeRegion': case 'homeArea': { const a = homeRegion(S, n, k === 'homeRegion' ? 'r:' : 'a:'), ids = S.areas[a] || []; const have = ids.filter(id => ownsP(S, n, id)).length;
      return { text: `Own every province in our capital's ${k === 'homeRegion' ? 'region' : 'area'}${a ? ` (${nice(a)}, ${have}/${ids.length})` : ''}`, ok: ids.length > 0 && have === ids.length }; }
    case 'dev': return { text: `Total development of at least ${c[1]} (now ${n.dev})`, ok: n.dev >= c[1] };
    case 'devGrowth': { const g = n.dev - (n.dev0 ?? n.dev); return { text: `Grow our development by ${c[1]} since 1444 (now +${Math.max(0, g)})`, ok: g >= c[1] }; }
    case 'stab': return { text: `Stability ${c[1]} or higher (now ${n.stab})`, ok: n.stab >= c[1] };
    case 'prestige': return { text: `Prestige ${c[1]} (now ${Math.round(n.prestige)})`, ok: n.prestige >= c[1] };
    case 'treasury': return { text: `${c[1]} ducats in the treasury (now ${Math.round(n.treasury)})`, ok: n.treasury >= c[1] };
    case 'income': { const i = n.income?.gross || 0; return { text: `Monthly income of ${c[1]} ducats (now ${i.toFixed(1)})`, ok: i >= c[1] }; }
    case 'fl': { const r = regimentsOf(S, n.tag), t = r.inf + r.cav + r.art, fl = forceLimit(S, n); return { text: `Army at ${Math.round(c[1] * 100)}% of the force limit (now ${t}/${fl})`, ok: t >= fl * c[1] }; }
    case 'nfl': { const t = shipsOf(S, n), fl = Math.max(1, Math.round(navalForceLimit(S, n))); return { text: `Navy at ${Math.round(c[1] * 100)}% of the naval force limit (now ${t}/${fl})`, ok: t >= fl * c[1] }; }
    case 'army': { const r = regimentsOf(S, n.tag), t = r.inf + r.cav + r.art; return { text: `At least ${c[1]} regiments (now ${t})`, ok: t >= c[1] }; }
    case 'cav': { const r = regimentsOf(S, n.tag); return { text: `At least ${c[1]} cavalry regiments (now ${r.cav})`, ok: r.cav >= c[1] }; }
    case 'art': { const r = regimentsOf(S, n.tag); return { text: `At least ${c[1]} artillery regiments (now ${r.art})`, ok: r.art >= c[1] }; }
    case 'ships': { const t = shipsOf(S, n, c[2] || null); return { text: `At least ${c[1]} ${c[2] ? c[2] + ' ' : ''}ships (now ${t})`, ok: t >= c[1] }; }
    case 'buildings': { const t = provsOf(S, n.tag).reduce((s, id) => s + Object.keys(S.provinces[id].bld).length, 0); return { text: `At least ${c[1]} buildings (now ${t})`, ok: t >= c[1] }; }
    case 'bldN': { const t = provsOf(S, n.tag).filter(id => S.provinces[id].bld[c[2]]).length; return { text: `${c[1]} provinces with a ${nice(c[2])} (now ${t})`, ok: t >= c[1] }; }
    case 'crownland': { const v = Math.round(crownland(n)); return { text: `Crown land ${c[1]}% (now ${v}%)`, ok: v >= c[1] }; }
    case 'absolutism': return { text: `Absolutism ${c[1]} (now ${Math.round(n.absolutism || 0)})`, ok: (n.absolutism || 0) >= c[1] };
    case 'professionalism': return { text: `Army professionalism ${c[1]}% (now ${Math.round(n.professionalism || 0)}%)`, ok: (n.professionalism || 0) >= c[1] };
    case 'innovativeness': return { text: `Innovativeness ${c[1]} (now ${Math.round(n.innovativeness || 0)})`, ok: (n.innovativeness || 0) >= c[1] };
    case 'maxUnrest': { const bad = provsOf(S, n.tag).filter(id => (S.provinces[id].unrest || 0) >= c[1]).length; return { text: `No province with ${c[1]}+ unrest (now ${bad})`, ok: !bad }; }
    case 'noDisaster': return { text: 'No ongoing disaster', ok: !n.disaster };
    case 'papal': return { text: 'Be the papal controller', ok: S.papacy?.controller === n.tag };
    case 'ships': { const v = fleetsOf(S, n.tag).reduce((s, f) => s + f.ships.length, 0); return { text: `Have ${c[1]} ships (now ${v})`, ok: v >= c[1] }; }
    case 'navalFL': { const v = Math.round(navalForceLimit(S, n)); return { text: `Naval force limit ${c[1]} (now ${v})`, ok: v >= c[1] }; }
    case 'mercs': { const v = regsOf(S, n.tag).filter(r => r.merc).length; return { text: `Have ${c[1]} mercenary regiments (now ${v})`, ok: v >= c[1] }; }
    case 'armyFL': { const fl = forceLimit(S, n) || 1, v = Math.round(regsOf(S, n.tag).length / fl * 100); return { text: `Army at ${c[1]}% of the force limit (now ${v}%)`, ok: v >= c[1] }; }
    case 'estateLoyalty': { const e = n.estates?.[c[1]], v = Math.round(e?.loyalty ?? 0); return { text: `${nice(c[1])} loyalty ${c[2]} (now ${e ? v : 'no such estate'})`, ok: !!e && v >= c[2] }; }
    case 'age': { const a = ageOf(S.date.y); return { text: `It is the age of ${c[1].join(' or ')} (now ${a.name})`, ok: c[1].some(x => a.id.startsWith(x)) }; }
    case 'converted': return { text: `Convert ${c[1]} provinces (now ${n.converted || 0})`, ok: (n.converted || 0) >= c[1] };
    case 'incomeGrowth': { const b = n.startIncome || 1, v = Math.round(((n.income?.gross || 0) / b - 1) * 100); return { text: `Raise monthly income by ${c[1]}% since the start (now ${v}%)`, ok: v >= c[1] }; }
    case 'notPagan': return { text: 'Not of a pagan faith', ok: !PAGAN.has(n.rel) };
    case 'infidelProvs': { const v = provsOf(S, n.tag).filter(id => S.provinces[id].r !== n.rel).length; return { text: `Own ${c[1]} provinces of other faiths (now ${v})`, ok: v >= c[1] }; }
    case 'adultRuler': return { text: 'Not in a regency', ok: !n.ruler || (n.ruler.age ?? 30) >= 16 };
    case 'subjectsN': return condCheck(S, n, ['subjects', c[1]]);
    case 'provsWhich': { const f = c[2], ok = id => { const p = S.provinces[id]; return f.every(([t, v]) => t === 'rel' ? p.r === n.rel : t === 'core' ? p.cores.includes(n.tag) : t === 'dev' ? devOf(p) >= v
        : t === 'goods' ? v.includes(p.g) : t === 'bld' ? v.some(b => p.bld[b]) : t === 'coast' ? !!p.coast : t === 'in' ? (S.areas[v] ? S.areas[v].includes(id) : true) : true); };
      const v = provsOf(S, n.tag).filter(ok).length; return { text: `Own ${c[1]} provinces that ${whichText(f)} (now ${v})`, ok: v >= c[1] }; }
    case 'subjects': { const t = alive(S).filter(x => x.subjectOf === n.tag && x.subjectType !== 'tributary').length; return { text: `Have ${c[1]} subjects (now ${t})`, ok: t >= c[1] }; }
    case 'allies': return { text: `Have ${c[1]} allies (now ${n.allies.length})`, ok: n.allies.length >= c[1] };
    case 'marriages': return { text: `${c[1]} royal marriages (now ${n.marriages?.length || 0})`, ok: (n.marriages?.length || 0) >= c[1] };
    case 'armyTradition': return { text: `Army tradition ${c[1]} (now ${Math.round(n.armyTradition)})`, ok: n.armyTradition >= c[1] };
    case 'provinces': return { text: `Own ${c[1]} provinces (now ${n.nprov})`, ok: n.nprov >= c[1] };
    case 'tech': return { text: `${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c[1]]} technology ${c[2]} (now ${n.tech[c[1]]})`, ok: n.tech[c[1]] >= c[2] };
    case 'inst': return { text: `Embrace ${nice(c[1])}`, ok: n.inst.includes(c[1]) };
    case 'rel': return { text: `State religion is ${c[1]}`, ok: n.rel === c[1] };
    case 'unity': { const u = n.unity ?? 1; return { text: `Religious unity of ${Math.round(c[1] * 100)}%`, ok: u >= c[1] }; }
    case 'legit': return { text: `Legitimacy ${c[1]} (now ${Math.round(n.legitimacy ?? 100)})`, ok: (n.legitimacy ?? 100) >= c[1] };
    case 'independent': return { text: 'Be independent', ok: !n.subjectOf };
    case 'emperor': return { text: 'Be Holy Roman Emperor', ok: !!n.emperor };
    case 'peace': return { text: 'Not at war', ok: !S.wars.some(w => w.att.includes(n.tag) || w.def.includes(n.tag)) };
    case 'rank': return { text: `Be ${c[1] >= 3 ? 'an Empire' : 'a Kingdom'}`, ok: (n.govRank || 1) >= c[1] };
    case 'gp': return { text: 'Be a Great Power', ok: !!(n.rank && n.rank <= 8) };
    case 'monthly': { const r = n.ruler || {}, v = 3 + (r[c[1]] || 0) + (n.adv?.[c[1]] || 0) + (mod(n, c[1] + 'Pts') || 0); return { text: `Gain ${c[2]} ${{ adm: 'administrative', dip: 'diplomatic', mil: 'military' }[c[1]]} power a month (now ${Math.round(v)})`, ok: v >= c[2] }; }
    case 'navyTradition': return { text: `Navy tradition ${c[1]} (now ${Math.round(n.navyTradition || 0)})`, ok: (n.navyTradition || 0) >= c[1] };
    case 'noHRE': return { text: 'The Holy Roman Empire no longer exists', ok: !S.hre || !alive(S).some(x => x.emperor) };
    case 'noRebels': { const bad = provsOf(S, n.tag).some(id => (S.provinces[id].ctrl || n.tag).startsWith('REB')); return { text: 'No province held by rebels', ok: !bad }; }
    case 'cot': { const t = provsOf(S, n.tag).some(id => (S.provinces[id].cot || 0) >= c[1]); return { text: `Own a level ${c[1]} centre of trade`, ok: t }; }
    case 'advisor': { const v = n.adv?.[c[1]] || 0; return { text: `Employ a level ${c[2]} ${{ adm: 'administrative', dip: 'diplomatic', mil: 'military' }[c[1]]} advisor (now ${v})`, ok: v >= c[2] }; }
    case 'battles': return { text: `Win ${c[1]} battles (now ${n.battlesWon || 0})`, ok: (n.battlesWon || 0) >= c[1] };
    case 'reforms': { const k = (n.reforms || []).length; return { text: `Have ${c[1]} government reforms (now ${k})`, ok: k >= c[1] }; }
    case 'noLoans': return { text: 'No outstanding loans', ok: n.loans.length === 0 };
    case 'notTribal': return { text: 'Not a tribal government', ok: n.gov !== 'tribal' };
    case 'dof': return { text: 'Be the leading power of our faith (a Great Power)', ok: !!(n.rank && n.rank <= 8) };
    case 'gone': return { text: `${nm(c[1])} is gone or our subject`, ok: !S.nations[c[1]]?.alive || S.nations[c[1]].subjectOf === n.tag };
    case 'subject': return { text: `${nm(c[1])} is our subject`, ok: S.nations[c[1]]?.subjectOf === n.tag };
    case 'ally': return { text: `Allied to ${nm(c[1])}`, ok: n.allies.includes(c[1]) };
    case 'opinion': return { text: `${nm(c[1])} has an opinion of ${c[2]} of us`, ok: opinion(S, c[1], n.tag) >= c[2] };
    case 'tradeShare': { const home = S.provinces[n.capital].node; const v = tradeView(S, n).find(x => c[2] === 'home' ? x.home : x.name.toLowerCase() === c[2]);
      return { text: `${Math.round(c[1] * 100)}% of the trade in ${c[2] === 'home' ? 'our home node' : c[2]} (now ${Math.round((v?.share || 0) * 100)}%)`, ok: (v?.share || 0) >= c[1] }; }
    case 'provDev': { const ids = c[1]; return { text: `${listN(ids.map(id => pname(S, id)))}: development ${c[2]}`, ok: ids.every(id => ownsP(S, n, id) && devOf(S.provinces[id]) >= c[2]) }; }
    case 'provBase': return { text: `${listN(c[1].map(id => pname(S, id)))}: ${TYPE[['tax', 'production', 'manpower'][c[2]]]} ${c[3]}`, ok: c[1].every(id => ownsP(S, n, id) && S.provinces[id].d[c[2]] >= c[3]) };
    case 'provBld': return { text: `${listN(c[1].map(id => pname(S, id)))}: has a ${nice(c[2])}`, ok: c[1].every(id => ownsP(S, n, id) && S.provinces[id].bld[c[2]]) };
    case 'hreReforms': { const k = S.hre?.reforms?.length || 0; return { text: `${c[1]} imperial reform${c[1] > 1 ? 's' : ''} passed (now ${k})`, ok: k >= c[1] }; }
    case 'any': { const alts = c[1].map(x => condCheck(S, n, x)); return { text: 'Any of: ' + alts.map(a => a.text).join(' — or — '), ok: alts.some(a => a.ok) }; }
  }
  return { text: k, ok: false };
}
// the provinces a mission wants us to own (for claims and the AI)
export function condProvinces(S, conds) {
  const out = [];
  for (const c of conds || []) {
    if (c[0] === 'own') out.push(...c[1]);
    else if (c[0] === 'ownAll') for (const a of c[2]) out.push(...(S.areas[c[1] + a] || []));
    else if (c[0] === 'ownN') { for (const a of c[3]) out.push(...(S.areas[c[2] + a] || [])); out.push(...(c[4] || [])); }
    else if (c[0] === 'any') out.push(...condProvinces(S, c[1]));
  }
  return out;
}
const condTags = conds => (conds || []).flatMap(c => ['gone', 'subject'].includes(c[0]) ? [c[1]] : c[0] === 'any' ? condTags(c[1]) : []);

// Each requirement as a line with a tick, like the classic mission tooltip.
export function goalChecks(S, n, m) {
  const g = m.goal, out = [], nm = t => S.nations[t]?.name || t;
  const add = (text, ok) => out.push({ text, ok });
  if (g.c) for (const c of g.c) out.push(condCheck(S, n, c));
  // either/or: the mission is met if any one alternative is fully met
  if (g.anyOf) { const alts = g.anyOf.map(sub => goalChecks(S, n, { goal: sub })); const ok = alts.some(a => a.every(c => c.ok)); add('Either: ' + alts.map(a => a.map(c => c.text).join(' and ')).join(' — or — '), ok); }
  if (g.unionOver) for (const t of g.unionOver) add(`${nm(t)} is our subject or personal-union partner`, S.nations[t]?.subjectOf === n.tag);
  if (g.forceLimitPct) { const r = regimentsOf(S, n.tag), t = r.inf + r.cav + r.art, fl = forceLimit(S, n); add(`Army at ${Math.round(g.forceLimitPct * 100)}% of the force limit (now ${t}/${fl})`, t >= fl * g.forceLimitPct); }
  if (g.manpowerPct) add(`Manpower at ${Math.round(g.manpowerPct * 100)}% (now ${Math.round(n.manpower / Math.max(1, n.maxManpower) * 100)}%)`, n.manpower >= n.maxManpower * g.manpowerPct);
  if (g.heavyShips) { const c = Object.values(S.fleets || {}).filter(f => f.owner === n.tag).reduce((s, f) => s + f.ships.filter(x => x.type === 'heavy').length, 0); add(`At least ${g.heavyShips} heavy ships (now ${c})`, c >= g.heavyShips); }
  if (g.largestNavy) { const by = {}; for (const f of Object.values(S.fleets || {})) by[f.owner] = (by[f.owner] || 0) + f.ships.length; const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; add('Have the largest navy in the world', top?.[0] === n.tag); }
  if (g.tradeShare) { const v = tradeView(S, n).find(x => x.name.toLowerCase().replace(/ /g, '_') === g.tradeShare.node); const sh = v?.share || 0; add(`${Math.round(g.tradeShare.pct * 100)}% trade power in ${g.tradeShare.node.replace(/_/g, ' ')} (now ${Math.round(sh * 100)}%)`, sh >= g.tradeShare.pct); }
  if (g.merchants) { const c = Object.keys(n.merch || {}).length; add(`Merchants in ${g.merchants} nodes (now ${c})`, c >= g.merchants); }
  if (g.mandate) add(`Mandate of Heaven ${g.mandate} (now ${Math.round(S.celestial?.mandate || 0)})`, S.celestial?.tag === n.tag && S.celestial.mandate >= g.mandate);
  if (g.electors) { const c = alive(S).filter(x => x.elector && x.tag !== n.tag && opinion(S, x.tag, n.tag) >= 50).length; add(`${g.electors} electors think well of us (opinion 50+; now ${c})`, c >= g.electors); }
  if (g.emperor) add('Be Holy Roman Emperor', !!n.emperor);
  if (g.own) for (const a of g.own) { const sh = areaShare(S, n.tag, a), need = g.pct ?? 0.8; add(`Own ${Math.round(need * 100)}% of ${nice(a)} (now ${Math.round(sh * 100)}%)`, sh >= need); }
  if (g.dev) add(`Total development of at least ${g.dev} (now ${n.dev})`, n.dev >= g.dev);
  if (g.army) { const r = regimentsOf(S, n.tag), t = r.inf + r.cav + r.art; add(`At least ${g.army} regiments (now ${t})`, t >= g.army); }
  if (g.artillery) { const r = regimentsOf(S, n.tag); add(`At least ${g.artillery} artillery regiments (now ${r.art})`, r.art >= g.artillery); }
  if (g.tech) for (const k in g.tech) add(`${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[k]} technology ${g.tech[k]} (now ${n.tech[k]})`, n.tech[k] >= g.tech[k]);
  if (g.allied) { if (g.allied.length) add(`Alliance or subject: ${g.allied.map(nm).join(' or ')}`, g.allied.some(t => n.allies.includes(t) || S.nations[t]?.subjectOf === n.tag)); else add('Have at least one ally', n.allies.length > 0); }
  if (g.stab != null) add(`Stability ${g.stab} or higher (now ${n.stab})`, n.stab >= g.stab);
  if (g.gone) for (const t of g.gone) add(`${nm(t)} is gone or our subject`, !S.nations[t]?.alive || S.nations[t].subjectOf === n.tag);
  if (g.independent) add('Be independent', !n.subjectOf);
  if (g.colonies) { const ids = S.areas[g.colonies.area] || []; const c = ids.filter(id => S.provinces[id].own === n.tag).length; add(`Own ${g.colonies.n} provinces in ${nice(g.colonies.area)} (now ${c})`, c >= g.colonies.n); }
  if (g.gp) add('Be a Great Power', !!(n.rank && n.rank <= 8));
  if (g.rank) add(`Be ranked #${g.rank} or better (now #${n.rank || '-'})`, !!(n.rank && n.rank <= g.rank));
  if (g.buildings) { const c = provsOf(S, n.tag).reduce((s, id) => s + Object.keys(S.provinces[id].bld).length, 0); add(`At least ${g.buildings} buildings (now ${c})`, c >= g.buildings); }
  if (g.income) { const i = n.income?.gross || 0; add(`Monthly income of ${g.income} ducats (now ${i.toFixed(1)})`, i >= g.income); }
  if (g.prestige) add(`Prestige ${g.prestige} (now ${Math.round(n.prestige)})`, n.prestige >= g.prestige);
  if (g.provinces) add(`Own ${g.provinces} provinces (now ${n.nprov})`, n.nprov >= g.provinces);
  if (g.subjects) { const c = alive(S).filter(x => x.subjectOf === n.tag).length; add(`Have ${g.subjects} subjects (now ${c})`, c >= g.subjects); }
  if (g.inst) add(`Embrace ${nice(g.inst)}`, n.inst.includes(g.inst));
  if (g.noLoans) add('No outstanding loans', n.loans.length === 0);
  if (g.treasury) add(`${g.treasury} ducats in the treasury (now ${Math.round(n.treasury)})`, n.treasury >= g.treasury);
  if (g.capitalDev) { const d = devOf(S.provinces[n.capital]); add(`Capital development ${g.capitalDev} (now ${d})`, d >= g.capitalDev); }
  if (g.armyTradition) add(`Army tradition ${g.armyTradition} (now ${Math.round(n.armyTradition)})`, n.armyTradition >= g.armyTradition);
  if (g.religion) add(`State religion is ${g.religion}`, n.rel === g.religion);
  if (g.ships) { const c = Object.values(S.fleets || {}).filter(f => f.owner === n.tag).reduce((s, f) => s + f.ships.length, 0); add(`At least ${g.ships} ships (now ${c})`, c >= g.ships); }
  if (g.formed) add(`Form ${g.formed[0].toUpperCase() + g.formed.slice(1)} (a decision)`, n.formed?.includes(g.formed) || S.flags['formed_' + g.formed] === n.tag);
  if (g.hreReforms) add(`${g.hreReforms} imperial reforms passed (now ${S.hre?.reforms.length || 0})`, (S.hre?.reforms.length || 0) >= g.hreReforms);
  if (g.states) add(`At least ${g.states} states (now ${n.states?.length || 0})`, (n.states?.length || 0) >= g.states);
  return out;
}
export const goalMet = (S, n, m) => goalChecks(S, n, m).every(c => c.ok);

export function rewardLines(r) {
  const out = [];
  if (r.claims) out.push(`Permanent claims on ${r.claims.map(nice).join(', ')}`);
  if (r.cores) out.push(`Cores on our provinces in ${r.cores.map(nice).join(', ')}`);
  if (r.prestige) out.push(`Prestige +${r.prestige}`);
  if (r.gold) out.push(`${r.gold} months of income`);
  if (r.stab) out.push(`Stability +${r.stab}`);
  if (r.manpower) out.push(`${Math.round(r.manpower * 100)}% of max manpower`);
  for (const c of ['adm', 'dip', 'mil']) if (r[c]) out.push(`${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]} power +${r[c]}`);
  if (r.devArea) out.push(`+${r.devArea.n} development across ${nice(r.devArea.area)}`);
  if (r.unionCB) out.push(`A claim to the throne of ${r.unionCB.join(', ')} (war for a personal union)`);
  if (r.ia) out.push(`Imperial authority +${r.ia}`);
  if (r.mandate) out.push(`Mandate +${r.mandate}`);
  if (r.claimP?.length) out.push(`Permanent claims on ${r.claimP.length} province${r.claimP.length > 1 ? 's' : ''}`);
  if (r.nbrAreas) out.push('Permanent claims on every neighbouring area');
  if (r.nbrProvs) out.push('Claims on every neighbouring province');
  if (r.provDev) for (const [id, i, k] of r.provDev) out.push(`+${k} ${TYPE[['tax', 'production', 'manpower'][i]]} in ${id === 'cap' ? 'the capital' : 'a named province'}`);
  if (r.merc) out.push(`Mercantilism +${r.merc}`);
  if (r.navyTradition) out.push(`Navy tradition +${r.navyTradition}`);
  if (r.legitimacy) out.push(`Legitimacy +${r.legitimacy}`);
  if (r.reformProgress) out.push(`Government reform progress +${r.reformProgress}`);
  if (r.ruler) for (const [i, k] of r.ruler) out.push(`Ruler ${['administrative', 'diplomatic', 'military'][i]} skill +${k}`);
  if (r.simple) out.push('(the EU4 reward uses mechanics this game does not have)');
  if (r.ducats) out.push(`${r.ducats} ducats`);
  if (r.armyTradition) out.push(`Army tradition +${r.armyTradition}`);
  if (r.cb) for (const [t, name, y] of r.cb) out.push(`“${name}” casus belli against ${t} for ${y} years`);
  if (r.mod) out.push(`“${r.mod.name}” for ${r.mod.years} years: ${Object.entries(r.mod.fx).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? Math.round(v * 100) + '%' : v}`).join(', ')}`);
  return out;
}

function grantClaims(S, n, areas) {
  for (const a of areas) for (const id of S.areas[a] || []) {
    const p = S.provinces[id];
    if (p.own === n.tag || !p.own) continue;
    if (S.nations[p.own]?.subjectOf === n.tag || n.allies.includes(p.own)) continue;
    if (!p.claims.includes(n.tag)) p.claims.push(n.tag);
  }
}

export function completeMission(S, n, m) {
  const r = m.reward;
  n.mDone.push(m.id); n.mOpen = n.mOpen.filter(x => x !== m.id);
  if (r.claims) grantClaims(S, n, r.claims);
  if (r.cores) for (const a of r.cores) for (const id of S.areas[a] || []) { const p = S.provinces[id]; if (p.own === n.tag && !p.cores.includes(n.tag)) { p.cores.push(n.tag); p.coreProgress = null; } }
  if (r.prestige) n.prestige = Math.min(100, n.prestige + r.prestige);
  if (r.gold) n.treasury += r.gold * Math.max(1, n.income?.gross || 1);
  if (r.stab) n.stab = Math.min(3, n.stab + r.stab);
  if (r.manpower) n.manpower = Math.min(n.maxManpower, n.manpower + n.maxManpower * r.manpower);
  for (const c of ['adm', 'dip', 'mil']) if (r[c]) n.pts[c] = Math.min(999, n.pts[c] + r[c]);
  if (r.devArea) { const ids = (S.areas[r.devArea.area] || []).filter(id => S.provinces[id].own === n.tag); for (let k = 0; k < r.devArea.n && ids.length; k++) S.provinces[ids[k % ids.length]].d[k % 3]++; }
  if (r.mod) addMod(S, n, r.mod.name, r.mod.years * 12, r.mod.fx);
  const claim = id => { const p = S.provinces[id]; if (!p || p.k !== 'l' || p.own === n.tag || !p.own && false) return; if (p.own && (S.nations[p.own]?.subjectOf === n.tag || n.allies.includes(p.own))) return; if (!p.claims.includes(n.tag)) p.claims.push(n.tag); };
  if (r.claimP) r.claimP.forEach(claim);
  // the AI gets these claims too; its war logic (engine/ai.js) is what keeps it from attacking every neighbour
  if (r.nbrProvs || r.nbrAreas) { const mine = new Set(provsOf(S, n.tag)), nb = new Set();
    for (const id of mine) for (const j of S.provinces[id].adj || []) if (!mine.has(j) && S.provinces[j]?.k === 'l') nb.add(j);
    const pick = list => list;
    if (r.nbrAreas) { const keys = new Set(); for (const [k, ids] of Object.entries(S.areas)) if (k.startsWith('a:') && ids.some(id => nb.has(id))) keys.add(k); for (const k of pick([...keys], 1)) S.areas[k].forEach(claim); }
    else pick([...nb], 2).forEach(claim); }
  if (r.provDev) for (const [id0, i, k] of r.provDev) { const id = id0 === 'cap' ? n.capital : id0; if (S.provinces[id]?.own === n.tag) S.provinces[id].d[i] += k; }
  if (r.merc) n.mercantilism = Math.min(100, (n.mercantilism ?? 10) + r.merc);
  if (r.navyTradition) n.navyTradition = Math.min(100, (n.navyTradition || 0) + r.navyTradition);
  if (r.legitimacy) n.legitimacy = Math.min(100, (n.legitimacy ?? 50) + r.legitimacy);
  if (r.reformProgress) n.reformProgress = (n.reformProgress || 0) + r.reformProgress;
  if (r.ruler && n.ruler) for (const [i, k] of r.ruler) { const key = ['adm', 'dip', 'mil'][i]; if (n.ruler[key] != null) n.ruler[key] = Math.min(6, n.ruler[key] + k); else if (Array.isArray(n.ruler.stats)) n.ruler.stats[i] = Math.min(6, n.ruler.stats[i] + k); }
  if (r.ducats) n.treasury += r.ducats;
  if (r.armyTradition) n.armyTradition = Math.min(100, n.armyTradition + r.armyTradition);
  if (r.cb) { n.startCBs ||= {}; n.missionCBs ||= {}; for (const [t, name, y] of r.cb) { n.missionCBs[t] = { name, until: S.day + y * 365 }; if (/subjugat|union/i.test(name)) n.unionClaims = [...new Set([...(n.unionClaims || []), t])]; } }
  if (r.unionCB) n.unionClaims = [...new Set([...(n.unionClaims || []), ...r.unionCB])];
  if (r.ia && S.hre) S.hre.ia = Math.min(100, S.hre.ia + r.ia);
  if (r.mandate && S.celestial?.tag === n.tag) S.celestial.mandate = Math.min(100, S.celestial.mandate + r.mandate);
  if (n.tag === S.player) log(S, `Mission complete: ${m.title}.`, n.tag);
  else if (MISSIONS[n.tag]) log(S, `${n.name} completed “${m.title}”.`, n.tag, m.ai >= 3);
}

export function missionsMonth(S) {
  for (const n of alive(S)) {
    n.dev0 ??= n.dev;
    const tree = treeOf(n);
    for (const m of tree) {
      if (n.mDone.includes(m.id)) continue;
      const open = m.req.every(r => n.mDone.includes(r)) && S.date.y >= m.year;
      if (open && !n.mOpen.includes(m.id)) {
        n.mOpen.push(m.id); if (m.goal.own) grantClaims(S, n, m.goal.own);
        // (EU4 trees hand out claims as mission rewards, not when a mission opens)
        if (m.goal.gone) for (const t of m.goal.gone) for (const id of provsOf(S, t)) { const p = S.provinces[id]; if (!p.claims.includes(n.tag)) p.claims.push(n.tag); }
      }
      if (!open) continue;
      // the AI looks at its missions every third month, and takes later rows of an EU4 tree no faster than one every eight years
      if (n.tag !== S.player && (!m.row || (S.date.m + n.tag.charCodeAt(0)) % 3 === 0 && S.date.y >= 1444 + 8 * (m.row - 1)) && goalMet(S, n, m)) completeMission(S, n, m);
    }
  }
}

// Areas the AI wants because of open missions, with weights (later = more urgent).
export function missionTargets(S, n) {
  const out = new Map();
  for (const id of n.mOpen) {
    const m = treeOf(n).find(x => x.id === id); if (!m?.goal.own && !m?.goal.c) continue;
    const overdue = Math.max(0, S.date.y - m.year);
    if (m.goal.c) { const ids = condProvinces(S, m.goal.c); if (!ids.length) continue; const key = 'm:' + m.id; S.areas[key] ||= [...new Set(ids)]; out.set(key, (out.get(key) || 0) + m.ai * (1 + Math.min(4, overdue / 40))); continue; }
    for (const a of m.goal.own) out.set(a, (out.get(a) || 0) + m.ai * (1 + overdue / 15));
  }
  return out;
}

// Realms an open mission wants gone (annexed or made subjects), with weights.
export function missionTagTargets(S, n) {
  const out = new Map();
  for (const id of n.mOpen) {
    const m = treeOf(n).find(x => x.id === id); if (!m?.goal.gone && !m?.goal.c) continue;
    const overdue = Math.max(0, S.date.y - m.year);
    for (const t of m.goal.gone || condTags(m.goal.c)) if (S.nations[t]?.alive && S.nations[t].subjectOf !== n.tag) out.set(t, (out.get(t) || 0) + m.ai * (1 + overdue / 15));
  }
  return out;
}
