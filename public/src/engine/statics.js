// Static modifiers and smaller systems from the reference notes: the Emperor's and Curia's bonuses,
// Defender of the Faith, power projection and prestige scaling, army professionalism, innovativeness,
// Prussian militarization, Parliament, religious choices, special units, monuments, overextension,
// the Mandate's capitals and 1444 development of the great cities.
import { alive, addMod, log, provsOf, devOf, mod, atWar, areaShare } from './core.js';
import { news } from './realms.js';

// ---------------- religion ----------------
// one choice per religion (Protestant aspects, Reformed focus, Orthodox icon, Sunni/Shia school, Hindu deity, Shinto policy)
export const FAITH_CHOICES = {
  catholic: null,
  protestant: [['discipline', 'Aspects: Discipline and Idea Cost', { discipline: 0.05, ideaCost: -0.05 }], ['morale', 'Aspects: Morale and Settlers', { morale: 0.1, colonistGrowth: 0.15 }], ['tax', 'Aspects: Tax and Stability', { tax: 0.1, stabCost: -0.1 }]],
  reformed: [['war', 'Focus on War', { morale: 0.1 }], ['trade', 'Focus on Trade', { trade: 0.1 }], ['peace', 'Focus on Peace', { unrest: -2, diploRep: 1 }]],
  hussite: [['war', 'The Chalice of War', { morale: 0.1, warscoreCost: -0.1 }]],
  anglican: [['tax', 'Royal Supremacy', { tax: 0.1, stabCost: -0.1 }]],
  orthodox: [['michael', 'Icon of St. Michael', { discipline: 0.05, reinforce: 0.1 }], ['patriarch', 'Strong Patriarchate', { manpower: 0.33, unrest: -3 }]],
  sunni: [['legalism', 'Legalism', { tax: 0.2, techCost: -0.1, manpower: 0.2 }], ['mysticism', 'Mysticism', { morale: 0.1, missionary: 0.03 }]],
  shiite: [['legalism', 'Legalism', { tax: 0.2, techCost: -0.1, morale: 0.05 }], ['mysticism', 'Mysticism', { morale: 0.15, missionary: 0.03 }]],
  ibadi: [['legalism', 'Legalism', { tax: 0.2, techCost: -0.1 }], ['mysticism', 'Mysticism', { morale: 0.1, missionary: 0.03 }]],
  hindu: [['shiva', 'Shiva', { coreCost: -0.1, ae: -0.05 }], ['shakti', 'Shakti', { discipline: 0.05, siege: 0.05 }], ['vishnu', 'Vishnu', { fortDefense: 0.2, missionary: 0.02 }]],
  confucian: [['harmony', 'Harmony', { unrest: -1, stabCost: -0.1 }]],
  shinto: [['open', 'Open Doors', { morale: 0.1, devCost: -0.1 }], ['closed', 'Closed Country', { manpower: 0.2, stabCost: -0.1 }]],
  buddhist: [['karma', 'Balanced Karma', { unrest: -1, prestigeYearly: 1 }]],
};
export function setFaith(S, n, id) {
  const opts = FAITH_CHOICES[n.rel]; const o = opts?.find(x => x[0] === id); if (!o) return 'No such choice for our faith';
  if ((n.faithSince || -1e9) > S.day - 3650 && n.faith) return 'The choice can change once every 10 years';
  n.faith = id; n.faithSince = S.day; addMod(S, n, 'Faith: ' + o[1], 1e5, o[2]); n.mods = n.mods.filter(m => !m.name.startsWith('Faith: ') || m.name === 'Faith: ' + o[1]); return null;
}

// ---------------- Defender of the Faith ----------------
const DEF_TIERS = [[50, 5, { morale: 0.15, prestigeYearly: 2, manpower: 0.2, missionary: 0.02 }], [20, 4, { morale: 0.05, prestigeYearly: 2, manpower: 0.15, stabCost: -0.05 }], [10, 3, { morale: 0.05, prestigeYearly: 1, manpower: 0.1, stabCost: -0.05 }], [5, 2, { morale: 0.05, prestigeYearly: 1, manpower: 0.05 }], [1, 1, { morale: 0.05, prestigeYearly: 1, missionary: 0.01 }]];
export function becomeDefender(S, n) {
  S.defenders ||= {};
  if (S.defenders[n.rel] && S.nations[S.defenders[n.rel]]?.alive) return `${S.nations[S.defenders[n.rel]].name} is already Defender of the Faith`;
  if (n.treasury < 500) return 'Needs 500 ducats'; if (atWar(S, n.tag)) return 'Not while at war';
  n.treasury -= 500; S.defenders[n.rel] = n.tag; news(S, 'Defender of the Faith', `${n.name} is now Defender of the ${n.rel[0].toUpperCase() + n.rel.slice(1)} Faith.`, n.tag); return null;
}

// ---------------- Parliament ----------------
export const PARL_ISSUES = [['colonies', 'Charting of the Colonies', { colonists: 1, colonistGrowth: 0.2 }], ['integration', 'Integration Act', { coreCost: -0.15, tax: 0.1, annexCost: -0.1 }],
  ['marque', 'Letters of Marque', { navalMorale: 0.1, navalForceLimit: 3 }], ['conscription', 'Conscription Act', { reinforce: 0.2, recruitCost: -0.1 }]];
export const hasParliament = n => ['ENG', 'GBR'].includes(n.tag) || (n.formed || []).some(f => ['britain', 'angevin'].includes(f));
export function passIssue(S, n, id) {
  if (!hasParliament(n)) return 'We have no parliament';
  const is = PARL_ISSUES.find(x => x[0] === id); if (!is) return 'No such issue';
  if ((n.parlUntil || 0) > S.day) return 'Parliament is still debating the last act';
  const cost = Math.round(50 + n.dev * 0.2); if (n.treasury < cost) return `Bribing the seats costs ${cost} ducats`;
  n.treasury -= cost; n.parlUntil = S.day + 3650; n.parlIssue = id; addMod(S, n, 'Act of Parliament: ' + is[1], 120, is[2]); return null;
}

// ---------------- Prussian militarization ----------------
export const isPrussian = n => (n.formed || []).includes('prussia') || (n.formed || []).includes('germany') && n.wasPrussia;
export function militarize(S, n) { if (!isPrussian(n)) return 'Only the Prussian monarchy can militarize'; if (n.pts.mil < 50) return 'Needs 50 military power'; if ((n.militarization || 0) >= 100) return 'Fully militarized'; n.pts.mil -= 50; n.militarization = Math.min(100, (n.militarization || 0) + 10); return null; }

// ---------------- monuments ----------------
const MONUMENTS = [
  ['Alhambra', -3.59, 37.18, { govCap: 0.05, vassalIncome: 0.1 }], ['Malta Forts', 14.51, 35.9, { fortDefense: 0.15, warscoreCost: -0.1 }],
  ['Parthenon', 23.73, 37.97, { advisorCost: -0.1, prestigeYearly: 1, improveRelations: 0.2 }], ['Grand Palace', 100.5, 13.75, { govCap: 0.15 }],
  ['Kaaba', 39.83, 21.42, { warscoreCost: -0.1, missionary: 0.01 }], ['Himeji Castle', 134.69, 34.84, { fortDefense: 0.15, discipline: 0.025 }],
  ['El Escorial', -4.15, 40.59, { missionary: 0.02, govCap: 0.05 }], ['Hagia Sophia', 28.98, 41.01, { prestigeYearly: 1, unrest: -1 }],
  ['Forbidden City', 116.39, 39.92, { govCap: 0.1, stabCost: -0.1 }], ['Taj Mahal', 78.04, 27.17, { prestigeYearly: 1, devCost: -0.05 }],
];

// ---------------- special units ----------------
const UNITS = [
  ['Janissaries', n => n.tag === 'TUR' && n.tech.mil >= 5, { infantry: 0.1, morale: 0.05 }],
  ['Streltsy', n => ['MOS', 'RUS'].includes(n.tag) || (n.formed || []).includes('russia'), { infantry: 0.1 }],
  ['Banners', n => (n.formed || []).includes('qing') || ['JZH', 'HXI'].includes(n.tag), { discipline: 0.05 }],
  ['Cossacks', n => ['POL', 'LIT', 'MOS', 'RUS', 'UKR'].includes(n.tag) && n.tech.mil >= 10, { cavalry: 0.1 }],
  ['Tercios', n => (n.formed || []).includes('spain') && n.tech.mil >= 9, { infantry: 0.1, fortDefense: 0.05 }],
  ['Musketeers', n => n.tag === 'FRA' && n.tech.mil >= 12, { infantry: 0.1 }],
  ['Samurai', n => (n.formed || []).includes('japan') || n.daimyo || (n.tag === 'ASH'), { discipline: 0.05, morale: 0.05 }],
  ['Winged Hussars', n => (n.formed || []).includes('commonwealth') && n.tech.mil >= 10, { cavalry: 0.15 }],
];

// ---------------- 1444 development of the great cities (from the reference list) ----------------
const CITIES = [['Beijing', 116.4, 39.9, 26], ['Nanjing', 118.8, 32.06, 27], ['Canton', 113.26, 23.13, 20], ['Paris', 2.35, 48.85, 23], ['Florence', 11.25, 43.77, 18],
  ['Milan', 9.19, 45.46, 21], ['Venice', 12.33, 45.44, 20], ['Genoa', 8.93, 44.41, 16], ['Rome', 12.5, 41.9, 16], ['Vienna', 16.37, 48.21, 17], ['Prague', 14.42, 50.08, 19],
  ['Constantinople', 28.98, 41.01, 25], ['Cairo', 31.24, 30.04, 30], ['London', -0.12, 51.5, 19], ['Holland', 4.9, 52.37, 14], ['Brabant', 4.4, 51.0, 17],
  ['Moscow', 37.62, 55.75, 16], ['Novgorod', 31.27, 58.52, 15], ['Delhi', 77.2, 28.6, 17], ['Lahore', 74.34, 31.55, 16], ['Kyoto', 135.77, 35.01, 13], ['Mexico', -99.13, 19.43, 13], ['Potosí', -65.75, -19.58, 8]];
const nearest = (S, lon, lat) => { let b = null, bd = 1e9; for (const p of S.provinces) if (p && p.k === 'l') { const d = Math.hypot((p.ll[0] - lon) * Math.cos(lat * Math.PI / 180), p.ll[1] - lat); if (d < bd) { bd = d; b = p; } } return bd < 1.5 ? b : null; };

export function initStatics(S) {
  for (const [, lon, lat, dev] of CITIES) { const p = nearest(S, lon, lat); if (!p) continue; const cur = devOf(p); if (cur >= dev) continue;
    const f = dev / Math.max(1, cur); p.d = p.d.map(v => Math.max(1, Math.round(v * f))); }
  S.monuments = MONUMENTS.map(([name, lon, lat, fx]) => { const p = nearest(S, lon, lat); return p ? { name, pid: p.id, fx } : null; }).filter(Boolean);
}

// ---------------- monthly ----------------
export function staticsMonth(S) {
  const C = S.celestial;
  // the Emperor of China must hold Beijing, Nanjing and Canton
  if (C && S.nations[C.tag]?.alive) { const own = ['beijing', 'china_south'].filter(a => areaShare(S, C.tag, a) >= 0.5).length; if (own < 2) C.mandate = Math.max(0, C.mandate - 0.1 * (2 - own)); }
  for (const n of alive(S)) {
    // overextension above 100%: separatist unrest, stability losses
    if ((n.overextension || 0) >= 100) { addMod(S, n, 'Overextended', 2, { unrest: 2 + (n.overextension - 100) / 25, techCost: 0.1 }); if (S.rng() < 0.02) { n.stab = Math.max(-3, n.stab - 1); if (n.tag === S.player) S.popups.push({ type: 'info', title: 'Separatist Sentiment', text: 'We hold too much uncored land. Unrest spreads and stability falls (−1). Core provinces to bring overextension below 100%.' }); } }
  }
}

// ---------------- yearly ----------------
export function staticsYear(S) {
  const exp = 3 + (S.date.y - 1444) / 10; // technology a realm is "on time" for
  for (const n of alive(S)) {
    // power projection ≥ 50 gives +1 monarch power of each kind; prestige scales several bonuses
    const pp = n.powerProjection || 0, pr = n.prestige / 100;
    addMod(S, n, 'Prestige and Power', 14, { morale: 0.1 * pr, trade: 0.15 * pr, improveRelations: 0.5 * pr, ae: -0.1 * Math.max(0, pr), advisorCost: -0.1 * Math.max(0, pr), fortDefense: pp * 0.001, admPts: pp >= 50 ? 1 : 0, dipPts: pp >= 50 ? 1 : 0, milPts: pp >= 50 ? 1 : 0 });
    // army professionalism: generals and a standing army raise it, peace slowly lowers it
    const fl = Math.max(1, (6 + n.dev / 10) * (1 + mod(n, 'forceLimitPct')) + mod(n, 'forceLimit'));
    n.professionalism = Math.max(0, Math.min(100, (n.professionalism || 0) + (n.generals?.length || 0) * 1 + (atWar(S, n.tag) ? 2 : -1) + (n.armyTradition || 0) / 50));
    const ap = n.professionalism / 100; if (ap > 0) addMod(S, n, 'Army Professionalism', 14, { infantry: 0.1 * ap, cavalry: 0.1 * ap, siege: 0.2 * ap }); void fl;
    // innovativeness: +4 for each technology ahead of its time
    const ahead = ['adm', 'dip', 'mil'].filter(c => n.tech[c] > exp).length; n.innovativeness = Math.max(0, Math.min(100, (n.innovativeness || 0) + ahead * 4 - 0.5));
    const iv = n.innovativeness / 100; if (iv > 0) addMod(S, n, 'Innovativeness', 14, { techCost: -0.1 * iv, ideaCost: -0.1 * iv, devCost: -0.1 * iv });
    // Prussian militarization: grows with stability and absolutism; the Prussian monarchy always has a soldier king
    if (isPrussian(n)) {
      n.militarization = Math.max(0, Math.min(100, (n.militarization || 0) + 1 + Math.max(0, n.stab) + (n.absolutism || 0) / 50));
      const m = n.militarization / 100; addMod(S, n, 'Prussian Monarchy', 14, { discipline: 0.1 * m, upkeep: -0.2 * m, reinforce: 0.2 * m, govCap: -0.5 });
      if (n.ruler && n.ruler.mil < 3) n.ruler.mil = 3;
    }
    // Parliament: an act every ten years, or the realm loses prestige
    if (hasParliament(n)) {
      if ((n.parlUntil || 0) < S.day - 365 * 2) { if (n.tag === S.player) { n.prestige = Math.max(-100, n.prestige - 20); log(S, 'Parliament has not passed an act in years. Prestige −20.', n.tag); } else passIssue(S, n, PARL_ISSUES[Math.floor(S.rng() * PARL_ISSUES.length)][0]); }
    }
    // faith choice for the AI
    if (n.tag !== S.player && FAITH_CHOICES[n.rel] && !n.faith) setFaith(S, n, FAITH_CHOICES[n.rel][Math.floor(S.rng() * FAITH_CHOICES[n.rel].length)][0]);
    if (n.subjectType === 'march') addMod(S, n, 'March', 14, { morale: 0.2, discipline: 0.05, reinforce: 0.2 });
    // special units
    for (const [name, test, fx] of UNITS) if (test(n)) addMod(S, n, name, 14, fx);
  }
  // Defender of the Faith: tier by the number of independent realms of the faith; the AI takes vacant titles
  S.defenders ||= {};
  const byRel = {}; for (const n of alive(S)) if (!n.subjectOf) byRel[n.rel] = (byRel[n.rel] || 0) + 1;
  for (const [rel, cnt] of Object.entries(byRel)) {
    let d = S.defenders[rel] && S.nations[S.defenders[rel]];
    if (d && (!d.alive || d.rel !== rel)) { delete S.defenders[rel]; d = null; }
    if (!d) { const c = alive(S).filter(n => n.rel === rel && !n.subjectOf && n.tag !== S.player && n.treasury > 900 && !atWar(S, n.tag)).sort((a, b) => b.dev - a.dev)[0]; if (c && S.rng() < 0.2) becomeDefender(S, c); d = S.defenders[rel] && S.nations[S.defenders[rel]]; }
    if (d) { const t = DEF_TIERS.find(x => cnt >= x[0]); addMod(S, d, `Defender of the Faith (tier ${t[1]})`, 14, t[2]); }
  }
  // monuments go to whoever owns their province
  for (const m of S.monuments || []) { const o = S.nations[S.provinces[m.pid].own]; if (o) addMod(S, o, m.name, 14, m.fx); }
}

// Slacken recruitment standards: −5% professionalism for a year of doubled manpower recovery
export function slacken(S, n) { if ((n.professionalism || 0) < 5) return 'Needs at least 5% army professionalism'; n.professionalism -= 5; addMod(S, n, 'Slackened Recruitment', 12, { manpowerRecovery: 1 }); return null; }
