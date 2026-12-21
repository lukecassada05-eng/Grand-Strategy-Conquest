// Every balance knob in one place. Tweak here, not in engine code.
export const CONFIG = {
  startDate: { y: 1444, m: 11, d: 11 },
  endYear: 1821,

  economy: {
    taxPerDev: 1.0,             // ducats / year per point of base tax (EU4 1.37)
    goodsPerProdDev: 0.2,      // goods produced / year per point of production dev
    nonCoreAutonomy: 0.75,     // share of income lost from non-cored provinces
    coreYears: 3,
    manpowerPerDev: 250,
    baseManpower: 10000,
    manpowerRecoveryMonths: 120,
    loanInterest: 0.04,
    goldInflation: 0.02,       // inflation per year per gold province
    devCost: 50,
    buildingCost: 100,
    homeNodeBonus: 1.0, steerBonus: 0.05,
  },

  military: {
    regimentSize: 1000,
    cost: { inf: 10, cav: 25, art: 30 },          // recruit cost (reference/eu4_engine_internals_1444.Rmd)
    upkeep: { inf: 0.2, cav: 0.5, art: 0.6 },     // ducats / month per regiment
    speedKmPerDay: 28,
    // --- the cannon nerf ---
    artBackRowMult: 0.25,      // EU4 is 0.5: artillery in the back row deals a quarter of its fire damage
    artSoftCapShare: 0.5,      // artillery beyond half the combat width has diminishing returns
    artFrontVulnerability: 1.25,
    artSpeedPenalty: 0.15,     // armies with >25% artillery move 15% slower
    artFireCap: 2.2,           // artillery fire modifier never scales beyond this (EU4 effectively ~4+)
    lateInfantryFireTech: 20,  // from this mil tech, infantry gets +25% fire
    stackwipeRatio: 10, stackwipeDays: 12,
    battleWarscoreCap: 40,
  },

  diplomacy: {
    aeDecayPerYear: 2.0, aeRadiusKm: 1200, coalitionThreshold: 50, coalitionMin: 4,
    allyCallChance: 0.85, gpInterventionChance: 0.25, truceYears: 5, maxAllies: 4,
  },

  ai: {
    warRatio: 1.4,             // our side's expected strength / theirs (with likely allies on both) needed to declare
    missionWeight: 3, historicalWeight: 2,
    // "historical" | "plausible" | "free" — how hard the AI is pulled towards history
    historyMode: 'plausible',
  },

  gp: { count: 8 },
};
