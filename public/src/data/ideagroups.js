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
  // ---------- administrative ----------
  administrative: G('Administrative', 'adm', [['Organized Mercenaries', { mercCost: -0.1 }], ['Adaptability', { coreCost: -0.25 }], ['Benefits for Mercenaries', { manpower: 0.05 }], ['Bookkeeping', { interest: -0.005 }], ['Mercenary Contracts', { mercCost: -0.1 }], ['Administrative Efficiency', { advisorCost: -0.1, admPts: 0.5 }], ['Civil Service', { techCost: -0.033 }]], { govCap: 0.2 }),
  economic: G('Economic', 'adm', [['Bureaucracy', { tax: 0.1 }], ['Organized Construction', { buildCost: -0.1 }], ['National Bank', { inflationReduction: 0.1 }], ['Debt and Loans', { interest: -0.005 }], ['Centralization', { tax: 0.05 }], ['Nationalistic Enthusiasm', { upkeep: -0.05 }], ['Smithian Economics', { production: 0.1 }]], { devCost: -0.1 }),
  expansion: G('Expansion', 'adm', [['Additional Colonists', { colonists: 1 }], ['Additional Merchants', { merchants: 1 }], ['Faster Colonists', { colonistGrowth: 0.2 }], ['Factories', { production: 0.05 }], ['Competent Diplomats', { allies: 1 }], ['General Colonization Law', { colonists: 1, colonistGrowth: 0.05 }], ['Improved Shipyards', { shipCost: -0.1 }]], { tax: 0.05 }),
  humanist: G('Humanist', 'adm', [['Tolerance', { unrest: -0.5 }], ['Local Traditions', { unrest: -2 }], ['Ecumenism', { unrest: -1 }], ['Indirect Rule', { unrest: -0.5 }], ['Cultural Ties', { unrest: -0.5 }], ['Benevolence', { diploRep: 0.5 }], ['Tolerance of Heathens', { unrest: -1 }]], { ideaCost: -0.1 }),
  infrastructure: G('Infrastructure', 'adm', [['State Efficiency', { govCap: 0.05 }], ['Fort Logistics', { fortMaint: -0.25 }], ['Regulation Bureau', { devCost: -0.05 }], ['Construction Regulation', { buildCost: -0.1 }], ['Efficient Construction', { devCost: -0.1 }], ['Improved Roads', { movement: 0.1 }], ['Organized Engineering', { buildCost: -0.05 }]], { buildCost: -0.1, production: 0.05 }),
  innovative: G('Innovative', 'adm', [['Patron of the Arts', { prestigeYearly: 0.5 }], ['Pragmatism', { mercCost: -0.25 }], ['Scientific Revolution', { techCost: -0.1 }], ['Dynamic Court', { advisorCost: -0.1 }], ['Print Culture', { embraceCost: -0.25 }], ['Optimism', { warExhaustion: -0.05 }], ['Formalized Officer Corps', { generalPips: 0.5 }]], { advisorCost: -0.2 }),
  religious: G('Religious', 'adm', [['Missionary Schools', { missionary: 0.01 }], ['Church Attendance Duty', { stabCost: -0.25 }], ['Divine Supremacy', { missionary: 0.03 }], ['Devoutness', { unrest: -0.5, prestigeYearly: 0.5 }], ['Religious Tradition', { prestigeYearly: 1 }], ['Inquisition', { missionary: 0.02 }], ['Deus Vult', { holyWar: 1 }]], { unrest: -1 }),
  // ---------- diplomatic ----------
  court: G('Court', 'dip', [['Long Live the Sovereign', { prestigeYearly: 1 }], ['Royal Favor', { advisorCost: -0.1 }], ['Estate Diplomacy', { estateLoyalty: 10 }], ['Palace Splendor', { diploRep: 1 }], ['Respectable Standing', { allies: 1 }], ['Nobility of the Robe', { stabCost: -0.1 }], ['Grand Court', { dipPts: 0.5 }]], { iaGrowth: 0.1, mandateGrowth: 0.1 }),
  diplomatic: G('Diplomatic', 'dip', [['Foreign Embassies', { diploRep: 0.5 }], ['Cabinet', { allies: 1 }], ['Grand Banquets', { diploRep: 0.5 }], ['Benign Diplomats', { improveRelations: 0.25 }], ['Experienced Diplomats', { diploRep: 2 }], ['Flexible Negotiation', { warscoreCost: -0.2 }], ['Diplomatic Corps', { techCost: -0.033 }]], { stabCost: -0.1 }),
  espionage: G('Espionage', 'dip', [['Efficient Spies', { siege: 0.05 }], ['Agent Training', { diploRep: 0.5 }], ['Vetting', { ae: -0.2 }], ['Claim Fabrication', { ae: -0.05 }], ['Privateers', { trade: 0.05 }], ['Blackmailing', { stabCost: -0.05 }], ['Counter-Intelligence', { unrest: -0.5 }]], { siege: 0.15 }),
  exploration: G('Exploration', 'dip', [['Colonial Ventures', { colonists: 1 }], ['Quest for the New World', { colonialRange: 1 }], ['Overseas Exploration', { colonialRange: 2 }], ['Land of Opportunity', { colonistGrowth: 0.2 }], ['Vice Roys', { tax: 0.1 }], ['Free Colonies', { colonists: 1 }], ['Global Empire', { navalForceLimit: 3 }]], { colonialRange: 1, ae: -0.05 }),
  influence: G('Influence', 'dip', [['Tribute System', { vassalIncome: 0.25 }], ['Additional Loyalist Recruitment', { unrest: -0.5 }], ['Integrated Elites', { annexCost: -0.25 }], ['Buffer States', { allies: 1 }], ['Diplomatic Influence', { diploRep: 2 }], ['Postal Service', { iaGrowth: 0.1 }], ['Marcher Lords', { forceLimit: 3 }]], { ae: -0.1 }),
  maritime: G('Maritime', 'dip', [['Merchant Traditions', { navalMorale: 0.05 }], ['Merchant Marine', { manpower: 0.05 }], ['Sheltered Ports', { navalMorale: 0.05 }], ['Grand Navy', { navalForceLimit: 5 }], ["Ships' Penny", { shipCost: -0.1 }], ['Sea Hawks', { navalMorale: 0.05 }], ['Naval Fighting Instruction', { siege: 0.05 }]], { navalMorale: 0.1 }),
  trade: G('Trade', 'dip', [['Shrewd Commerce Practice', { trade: 0.2 }], ['Free Trade', { merchants: 1 }], ['Merchant Adventures', { colonialRange: 1 }], ['National Trade Policy', { trade: 0.1 }], ['Overseas Merchants', { merchants: 1 }], ['Trade Manipulation', { steering: 0.25 }], ['Fast Negotiations', { trade: 0.05 }]], { merchants: 1 }),
  // ---------- military ----------
  aristocratic: G('Aristocratic', 'mil', [['Noble Knights', { cavalry: 0.1 }], ['Military Traditions', { techCost: -0.033 }], ['Local Nobility', { generalPips: 0.5 }], ['Serfdom', { manpower: 0.15 }], ['Noble Officers', { morale: 0.03 }], ['Mercenary Nobles', { mercCost: -0.1 }], ['Noble Resilience', { allies: 1 }]], { cavalry: 0.05, generalPips: 0.5 }, 'monarchy'),
  plutocratic: G('Plutocratic', 'mil', [['Tradition of Payment', { morale: 0.1 }], ['Abolished Serfdom', { production: 0.1 }], ['Bill of Rights', { merchants: 1 }], ['Free Merchants', { unrest: -2 }], ['Free Subjects', { trade: 0.1 }], ['Free Cities', { techCost: -0.05 }], ['Emancipation', { manpower: 0.1 }]], { trade: 0.1 }, 'republic'),
  divine: G('Divine', 'mil', [['Divine Sanction', { morale: 0.1 }], ['Shield of Faith', { fortDefense: 0.1 }], ['Holy Warriors', { manpower: 0.15 }], ['Crusading Zeal', { warscoreCost: -0.15 }], ['Missionary Orders', { missionary: 0.01 }], ['Sacred Lands', { unrest: -1 }], ['Martyrs', { morale: 0.05 }]], { generalPips: 0.5 }, 'theocracy'),
  horde: G('Horde', 'mil', [['Horse Lords', { cavalry: 0.25 }], ['Cheap Horses', { recruitCost: -0.2 }], ['Raiders', { siege: 0.1 }], ['Steppe Loyalty', { unrest: -0.5 }], ['Faithful Riders', { manpower: 0.25 }], ['Swift Riders', { movement: 0.1 }], ['Conquerors', { ae: -0.05 }]], { unrest: -0.5, ae: -0.05 }, 'tribal'),
  defensive: G('Defensive', 'mil', [['Battlefield Commissions', { morale: 0.03 }], ['Military Drill', { morale: 0.15 }], ['Improved Maneuver', { generalPips: 0.5 }], ['Regimental System', { upkeep: -0.05 }], ['Defensive Mentality', { fortDefense: 0.2, fortMaint: -0.1 }], ['Supply Trains', { reinforce: 0.33 }], ['Improved Foraging', { attrition: -0.25 }]], { fortDefense: 0.1 }),
  mercenary: G('Mercenary', 'mil', [['Mercenary Leadership', { manpower: 0.05 }], ['Mercenary Discipline', { discipline: 0.025 }], ['No Country for Old Men', { mercCost: -0.15 }], ['Subsidized Arms', { mercCost: -0.15 }], ['Seasoned Veterans', { infantry: 0.05 }], ['Professional Contracts', { morale: 0.03 }], ['Mercenary Companies', { forceLimit: 3 }]], { mercCost: -0.1 }),
  offensive: G('Offensive', 'mil', [['Bayonet Leaders', { generalPips: 0.5 }], ['National Conscripts', { recruitCost: -0.1 }], ['Superior Firepower', { generalPips: 0.5 }], ['Glorious Arms', { prestigeYearly: 0.5 }], ['Engineer Corps', { siege: 0.2 }], ['Grand Army', { forceLimit: 4 }], ['Esprit de Corps', { discipline: 0.05 }]], { morale: 0.05 }),
  quality: G('Quality', 'mil', [['Private to Marshal', { infantry: 0.1 }], ['Quality Education', { morale: 0.03 }], ['Finest of Horses', { cavalry: 0.1 }], ['Escort Ships', { navalMorale: 0.05 }], ['Naval Drill', { navalMorale: 0.1 }], ['Copper Bottoms', { navalMorale: 0.05 }], ['Massed Battery', { artillery: 0.1 }]], { discipline: 0.05 }),
  quantity: G('Quantity', 'mil', [['Levée en Masse', { manpower: 0.33 }], ['The Young Can Serve', { reinforce: 0.2 }], ['Enforced Service', { recruitCost: -0.1 }], ['The Old and Infirm', { upkeep: -0.05 }], ['Camp Followers', { supplyLimit: 0.33 }], ['Garrison Conscription', { fortDefense: 0.1 }], ['Expanded Supply Trains', { attrition: -0.33 }]], { forceLimit: 6 }),
};
// groups only one kind of government can take
export const groupAllowed = (n, id) => !IDEA_GROUPS[id].gov || IDEA_GROUPS[id].gov === n.gov || (id === 'horde' && n.techGroup === 'nomadic');
export const IDEA_SLOT_TECH = [4, 7, 10, 13, 16, 19, 22, 25];
export const ideaCost = (n, taken) => Math.round(400 * (1 + 0.04 * taken) * Math.max(0.5, 1 + ((n.mods || []).reduce((s, m) => s + (m.fx.ideaCost || 0), 0))));

// Policies: [id, name, category, group A, group B, effects]
export const POLICIES = [
  ['crown_officials', 'Crown Officials', 'adm', 'administrative', 'economic', { tax: 0.1, coreTime: -0.1 }],
  ['colonial_councils', 'Colonial Councils', 'adm', 'administrative', 'expansion', { colonistGrowth: 0.2, coreTime: -0.1 }],
  ['scholarly_courts', 'Scholarly Courts', 'adm', 'innovative', 'humanist', { techCost: -0.05, unrest: -1 }],
  ['confessional_state', 'Confessional State', 'adm', 'religious', 'humanist', { stabCost: -0.15, missionary: 0.02 }],
  ['public_finance', 'Public Finance', 'adm', 'economic', 'innovative', { interest: -0.01, devCost: -0.1 }],
  ['public_works', 'Public Works', 'adm', 'infrastructure', 'economic', { buildCost: -0.1, production: 0.05 }],
  ['mercantile_empire', 'Mercantile Empire', 'dip', 'trade', 'exploration', { trade: 0.15 }],
  ['concert_of_nations', 'Concert of Nations', 'dip', 'diplomatic', 'influence', { ae: -0.15, diploRep: 1 }],
  ['naval_supremacy', 'Naval Supremacy', 'dip', 'maritime', 'trade', { trade: 0.1, production: 0.05 }],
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
