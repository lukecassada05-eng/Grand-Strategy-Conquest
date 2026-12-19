// Diplomatic situation on 11 November 1444: alliances, royal marriages, guarantees, historical rivals and
// friends, and starting relations. Following EU4's 1444 start as closely as the realms on our map allow.
export const ALLIANCES_1444 = [
  ['FRA', 'SCO'],   // the Auld Alliance
  ['FRA', 'CAS'],   // Franco-Castilian alliance
  ['ENG', 'POR'],   // Treaty of Windsor
  ['TEU', 'LVO'],   // the two Orders
  ['VEN', 'FLO'],   // against Milan
  ['MLO', 'ARA'],   // Visconti and Alfonso
  ['ALB', 'VEN'],   // Skanderbeg's League
  ['HUN', 'WAL'],   // the crusade of Varna
  ['POL', 'MOL'],
  ['MAM', 'DUL'],
  ['QAR', 'BIT'],
];
export const MARRIAGES_1444 = [['ENG', 'PRO'], ['FRA', 'SCO'], ['CAS', 'POR'], ['CAS', 'ARA'], ['BUR', 'POR'], ['HAB', 'POR'], ['SAX', 'HAB'], ['BRA', 'SAX'], ['DAN', 'BRA'], ['POL', 'LIT'], ['SAV', 'FRA'], ['MLO', 'SAV']];
export const GUARANTEES_1444 = [['FRA', 'SCO'], ['ENG', 'POR'], ['HUN', 'SER'], ['HUN', 'WAL'], ['VEN', 'ALB'], ['CAS', 'NAV'], ['HAB', 'SWI'], ['PAP', 'URB']];
// historical rivals (EU4's "historical rival" pairs); the AI starts with these as its rivals
export const RIVALS_1444 = [
  ['ENG', 'FRA'], ['ENG', 'SCO'], ['FRA', 'BUR'], ['CAS', 'GRA'], ['CAS', 'POR'], ['ARA', 'FRA'],
  ['HAB', 'HUN'], ['HAB', 'BOH'], ['POL', 'TEU'], ['LIT', 'MOS'], ['MOS', 'NOV'], ['MOS', 'KAZ'], ['SWE', 'DAN'],
  ['VEN', 'MLO'], ['VEN', 'TUR'], ['FLO', 'MLO'], ['TUR', 'BYZ'], ['TUR', 'HUN'], ['TUR', 'KAR'], ['MAM', 'TUR'],
  ['QAR', 'TIM'], ['QAR', 'AKK'], ['MNG', 'OIR'], ['BAH', 'VIJ'], ['DLH', 'JNP'], ['MOR', 'POR'], ['GRA', 'MOR'],
  ['BRA', 'POM'], ['SAX', 'BRA'], ['PAP', 'NAP'], ['GEN', 'VEN'], ['NAP', 'MLO'], ['NOV', 'LVO'], ['HUN', 'BOH'],
];
// pairs that historically got on well: warmer relations, the AI rarely attacks them
export const FRIENDS_1444 = [['ENG', 'POR'], ['FRA', 'SCO'], ['CAS', 'ARA'], ['CAS', 'POR'], ['HAB', 'BOH'], ['POL', 'LIT'], ['MAM', 'HEJ'], ['MNG', 'KOR'], ['VEN', 'FLO']];
