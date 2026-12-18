// Mission trees: open, check, complete, reward. The AI completes automatically;
// the player clicks "Complete" in the mission window.
import { MISSIONS, GENERIC } from '../data/missions.js';
import { areaShare, addMod, log, alive, provsOf, devOf, opinion } from './core.js';
import { regimentsOf, forceLimit, tradeView } from './economy.js';

export const treeOf = n => MISSIONS[n.tag] || GENERIC;
const nice = a => a.replaceAll('_', ' ');

// Each requirement as a line with a tick, like the classic mission tooltip.
export function goalChecks(S, n, m) {
  const g = m.goal, out = [], nm = t => S.nations[t]?.name || t;
  const add = (text, ok) => out.push({ text, ok });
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
  if (r.unionCB) n.unionClaims = [...new Set([...(n.unionClaims || []), ...r.unionCB])];
  if (r.ia && S.hre) S.hre.ia = Math.min(100, S.hre.ia + r.ia);
  if (r.mandate && S.celestial?.tag === n.tag) S.celestial.mandate = Math.min(100, S.celestial.mandate + r.mandate);
  if (n.tag === S.player) log(S, `Mission complete: ${m.title}.`, n.tag);
  else if (MISSIONS[n.tag]) log(S, `${n.name} completed “${m.title}”.`, n.tag, m.ai >= 3);
}

export function missionsMonth(S) {
  for (const n of alive(S)) {
    const tree = treeOf(n);
    for (const m of tree) {
      if (n.mDone.includes(m.id)) continue;
      const open = m.req.every(r => n.mDone.includes(r)) && S.date.y >= m.year;
      if (open && !n.mOpen.includes(m.id)) {
        n.mOpen.push(m.id); if (m.goal.own) grantClaims(S, n, m.goal.own);
        if (m.goal.gone) for (const t of m.goal.gone) for (const id of provsOf(S, t)) { const p = S.provinces[id]; if (!p.claims.includes(n.tag)) p.claims.push(n.tag); }
      }
      if (!open) continue;
      if (n.tag !== S.player && goalMet(S, n, m)) completeMission(S, n, m);
    }
  }
}

// Areas the AI wants because of open missions, with weights (later = more urgent).
export function missionTargets(S, n) {
  const out = new Map();
  for (const id of n.mOpen) {
    const m = treeOf(n).find(x => x.id === id); if (!m?.goal.own) continue;
    const overdue = Math.max(0, S.date.y - m.year);
    for (const a of m.goal.own) out.set(a, (out.get(a) || 0) + m.ai * (1 + overdue / 15));
  }
  return out;
}

// Realms an open mission wants gone (annexed or made subjects), with weights.
export function missionTagTargets(S, n) {
  const out = new Map();
  for (const id of n.mOpen) {
    const m = treeOf(n).find(x => x.id === id); if (!m?.goal.gone) continue;
    const overdue = Math.max(0, S.date.y - m.year);
    for (const t of m.goal.gone) if (S.nations[t]?.alive && S.nations[t].subjectOf !== n.tag) out.set(t, (out.get(t) || 0) + m.ai * (1 + overdue / 15));
  }
  return out;
}
