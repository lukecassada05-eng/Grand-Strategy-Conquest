// Builds a fresh game state from world.json.
import { CONFIG } from '../data/config.js';
import { AREAS } from '../data/areas.js';
import { makeRng, km } from './util.js';

export const TECH_GROUPS = {
  western: 1.0, eastern: 1.1, ottoman: 1.05, muslim: 1.15, indian: 1.2, chinese: 1.2, nomadic: 1.3,
  sub_saharan: 1.4, north_american: 1.6, mesoamerican: 1.5, andean: 1.5,
};
const START_TECH = { western: 3, eastern: 3, ottoman: 3, muslim: 3, indian: 3, chinese: 3, nomadic: 3, sub_saharan: 2, north_american: 1, mesoamerican: 1, andean: 1 };
export const COLONIAL_START = { POR: 1444, CAS: 1492, ARA: 1600, ENG: 1580, FRA: 1600, NED: 1600, DAN: 1640, SWE: 1640, SCO: 1650, BRA: 1680, MOS: 1580 };

function techGroupFor(n, cap) {
  if (n.tech) return n.tech;
  const [lon, lat] = cap.ll;
  if (n.tag === 'TUR') return 'ottoman';
  if (n.gov === 'tribal' && lat > 38 && lon > 30 && lon < 125) return 'nomadic';
  if (lat > 35 && lon > -12 && lon < 23 && !['sunni', 'shiite'].includes(n.rel)) return 'western';
  if (lat > 40 && lon >= 23 && lon < 60 && ['catholic', 'orthodox'].includes(n.rel)) return 'eastern';
  if (lon < -30) return 'north_american';
  if (lat < 17 && lon > -20 && lon < 52 && !(lat > 12 && lon > 32 && lon < 46 && n.rel === 'sunni')) return 'sub_saharan';
  if (lon >= 66 && lon < 93 && lat < 36) return 'indian';
  if (lon >= 93) return 'chinese';
  return 'muslim';
}

const NAMES = {
  western: ['Henry', 'Charles', 'Louis', 'John', 'Philip', 'Frederick', 'Albert', 'Ferdinand', 'Edward', 'Francis', 'Maximilian', 'William', 'Isabella', 'Margaret', 'Alfonso', 'Christian'],
  eastern: ['Ivan', 'Vasily', 'Casimir', 'Sigismund', 'Vladislaus', 'Dmitry', 'Stephen', 'Alexander', 'Matthias', 'Boris'],
  ottoman: ['Murad', 'Mehmed', 'Bayezid', 'Selim', 'Suleiman', 'Ahmed', 'Mustafa', 'Osman'],
  muslim: ['Ali', 'Hasan', 'Yusuf', 'Ibrahim', 'Qaitbay', 'Ismail', 'Tahmasp', 'Abbas', 'Uzun', 'Jahan'],
  nomadic: ['Abu\'l-Khayr', 'Esen', 'Toghtoa', 'Kuchum', 'Ahmad', 'Janibeg', 'Kerei', 'Dayan'],
  indian: ['Deva Raya', 'Ala-ud-din', 'Mahmud', 'Rana Kumbha', 'Krishna', 'Bahlul', 'Ahmad Shah', 'Kapilendra'],
  chinese: ['Zhengtong', 'Jingtai', 'Chenghua', 'Sejong', 'Le Thanh Tong', 'Trailok', 'Yoshimasa', 'Mansur'],
  sub_saharan: ['Askia', 'Sonni Ali', 'Musa', 'Zara Yaqob', 'Nzinga', 'Mutota', 'Ewuare', 'Ali Gaji'],
  north_american: ['Hiawatha', 'Dekanawida', 'Wahunsenacah', 'Tecumtha', 'Ninigret'],
  mesoamerican: ['Itzcoatl', 'Moctezuma', 'Axayacatl', 'Ahuitzotl', 'Tangaxuan'],
  andean: ['Pachacuti', 'Tupac', 'Huayna Capac', 'Minchancaman', 'Atahualpa'],
};
export function newRuler(S, n, rng, given) {
  const r = rng || S.rng;
  const st = () => Math.min(6, Math.max(0, Math.round(r() * 3 + r() * 3)));
  return { name: r.pick(NAMES[n.techGroup] || NAMES.western), adm: given ? given[0] : st(), dip: given ? given[1] : st(), mil: given ? given[2] : st(), age: 20 + r.int(30) };
}

export function resolveArea(S, a) {
  const out = [];
  for (const p of S.provinces) {
    if (!p || p.k !== 'l') continue;
    const [lon, lat] = p.ll;
    if (a.box) { const b = a.box; if (lon >= b[0] && lon <= b[1] && lat >= b[2] && lat <= b[3]) out.push(p.id); }
    else if (a.near) { if (km(p.ll, [a.near[0], a.near[1]]) <= a.near[2]) out.push(p.id); }
  }
  if (!out.length && a.near) { // tiny radius: take the nearest province
    let best = null, bd = 1e9; for (const p of S.provinces) if (p && p.k === 'l') { const d = km(p.ll, [a.near[0], a.near[1]]); if (d < bd) { bd = d; best = p.id; } } out.push(best);
  }
  return out;
}

export function makeNation(S, d) {
  const cap = S.provinces[d.capital];
  const n = {
    tag: d.tag, name: d.name, color: d.color, capital: d.capital, rel: d.rel, gov: d.gov || 'monarchy', alive: true,
    treasury: 50, loans: [], inflation: 0, manpower: 5000, maxManpower: 10000, stab: 1, prestige: 10, warExhaustion: 0, armyTradition: 0,
    pts: { adm: 50, dip: 50, mil: 50 }, tech: { adm: 3, dip: 3, mil: 3 }, inst: [],
    subjectOf: d.subjectOf || d.union || null, subjectType: d.union ? 'union' : d.subjectOf ? 'vassal' : null, subjectSince: 0,
    allies: [], rivals: [], truces: {}, ae: {}, mods: [], mDone: [], mOpen: [],
    hre: !!d.hre, elector: !!d.elector, emperor: !!d.emperor,
    colonists: 0, colonialFrom: COLONIAL_START[d.tag] ?? null,
    income: {}, dev: 0, nprov: 0, score: 0, rank: 0, ai: { next: 0, focus: null, lastWar: -9999 },
  };
  n.techGroup = techGroupFor({ ...d, gov: n.gov }, cap);
  const st = START_TECH[n.techGroup]; n.tech = { adm: st, dip: st, mil: st };
  n.ruler = newRuler(S, n, null, d.ruler); if (d.rn) n.ruler.name = d.rn;
  return n;
}

export function createState(world, opts = {}) {
  const rng = makeRng(opts.seed ?? 1444);
  const S = {
    version: 1, rng, date: { ...CONFIG.startDate }, day: 0, player: opts.player || null,
    world: { width: world.width, height: world.height }, prices: { ...world.prices }, nodes: world.nodes,
    provinces: [null], nations: {}, armies: {}, nextId: 1, wars: [], battles: [], log: [], popups: [], flags: {}, coalitions: {}, gp: [],
    historyMode: opts.historyMode || CONFIG.ai.historyMode, dirty: new Set(),
  };
  S.stateNames = world.stateNames || null;
  for (const p of world.provinces) {
    const q = { ...p };
    if (p.k === 'l') {
      Object.assign(q, { own: p.own, ctrl: p.own, cores: p.own ? [p.own] : [], claims: [], fort: 0, bld: {}, unrest: 0, inst: [], siege: null, colony: null });
    }
    S.provinces[p.id] = q;
  }
  for (const d of world.nations) S.nations[d.tag] = makeNation(S, d);
  // forts: capitals level 2, some mountain/hill provinces level 1
  for (const n of Object.values(S.nations)) S.provinces[n.capital].fort = 2;
  for (const p of S.provinces) if (p && p.k === 'l' && p.own && !p.fort && (p.t === 'mountains' || (p.t === 'hills' && rng() < 0.3)) && p.d[0] + p.d[1] + p.d[2] >= 8) p.fort = 1;
  // areas
  S.areas = {}; for (const [k, a] of Object.entries(AREAS)) S.areas[k] = resolveArea(S, a);
  // trade: downstream DAG order
  buildTradeOrder(S);
  // institutions: none yet
  S.institutions = [];
  return S;
}

export function buildTradeOrder(S) {
  const N = S.nodes, color = new Array(N.length).fill(0), order = [];
  const outs = N.map(n => n.out.slice());
  const visit = i => { color[i] = 1; outs[i] = outs[i].filter(o => { if (color[o] === 1) return false; if (color[o] === 0) visit(o); return true; }); color[i] = 2; order.push(i); };
  N.forEach((_, i) => { if (!color[i]) visit(i); });
  S.tradeOrder = order.reverse(); // upstream first
  S.tradeOut = outs;
  // next hop from node i towards node j
  S.tradeNext = N.map((_, i) => { const nx = {}; const q = [[i, null]], seen = new Set([i]); while (q.length) { const [c, first] = q.shift(); for (const o of outs[c]) if (!seen.has(o)) { seen.add(o); nx[o] = first ?? o; q.push([o, first ?? o]); } } return nx; });
}
