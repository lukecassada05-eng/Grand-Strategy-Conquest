// Idea groups and policies, following the reference list of EU4's base idea groups (names as listed;
// each effect is mapped to the closest modifier this engine has). 7 ideas + a finisher per group.
// Modifier keys handled by the engine:
//  tax production trade morale discipline manpower unrest colonists colonialRange fort siege ae forceLimit techCost
//  interest devCost buildCost advisorCost upkeep recruitCost coreTime coreCost stabCost infantry cavalry artillery
//  movement attrition reinforce warExhaustion missionary prestigeYearly diploRep allies colonistGrowth admPts dipPts
//  milPts generalPips merchants navalForceLimit shipCost navalMorale ideaCost embraceCost warscoreCost annexCost
//  vassalIncome iaGrowth steering supplyLimit fortDefense govCap inflationReduction mercCost
const I = (name, fx) => ({ name, fx });
const G = (name, cat, ideas, bonus, gov) => ({ name, cat, ideas: ideas.map(([n, fx]) => I(n, fx)), bonus, gov });
export const IDEA_GROUPS = {
  // ---------- administrative (effects as in reference/eu4_ideas.Rmd) ----------
  administrative: G('Administrative', 'adm', [['Organized Mercenaries', { mercCost: -0.1 }], ['Adaptability', { coreCost: -0.25 }], ['Benefits for Mercenaries', { mercManpower: 0.15 }], ['Bookkeeping', { interest: -0.005 }], ['Mercenary Contracts', { mercUpkeep: -0.15 }], ['Administrative Efficiency', { advisors: 1 }], ['Civil Service', { admTechCost: -0.1 }]], { govCap: 0.2 }),
  economic: G('Economic', 'adm', [['Bureaucracy', { tax: 0.1 }], ['Organized Construction', { buildCost: -0.1 }], ['National Bank', { inflationReduction: 0.1 }], ['Debt and Loans', { interest: -0.005 }], ['Centralization', { autonomyChange: -0.05 }], ['Nationalistic Enthusiasm', { upkeep: -0.05 }], ['Smithian Economics', { production: 0.1 }]], { devCost: -0.1 }),
  expansion: G('Expansion', 'adm', [['Additional Colonists', { colonists: 1 }], ['Additional Merchants', { merchants: 1 }], ['Faster Colonists', { colonistGrowth: 0.2 }], ['Factories', { territoryAutonomy: -0.1 }], ['Competent Diplomats', { diploRelations: 1 }], ['General Colonization Law', { colonists: 1, settlerChance: 0.05 }], ['Improved Shipyards', { shipBuildTime: -0.2 }]], { territoryAutonomy: -0.1 }),
  humanist: G('Humanist', 'adm', [['Tolerance', { religiousUnity: 0.25 }], ['Local Traditions', { unrest: -2 }], ['Ecumenism', { toleranceHeretic: 2 }], ['Indirect Rule', { separatism: -10 }], ['Cultural Ties', { promotedCultures: 2 }], ['Benevolence', { improveRelations: 0.3 }], ['Tolerance of Heathens', { toleranceHeathen: 2 }]], { ideaCost: -0.1 }),
  infrastructure: G('Infrastructure', 'adm', [['State Efficiency', { stateUpkeep: -0.1 }], ['Fort Logistics', { fortMaint: -0.25 }], ['Regulation Bureau', { infraCost: -0.1 }], ['Construction Regulation', { buildCost: -0.1, buildTime: -0.1 }], ['Efficient Construction', { devCost: -0.1 }], ['Improved Roads', { movement: 0.1 }], ['Organized Engineering', { greatProjectCost: -0.1 }]], { buildingSlots: 1 }),
  innovative: G('Innovative', 'adm', [['Patron of the Arts', { prestigeDecay: -0.01 }], ['Pragmatism', { mercCost: -0.25 }], ['Scientific Revolution', { techCost: -0.1 }], ['Dynamic Court', { advisors: 1 }], ['Print Culture', { embraceCost: -0.25 }], ['Optimism', { warExhaustionMonthly: -0.05 }], ['Formalized Officer Corps', { freeLeaders: 1 }]], { advisorCost: -0.2 }),
  religious: G('Religious', 'adm', [['Missionary Schools', { missionaries: 1 }], ['Church Attendance Duty', { stabCost: -0.25 }], ['Divine Supremacy', { missionary: 0.03 }], ['Devoutness', { toleranceOwn: 1, papalInfluence: 2 }], ['Religious Tradition', { prestigeYearly: 1 }], ['Inquisition', { missionaryHeretic: 0.02 }], ['Deus Vult', { holyWar: 1 }]], { cultureConversion: -0.25 }),
  // ---------- diplomatic ----------
  court: G('Court', 'dip', [['Long Live the Sovereign', { prestigeYearly: 1 }], ['Royal Favor', { advisorCost: -0.1 }], ['Estate Diplomacy', { estateLoyalty: 0.1 }], ['Palace Splendor', { diploRep: 1 }], ['Respectable Standing', { diploRelations: 1 }], ['Nobility of the Robe', { reformCost: -0.1 }], ['Grand Court', { diploRelations: 1 }]], { iaGrowth: 0.1, mandateGrowth: 0.1 }),
  diplomatic: G('Diplomatic', 'dip', [['Foreign Embassies', { diplomats: 1 }], ['Cabinet', { diploRelations: 1 }], ['Grand Banquets', { diplomats: 1 }], ['Benign Diplomats', { improveRelations: 0.25 }], ['Experienced Diplomats', { diploRep: 2 }], ['Flexible Negotiation', { warscoreCost: -0.2 }], ['Diplomatic Corps', { dipTechCost: -0.1 }]], { stabCost: -0.1 }),
  espionage: G('Espionage', 'dip', [['Efficient Spies', { spyNetwork: 0.5, fabricateTime: -0.25 }], ['Agent Training', { diplomats: 1 }], ['Vetting', { ae: -0.2 }], ['Claim Fabrication', { subjectClaims: 1 }], ['Privateers', { embargo: 0.33, privateer: 0.25 }], ['Blackmailing', { corruption: -0.1 }], ['Counter-Intelligence', { spyDetection: 0.33 }]], { siege: 0.15 }),
  exploration: G('Exploration', 'dip', [['Colonial Ventures', { colonists: 1 }], ['Quest for the New World', { explorers: 1 }], ['Overseas Exploration', { colonialRange: 0.5 }], ['Land of Opportunity', { colonistGrowth: 0.2 }], ['Vice Roys', { tariffs: 0.2 }], ['Free Colonies', { colonists: 1 }], ['Global Empire', { navalForceLimit: 0.25 }]], { colonialClaims: 1 }),
  influence: G('Influence', 'dip', [['Tribute System', { vassalIncome: 0.25 }], ['Additional Loyalist Recruitment', { libertyDesire: -0.15 }], ['Integrated Elites', { annexCost: -0.25 }], ['Buffer States', { diploRelations: 1 }], ['Diplomatic Influence', { diploRep: 2 }], ['Postal Service', { envoyTravel: 0.1, iaGrowth: 0.1 }], ['Marcher Lords', { vassalForceLimit: 1 }]], { unjustifiedDemands: -0.5 }),
  maritime: G('Maritime', 'dip', [['Merchant Traditions', { navalTraditionTrade: 1 }], ['Merchant Marine', { sailors: 0.25 }], ['Sheltered Ports', { shipRepair: 0.1 }], ['Grand Navy', { navalForceLimit: 0.5 }], ['Ships\' Penny', { shipCost: -0.1 }], ['Sea Hawks', { navalTradition: 1 }], ['Naval Fighting Instruction', { blockade: 0.5 }]], { coastalRepair: 1 }),
  trade: G('Trade', 'dip', [['Shrewd Commerce Practice', { trade: 0.2 }], ['Free Trade', { merchants: 1 }], ['Merchant Adventures', { tradeRange: 0.25 }], ['National Trade Policy', { tradeEfficiency: 0.1 }], ['Overseas Merchants', { merchants: 1 }], ['Trade Manipulation', { steering: 0.25 }], ['Fast Negotiations', { caravanPower: 0.1 }]], { merchants: 1 }),
  // ---------- military ----------
  aristocratic: G('Aristocratic', 'mil', [['Noble Knights', { cavalry: 0.1 }], ['Military Traditions', { milTechCost: -0.1 }], ['Local Nobility', { leaderSiege: 1 }], ['Serfdom', { mercAvailable: 0.33 }], ['Noble Officers', { manpower: 0.15 }], ['International Nobility', { armyTraditionDecay: -0.01 }], ['Noble Resilience', { diplomats: 1 }]], { cavalryCost: -0.1, freeLeaders: 1 }, 'monarchy'),
  plutocratic: G('Plutocratic', 'mil', [['Tradition of Payment', { morale: 0.1 }], ['Abolished Serfdom', { production: 0.1 }], ['Bill of Rights', { merchants: 1 }], ['Free Merchants', { unrest: -2 }], ['Free Subjects', { caravanPower: 0.2 }], ['Free Cities', { techCost: -0.05 }]], { trade: 0.1 }, 'republic'),
  divine: G('Divine', 'mil', [['Divine Sanction', { morale: 0.1 }], ['Shield of Faith', { damageTaken: -0.05 }], ['Holy Warriors', { manpower: 0.15 }], ['Righteous Wars', { warscoreCost: -0.15 }], ['Missionaries', { missionary: 0.01 }]], { leaderShock: 1 }, 'theocracy'),
  horde: G('Horde', 'mil', [['Horse Lords', { cavalry: 0.25 }], ['Cheap Horses', { cavalryCost: -0.2 }], ['Raiders', { loot: 0.25 }], ['Unity of the Horde', { separatism: -1 }], ['Steppe Faithful', { manpower: 0.25 }]], { religiousUnity: 0.1, ae: -0.05 }, 'tribal'),
  defensive: G('Defensive', 'mil', [['Battlefield Commissions', { armyTraditionYearly: 1 }], ['Military Drill', { morale: 0.15 }], ['Improved Maneuver', { leaderManeuver: 1 }], ['Regimental System', { upkeep: -0.05 }], ['Defensive Mentality', { fortDefense: 0.2, fortMaint: -0.1 }], ['Supply Trains', { reinforce: 0.33 }], ['Improved Foraging', { attrition: -0.25 }]], { enemyAttrition: 1 }),
  mercenary: G('Mercenary', 'mil', [['Mercenary Leadership', { mercManpower: 0.25 }], ['Mercenary Discipline', { mercDiscipline: 0.05 }], ['No Country for Old Men', { mercCost: -0.15 }], ['Subsidized Arms', { mercUpkeep: -0.15 }], ['Seasoned Veterans', { mercInfantry: 0.1 }], ['Professional Contracts', { mercProfessionalism: 1 }]], { mercForceLimit: 0.2 }),
  offensive: G('Offensive', 'mil', [['Bayonet Leaders', { leaderShock: 1 }], ['National Conscripts', { recruitTime: -0.1 }], ['Superior Firepower', { leaderFire: 1 }], ['Glorious Arms', { battlePrestige: 1 }], ['Engineer Corps', { siege: 0.2 }], ['Grand Army', { forceLimitPct: 0.2 }], ['Esprit de Corps', { discipline: 0.05 }]], { moraleRecovery: 0.05 }),
  quality: G('Quality', 'mil', [['Private to Marshal', { infantry: 0.1 }], ['Quality Education', { armyTraditionGain: 0.05 }], ['Finest of Horses', { cavalry: 0.1 }], ['Escort Ships', { shipDurability: 0.05 }], ['Naval Drill', { navalMorale: 0.1 }], ['Copper Bottoms', { navalAttrition: -0.25 }], ['Massed Battery', { artillery: 0.1 }]], { discipline: 0.05 }),
  quantity: G('Quantity', 'mil', [['Levée en Masse', { manpower: 0.33 }], ['The Young Can Serve', { manpowerRecovery: 0.2 }], ['Enforced Service', { recruitCost: -0.1 }], ['The Old and Infirm', { upkeep: -0.05 }], ['Camp Followers', { supplyLimit: 0.33 }], ['Garrison Conscription', { garrison: 0.25 }], ['Expanded Supply Trains', { attrition: -0.33 }]], { forceLimitPct: 0.33 }),
};
// groups only one kind of government can take
export const groupAllowed = (n, id) => !IDEA_GROUPS[id].gov || IDEA_GROUPS[id].gov === n.gov || (id === 'horde' && n.techGroup === 'nomadic');
export { IDEA_SLOTS as IDEA_SLOT_TECH } from './technology.js';   // 5, 7, 10, 14, 18, 22, 25, 29
export const ideaCost = (n, taken) => Math.round(400 * (1 + 0.04 * taken) * Math.max(0.5, 1 + ((n.mods || []).reduce((s, m) => s + (m.fx.ideaCost || 0), 0))));

// Policies: [id, name, category, group A, group B, effects]
export const POLICIES = [
  ['crown_officials', 'Crown Officials', 'adm', 'administrative', 'economic', { tax: 0.1, coreTime: -0.1 }],
  ['colonial_councils', 'Colonial Councils', 'adm', 'administrative', 'expansion', { colonistGrowth: 0.2, coreTime: -0.1 }],
  ['scholarly_courts', 'Scholarly Courts', 'adm', 'innovative', 'humanist', { techCost: -0.05, unrest: -1 }],
  ['confessional_state', 'Confessional State', 'adm', 'religious', 'humanist', { stabCost: -0.15, missionary: 0.02 }],
  ['public_finance', 'Public Finance', 'adm', 'economic', 'innovative', { interest: -0.01, devCost: -0.1 }],
  ['public_works', 'Public Works', 'adm', 'infrastructure', 'economic', { buildCost: -0.1, production: 0.05 }],
  ['mercantile_empire', 'Mercantile Empire', 'dip', 'trade', 'exploration', { trade: 0.15, merchants: 1 }],
  ['concert_of_nations', 'Concert of Nations', 'dip', 'diplomatic', 'influence', { ae: -0.15, diploRep: 1 }],
  ['naval_supremacy', 'Naval Supremacy', 'dip', 'maritime', 'trade', { trade: 0.1, production: 0.05, merchants: 1 }],
  ['intelligence_service', 'Intelligence Service', 'dip', 'espionage', 'diplomatic', { siege: 0.1, ae: -0.1 }],
  ['settler_charters', 'Settler Charters', 'dip', 'exploration', 'expansion', { colonists: 1 }],
  ['royal_household', 'Royal Household', 'dip', 'court', 'diplomatic', { stabCost: -0.1, prestigeYearly: 1 }],
  ['professional_officers', 'Professional Officers', 'mil', 'quality', 'aristocratic', { morale: 0.05, generalPips: 1 }],
  ['levée_en_masse', 'Levée en Masse', 'mil', 'quantity', 'offensive', { manpower: 0.15, forceLimit: 3 }],
  ['fortress_state', 'Fortress State', 'mil', 'defensive', 'quality', { fortDefense: 0.2, attrition: -0.2 }],
  ['grand_artillery', 'Grand Artillery', 'mil', 'offensive', 'quality', { artillery: 0.1, siege: 0.1 }],
  ['citizen_soldiers', 'Citizen Soldiers', 'mil', 'plutocratic', 'quantity', { upkeep: -0.1, manpower: 0.1 }],
  ['noble_cavalry', 'Noble Cavalry', 'mil', 'aristocratic', 'offensive', { cavalry: 0.15 }],
  ['marine_corps', 'Marine Corps', 'mil', 'maritime', 'defensive', { movement: 0.1, morale: 0.05 }],
  ['free_companies', 'Free Companies', 'mil', 'mercenary', 'offensive', { mercCost: -0.15, siege: 0.05 }],
  // high-impact policies from the reference list
  ['vassal_integration', 'Vassal Integration Act', 'dip', 'administrative', 'influence', { annexCost: -0.15 }],
  ['military_drill', 'The Military Drill', 'mil', 'economic', 'quality', { discipline: 0.05 }],
  ['modern_firearms', 'Modern Firearm Techniques', 'mil', 'innovative', 'quality', { infantry: 0.15 }],
  ['cannon_foundries', 'Cannon Foundries', 'mil', 'offensive', 'economic', { artillery: 0.1 }],
  ['separatism_policy', 'Pacification Act', 'adm', 'humanist', 'offensive', { unrest: -1 }],
  ['war_diplomacy', 'Combat Diplomacy', 'dip', 'diplomatic', 'offensive', { siege: 0.1, diploRep: 1 }],
  ['religious_army', 'Holy Armies', 'mil', 'religious', 'quantity', { morale: 0.1 }],
  ['mass_production', 'Mass Production', 'dip', 'trade', 'quantity', { production: 0.2 }],
  ['siege_engineers', 'Siege Engineers', 'dip', 'espionage', 'offensive', { siege: 0.1 }],
].map(([id, name, cat, a, b, fx]) => ({ id, name, cat, a, b, fx }));
export const MAX_POLICIES = 3; // per category

// AI preference by situation (first unfilled group is picked when a slot opens)
export const AI_GROUP_ORDER = {
  colonial: ['exploration', 'expansion', 'quality', 'trade', 'administrative', 'economic', 'maritime', 'offensive'],
  western: ['administrative', 'quality', 'diplomatic', 'economic', 'offensive', 'trade', 'innovative', 'defensive'],
  nomadic: ['horde', 'quantity', 'offensive', 'administrative', 'religious', 'economic', 'defensive', 'quality'],
  default: ['quantity', 'administrative', 'religious', 'economic', 'offensive', 'diplomatic', 'quality', 'humanist'],
};

// Quick picks by campaign goal (shown in the Ideas window)
export const QUICK_PICKS = [
  ['Wide conquest', 'Administrative + Humanist or Religious', 'Diplomatic + Influence', 'Offensive'],
  ['Tall / development', 'Economic + Infrastructure', 'Trade (or Court)', 'Quality or Quantity'],
  ['Colonial and trade', 'Expansion', 'Exploration + Trade', 'Defensive or Quality'],
  ['Empire / vassal swarm', 'Administrative', 'Diplomatic + Influence', 'Offensive or Aristocratic'],
  ['Pure army quality', 'Innovative', 'Espionage', 'Quality + Offensive + Defensive'],
];
