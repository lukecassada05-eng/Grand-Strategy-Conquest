// Technology levels 1–32 (reference/eu4_technology_levels.Rmd): the year each level is due, what it unlocks,
// and the national bonuses it brings. Costs (engine/economy.js techCost): 600 points, +10% per year ahead of
// time, −5% per level behind the most advanced neighbour (to −75%), +1% per year per institution not embraced
// (to +50% each), −2% per idea taken in the matching group, and the usual cost modifiers.
// fx are cumulative national modifiers (engine keys); unlock lists buildings; slot marks a new idea group slot.
const L = (year, text, o = {}) => ({ year, text, ...o });
export const TECH = {
  adm: [null,
    L(1390, 'Starting level of tribal and New World realms.'),
    L(1420, 'A step towards the 1444 baseline.'),
    L(1440, 'The 1444 European start.'),
    L(1453, 'Temple: +40% local tax.', { unlock: ['temple'] }),
    L(1466, 'Idea group slot 1.', { slot: true }),
    L(1479, 'Workshop: +50% local production.', { unlock: ['workshop'] }),
    L(1492, 'Idea group slot 2.', { slot: true }),
    L(1505, 'Courthouse: −25% local governing cost. Production efficiency +2%.', { unlock: ['courthouse'], fx: { production: 0.02 } }),
    L(1518, 'Production efficiency +2%.', { fx: { production: 0.02 } }),
    L(1531, 'Idea group slot 3.', { slot: true }),
    L(1544, 'Manufactories: +1 goods produced.', { unlock: ['manufactory'] }),
    L(1557, 'Governing capacity +100.', { fx: { govCapFlat: 100 } }),
    L(1570, 'Farm estates (manufactories for grain, wine and livestock).'),
    L(1583, 'Idea group slot 4.', { slot: true }),
    L(1596, 'Forced march.'),
    L(1609, 'Mills (manufactories for paper, gems, tropical wood and glass).'),
    L(1622, 'Administrative efficiency +10% (cheaper cores, less aggressive expansion). University: −20% local development cost.', { unlock: ['university'], fx: { coreCost: -0.1, ae: -0.1, devCost: -0.02 } }),
    L(1635, 'Idea group slot 5.', { slot: true }),
    L(1648, 'Cathedral: +60% local tax, +3% missionary strength.', { unlock: ['cathedral'] }),
    L(1661, 'Governing capacity +250.', { fx: { govCapFlat: 250 } }),
    L(1674, 'Furnace: +5% goods produced nationally per coal province.', { unlock: ['furnace'] }),
    L(1687, 'Idea group slot 6. Town hall: −50% local governing cost.', { slot: true, unlock: ['town_hall'] }),
    L(1700, 'Administrative efficiency +10%. Client states.', { fx: { coreCost: -0.1, ae: -0.1 } }),
    L(1715, 'Governing capacity +250.', { fx: { govCapFlat: 250 } }),
    L(1730, 'Idea group slot 7.', { slot: true }),
    L(1745, 'State house: −20% statewide governing cost.'),
    L(1760, 'Administrative efficiency +10%.', { fx: { coreCost: -0.1, ae: -0.1 } }),
    L(1775, 'Governing capacity +250.', { fx: { govCapFlat: 250 } }),
    L(1790, 'Idea group slot 8 (the last).', { slot: true }),
    L(1805, 'Advanced taxation: national tax +5%.', { fx: { tax: 0.05 } }),
    L(1820, 'Production efficiency +2%.', { fx: { production: 0.02 } }),
    L(1835, 'The last administrative technology. Production efficiency +2%.', { fx: { production: 0.02 } }),
  ],
  dip: [null,
    L(1390, 'Starting level of tribal and New World realms.'),
    L(1420, 'A step towards the 1444 baseline.'),
    L(1440, 'The 1444 European start: carracks, barques, galleys and cogs.'),
    L(1453, 'Marketplace: +50% local trade power. Trade efficiency +2%.', { unlock: ['marketplace'], fx: { tradeEfficiency: 0.02 } }),
    L(1466, 'Trade range +15. Trade efficiency +10%.', { fx: { tradeEfficiency: 0.1 } }),
    L(1479, 'Dock: +50% local sailors.'),
    L(1492, 'Colonial range +115.', { fx: { colonialRange: 0.23 } }),
    L(1505, 'Shipyard: −25% ship build time, +2 naval force limit.', { fx: { navalForceLimit: 2 } }),
    L(1518, 'New ships: carrack, caravel, war galley.', { fx: { navalMorale: 0.1 } }),
    L(1531, 'Merchantman. Trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
    L(1544, 'Wharf (manufactory for naval supplies, fish and salt).'),
    L(1557, 'Drydock: +100% local sailors.'),
    L(1570, 'Trade efficiency +2%, longer trade range.', { fx: { tradeEfficiency: 0.02 } }),
    L(1583, 'New ships: galleon, early frigate, galleass.', { fx: { navalMorale: 0.1 } }),
    L(1596, 'Trade depot: +100% local trade power.', { unlock: ['trade_depot'] }),
    L(1609, 'Impressment offices (+sailors).'),
    L(1622, 'New ships: frigate, flute, gilded galley.', { fx: { navalMorale: 0.1 } }),
    L(1635, 'Trade efficiency +2%, colonial range.', { fx: { tradeEfficiency: 0.02, colonialRange: 0.1 } }),
    L(1648, 'New ships: wargalleon, archipelago frigate.', { fx: { navalMorale: 0.1 } }),
    L(1661, 'Grand shipyard: −50% ship build time, +4 naval force limit.', { fx: { navalForceLimit: 4 } }),
    L(1674, 'Stock exchange: +125% local trade power.'),
    L(1687, 'New ships: twodecker, heavy frigate, East Indiaman.', { fx: { navalMorale: 0.1 } }),
    L(1700, 'Imperialism casus belli (75% warscore cost and aggressive expansion against anyone) and nationalism casus belli.'),
    L(1715, 'Chebeck.', { fx: { navalMorale: 0.1 } }),
    L(1730, 'New ships: threedecker, great frigate.', { fx: { navalMorale: 0.1 } }),
    L(1745, 'Naval battery, longer colonial range.', { fx: { colonialRange: 0.1 } }),
    L(1760, 'Trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
    L(1775, 'Settler increase +15, trade efficiency.', { fx: { tradeEfficiency: 0.02 } }),
    L(1790, 'Trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
    L(1805, 'Advanced naval and trade bonuses: trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
    L(1820, 'Trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
    L(1835, 'The last diplomatic technology. Trade efficiency +2%.', { fx: { tradeEfficiency: 0.02 } }),
  ],
  mil: [null,
    L(1390, 'Starting level of tribal and New World realms. Tactics 0.50, combat width 15.'),
    L(1420, 'A step towards the 1444 baseline.'),
    L(1440, 'The 1444 European start. Tactics 0.50, combat width 20.'),
    L(1453, 'Tactics +0.25, land morale +0.5.'),
    L(1466, 'New infantry. Combat width +2.'),
    L(1479, 'Tactics +0.25, infantry shock. Barracks: +50% manpower.', { unlock: ['barracks'] }),
    L(1492, 'Artillery. Tactics +0.25.'),
    L(1505, 'Infantry fire, cavalry shock. Regiment camp: +1 force limit.'),
    L(1518, 'Tactics +0.25. New infantry.'),
    L(1531, 'New cavalry and artillery.'),
    L(1544, 'Infantry shock. Combat width +2. Weapons manufactory.'),
    L(1557, 'Tactics +0.25. New infantry.'),
    L(1570, 'Artillery fire. New artillery.'),
    L(1583, 'Bastion (fort level 4). Combat width +2.'),
    L(1596, 'Tactics +0.25, land morale +1. New infantry.'),
    L(1609, 'Artillery fire +1. Training fields: +100% manpower.', { unlock: ['training_fields'] }),
    L(1622, 'Cavalry shock +1. Soldiers\u2019 households.'),
    L(1635, 'New artillery. Combat width +2.'),
    L(1648, 'Tactics +0.25. New infantry. Star fort (fort level 6).'),
    L(1661, 'Infantry fire +0.5. Combat width +2.'),
    L(1674, 'Tactics +0.25. Conscription centre: +2 force limit.'),
    L(1687, 'Artillery fire +2. Supply depot, ramparts.', { fx: { supplyLimit: 0.1 } }),
    L(1700, 'Tactics +0.25. New infantry and cavalry. Combat width +2.'),
    L(1715, 'Fortress (fort level 8). Combat width +2.'),
    L(1730, 'Artillery fire +2. New artillery.'),
    L(1745, 'Tactics +0.25. New infantry. Combat width 40 (the maximum).'),
    L(1760, 'Infantry fire +0.5, land morale +1.'),
    L(1775, 'Tactics +0.25. New cavalry.'),
    L(1790, 'Artillery fire +1. New artillery.'),
    L(1805, 'Tactics +0.25. New infantry.'),
    L(1820, 'Land morale +1.'),
    L(1835, 'The last military technology. Tactics +0.25, artillery fire +1.'),
  ],
};
// military tactics, land morale and combat width by military technology (index = level)
const step = (base, pts) => Array.from({ length: 33 }, (_, t) => pts.reduce((v, [lv, d]) => v + (t >= lv ? d : 0), base));
export const MIL_TACTICS = step(0.5, [[4, .25], [6, .25], [7, .25], [9, .25], [12, .25], [15, .25], [19, .25], [21, .25], [23, .25], [26, .25], [28, .25], [30, .25], [32, .25]]);
export const LAND_MORALE = step(2, [[4, .5], [15, 1], [27, 1], [31, 1]]);
const WIDTH_AT = [[0, 15], [3, 20], [5, 22], [11, 27], [14, 29], [18, 32], [20, 34], [23, 36], [24, 38], [26, 40]];
export const COMBAT_WIDTH = Array.from({ length: 33 }, (_, t) => WIDTH_AT.filter(([lv]) => t >= lv).pop()[1]);
// building -> [category, level]
export const BUILDING_TECH = {};
for (const cat of ['adm', 'dip', 'mil']) TECH[cat].forEach((x, lv) => { for (const b of x?.unlock || []) BUILDING_TECH[b] = [cat, lv]; });
BUILDING_TECH.fort = ['mil', 0];
export const IDEA_SLOTS = TECH.adm.map((x, lv) => x?.slot ? lv : null).filter(v => v != null);   // 5, 7, 10, 14, 18, 22, 25, 29
export const techYear = (cat, lv) => TECH[cat][Math.min(32, lv)]?.year ?? (1444 + (lv - 3) * 13);
// the cumulative national bonuses of the levels reached
export function techFx(n) {
  const fx = {};
  for (const cat of ['adm', 'dip', 'mil']) for (let lv = 1; lv <= Math.min(32, n.tech[cat]); lv++) for (const [k, v] of Object.entries(TECH[cat][lv]?.fx || {})) fx[k] = (fx[k] || 0) + v;
  return fx;
}
