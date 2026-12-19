// Advisor types (reference/eu4_estates_privileges_and_advisors.Rmd). A realm keeps one advisor of each
// category; its level (1-3) adds monarch power, its type gives the bonus below.
export const ADVISOR_TYPES = {
  adm: {
    philosopher: ['Philosopher', { prestigeYearly: 1 }], natural_scientist: ['Natural Scientist', { production: 0.1 }], artist: ['Artist', { stabCost: -0.1 }],
    treasurer: ['Treasurer', { tax: 0.1 }], theologian: ['Theologian', { unrest: -2 }], master_of_mint: ['Master of Mint', { inflationReduction: 0.1 }], inquisitor: ['Inquisitor', { missionary: 0.02 }],
  },
  dip: {
    statesman: ['Statesman', { diploRep: 1 }], naval_reformer: ['Naval Reformer', { navalMorale: 0.1 }], trader: ['Trader', { tradeEfficiency: 0.1 }], spymaster: ['Spymaster', { spyNetwork: 0.25 }],
    colonial_governor: ['Colonial Governor', { tariffs: 0.1 }], diplomat: ['Diplomat', { improveRelations: 0.2 }], navigator: ['Navigator', { colonialRange: 0.2 }],
  },
  mil: {
    army_reformer: ['Army Reformer', { morale: 0.1 }], army_organiser: ['Army Organiser', { forceLimitPct: 0.1 }], commandant: ['Commandant', { discipline: 0.05 }], quartermaster: ['Quartermaster', { reinforce: 0.33 }],
    recruitmaster: ['Recruitmaster', { manpower: 0.1 }], fortification_expert: ['Fortification Expert', { fortDefense: 0.2 }], grand_captain: ['Grand Captain', { upkeep: -0.1 }],
  },
};
export const DEFAULT_ADVISOR = { adm: 'treasurer', dip: 'statesman', mil: 'army_reformer' };
export const advisorType = (n, c) => ADVISOR_TYPES[c][n.advType?.[c]] ? n.advType[c] : DEFAULT_ADVISOR[c];
