// Events, historical spawns and history anchors. Original content.
// Event: { id, title, text, mtth (months, for random events) | date (fixed, fires once),
//          who: tags[] (optional), trigger(S, n, E), options: [{ t, fx(S, n, E), ai }] }
// E is the effects helper from engine/effects.js.

export const EVENTS = [
  // ---------- generic, random (mtth = mean months between firings per nation) ----------
  { id: 'harvest', title: 'Bountiful Harvest', text: 'The granaries are full and the peasants are content.', mtth: 120,
    options: [{ t: 'Sell the surplus', fx: (S, n, E) => E.gold(n, E.income(n) * 3) }, { t: 'Feed the people', fx: (S, n, E) => E.mod(n, 'Well Fed', 24, { unrest: -1 }) }] },
  { id: 'plague', title: 'Pestilence', text: 'A plague has broken out in our cities.', mtth: 200,
    options: [{ t: 'Close the gates', fx: (S, n, E) => { E.manpower(n, -0.2); E.mod(n, 'Quarantine', 12, { tax: -0.15 }); } }, { t: 'Pray for deliverance', fx: (S, n, E) => { E.manpower(n, -0.35); E.stab(n, 0); } }] },
  { id: 'guilds', title: 'The Guilds Petition', text: 'The merchant and craft guilds want new privileges.', mtth: 150, trigger: (S, n, E) => E.dev(n) > 60,
    options: [{ t: 'Grant them', fx: (S, n, E) => E.mod(n, 'Guild Privileges', 120, { production: 0.1 }) }, { t: 'Refuse', fx: (S, n, E) => E.stab(n, 1) }] },
  { id: 'scandal', title: 'Court Scandal', text: 'A favourite of the ruler has been caught embezzling.', mtth: 220,
    options: [{ t: 'Make an example', fx: (S, n, E) => E.prestige(n, 5) }, { t: 'Hush it up', fx: (S, n, E) => { E.gold(n, -E.income(n)); E.stab(n, -1); } }] },
  { id: 'general', title: 'A Gifted Commander', text: 'A young officer shows remarkable talent.', mtth: 180,
    options: [{ t: 'Promote him', fx: (S, n, E) => E.mod(n, 'Gifted Commander', 120, { morale: 0.05 }) }, { t: 'Keep him at court', fx: (S, n, E) => E.points(n, 'mil', 50) }] },
  { id: 'comet', title: 'Comet Sighted', text: 'A comet has appeared in the night sky. The people fear the worst.', mtth: 300,
    options: [{ t: 'It is merely a comet', fx: (S, n, E) => E.stab(n, -1) }, { t: 'Pay for processions', fx: (S, n, E) => E.gold(n, -E.income(n) * 2) }] },
  { id: 'bankers', title: 'Bankers at Court', text: 'A banking family offers a generous loan.', mtth: 200, trigger: (S, n) => n.treasury < 50,
    options: [{ t: 'Accept', fx: (S, n, E) => E.loan(n, 0.02) }, { t: 'Decline', fx: () => {} }] },
  { id: 'fire', title: 'Great Fire', text: 'Fire has swept through the capital.', mtth: 260,
    options: [{ t: 'Rebuild at once', fx: (S, n, E) => E.gold(n, -E.income(n) * 3) }, { t: 'Let it recover', fx: (S, n, E) => E.devCapital(n, -1) }] },
  { id: 'trade_route', title: 'New Trade Partners', text: 'Foreign merchants have opened a new route to our markets.', mtth: 200,
    options: [{ t: 'Welcome them', fx: (S, n, E) => E.mod(n, 'New Trade Route', 120, { trade: 0.15 }) }] },
  { id: 'veterans', title: 'Veterans Return', text: 'Old soldiers have returned to the land.', mtth: 160, trigger: (S, n) => n.warExhaustion > 3,
    options: [{ t: 'Grant them land', fx: (S, n, E) => { n.warExhaustion = Math.max(0, n.warExhaustion - 3); } }] },

  // ---------- historical, fixed date ----------
  { id: 'kalmar', title: 'The Kalmar Union Strains', date: { y: 1448, m: 6 }, who: ['SWE'], trigger: (S, n) => n.subjectOf === 'DAN',
    text: 'The Swedish council refuses to accept a Danish king.',
    options: [{ t: 'Elect our own king', ai: 0.6, fx: (S, n, E) => E.independence(n) }, { t: 'Stay in the Union', ai: 0.4, fx: (S, n, E) => E.prestige(n, -10) }] },
  { id: 'roses', title: 'Wars of the Roses', date: { y: 1455, m: 5 }, who: ['ENG'],
    text: 'York and Lancaster are at each other\'s throats.',
    options: [{ t: 'Back Lancaster', fx: (S, n, E) => { E.stab(n, -2); E.mod(n, 'Civil War', 240, { unrest: 3, manpower: -0.25 }); } }] },
  { id: 'isabella', title: 'Isabella and Ferdinand', date: { y: 1469, m: 10 }, who: ['CAS'], trigger: (S, n, E) => E.exists('ARA') && !E.atWarWith('CAS', 'ARA'),
    text: 'The heirs of Castile and Aragon are to be married.',
    options: [{ t: 'Celebrate the union', fx: (S, n, E) => E.union('CAS', 'ARA') }, { t: 'Seek another match', ai: 0, fx: (S, n, E) => E.prestige(n, 5) }] },
  { id: 'burgundy_end', title: 'The Burgundian Succession', date: { y: 1477, m: 1 }, who: ['BUR'],
    text: 'The duke has fallen at Nancy leaving only a daughter. Her hand is sought by the Habsburgs.',
    options: [{ t: 'Marry Maximilian of Austria', ai: 1, fx: (S, n, E) => E.inherit('BUR', ['low_countries'], 'HAB', ['burgundy'], 'FRA') }, { t: 'Defy them all', ai: 0, fx: (S, n, E) => E.stab(n, -2) }] },
  { id: 'columbus', title: 'A Genoese Navigator', date: { y: 1492, m: 8 }, who: ['CAS'],
    text: 'A sailor promises a western route to the Indies.',
    options: [{ t: 'Fund the voyage', fx: (S, n, E) => { E.mod(n, 'Age of Discovery', 600, { colonists: 1, colonialRange: 2 }); E.prestige(n, 10); } }] },
  { id: 'reformation', title: 'The Ninety-Five Theses', date: { y: 1517, m: 10 },
    trigger: (S, n) => n.rel === 'catholic' && n.hre, who: ['SAX'],
    text: 'A monk in Wittenberg has challenged the sale of indulgences.',
    options: [{ t: 'Protect him', ai: 0.8, fx: (S, n, E) => E.reformation(n, 'protestant') }, { t: 'Hand him to Rome', ai: 0.2, fx: (S, n, E) => E.reformation(null, 'protestant') }] },
  { id: 'spain', title: 'Kingdom of Spain', date: { y: 1516, m: 1 }, who: ['CAS'], trigger: (S, n, E) => E.isUnionJunior('ARA', 'CAS'),
    text: 'The crowns of Castile and Aragon pass to a single heir.',
    options: [{ t: 'Proclaim Spain', fx: (S, n, E) => { E.integrate('CAS', 'ARA'); E.rename('CAS', 'Spain', '#e0b020'); } }] },
  { id: 'ming_crisis', title: 'Crisis of the Ming', date: { y: 1627, m: 1 }, who: ['MNG'],
    text: 'Famine, drought and an empty treasury are tearing the empire apart.',
    options: [{ t: 'Endure', fx: (S, n, E) => { E.stab(n, -3); E.mod(n, 'Little Ice Age', 360, { unrest: 4, tax: -0.3, morale: -0.2 }); } }] },
  { id: 'qing', title: 'The Great Qing', date: { y: 1636, m: 1 }, who: ['JZH'], trigger: (S, n, E) => E.owns(n, 'liaodong', 0.5),
    text: 'The Later Jin proclaims a new dynasty.',
    options: [{ t: 'Proclaim the Qing', fx: (S, n, E) => { E.rename('JZH', 'Qing', '#f0d060'); E.mod(n, 'Banner Armies', 600, { morale: 0.15, discipline: 0.05 }); } }] },
  { id: 'russia', title: 'Tsardom of Russia', date: { y: 1547, m: 1 }, who: ['MOS'], trigger: (S, n, E) => E.owns(n, 'novgorod', 0.5),
    text: 'The Grand Prince takes the title of Tsar of all the Russias.',
    options: [{ t: 'Crown the Tsar', fx: (S, n, E) => { E.rename('MOS', 'Russia', '#2f7d32'); E.prestige(n, 25); } }] },
  { id: 'prussia', title: 'Kingdom in Prussia', date: { y: 1701, m: 1 }, who: ['BRA'], trigger: (S, n, E) => E.owns(n, 'prussia', 0.4),
    text: 'The Elector crowns himself King in Prussia.',
    options: [{ t: 'Crown him', fx: (S, n, E) => { E.rename('BRA', 'Prussia', '#3a4a7a'); E.mod(n, 'Prussian Drill', 1200, { discipline: 0.05 }); } }] },
  { id: 'britain', title: 'Acts of Union', date: { y: 1707, m: 5 }, who: ['ENG'], trigger: (S, n, E) => E.owns(n, 'scotland', 0.6),
    text: 'England and Scotland become one kingdom.',
    options: [{ t: 'Great Britain', fx: (S, n, E) => E.rename('ENG', 'Great Britain', '#b22234') }] },
  { id: 'revolution', title: 'Storming of the Bastille', date: { y: 1789, m: 7 }, who: ['FRA'],
    text: 'Paris has risen against the crown.',
    options: [{ t: 'Liberty!', fx: (S, n, E) => { E.stab(n, -3); E.mod(n, 'Revolutionary Fervour', 240, { morale: 0.15, manpower: 0.5, unrest: 2 }); } }] },
];

// New nations that appear in history. They spawn with an army and a war against the area's owners.
export const SPAWNS = [
  { year: 1456, tag: 'KZH', name: 'Kazakh', color: '#3fa0c0', rel: 'sunni', gov: 'tribal', area: { near: [69, 44, 450] }, army: 18, from: ['SHY'] },
  { year: 1501, tag: 'SAF', name: 'Safavids', color: '#2e9e8f', rel: 'shiite', area: { near: [48.3, 38.25, 350] }, army: 30, from: null },
  { year: 1526, tag: 'MUG', name: 'Mughals', color: '#3d9e5a', rel: 'sunni', area: { near: [69.2, 34.5, 260] }, army: 35, from: null },
  { year: 1568, tag: 'NED', name: 'Netherlands', color: '#ff8c1a', rel: 'protestant', gov: 'republic', area: { box: [4.2, 7.2, 51.8, 53.6] }, army: 20, from: null },
];

// Where history "should" be by a date. In plausible/historical mode the listed AI nation
// gets Historical Momentum (morale, siege, lower AE, much higher war priority) until it happens.
export const HISTORY_ANCHORS = [
  { area: 'england', tag: 'ENG', by: 1444 }, { area: 'scotland', tag: 'SCO', by: 1444 }, { area: 'egypt', tag: 'MAM', by: 1444, until: 1500 },
  { area: 'normandy', tag: 'FRA', by: 1453 }, { area: 'gascony', tag: 'FRA', by: 1453 },
  { area: 'constantinople', tag: 'TUR', by: 1453 }, { area: 'serbia_bosnia', tag: 'TUR', by: 1465 },
  { area: 'rus', tag: 'MOS', by: 1485 }, { area: 'novgorod', tag: 'MOS', by: 1480 },
  { area: 'burgundy', tag: 'FRA', by: 1480 }, { area: 'low_countries', tag: 'HAB', by: 1485 },
  { area: 'granada', tag: 'CAS', by: 1492 }, { area: 'mali_core', tag: 'SON', by: 1500 },
  { area: 'iran', tag: 'SAF', by: 1510 }, { area: 'levant', tag: 'TUR', by: 1517 }, { area: 'egypt', tag: 'TUR', by: 1517 },
  { area: 'mexico', tag: 'CAS', by: 1525 }, { area: 'delhi', tag: 'MUG', by: 1530 }, { area: 'peru', tag: 'CAS', by: 1540 },
  { area: 'hungary', tag: 'TUR', by: 1545 }, { area: 'kazan', tag: 'MOS', by: 1555 }, { area: 'hindustan', tag: 'MUG', by: 1565 },
  { area: 'timbuktu', tag: 'MOR', by: 1595 }, { area: 'west_siberia', tag: 'MOS', by: 1600 },
  { area: 'transoxiana', tag: 'SHY', by: 1505 }, { area: 'khorasan', tag: 'SAF', by: 1515 }, { area: 'azerbaijan', tag: 'AKK', by: 1470 },
  { area: 'astrakhan', tag: 'MOS', by: 1560 }, { area: 'crimea', tag: 'TUR', by: 1480 }, { area: 'mesopotamia', tag: 'TUR', by: 1540 },
  { area: 'caribbean', tag: 'CAS', by: 1515 }, { area: 'quebec', tag: 'FRA', by: 1650 }, { area: 'chesapeake', tag: 'ENG', by: 1630 }, { area: 'new_england', tag: 'ENG', by: 1650 },
  { area: 'liaodong', tag: 'JZH', by: 1625 }, { area: 'beijing', tag: 'JZH', by: 1645 }, { area: 'china_south', tag: 'JZH', by: 1665 },
];

// Realms that historically fragmented or collapsed. AI-only (and the player too in "historical" mode).
// The modifier weakens them so neighbours and spawned successors can take them apart.
export const HISTORY_DECLINE = [
  { tag: 'TIM', from: 1447, to: 1510, name: 'Timurid Succession Wars', fx: { unrest: 4, morale: -0.25, tax: -0.3, manpower: -0.4 } },
  { tag: 'GOL', from: 1444, to: 1505, name: 'Horde Disunity', fx: { unrest: 3, morale: -0.2, manpower: -0.3 } },
  { tag: 'QAR', from: 1460, to: 1470, name: 'Fall of the Black Sheep', fx: { unrest: 3, morale: -0.3 } },
  { tag: 'AKK', from: 1490, to: 1508, name: 'White Sheep Civil War', fx: { unrest: 3, morale: -0.3 } },
  { tag: 'NOV', from: 1456, to: 1480, name: 'Boyar Factions', fx: { morale: -0.25, manpower: -0.4 } },
  { tag: 'MAL', from: 1460, to: 1550, name: 'Decline of Mali', fx: { unrest: 2, morale: -0.2 } },
  { tag: 'MAM', from: 1495, to: 1525, name: 'Mamluk Decline', fx: { morale: -0.3, discipline: -0.05, manpower: -0.4, unrest: 3 } },
  { tag: 'BYZ', from: 1444, to: 1460, name: 'Last Days of Rome', fx: { manpower: -0.3 } },
  { tag: 'AZT', from: 1519, to: 1540, name: 'Cocoliztli Epidemics', fx: { manpower: -0.6, morale: -0.3 } },
  { tag: 'INC', from: 1527, to: 1545, name: 'Inca Civil War and Smallpox', fx: { manpower: -0.6, morale: -0.3 } },
  { tag: 'MNG', from: 1630, to: 1662, name: 'Collapse of the Ming', fx: { unrest: 5, morale: -0.3, tax: -0.4 } },
  { tag: 'VIJ', from: 1565, to: 1600, name: 'Aftermath of Talikota', fx: { morale: -0.25, unrest: 2 } },
  { tag: 'DLH', from: 1500, to: 1530, name: 'Weak Sultanate', fx: { morale: -0.2 } },
];
