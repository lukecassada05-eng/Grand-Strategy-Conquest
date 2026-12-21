// The 1444 start taken from the EU4 data (tools/data/eu4, written into world.json by tools/eu4/apply_map.py):
// subjects, Holy Roman Empire membership, government reforms, ranks, armies, navies, treasuries, prestige,
// stability, alliances, guarantees, royal marriages, casus belli and the truces running on 11 November 1444.
import { alive } from './core.js';
import { initStatecraft } from './statecraft.js';
import { eu4TreeKey } from './missions.js';

const REFORM = { 'Autocracy': 'autocracy', 'English Monarchy': 'english_monarchy', 'Feudal Nobility': 'feudal_monarchy', 'French Feudalism': 'feudal_monarchy',
  'Monastic Order': 'monastic_order', 'Steppe Nomads': 'steppe_horde', 'Tribal Federation': 'tribal_federation', 'Venetian Government': 'merchant_republic',
  'Plutocracy': 'merchant_republic', 'Eastern Plutocracy': 'oligarchic_republic', 'Arabian Plutocracy': 'oligarchic_republic', 'Free City': 'oligarchic_republic',
  'Italian Signoria': 'oligarchic_republic', 'Oligarchy': 'oligarchic_republic', 'Peasants Republic': 'noble_republic', 'Veche Republic': 'merchant_republic',
  'Clerical State': 'theocratic_government', 'Feudal Theocracy': 'theocratic_government', 'Siberian Native Council': 'native_council', 'Clan Council': 'native_council' };
const RANK = { Duchy: 1, Kingdom: 2, Empire: 3 };
// casus belli from the 1444 list that the game knows by another name
const CB = { flower_wars: 'flower_war', horde_vs_civ: 'nomad', force_tributary: 'tributary', native_american_tribal_feud: 'tribal_feud', maya_expansion: 'conquest', trade_league_conflict: 'trade_war' };
export const CB_NAMES = { humiliate: 'Humiliate', tribal_feud: 'Tribal Feud', force_migration: 'Forced Migration', conquest: 'Conquest', trade_war: 'Trade Conflict', tributary: 'Force Tributary', flower_war: 'Flower War', nomad: 'Horde against the Settled' };
const day = (y, m = 11, d = 11) => (y - 1444) * 365 + Math.round((m - 11) * 30.4 + (d - 11));

// before the economy runs: who is whose subject, the Empire, government
export function eu4Subjects(S) {
  const N = S._eu4?.nations || {};
  for (const n of Object.values(S.nations)) {
    const d = N[n.tag]; if (!d) continue;
    n.subjectOf = null; n.subjectType = null;
    if (d.overlord && d.subjectType !== 'daimyo' && S.nations[d.overlord]) { n.subjectOf = d.overlord; n.subjectType = d.subjectType; n.subjectSince = 0; }
    n.hre = !!d.hre; n.elector = !!d.elector; n.emperor = !!d.emperor; n.freeCity = !!d.freeCity; n.eoc = !!d.eoc;
    if (d.native) n.native = true;
    n.mtree = eu4TreeKey(n.tag);
    n.reforms = d.reforms || []; n.reformName = n.reforms[n.reforms.length - 1] || null;
    if (d.culture) n.culture = d.culture;
    if (d.stab != null) n.stab = d.stab;
    if (d.prestige != null) n.prestige = d.prestige;
  }
  for (const p of S.provinces) if (p && p.k === 'l') p.hreLand = !!p.hre;
}

// after the ranks and governments are set up
export function eu4Government(S) {
  const N = S._eu4?.nations || {};
  for (const n of Object.values(S.nations)) {
    const d = N[n.tag]; if (!d) continue;
    if (RANK[d.rank]) n.govRank = n.emperor ? 3 : RANK[d.rank];
    const t = REFORM[n.reformName] || REFORM[(n.reforms || [])[0]]; if (t) n.govType = t;
  }
}

// the diplomatic web of 1444
export function eu4Diplomacy(S) {
  const D = S._eu4?.dip || {}, live = t => S.nations[t]?.alive;
  for (const n of Object.values(S.nations)) initStatecraft(n);
  for (const n of Object.values(S.nations)) if (n.subjectOf) n.allies = [];
  for (const [a, b] of D.alliance || []) if (live(a) && live(b) && !S.nations[a].subjectOf && !S.nations[b].subjectOf && !S.nations[a].allies.includes(b)) { S.nations[a].allies.push(b); S.nations[b].allies.push(a); }
  for (const [a, b] of D.marriage || []) if (live(a) && live(b)) { S.nations[a].marriages.includes(b) || S.nations[a].marriages.push(b); S.nations[b].marriages.includes(a) || S.nations[b].marriages.push(a); }
  for (const [g, t] of D.guarantee || []) if (live(g) && live(t) && !S.nations[g].guarantees.includes(t)) S.nations[g].guarantees.push(t);
  for (const [a, b, t] of D.cb || []) if (live(a) && live(b)) { const A = S.nations[a]; A.startCBs ||= {}; A.startCBs[b] = CB[t] || t; }
  // a war that ended in 1444 leaves a truce running into 1449
  for (const [a, b] of D.truce || []) if (live(a) && live(b)) { const end = day(1449); S.nations[a].truces[b] = end; S.nations[b].truces[a] = end; }
}

// starting armies, fleets and treasuries: the 1444 numbers
export const eu4Regiments = (S, n) => S._eu4?.nations[n.tag]?.regs;
export const eu4Treasury = (S, n) => S._eu4?.nations[n.tag]?.treasury;
export function eu4Ships(S, n, med) {
  const k = S._eu4?.nations[n.tag]?.ships; if (k == null) return null; if (!k) return [0, 0, 0, 0];
  const hv = Math.round(k * 0.15), gl = med ? Math.round(k * 0.35) : 0, tr = Math.round(k * 0.2), lt = Math.max(0, k - hv - gl - tr);
  return [hv, lt, gl, tr];
}
// a casus belli held from the 1444 list; they lapse after ten years
export function startCB(S, A, def) { const c = A.startCBs?.[def]; return c && S.day < 3650 ? c : null; }
export const isEU4 = S => !!S.eu4 && alive(S).length > 0;
