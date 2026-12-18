// Idea groups and policies. Structure follows the classic design (19 groups, 7 ideas + a bonus each,
// policies from pairs of completed groups); names and numbers are our own.
// Modifier keys (all handled by the engine):
//  tax production trade morale discipline manpower unrest colonists colonialRange fort siege ae
//  forceLimit techCost interest devCost buildCost advisorCost upkeep recruitCost coreTime stabCost
//  infantry cavalry artillery movement attrition reinforce warExhaustion missionary prestigeYearly
//  diploRep allies colonistGrowth admPts dipPts milPts generalPips

const I = (name, fx) => ({ name, fx });
export const IDEA_GROUPS = {
  // ---------- administrative ----------
  administrative: { name: 'Administrative', cat: 'adm', ideas: [I('Royal Chancery', { coreTime: -0.25 }), I('Census Rolls', { tax: 0.1 }), I('Standing Bureaucracy', { stabCost: -0.15 }), I('Provincial Governors', { unrest: -1 }), I('Court Archives', { techCost: -0.05 }), I('Mercantile Ordinances', { production: 0.1 }), I('Centralised Treasury', { interest: -0.01 })], bonus: { admPts: 1 } },
  economic: { name: 'Economic', cat: 'adm', ideas: [I('Public Works', { buildCost: -0.15 }), I('Land Surveys', { devCost: -0.1 }), I('Royal Mint', { interest: -0.01 }), I('Guild Charters', { production: 0.1 }), I('Tax Farming Reform', { tax: 0.1 }), I('National Bank', { interest: -0.01 }), I('Economic Planning', { devCost: -0.1 })], bonus: { techCost: -0.05 } },
  expansion: { name: 'Expansion', cat: 'adm', ideas: [I('Frontier Grants', { colonists: 1 }), I('Settler Incentives', { colonistGrowth: 0.25 }), I('Land Claims', { coreTime: -0.2 }), I('Overseas Charters', { colonialRange: 1 }), I('Second Wave', { colonists: 1 }), I('Garrison Towns', { forceLimit: 3 }), I('Manifest Destiny', { ae: -0.1 })], bonus: { colonistGrowth: 0.25 } },
  humanist: { name: 'Humanist', cat: 'adm', ideas: [I('Tolerance', { unrest: -1 }), I('Local Customs', { unrest: -1 }), I('Patronage of Letters', { prestigeYearly: 1 }), I('Ecumenism', { missionary: 0.02 }), I('Open Courts', { stabCost: -0.1 }), I('Civic Virtue', { tax: 0.05 }), I('Philosophy', { techCost: -0.05 })], bonus: { unrest: -1 } },
  innovative: { name: 'Innovative', cat: 'adm', ideas: [I('Scholars', { techCost: -0.05 }), I('Printing', { prestigeYearly: 0.5 }), I('Patent Offices', { production: 0.05 }), I('Experimentation', { devCost: -0.05 }), I('Academies', { techCost: -0.05 }), I('Modern Methods', { advisorCost: -0.15 }), I('Age of Reason', { admPts: 1 })], bonus: { techCost: -0.05 } },
  religious: { name: 'Religious', cat: 'adm', ideas: [I('Missionary Orders', { missionary: 0.02 }), I('Divine Right', { stabCost: -0.15 }), I('Holy Wars', { morale: 0.05 }), I('Church Lands', { tax: 0.05 }), I('Religious Unity', { unrest: -1 }), I('Saints and Relics', { prestigeYearly: 1 }), I('Defenders of the Faith', { manpower: 0.1 })], bonus: { missionary: 0.02 } },
  // ---------- diplomatic ----------
  diplomatic: { name: 'Diplomatic', cat: 'dip', ideas: [I('Permanent Embassies', { diploRep: 1 }), I('Diplomatic Corps', { allies: 1 }), I('Treaty Writers', { ae: -0.15 }), I('Royal Envoys', { diploRep: 1 }), I('Balance of Power', { prestigeYearly: 0.5 }), I('Courtly Grace', { stabCost: -0.1 }), I('Grand Councils', { dipPts: 1 })], bonus: { ae: -0.1 } },
  espionage: { name: 'Espionage', cat: 'dip', ideas: [I('Spy Networks', { siege: 0.1 }), I('Agents Abroad', { ae: -0.1 }), I('Ciphers', { techCost: -0.03 }), I('Informants', { unrest: -1 }), I('Sabotage', { siege: 0.1 }), I('Intrigue', { diploRep: 1 }), I('Secret Police', { unrest: -1 })], bonus: { siege: 0.1 } },
  exploration: { name: 'Exploration', cat: 'dip', ideas: [I('Quest for New Lands', { colonists: 1 }), I('Colonial Ventures', { colonistGrowth: 0.25 }), I('Charted Seas', { colonialRange: 1 }), I('Overseas Trading Posts', { trade: 0.1 }), I('Land of Opportunity', { colonists: 1 }), I('Free Colonists', { colonistGrowth: 0.25 }), I('Global Empire', { colonialRange: 2 })], bonus: { trade: 0.1 } },
  influence: { name: 'Influence', cat: 'dip', ideas: [I('Tributary Princes', { diploRep: 1 }), I('Marriage Alliances', { allies: 1 }), I('Client States', { ae: -0.1 }), I('Shared Courts', { dipPts: 1 }), I('Integration', { coreTime: -0.15 }), I('Hegemony', { prestigeYearly: 1 }), I('Overlordship', { tax: 0.05 })], bonus: { ae: -0.1 } },
  maritime: { name: 'Maritime', cat: 'dip', ideas: [I('Sea Lanes', { trade: 0.1 }), I('Shipwrights', { buildCost: -0.05 }), I('Harbour Dues', { production: 0.05 }), I('Sailors\' Guild', { manpower: 0.05 }), I('Coastal Forts', { fort: 0.5 }), I('Naval Academies', { colonialRange: 1 }), I('Command of the Seas', { trade: 0.1 })], bonus: { trade: 0.05 } },
  trade: { name: 'Trade', cat: 'dip', ideas: [I('Shrewd Merchants', { trade: 0.1 }), I('Free Markets', { production: 0.05 }), I('Trade Fairs', { trade: 0.1 }), I('Merchant Fleets', { trade: 0.05 }), I('Chartered Companies', { colonistGrowth: 0.1 }), I('Bills of Exchange', { interest: -0.01 }), I('Mercantilism', { trade: 0.1 })], bonus: { production: 0.1 } },
  // ---------- military ----------
  aristocratic: { name: 'Aristocratic', cat: 'mil', ideas: [I('Noble Officers', { generalPips: 1 }), I('Serfdom', { manpower: 0.1 }), I('Knightly Orders', { cavalry: 0.1 }), I('Noble Courts', { unrest: -1 }), I('Officer Corps', { morale: 0.05 }), I('Estate Armies', { forceLimit: 3 }), I('Noble Resilience', { warExhaustion: -0.02 })], bonus: { cavalry: 0.1 } },
  defensive: { name: 'Defensive', cat: 'mil', ideas: [I('Bastions', { fort: 1 }), I('Supply Depots', { attrition: -0.25 }), I('Military Engineers', { siege: 0.1 }), I('Garrisons', { reinforce: 0.25 }), I('Defence in Depth', { morale: 0.05 }), I('Fortress Cities', { fort: 1 }), I('Hold the Line', { warExhaustion: -0.02 })], bonus: { morale: 0.05 } },
  offensive: { name: 'Offensive', cat: 'mil', ideas: [I('Bayonets', { infantry: 0.1 }), I('Siege Trains', { siege: 0.15 }), I('Grand Army', { forceLimit: 4 }), I('Shock Doctrine', { cavalry: 0.1 }), I('Field Marshals', { generalPips: 1 }), I('Forced March', { movement: 0.1 }), I('Glory', { morale: 0.05 })], bonus: { siege: 0.1 } },
  quality: { name: 'Quality', cat: 'mil', ideas: [I('Private Drill', { discipline: 0.025 }), I('Elite Cavalry', { cavalry: 0.1 }), I('Line Infantry', { infantry: 0.1 }), I('Artillery Schools', { artillery: 0.1 }), I('Drill Manuals', { discipline: 0.025 }), I('Standards', { morale: 0.05 }), I('Professional Army', { reinforce: 0.15 })], bonus: { discipline: 0.025 } },
  quantity: { name: 'Quantity', cat: 'mil', ideas: [I('Mass Levies', { manpower: 0.25 }), I('Cheap Muskets', { recruitCost: -0.1 }), I('Regimental Depots', { reinforce: 0.15 }), I('Large Garrisons', { forceLimit: 4 }), I('Conscription', { manpower: 0.15 }), I('Cheap Upkeep', { upkeep: -0.1 }), I('Endless Reserves', { manpower: 0.1 })], bonus: { forceLimit: 4 } },
  naval: { name: 'Naval', cat: 'mil', ideas: [I('Marines', { movement: 0.05 }), I('Admiralty', { colonialRange: 1 }), I('Naval Gunnery', { artillery: 0.05 }), I('Press Gangs', { manpower: 0.05 }), I('Amphibious Landings', { movement: 0.05 }), I('Blue Water Navy', { trade: 0.1 }), I('Sea Power', { prestigeYearly: 0.5 })], bonus: { trade: 0.05 } },
  plutocratic: { name: 'Plutocratic', cat: 'mil', ideas: [I('Free Cities', { production: 0.05 }), I('Burgher Militias', { manpower: 0.1 }), I('Paid Professionals', { upkeep: -0.05 }), I('Merchant Councils', { trade: 0.1 }), I('Free Subjects', { unrest: -1 }), I('Hired Expertise', { advisorCost: -0.15 }), I('Commercial Wars', { tax: 0.05 })], bonus: { trade: 0.1 } },
};
export const IDEA_SLOT_TECH = [4, 7, 10, 13, 16, 19, 22, 25];
export const ideaCost = (n, taken) => Math.round(400 * (1 + 0.04 * taken));

// Policies: [id, name, category, group A, group B, effects]
export const POLICIES = [
  ['crown_officials', 'Crown Officials', 'adm', 'administrative', 'economic', { tax: 0.1, coreTime: -0.1 }],
  ['colonial_councils', 'Colonial Councils', 'adm', 'administrative', 'expansion', { colonistGrowth: 0.2, coreTime: -0.1 }],
  ['scholarly_courts', 'Scholarly Courts', 'adm', 'innovative', 'humanist', { techCost: -0.05, unrest: -1 }],
  ['confessional_state', 'Confessional State', 'adm', 'religious', 'humanist', { stabCost: -0.15, missionary: 0.02 }],
  ['public_finance', 'Public Finance', 'adm', 'economic', 'innovative', { interest: -0.01, devCost: -0.1 }],
  ['mercantile_empire', 'Mercantile Empire', 'dip', 'trade', 'exploration', { trade: 0.15 }],
  ['concert_of_nations', 'Concert of Nations', 'dip', 'diplomatic', 'influence', { ae: -0.15, diploRep: 1 }],
  ['naval_supremacy', 'Naval Supremacy', 'dip', 'maritime', 'trade', { trade: 0.1, production: 0.05 }],
  ['intelligence_service', 'Intelligence Service', 'dip', 'espionage', 'diplomatic', { siege: 0.1, ae: -0.1 }],
  ['settler_charters', 'Settler Charters', 'dip', 'exploration', 'expansion', { colonists: 1 }],
  ['professional_officers', 'Professional Officers', 'mil', 'quality', 'aristocratic', { morale: 0.05, generalPips: 1 }],
  ['levée_en_masse', 'Levée en Masse', 'mil', 'quantity', 'offensive', { manpower: 0.15, forceLimit: 3 }],
  ['fortress_state', 'Fortress State', 'mil', 'defensive', 'quality', { fort: 1, attrition: -0.2 }],
  ['grand_artillery', 'Grand Artillery', 'mil', 'offensive', 'quality', { artillery: 0.1, siege: 0.1 }],
  ['citizen_soldiers', 'Citizen Soldiers', 'mil', 'plutocratic', 'quantity', { upkeep: -0.1, manpower: 0.1 }],
  ['noble_cavalry', 'Noble Cavalry', 'mil', 'aristocratic', 'offensive', { cavalry: 0.15 }],
  ['marine_corps', 'Marine Corps', 'mil', 'naval', 'defensive', { movement: 0.1, morale: 0.05 }],
].map(([id, name, cat, a, b, fx]) => ({ id, name, cat, a, b, fx }));
export const MAX_POLICIES = 3; // per category

// AI preference by situation (first unfilled group is picked when a slot opens)
export const AI_GROUP_ORDER = {
  colonial: ['exploration', 'expansion', 'quality', 'trade', 'administrative', 'economic', 'maritime', 'offensive'],
  western: ['administrative', 'quality', 'diplomatic', 'economic', 'offensive', 'trade', 'innovative', 'defensive'],
  nomadic: ['quantity', 'offensive', 'administrative', 'aristocratic', 'religious', 'economic', 'defensive', 'quality'],
  default: ['quantity', 'administrative', 'religious', 'economic', 'offensive', 'diplomatic', 'quality', 'humanist'],
};
