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
  // privileges: [id, name, effects, loyalty, influence, crownland taken] (reference/eu4_estates_privileges_and_advisors.Rmd)
  clergy: { name: 'Clergy', good: { stabCost: -0.1, unrest: -1 }, bad: { unrest: 2, stabCost: 0.1 },
    priv: [['religious_state', 'Religious State', { admPts: 1 }, 0, 10, 10], ['clerical_ministers', 'Clerical Ministers', { admAdvisorCost: -0.1 }, 0, 5], ['clerical_oversight', 'Clerical Oversight', {}, 10, 10],
      ['clerical_council', 'Clerical Advisory Council', { admAdvisorCost: -0.25 }, 0, 5], ['religious_diplomats', 'Religious Diplomats (+25 opinion from our faith)', { diploRep: 1 }, 0, 5],
      ['interfaith', 'Enforced Interfaith Dialogue', { toleranceHeretic: 2, toleranceHeathen: 2, missionary: -0.01 }, -5, 5], ['religious_culture', 'One Faith, One Culture', { tax: 0.05, production: 0.05, manpower: 0.05 }, 0, 5],
      ['monastic_breweries', 'Monastic Breweries (lump sum of 8 years of brewing income, +1 mercantilism)', {}, -5, 5], ['zealotry', 'Expansionist Zealotry', { morale: 0.05, warscoreCost: -0.05 }, 0, 10],
      ['religious_orders', 'Establish Religious Orders', { morale: 0.05, missionary: 0.01 }, 0, 5], ['new_world_charters', 'Grant New World Charters', { colonistGrowth: 0.1 }, 0, 5],
      ['inwards_perfection', 'Inwards Perfection', { stabCost: -0.15, devCost: -0.05, warscoreCost: 0.1 }, 5, 5]],
    support: ['Ask for the Church\'s blessing', 'Stability +1'] },
  nobility: { name: 'Nobility', good: { morale: 0.05, manpower: 0.1 }, bad: { manpower: -0.2, morale: -0.05 },
    priv: [['primacy_nobility', 'Primacy of the Nobility', { milPts: 1 }, 0, 10, 10], ['increased_levies', 'Increased Levies (scales with noble land)', {}, 0, 10], ['aristocratic_counselors', 'Aristocratic Counselors', { milAdvisorCost: -0.25 }, 0, 5],
      ['right_of_counsel', 'Right of Counsel', {}, 10, 10], ['strong_duchies', 'Strong Duchies (+2 diplomatic relations; needs 2+ subjects)', { libertyDesire: -0.1 }, 0, 5],
      ['noble_supremacy', 'Supremacy over the Crown (+10 loyalty and influence for every estate)', {}, 10, 10], ['integration_policy', 'Nobility Integration Policy', { annexCost: -0.05 }, 0, 5],
      ['command_military', 'Command of the Military', { armyTraditionGain: 0.2, armyTraditionDecay: -0.05, leaderCost: -0.1 }, 0, 10], ['junker_primacy', 'Junker Primacy', { discipline: 0.025, armyTraditionYearly: 0.5 }, 0, 10],
      ['grant_generalship', 'Grant Generalship', { freeLeaders: 1, armyTraditionYearly: 0.5 }, 0, 5]],
    support: ['Call the noble levies', '20% of max manpower'] },
  burghers: { name: 'Burghers', good: { production: 0.1, trade: 0.05 }, bad: { tax: -0.15, production: -0.05 },
    priv: [['land_of_commerce', 'Land of Commerce', { dipPts: 1 }, 0, 10, 10], ['patronage_arts', 'Patronage of the Arts (+15 prestige at once)', { prestigeYearly: 0.5, prestigeDecay: -0.01 }, 0, 5],
      ['commercial_board', 'Commercial Advisory Board', { dipAdvisorCost: -0.25 }, 0, 5], ['free_enterprise', 'Free Enterprise', {}, 10, 10], ['burgher_loans', 'Indebted to the Burghers (5 loans at 1%)', {}, 10, 10],
      ['exclusive_trade', 'Exclusive Trade Rights (+3 mercantilism)', { trade: 0.2 }, 0, 10], ['monetary_policy', 'Control over Monetary Policy', { inflationReduction: 0.15, interest: -0.005, techCost: 0.05, ideaCost: 0.05, devCost: 0.05 }, 0, 5],
      ['private_fleets', 'Private Trade Fleets', { trade: 0.05, shipCost: -0.1 }, 0, 5], ['burgher_bookkeeping', 'Burgher Bookkeeping', { interest: -0.005, buildCost: -0.05 }, 0, 5],
      ['mercantilist_trade', 'Promote Mercantilist Trade (+1 mercantilism)', { tradeEfficiency: 0.05 }, 0, 5], ['trade_company_rights', 'Grant Trade Company Rights', { trade: 0.05 }, 0, 5],
      ['encouraged_development', 'Encouraged Development', { devCost: -0.05 }, 0, 5]],
    support: ['Ask the guilds for a loan', '6 months of income, interest-free'] },
  dhimmi: { name: 'Dhimmi', good: { tax: 0.1, unrest: -1 }, bad: { unrest: 2, tax: -0.05 },
    priv: [['dhimmi_autonomy', 'Guaranteed Dhimmi Autonomy', { toleranceHeathen: 2, missionary: -0.02 }, 15, 10], ['dhimmi_taxes', 'Dhimmi Taxes', { tax: 0.05 }, -5, 5], ['dhimmi_self_gov', 'Dhimmi Self-Governance', { unrest: -1 }, 10, 10], ['dhimmi_manpower', 'Manpower from Dhimmi', { manpower: 0.1 }, 0, 5]],
    support: ['Raise a special tax on the Dhimmi', '6 months of income'] },
  cossacks: { name: 'Cossacks', good: { cavalry: 0.1, manpower: 0.1 }, bad: { unrest: 2, cavalry: -0.05 },
    priv: [['cossack_regiments', 'Establish the Cossack Regiments', { cavalry: 0.1 }, 10, 10], ['herding_rights', 'Prime Herding Rights', { manpower: 0.05, production: 0.05 }, 10, 5], ['expand_cossacks', 'Expand the Cossack Regiments', { cavalry: 0.05, forceLimit: 2 }, 0, 10], ['cossack_exploration', 'Cossack Exploration', { colonistGrowth: 0.1 }, 0, 5]],
    support: ['Call the Cossack hosts', '20% of max manpower'] },
  tribes: { name: 'Tribes', good: { cavalry: 0.1, manpower: 0.15 }, bad: { unrest: 2, manpower: -0.1 },
    priv: [['contribute_warriors', 'Contribute Warriors', { manpower: 0.1 }, 0, 10], ['support_tribes', 'Support the Tribes', { unrest: -1 }, 10, 5], ['nomadic_mobility', 'Nomadic Mobility', { movement: 0.1 }, 0, 5], ['tribal_loyalty', 'Ensure Tribal Loyalty', { stabCost: -0.1 }, 10, 5]],
    support: ['Summon the clans to war', '20% of max manpower'] },
  eunuchs: { name: 'Eunuchs', good: { tax: 0.1, advisorCost: -0.1 }, bad: { stabCost: 0.1, tax: -0.1 },
    priv: [['eunuch_land', 'Eunuch Land Grants', { tax: 0.05 }, 10, 10, 5], ['imperial_exams', 'Imperial Examinations', { advisorCost: -0.1, admPts: 0.5 }, 0, 10], ['imperial_guard', 'Control over the Imperial Guard', { morale: 0.05 }, 0, 15]],
    support: ['Let the eunuchs run the treasury', '6 months of income, interest-free'] },
  janissaries: { name: 'Janissaries', good: { morale: 0.1, infantry: 0.1 }, bad: { unrest: 2, morale: -0.05 },
    priv: [['janissary_regiments', 'Janissary Regiments', { infantry: 0.1, forceLimit: 2 }, 10, 10], ['janissary_land', 'Janissary Land Grants', { manpower: 0.1 }, 10, 10, 5], ['devshirme', 'Strict Devshirme System', { discipline: 0.025, unrest: 0.5 }, -5, 5]],
    support: ['Call out the Janissaries', '20% of max manpower'] },
  qizilbash: { name: 'Qizilbash', good: { morale: 0.05, cavalry: 0.1 }, bad: { unrest: 2, stabCost: 0.1 },
    priv: [['qizilbash_regiments', 'Qizilbash Elite Regiments', { cavalry: 0.1 }, 10, 10], ['qizilbash_commanders', 'Promote Qizilbash Commanders', { leaderShock: 1 }, 5, 10], ['qizilbash_zeal', 'Religious Zeal', { morale: 0.05, missionary: 0.01 }, 5, 5]],
    support: ['Rally the Qizilbash', '20% of max manpower'] },
  ghilman: { name: 'Ghilman', good: { morale: 0.05, discipline: 0.025 }, bad: { unrest: 1, upkeep: 0.05 },
    priv: [['ghilman_soldiers', 'Ghilman Slave Soldiers', { manpower: 0.1 }, 5, 10], ['royal_guard', 'Elite Royal Guard', { discipline: 0.025 }, 5, 10]],
    support: ['Muster the royal guard', '20% of max manpower'] },
  marathas: { name: 'Marathas', good: { manpower: 0.1, movement: 0.05 }, bad: { unrest: 2, manpower: -0.1 },
    priv: [['maratha_nobility', 'Promote Maratha Nobility', { manpower: 0.1 }, 10, 10], ['maratha_leadership', 'Maratha Military Leadership', { morale: 0.05, leaderManeuver: 1 }, 5, 10], ['maratha_rule', 'Independent Maratha Rule', { unrest: -1 }, 15, 15, 5]],
    support: ['Call the Maratha horse', '20% of max manpower'] },
  jains: { name: 'Jains', good: { tax: 0.05, trade: 0.05 }, bad: { tax: -0.05, unrest: 1 },
    priv: [['jain_families', 'Patronize Jain Families', { tax: 0.05 }, 10, 10], ['jain_clerics', 'Jain Clerical Class', { stabCost: -0.1 }, 5, 10], ['jain_temples', 'Build Jain Temples', { unrest: -1 }, 10, 5]],
    support: ['Ask the Jain merchant houses for a loan', '6 months of income, interest-free'] },
};
// which estates each realm has, and what each is called there (reference: estates differ by faith, region and government)
const MUSLIM = ['sunni', 'shiite', 'ibadi'], DHARMIC = ['hindu', 'buddhist', 'jain', 'sikh'];
export function estatesFor(n) {
  const list = ['clergy', 'nobility', 'burghers'];
  if (n.techGroup === 'nomadic' || (n.gov === 'tribal' && MUSLIM.includes(n.rel) && ['GOL', 'KAZ', 'NOG', 'CRI', 'SHY', 'UZB', 'CHG', 'OIR', 'MGK', 'KHA'].includes(n.tag))) list[1] = 'tribes';
  if (MUSLIM.includes(n.rel)) list.push('dhimmi');
  if (['POL', 'LIT', 'MOS', 'RUS', 'UKR', 'PLC', 'RYA', 'NOV', 'KIE'].includes(n.tag) || (n.formed || []).some(f => ['russia', 'commonwealth'].includes(f))) list.push('cossacks');
  if (['MNG', 'QNG'].includes(n.tag) || (n.formed || []).includes('qing')) list.push('eunuchs');
  if (n.tag === 'TUR') list.push('janissaries');
  if (['ARD', 'PER', 'SAF'].includes(n.tag) || (n.formed || []).includes('persia')) list.push('qizilbash');
  if (['MAM', 'QAR', 'AKK', 'TIM'].includes(n.tag)) list.push('ghilman');
  if (n.techGroup === 'indian' && n.rel === 'hindu') { list.push('jains'); if (['BAH', 'VIJ', 'MAR'].includes(n.tag) || n.dev > 200) list.push('marathas'); }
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
    // Increased Levies: up to +50% manpower with a large noble land share, at a small cost in tax
    if (k === 'nobility' && e.priv.includes('increased_levies')) add({ manpower: Math.min(0.5, 0.33 * (e.land ?? 30) / 30), tax: -0.05 });
  }
  return out;
}
export function estatesMonth(S, n) {
  initStatecraft(n);
  for (const k of estatesFor(n)) { const E = ESTATES[k];
    const e = n.estates[k];
    const sup = n.estates.nobility?.priv.includes('noble_supremacy') && k !== 'nobility' ? 10 : 0;
    const privLoy = sup + e.priv.reduce((s, id) => s + (E.priv.find(x => x[0] === id)?.[3] || 0), 0);
    const privInf = sup + e.priv.reduce((s, id) => s + (E.priv.find(x => x[0] === id)?.[4] || 0), 0);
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
  if (e.priv.length >= 5 + Math.round(mod(n, 'maxPrivileges'))) return 'An estate can hold at most 5 privileges';
  if (/_supremacy$/.test(id) && e.influence < 60) return 'The estate needs 60 influence to claim supremacy';
  if (id === 'strong_duchies' && alive(S).filter(m => m.subjectOf === n.tag).length < 2) return 'Needs 2 or more subjects';
  if (id === 'junker_primacy' && !['BRA', 'PRU'].includes(n.tag)) return 'Only Brandenburg or Prussia';
  if (id === 'religious_orders' && n.rel !== 'catholic') return 'Only Catholic realms';
  if (id === 'inwards_perfection' && !['confucian', 'buddhist', 'mahayana', 'theravada', 'shinto'].includes(n.rel)) return 'Only Confucian, Buddhist or Shinto realms';
  if (id === 'monastic_breweries') { n.treasury += Math.round((n.income?.prod || 1) * 12 * 8 * 0.1); n.mercantilism = Math.min(100, (n.mercantilism ?? 10) + 1); }
  if (id === 'patronage_arts') n.prestige = Math.min(100, n.prestige + 15);
  if (id === 'exclusive_trade') n.mercantilism = Math.min(100, (n.mercantilism ?? 10) + 3);
  if (id === 'mercantilist_trade') n.mercantilism = Math.min(100, (n.mercantilism ?? 10) + 1);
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
  if (['nobility', 'cossacks', 'tribes', 'janissaries', 'qizilbash', 'ghilman', 'marathas'].includes(estate)) n.manpower = Math.min(n.maxManpower * 1.2, n.manpower + n.maxManpower * 0.2);
  if (['burghers', 'dhimmi', 'eunuchs', 'jains'].includes(estate)) n.treasury += Math.max(30, (n.income?.gross || 5) * 6);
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
const relGroup = r => ({ catholic: 'c', protestant: 'c', reformed: 'c', orthodox: 'c', coptic: 'c', hussite: 'c', sunni: 'm', shiite: 'm', ibadi: 'm' }[r] || r);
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
  const gc = Math.round(50 * Math.max(0.2, 1 + mod(n, 'leaderCost'))); if (n.pts.mil < gc) return `Need ${gc} MIL`;
  n.pts.mil -= gc;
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
  if (S.cors?.some(c => c.id === pid && !c.done)) return 'A centre of reformation cannot be converted';
  n.missionary = { prov: pid, progress: 0 }; return null;
}
export function missionaryMonth(S, n) {
  const m = n.missionary; if (!m) return;
  const p = S.provinces[m.prov]; if (!p || p.own !== n.tag || p.r === n.rel || S.cors?.some(c => c.id === m.prov && !c.done)) { n.missionary = null; return; }
  n.treasury -= 1;
  m.progress += Math.max(0.01, 0.03 + mod(n, 'missionary') - devOf(p) * 0.001);
  if (m.progress >= 1) { p.r = n.rel; n.missionary = null; n.converted = (n.converted || 0) + 1; if (n.tag === S.player) log(S, `${p.name} has converted to our faith.`, n.tag); }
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
    else if (e.priv.length === 0 && S.rng() < 0.01) { const p = E.priv.find(x => !e.priv.includes(x[0])); if (p) grantPrivilege(S, n, k, p[0]); } // AI usually takes the estate's first privilege early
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
