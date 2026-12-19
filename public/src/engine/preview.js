// Describes in plain words what an event option, peace deal or call to arms will do,
// by running the option against a copy of the nation with a recording effects helper.
import { EVENTS as BASE_EVENTS } from '../data/events.js';
import { RANDOM_EVENTS } from '../data/events_random.js';
const EVENTS = [...RANDOM_EVENTS, ...BASE_EVENTS];
import { makeEffects } from './effects.js';

const FX_NAMES = {
  tax: 'Tax income', production: 'Production income', trade: 'Trade power', morale: 'Army morale', discipline: 'Discipline',
  manpower: 'Manpower', unrest: 'Unrest', colonists: 'Colonists', colonialRange: 'Colonial range', fort: 'Fort level',
  siege: 'Siege ability', ae: 'Aggressive expansion', forceLimit: 'Force limit', techCost: 'Technology cost', interest: 'Interest',
  devCost: 'Development cost', buildCost: 'Building cost', advisorCost: 'Advisor cost', upkeep: 'Army upkeep', recruitCost: 'Recruitment cost',
  coreTime: 'Core-creation time', stabCost: 'Stability cost', infantry: 'Infantry combat ability', cavalry: 'Cavalry combat ability',
  artillery: 'Artillery combat ability', movement: 'Movement speed', attrition: 'Attrition', reinforce: 'Reinforcement speed',
  warExhaustion: 'Monthly war exhaustion', missionary: 'Missionary strength', prestigeYearly: 'Yearly prestige', diploRep: 'Diplomatic reputation',
  allies: 'Alliance slots', damageDealt: 'Damage dealt', damageTaken: 'Damage taken', manpowerRecovery: 'Manpower recovery', manpowerFlat: 'Manpower', govCapFlat: 'Governing capacity', merchants: 'Merchants', navalForceLimit: 'Naval force limit', shipCost: 'Ship cost', navalMorale: 'Naval combat and morale', ideaCost: 'Idea cost', embraceCost: 'Institution embrace cost', warscoreCost: 'Province warscore cost', annexCost: 'Diplomatic annexation cost', vassalIncome: 'Income from vassals', iaGrowth: 'Imperial authority growth', steering: 'Trade steering', supplyLimit: 'Supply limit', fortDefense: 'Fort defence', govCap: 'Governing capacity', inflationReduction: 'Yearly inflation reduction', mercCost: 'Mercenary cost', coreCost: 'Core-creation cost', fortMaint: 'Fort maintenance', holyWar: 'Holy war on any heretic or heathen neighbour', estateLoyalty: 'Estate loyalty', mandateGrowth: 'Mandate growth', improveRelations: 'Improve relations', papalInfluence: 'Yearly papal influence', absolutism: 'Yearly absolutism', states: 'States', tariffs: 'Tariffs', colonistGrowth: 'Colony growth', admPts: 'Monthly ADM', dipPts: 'Monthly DIP', milPts: 'Monthly MIL', generalPips: 'General skill',
  mercManpower: 'Mercenary manpower',
  mercUpkeep: 'Mercenary maintenance',
  advisors: 'Possible advisors',
  admTechCost: 'Administrative technology cost',
  dipTechCost: 'Diplomatic technology cost',
  milTechCost: 'Military technology cost',
  autonomyChange: 'Monthly autonomy change',
  territoryAutonomy: 'Minimum autonomy in territories',
  settlerChance: 'Settler chance',
  shipBuildTime: 'Shipbuilding time',
  diploRelations: 'Diplomatic relations',
  diplomats: 'Diplomats',
  religiousUnity: 'Religious unity',
  toleranceHeretic: 'Tolerance of heretics',
  toleranceHeathen: 'Tolerance of heathens',
  toleranceOwn: 'Tolerance of the true faith',
  separatism: 'Years of separatism',
  promotedCultures: 'Max promoted cultures',
  stateUpkeep: 'State maintenance',
  infraCost: 'Expand infrastructure cost',
  buildTime: 'Construction time',
  greatProjectCost: 'Great project upgrade cost',
  buildingSlots: 'Possible building slots',
  prestigeDecay: 'Prestige decay',
  warExhaustionMonthly: 'Monthly war exhaustion',
  freeLeaders: 'Leaders without upkeep',
  missionaries: 'Missionaries',
  missionaryHeretic: 'Missionary strength vs heretics',
  cultureConversion: 'Culture conversion cost',
  reformCost: 'Reform power cost',
  fabricateTime: 'Claim fabrication time',
  spyNetwork: 'Spy network construction',
  subjectClaims: 'Fabricate claims for subjects',
  embargo: 'Embargo efficiency',
  privateer: 'Privateer efficiency',
  corruption: 'Yearly corruption',
  spyDetection: 'Foreign spy detection',
  explorers: 'Explorers and conquistadors',
  colonialClaims: 'Claims in colonial regions',
  libertyDesire: 'Liberty desire in subjects',
  envoyTravel: 'Envoy travel time',
  vassalForceLimit: 'Vassal force limit contribution',
  unjustifiedDemands: 'Unjustified demands',
  navalTraditionTrade: 'Naval tradition from protecting trade',
  sailors: 'Sailors',
  shipRepair: 'Ship repair',
  navalTradition: 'Yearly navy tradition',
  blockade: 'Blockade efficiency',
  coastalRepair: 'Repair in coastal sea zones',
  tradeRange: 'Trade range',
  tradeEfficiency: 'Trade efficiency',
  caravanPower: 'Caravan power',
  leaderSiege: 'Leader siege',
  leaderFire: 'Leader fire',
  leaderShock: 'Leader shock',
  leaderManeuver: 'Leader maneuver',
  mercAvailable: 'Available mercenaries',
  armyTraditionDecay: 'Army tradition decay',
  armyTraditionYearly: 'Yearly army tradition',
  armyTraditionGain: 'Army tradition gain',
  cavalryCost: 'Cavalry cost',
  loot: 'Looting speed',
  enemyAttrition: 'Attrition for enemies',
  mercDiscipline: 'Mercenary discipline',
  mercInfantry: 'Mercenary infantry combat ability',
  mercProfessionalism: 'No professionalism loss from mercenaries',
  mercForceLimit: 'Mercenary force limit',
  recruitTime: 'Recruitment time',
  battlePrestige: 'Prestige from land battles',
  forceLimitPct: 'Land force limit',
  moraleRecovery: 'Recover army morale speed',
  shipDurability: 'Ship durability',
  navalAttrition: 'Naval attrition',
  garrison: 'Garrison size',
  heirChance: 'Heir chance',
  admAdvisorCost: 'Administrative advisor cost',
  dipAdvisorCost: 'Diplomatic advisor cost',
  milAdvisorCost: 'Military advisor cost',
  leaderCost: 'Leader cost',
  maxPrivileges: 'Max privileges per estate',
};
const BAD_WHEN_UP = new Set(['admAdvisorCost', 'dipAdvisorCost', 'milAdvisorCost', 'leaderCost', 'mercUpkeep', 'admTechCost', 'dipTechCost', 'milTechCost', 'autonomyChange', 'territoryAutonomy', 'shipBuildTime', 'separatism', 'stateUpkeep', 'infraCost', 'buildTime', 'greatProjectCost', 'prestigeDecay', 'warExhaustionMonthly', 'cultureConversion', 'reformCost', 'fabricateTime', 'corruption', 'libertyDesire', 'unjustifiedDemands', 'armyTraditionDecay', 'cavalryCost', 'recruitTime', 'navalAttrition', 'damageTaken', 'ideaCost', 'embraceCost', 'warscoreCost', 'annexCost', 'mercCost', 'coreCost', 'fortMaint', 'shipCost', 'unrest', 'ae', 'techCost', 'interest', 'devCost', 'buildCost', 'advisorCost', 'upkeep', 'recruitCost', 'coreTime', 'stabCost', 'attrition', 'warExhaustion']);
export function fxText(fx) {
  return Object.entries(fx).filter(([, v]) => v).map(([k, v]) => {
    const pct = Math.abs(v) < 1 && !['advisors', 'diploRelations', 'diplomats', 'toleranceHeretic', 'toleranceHeathen', 'toleranceOwn', 'promotedCultures', 'buildingSlots', 'freeLeaders', 'missionaries', 'leaderSiege', 'leaderFire', 'leaderShock', 'leaderManeuver', 'armyTraditionYearly', 'navalTradition', 'enemyAttrition', 'separatism', 'corruption', 'autonomyChange', 'warExhaustionMonthly', 'unrest', 'colonists', 'fort', 'forceLimit', 'colonialRange', 'allies', 'admPts', 'dipPts', 'milPts', 'generalPips', 'diploRep', 'prestigeYearly', 'merchants', 'navalForceLimit', 'holyWar', 'estateLoyalty', 'papalInfluence', 'states', 'inflationReduction', 'absolutism', 'manpowerFlat', 'govCapFlat'].includes(k);
    const val = pct ? `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%` : `${v > 0 ? "+" : "−"}${Math.abs(Math.round(v * 100) / 100)}`;
    return { text: `${FX_NAMES[k] || k} ${val}`, good: (v > 0) !== BAD_WHEN_UP.has(k) };
  });
}
const months = m => (m >= 24 ? `${Math.round(m / 12)} years` : `${m} months`);

export function describeOption(S, tag, eventId, k) {
  const ev = EVENTS.find(e => e.id === eventId); const real = S.nations[tag]; if (!ev || !real) return [];
  const n = structuredClone(real); const lines = [];
  const add = (text, good) => lines.push({ text, good });
  const R = makeEffects(S); const nm = t => S.nations[t]?.name || t;
  const E = {
    ...R,
    gold: (x, a) => { n.treasury += a; }, prestige: (x, a) => { n.prestige += a; }, stab: (x, a) => { n.stab = Math.max(-3, Math.min(3, n.stab + a)); },
    points: (x, c, a) => { n.pts[c] += a; }, manpower: (x, f) => { n.manpower *= 1 + f; },
    mod: (x, name, m, fx) => { const parts = fxText(fx); add(`“${name}” for ${months(m)}: ${parts.map(p => p.text).join(', ')}`, parts.every(p => p.good) ? true : parts.every(p => !p.good) ? false : null); },
    loan: (x, rate) => add(`Take a loan of about ${Math.max(100, Math.round((real.income?.gross || 5) * 12))} ducats at ${Math.round(rate * 100)}% interest`, null),
    devCapital: (x, a) => add(`Capital production development ${a > 0 ? '+' : '−'}${Math.abs(a)}`, a > 0),
    independence: () => add(`Break free from ${nm(real.subjectOf)} and declare independence`, true),
    union: (s, j) => add(`${nm(s)} and ${nm(j)} join in a personal union`, true),
    integrate: (o, s) => add(`${nm(o)} absorbs ${nm(s)}`, true),
    rename: (t, name) => add(`${nm(t)} becomes ${name}`, true),
    inherit: (from, a, toA, b, toB) => add(`${nm(from)}'s lands are split: ${a.join(', ').replace('_', ' ')} to ${nm(toA)}, ${b.join(', ')} to ${nm(toB)}`, null),
    reformation: (x, rel) => add(x ? `Convert to ${rel} and start the Reformation around our capital` : 'The Reformation still begins, but without our protection', null),
  };
  try { ev.options[k].fx(S, n, E); } catch (e) { add('Effects could not be previewed', null); }
  const d = (a, b) => Math.round((a - b) * 10) / 10;
  if (d(n.treasury, real.treasury)) add(`${d(n.treasury, real.treasury) > 0 ? 'Gain' : 'Lose'} ${Math.abs(Math.round(n.treasury - real.treasury))} ducats`, n.treasury > real.treasury);
  if (n.stab !== real.stab) add(`Stability ${n.stab > real.stab ? '+' : '−'}${Math.abs(n.stab - real.stab)}`, n.stab > real.stab);
  if (d(n.prestige, real.prestige)) add(`Prestige ${n.prestige > real.prestige ? '+' : '−'}${Math.abs(Math.round(n.prestige - real.prestige))}`, n.prestige > real.prestige);
  if (Math.abs(n.manpower - real.manpower) >= 1) add(`${n.manpower > real.manpower ? 'Gain' : 'Lose'} ${Math.abs(Math.round(n.manpower - real.manpower)).toLocaleString()} manpower`, n.manpower > real.manpower);
  if (d(n.warExhaustion, real.warExhaustion)) add(`War exhaustion ${n.warExhaustion > real.warExhaustion ? '+' : '−'}${Math.abs(d(n.warExhaustion, real.warExhaustion))}`, n.warExhaustion < real.warExhaustion);
  for (const c of ['adm', 'dip', 'mil']) if (n.pts[c] !== real.pts[c]) add(`${{ adm: 'Administrative', dip: 'Diplomatic', mil: 'Military' }[c]} power ${n.pts[c] > real.pts[c] ? '+' : '−'}${Math.abs(Math.round(n.pts[c] - real.pts[c]))}`, n.pts[c] > real.pts[c]);
  if (!lines.length) lines.push({ text: 'No effect', good: null });
  return lines;
}

export function describePopup(S, p) {
  if (p.type === 'event') return p.options.map((_, k) => describeOption(S, p.tag, p.id, k));
  if (p.type === 'peace') {
    const provs = p.demand?.provinces || [];
    const list = provs.length ? provs.map(c => `${S.provinces[c.id].name} → ${S.nations[c.to]?.name}`).join(', ') : 'No land changes hands';
    return [[{ text: list, good: p.offer ? true : provs.length ? false : null }, { text: 'The war ends; 5-year truce with every enemy', good: null }], [{ text: 'The war continues', good: null }]];
  }
  if (p.type === 'call') return [[{ text: 'Join the war on our ally\'s side', good: null }, { text: 'Our armies may enter enemy land; their armies may attack ours', good: false }], [{ text: 'Prestige −10', good: false }, { text: 'The alliance is broken', good: false }]];
  return [[]];
}
