// Ideas, national ideas, policies, estates, diplomatic actions, generals, mercenaries, missionaries.
// Everything feeds the shared modifier list (n.mods), so effects reach the economy and combat code.
import { sendDiplomat } from './diplomacy.js';
import { IDEA_GROUPS, IDEA_SLOT_TECH, ideaCost, POLICIES, MAX_POLICIES, AI_GROUP_ORDER, groupAllowed } from '../data/ideagroups.js';
import { nationalIdeasFor } from '../data/ideas.js';
import { mod, addMod, log, alive, provsOf, devOf, opinion, atWarWith, distTags } from './core.js';

// ---------------- ideas ----------------
export function initStatecraft(n) {
  n.ideas ||= { groups: [], policies: [] };
  n.estates ||= { clergy: { loyalty: 50, influence: 30, priv: [] }, nobility: { loyalty: 50, influence: 40, priv: [] }, burghers: { loyalty: 50, influence: 30, priv: [] } };
  for (const k of estatesFor(n)) n.estates[k] ||= { loyalty: 50, influence: 25, priv: [], land: 0 };
  n.improved ||= {}; n.marriages ||= []; n.guarantees ||= []; n.access ||= [];
}
export const ideaSlots = n => IDEA_SLOT_TECH.filter(t => n.tech.adm >= t).length;
export const ideasTaken = n => n.ideas.groups.reduce((s, g) => s + g.taken, 0);
export const nationalUnlocked = n => Math.min(7, Math.floor(ideasTaken(n) / 3));

export function refreshIdeaMods(S, n) {
  initStatecraft(n);
  n.mods = n.mods.filter(m => !m.src);
  const push = (name, fx, src) => { if (Object.keys(fx).length) n.mods.push({ name, until: 1e9, fx, src }); };
  const ni = nationalIdeasFor(n), un = nationalUnlocked(n);
  const nat = { ...ni.traditions };
  ni.ideas.slice(0, un).forEach(i => { for (const [k, v] of Object.entries(i.fx)) nat[k] = (nat[k] || 0) + v; });
  if (un >= 7) for (const [k, v] of Object.entries(ni.ambition)) nat[k] = (nat[k] || 0) + v;
  push(ni.name, nat, 'national');
  const grp = {};
  for (const g of n.ideas.groups) { const G = IDEA_GROUPS[g.id]; G.ideas.slice(0, g.taken).forEach(i => { for (const [k, v] of Object.entries(i.fx)) grp[k] = (grp[k] || 0) + v; }); if (g.taken >= IDEA_GROUPS[g.id].ideas.length) for (const [k, v] of Object.entries(G.bonus)) grp[k] = (grp[k] || 0) + v; }
  push('Idea groups', grp, 'groups');
  const pol = {};
  for (const id of n.ideas.policies) { const p = POLICIES.find(x => x.id === id); if (p) for (const [k, v] of Object.entries(p.fx)) pol[k] = (pol[k] || 0) + v; }
  push('Policies', pol, 'policies');
  const est = estateFx(n); push('Estates', est, 'estates');
}
export function pickGroup(S, n, id) {
  initStatecraft(n);
  if (!IDEA_GROUPS[id] || n.ideas.groups.some(g => g.id === id)) return 'Already chosen';
  if (n.ideas.groups.length >= ideaSlots(n)) return 'No free idea slot (more come with administrative technology)';
  if (!groupAllowed(n, id)) return `Only a ${IDEA_GROUPS[id].gov} can take ${IDEA_GROUPS[id].name} ideas`;
  n.ideas.groups.push({ id, taken: 0 }); refreshIdeaMods(S, n); return null;
}
export function buyIdea(S, n, id) {
  const g = n.ideas.groups.find(x => x.id === id); if (!g || g.taken >= IDEA_GROUPS[g.id].ideas.length) return 'Nothing to buy';
  const G = IDEA_GROUPS[id], cost = ideaCost(n, ideasTaken(n));
  if (n.pts[G.cat] < cost) return `Need ${cost} ${G.cat.toUpperCase()}`;
  n.pts[G.cat] -= cost; g.taken++;
  const before = nationalUnlocked({ ideas: { groups: n.ideas.groups.map(x => x === g ? { ...x, taken: x.taken - 1 } : x) } });
  refreshIdeaMods(S, n);
  if (n.tag === S.player) { log(S, `Idea adopted: ${G.ideas[g.taken - 1].name}.`, n.tag); if (nationalUnlocked(n) > before) log(S, `National idea unlocked: ${nationalIdeasFor(n).ideas[nationalUnlocked(n) - 1].name}.`, n.tag); }
  return null;
}
export const policiesAvailable = n => POLICIES.filter(p => [p.a, p.b].every(id => n.ideas.groups.some(g => g.id === id && g.taken >= IDEA_GROUPS[g.id].ideas.length)));
export function togglePolicy(S, n, id) {
  const p = POLICIES.find(x => x.id === id); if (!p) return 'Unknown policy';
  if (n.ideas.policies.includes(id)) { n.ideas.policies = n.ideas.policies.filter(x => x !== id); refreshIdeaMods(S, n); return null; }
  if (!policiesAvailable(n).includes(p)) return 'Complete both idea groups first';
  if (n.ideas.policies.filter(x => POLICIES.find(q => q.id === x)?.cat === p.cat).length >= MAX_POLICIES) return `At most ${MAX_POLICIES} ${p.cat.toUpperCase()} policies`;
  n.ideas.policies.push(id); refreshIdeaMods(S, n); return null;
}

const ESTATE_LAND = { clergy: 15, nobility: 30, burghers: 15 };
// ---------------- estates ----------------
export const ESTATES = {
  clergy: { name: 'Clergy', good: { stabCost: -0.1, unrest: -1 }, bad: { unrest: 2, stabCost: 0.1 },
    priv: [['tithes', 'Church Tithes', { tax: -0.05 }, 15, 10], ['schools', 'Church Schools', { techCost: -0.03 }, 10, 10], ['inquisition', 'Religious Courts', { missionary: 0.02 }, 10, 15], ['clergy_adm', 'Clergy in the Administration', { admPts: 1 }, 10, 10, 10]],
    support: ['Ask for the Church\'s blessing', 'Stability +1'] },
  nobility: { name: 'Nobility', good: { morale: 0.05, manpower: 0.1 }, bad: { manpower: -0.2, morale: -0.05 },
    priv: [['officers', 'Noble Officer Corps', { generalPips: 1 }, 15, 10], ['serfdom', 'Strengthened Serfdom', { production: -0.05, manpower: 0.1 }, 20, 10], ['land_rights', 'Hereditary Land Rights', { tax: -0.05 }, 15, 15, 5], ['noble_mil', 'Nobles in the Military', { milPts: 1 }, 10, 10, 10], ['noble_diplomacy', 'Noble Diplomatic Corps (+2 diplomatic relations; needs 2+ subjects)', {}, 10, 10]],
    support: ['Call the noble levies', '20% of max manpower'] },
  burghers: { name: 'Burghers', good: { production: 0.1, trade: 0.05 }, bad: { tax: -0.15, production: -0.05 },
    priv: [['charters', 'Town Charters', { production: 0.05, tax: -0.05 }, 15, 10], ['monopoly', 'Trade Monopolies', { trade: 0.05, interest: 0.01 }, 10, 15], ['councils', 'Seats in the Council', { advisorCost: -0.1 }, 10, 10], ['burgher_dip', 'Burghers in the Diplomatic Corps', { dipPts: 1 }, 10, 10, 10], ['burgher_loans', 'Indebted to the Burghers (5 loans at 1%)', {}, 10, 10]],
    support: ['Ask the guilds for a loan', '6 months of income, interest-free'] },
  dhimmi: { name: 'Dhimmi', good: { tax: 0.1, unrest: -1 }, bad: { unrest: 2, tax: -0.05 },
    priv: [['dhimmi_rights', 'Guaranteed Autonomy', { unrest: -1 }, 15, 10], ['dhimmi_tax', 'Jizya Exemptions', { tax: -0.05, manpower: 0.05 }, 10, 5]], support: ['Raise a special tax on the Dhimmi', '6 months of income'] },
  cossacks: { name: 'Cossacks', good: { cavalry: 0.1, manpower: 0.1 }, bad: { unrest: 2, cavalry: -0.05 },
    priv: [['cossack_land', 'Free Hosts on the Frontier', { cavalry: 0.1 }, 15, 10], ['cossack_registry', 'Registered Cossacks', { manpower: 0.1 }, 10, 10]], support: ['Call the Cossack hosts', '20% of max manpower'] },
  tribes: { name: 'Tribes', good: { cavalry: 0.1, manpower: 0.15 }, bad: { unrest: 2, manpower: -0.1 },
    priv: [['tribal_pastures', 'Grazing Rights', { manpower: 0.1 }, 15, 10], ['tribal_council', 'The Kurultai', { stabCost: -0.1 }, 10, 15]], support: ['Summon the clans to war', '20% of max manpower'] },
  eunuchs: { name: 'Eunuchs', good: { tax: 0.1, advisorCost: -0.1 }, bad: { stabCost: 0.1, tax: -0.1 },
    priv: [['eunuch_fleet', 'Treasure Fleets', { trade: 0.05 }, 15, 10], ['eunuch_court', 'Palace Administration', { advisorCost: -0.1 }, 10, 15]], support: ['Let the eunuchs run the treasury', '6 months of income, interest-free'] },
};
// which estates each realm has, and what each is called there (reference: estates differ by faith, region and government)
const MUSLIM = ['sunni', 'shiite', 'ibadi'], DHARMIC = ['hindu', 'buddhist', 'jain', 'sikh'];
export function estatesFor(n) {
  const list = ['clergy', 'nobility', 'burghers'];
  if (n.techGroup === 'nomadic' || (n.gov === 'tribal' && MUSLIM.includes(n.rel) && ['GOL', 'KAZ', 'NOG', 'CRI', 'SHY', 'UZB', 'CHG', 'OIR', 'MGK', 'KHA'].includes(n.tag))) list[1] = 'tribes';
  if (MUSLIM.includes(n.rel)) list.push('dhimmi');
  if (['POL', 'LIT', 'MOS', 'RUS', 'UKR', 'PLC', 'RYA', 'NOV', 'KIE'].includes(n.tag) || (n.formed || []).some(f => ['russia', 'commonwealth'].includes(f))) list.push('cossacks');
  if (['MNG', 'QNG'].includes(n.tag) || (n.formed || []).includes('qing')) list.push('eunuchs');
  return list;
}
export function estateName(n, k) {
  if (k === 'clergy') return MUSLIM.includes(n.rel) ? 'Ulema' : n.rel === 'hindu' ? 'Brahmins' : n.rel === 'buddhist' ? 'Buddhist Clergy' : n.rel === 'confucian' ? 'Scholar-Officials' : n.rel === 'shinto' ? 'Shinto Priesthood' : 'Clergy';
  if (k === 'nobility') return n.techGroup === 'indian' && n.rel === 'hindu' ? 'Rajputs' : ['ASH'].includes(n.tag) || n.daimyo ? 'Samurai' : n.gov === 'republic' ? 'Patricians' : 'Nobility';
  if (k === 'burghers') return n.techGroup === 'indian' && n.rel === 'hindu' ? 'Vaishyas' : 'Burghers';
  return ESTATES[k]?.name || k;
}
function estateFx(n) {
  const out = {};
  const add = fx => { for (const [k, v] of Object.entries(fx)) out[k] = (out[k] || 0) + v; };
  for (const k of estatesFor(n)) { const E = ESTATES[k];
    const e = n.estates[k]; if (!e) continue;
    if (e.loyalty >= 60) add(E.good); else if (e.loyalty < 30) add(E.bad);
    for (const id of e.priv) { const p = E.priv.find(x => x[0] === id); if (p) add(p[2]); }
  }
  return out;
}
export function estatesMonth(S, n) {
  initStatecraft(n);
  for (const k of estatesFor(n)) { const E = ESTATES[k];
    const e = n.estates[k];
    const privLoy = e.priv.reduce((s, id) => s + (E.priv.find(x => x[0] === id)?.[3] || 0), 0);
    const privInf = e.priv.reduce((s, id) => s + (E.priv.find(x => x[0] === id)?.[4] || 0), 0);
    const target = 45 + mod(n, 'estateLoyalty') + privLoy - Math.max(0, n.stab) * -2 + (n.stab < 0 ? -10 : 0);
    e.loyalty += (Math.min(100, target) - e.loyalty) * 0.03;
    const infTarget = (k === 'nobility' ? 40 : 30) + privInf;
    e.influence += (Math.min(100, infTarget) - e.influence) * 0.03;
    if (e.influence > 80 && e.loyalty < 40 && S.rng() < 0.01) {
      n.stab = Math.max(-3, n.stab - 2); e.influence -= 20;
      if (n.tag === S.player) S.popups.push({ type: 'info', title: `${estateName(n, k)} Revolt`, text: `The ${estateName(n, k)} have defied the crown. Stability −2.` });
    }
  }
}
export function grantPrivilege(S, n, estate, id) {
  const e = n.estates[estate]; if (!e || e.priv.includes(id)) return 'Already granted';
  if (id === 'noble_diplomacy' && alive(S).filter(m => m.subjectOf === n.tag).length < 2) return 'Needs 2 or more subjects';
  const P = ESTATES[estate].priv.find(x => x[0] === id); e.land = (e.land ?? ESTATE_LAND[estate]) + (P?.[5] || 0);
  e.priv.push(id); e.loyalty = Math.min(100, e.loyalty + 10); refreshIdeaMods(S, n); return null;
}
export function revokePrivilege(S, n, estate, id) {
  const e = n.estates[estate]; if (!e?.priv.includes(id)) return 'Not granted';
  const P = ESTATES[estate].priv.find(x => x[0] === id); e.land = Math.max(0, (e.land ?? ESTATE_LAND[estate]) - (P?.[5] || 0));
  e.priv = e.priv.filter(x => x !== id); e.loyalty = Math.max(0, e.loyalty - 20); refreshIdeaMods(S, n); return null;
}
export function estateSupport(S, n, estate) {
  const e = n.estates[estate]; if (!e) return 'Unknown estate';
  if ((e.lastSupport || -1e9) + 3650 > S.day) return 'Asked too recently (once per 10 years)';
  if (e.loyalty < 40) return 'Their loyalty is too low';
  e.loyalty -= 20; e.lastSupport = S.day;
  if (estate === 'clergy') n.stab = Math.min(3, n.stab + 1);
  if (['nobility', 'cossacks', 'tribes'].includes(estate)) n.manpower = Math.min(n.maxManpower * 1.2, n.manpower + n.maxManpower * 0.2);
  if (['burghers', 'dhimmi', 'eunuchs'].includes(estate)) n.treasury += Math.max(30, (n.income?.gross || 5) * 6);
  return null;
}

// ---------------- diplomatic actions ----------------
export function improveRelations(S, n, tag) {
  const T = S.nations[tag]; initStatecraft(T);
  if (n.pts.dip < 30) return 'Need 30 DIP';
  if ((T.improved[n.tag] || 0) >= 100) return 'Relations are already excellent';
  if (n.dipTasks?.some(t => t.kind === 'improve' && t.target === tag)) return 'A diplomat is already with them';
  { const e = sendDiplomat(S, n, 'improve', tag, 6); if (e) return e; }
  n.pts.dip -= 30; T.improved[n.tag] = Math.min(100, (T.improved[n.tag] || 0) + 25 * (1 + mod(n, 'improveRelations'))); return null;
}
const relGroup = r => ({ catholic: 'c', protestant: 'c', reformed: 'c', orthodox: 'c', coptic: 'c', sunni: 'm', shiite: 'm' }[r] || r);
export function royalMarriage(S, n, tag) {
  const T = S.nations[tag]; initStatecraft(T);
  if (n.marriages.includes(tag)) return 'Already married';
  if (relGroup(n.rel) !== relGroup(T.rel) && n.tag !== 'TRE' && T.tag !== 'TRE') return 'Royal marriages need related faiths (only Trebizond may marry heathens)';
  if (n.gov !== 'monarchy' || T.gov !== 'monarchy') return 'Both must be monarchies';
  if (T.tag !== S.player && opinion(S, tag, n.tag) < 0) return `${T.name} refuses the match`;
  n.marriages.push(tag); T.marriages.push(n.tag); return null;
}
export function guarantee(S, n, tag) {
  if (n.guarantees.includes(tag)) { n.guarantees = n.guarantees.filter(t => t !== tag); return null; }
  if (n.guarantees.length >= 3) return 'At most 3 guarantees';
  n.guarantees.push(tag); const T = S.nations[tag]; initStatecraft(T); T.improved[n.tag] = Math.min(100, (T.improved[n.tag] || 0) + 20); return null;
}
export function requestAccess(S, n, tag) {
  const T = S.nations[tag]; if (n.access.includes(tag)) return 'Already have access';
  if (T.tag !== S.player && opinion(S, tag, n.tag) < 0) return `${T.name} refuses military access`;
  n.access.push(tag); return null;
}
export const marriageOpinion = (A, B) => (A.marriages?.includes(B.tag) ? 25 : 0) + (A.improved?.[B.tag] || 0) * 0.5;

// ---------------- generals ----------------
const GENERAL_NAMES = ['Gonzalo', 'Jan', 'Matthias', 'Gustav', 'Mehmed', 'Ahmad', 'Wilhelm', 'Henri', 'Ivan', 'Jacques', 'Miklós', 'Stefan', 'Hasan', 'Zhu', 'Oda', 'Ali', 'John', 'Alvaro', 'Piotr', 'Karl'];
export function recruitGeneral(S, n, army) {
  if (!army || army.owner !== n.tag) return 'No army';
  if (army.general) return 'This army already has a general';
  if (n.pts.mil < 50) return 'Need 50 MIL';
  n.pts.mil -= 50;
  const budget = 2 + Math.floor((n.armyTradition || 0) / 20) + mod(n, 'generalPips') + Math.floor(S.rng() * 4);
  const g = { name: S.rng.pick(GENERAL_NAMES), fire: 0, shock: 0, man: 0, siege: 0, born: S.day };
  for (let k = 0; k < budget; k++) { const r = S.rng(); const key = r < 0.33 ? 'fire' : r < 0.66 ? 'shock' : r < 0.9 ? 'man' : 'siege'; if (g[key] < 6) g[key]++; }
  for (const [k, m] of [['fire', 'leaderFire'], ['shock', 'leaderShock'], ['man', 'leaderManeuver'], ['siege', 'leaderSiege']]) g[k] = Math.min(6, g[k] + Math.round(mod(n, m)));
  army.general = g; return null;
}
// ---------------- mercenaries ----------------
export const mercCost = (n, count) => Math.round(18 * count * (1 + n.inflation) * Math.max(0.3, 1 + mod(n, 'mercCost')));
// ---------------- missionaries ----------------
export function sendMissionary(S, n, pid) {
  const p = S.provinces[pid]; if (p.own !== n.tag) return 'Not our province';
  if (p.r === n.rel) return 'Already of our faith';
  n.missionary = { prov: pid, progress: 0 }; return null;
}
export function missionaryMonth(S, n) {
  const m = n.missionary; if (!m) return;
  const p = S.provinces[m.prov]; if (!p || p.own !== n.tag || p.r === n.rel) { n.missionary = null; return; }
  n.treasury -= 1;
  m.progress += Math.max(0.01, 0.03 + mod(n, 'missionary') - devOf(p) * 0.001);
  if (m.progress >= 1) { p.r = n.rel; n.missionary = null; if (n.tag === S.player) log(S, `${p.name} has converted to our faith.`, n.tag); }
}

// ---------------- AI ----------------
export function aiStatecraft(S, n) {
  initStatecraft(n);
  // pick idea groups as slots open
  const order = n.colonialFrom != null && S.date.y >= n.colonialFrom - 40 ? AI_GROUP_ORDER.colonial : AI_GROUP_ORDER[n.techGroup] || AI_GROUP_ORDER.default;
  while (n.ideas.groups.length < ideaSlots(n)) { const id = order.find(g => !n.ideas.groups.some(x => x.id === g) && groupAllowed(n, g)) || Object.keys(IDEA_GROUPS).find(g => !n.ideas.groups.some(x => x.id === g) && groupAllowed(n, g)); if (!id || pickGroup(S, n, id)) break; }
  // buy an idea when there is spare power (technology comes first: keep a reserve)
  for (const g of n.ideas.groups) { if (g.taken >= IDEA_GROUPS[g.id].ideas.length) continue; const G = IDEA_GROUPS[g.id], cost = ideaCost(n, ideasTaken(n)); const onPace = n.tech[G.cat] >= 3 + (S.date.y - 1444) / 10; if (n.pts[G.cat] >= cost && (onPace || n.pts[G.cat] >= 950)) { buyIdea(S, n, g.id); break; } }
  // policies: one per category if affordable
  for (const p of policiesAvailable(n)) if (!n.ideas.policies.some(x => POLICIES.find(q => q.id === x)?.cat === p.cat)) togglePolicy(S, n, p.id);
  // estates: keep them loyal, keep them in check
  for (const k of estatesFor(n)) { const E = ESTATES[k];
    const e = n.estates[k]; if (!e) continue;
    if (e.loyalty < 35) { const p = E.priv.find(x => !e.priv.includes(x[0])); if (p) grantPrivilege(S, n, k, p[0]); }
    else if (e.influence > 75 && e.priv.length) revokePrivilege(S, n, k, e.priv[e.priv.length - 1]);
  }
  // missionary
  if (!n.missionary && n.treasury > 20) { let best = null, bd = 1e9; for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; if (p.r !== n.rel && !p.colony && devOf(p) < bd) { bd = devOf(p); best = id; } } if (best != null) sendMissionary(S, n, best); }
  // generals for big armies
  if (n.pts.mil > 400) { const a = Object.values(S.armies).filter(x => x.owner === n.tag && !x.general).sort((x, y) => y.regs.length - x.regs.length)[0]; if (a && a.regs.length >= 8) recruitGeneral(S, n, a); }
  // rivals: insult them, and fund their rebels when rich
  if (n.rivals.length && S.rng() < 0.03) { const r = n.rivals[0]; if (S.nations[r]?.alive) { if (n.treasury > 600 && !n.supporting?.[r] && S.rng() < 0.15) supportRebels(S, n, r); else insult(S, n, r); } }
  // royal marriages with allies
  if (S.rng() < 0.1) for (const t of n.allies) { const T = S.nations[t]; if (T && !n.marriages.includes(t) && T.tag !== S.player) { royalMarriage(S, n, t); break; } }
  // diplomats: an Emperor courts the electors; others mend relations with neighbours that dislike them
  if (S.rng() < 0.15 && n.pts.dip > 120) { const busy = new Set((n.dipTasks || []).map(t => t.target));
    const cands = n.emperor ? alive(S).filter(e => e.elector && e.hre && e.tag !== n.tag && opinion(S, e.tag, n.tag) < 60) : n.allies.map(t => S.nations[t]).filter(Boolean);
    const c = cands.find(e => !busy.has(e.tag) && (e.improved?.[n.tag] || 0) < 100); if (c) improveRelations(S, n, c.tag); }
}

// generals grow old and die
export function generalsYear(S) {
  for (const a of Object.values(S.armies)) if (a.general && S.day - a.general.born > 365 * 12 && S.rng() < 0.12) { if (a.owner === S.player) log(S, `General ${a.general.name} has died.`, a.owner); a.general = null; }
}

// ---------------- more diplomacy ----------------
export function sendGift(S, n, tag) {
  const T = S.nations[tag]; initStatecraft(T); const cost = Math.round(20 + T.dev / 3);
  if (n.treasury < cost) return `Needs ${cost} ducats`;
  if ((T.gifts?.[n.tag] || 0) >= 50) return 'They have had enough gifts for now';
  n.treasury -= cost; T.gifts ||= {}; T.gifts[n.tag] = (T.gifts[n.tag] || 0) + 25; return null;
}
export function insult(S, n, tag) {
  const T = S.nations[tag]; if (T.insulted?.[n.tag] > S.day) return 'We insulted them recently';
  T.insulted ||= {}; T.insulted[n.tag] = S.day + 365 * 5; n.prestige = Math.min(100, n.prestige + (n.rivals.includes(tag) ? 8 : 3));
  log(S, `${n.name} has insulted ${T.name}.`, n.tag); return null;
}
export function supportRebels(S, n, tag) {
  const T = S.nations[tag]; n.supporting ||= {};
  if (n.supporting[tag]) { delete n.supporting[tag]; return null; }
  if (n.treasury < 30) return 'Needs 30 ducats to start';
  n.treasury -= 30; n.supporting[tag] = S.day + 365 * 3; return null;
}
export function breakMarriage(S, n, tag) {
  const T = S.nations[tag]; if (!n.marriages?.includes(tag)) return 'No royal marriage';
  n.marriages = n.marriages.filter(t => t !== tag); T.marriages = (T.marriages || []).filter(t => t !== n.tag); n.prestige -= 5; return null;
}
export function diploVassalize(S, n, tag) {
  const T = S.nations[tag];
  if (T.subjectOf || T.tag === S.player) return 'They will not accept';
  if (T.dev * 2.5 > n.dev) return 'They are too strong to accept our overlordship';
  if (opinion(S, tag, n.tag) < 90) return `Their opinion of us must be at least 90 (now ${Math.round(opinion(S, tag, n.tag))})`;
  if (n.pts.dip < 100) return 'Needs 100 DIP';
  n.pts.dip -= 100; T.subjectOf = n.tag; T.subjectType = 'vassal'; T.subjectSince = 0; T.allies = []; log(S, `${T.name} has become a vassal of ${n.name}.`, n.tag, true); return null;
}
// monthly: supported rebels stir unrest; yearly: rivals give power projection
export function diplomacyExtrasMonth(S, n) {
  for (const [t, until] of Object.entries(n.supporting || {})) {
    const T = S.nations[t]; if (!T?.alive || S.day > until || n.treasury < 2) { delete n.supporting[t]; continue; }
    n.treasury -= 2; addMod(S, T, 'Foreign-backed Rebels', 2, { unrest: 1 });
  }
  if (S.date.m === 1) {
    let pp = 0; for (const r of n.rivals) { const R = S.nations[r]; if (R?.alive) pp += R.score > n.score * 0.8 ? 1 : 0.5; }
    n.powerProjection = Math.min(100, (n.powerProjection || 0) * 0.9 + pp * 5);
    if (n.powerProjection >= 25) addMod(S, n, 'Power Projection', 12, { prestigeYearly: n.powerProjection / 25, morale: n.powerProjection / 1000 });
  }
}
