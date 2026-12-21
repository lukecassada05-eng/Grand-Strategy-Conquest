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
  if (n.techGroup) return n.techGroup;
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
  if (world.eu4) { S.eu4 = true; S._eu4 = { nations: Object.fromEntries(world.nations.map(d => [d.tag, d])), dip: world.dip1444 || {} }; }
  for (const p of world.provinces) {
    const q = { ...p };
    if (p.k === 'l') {
      Object.assign(q, { own: p.own, ctrl: p.own, cores: world.eu4 ? [...(p.cores || [])] : p.own ? [p.own] : [], claims: world.eu4 ? [...(p.claims || [])] : [], fort: 0, bld: {}, unrest: 0, inst: [], siege: null, colony: null });
    }
    S.provinces[p.id] = q;
  }
  for (const d of world.nations) S.nations[d.tag] = makeNation(S, d);
  // forts: capitals level 2, some mountain/hill provinces level 1
  for (const n of Object.values(S.nations)) S.provinces[n.capital].fort = 1; // capitals: level 1 (no zone of control)
  // larger realms start with a castle (fort level 2, zone of control) in the capital
  for (const p of S.provinces) if (p && p.k === 'l' && p.own && !p.fort && (p.t === 'mountains' || (p.t === 'hills' && rng() < 0.3)) && p.d[0] + p.d[1] + p.d[2] >= 8) p.fort = 1;
  // areas
  S.areas = {}; for (const [k, a] of Object.entries(AREAS)) S.areas[k] = resolveArea(S, a);
  // EU4 areas, regions, subcontinents and continents by name (a:, r:, s:, c:) for missions and decisions
  if (world.eu4geo) for (const [pre, key] of [['a:', 'areas'], ['r:', 'regions'], ['s:', 'subs'], ['c:', 'conts']]) for (const [k, ids] of Object.entries(world.eu4geo[key] || {})) S.areas[pre + k] = ids;
  if (world.eu4) { // the 1444 events name exact provinces: Maine alone; the Neumark is the Order's two provinces there
    const byName = nm => S.provinces.filter(p => p && p.k === 'l' && p.name === nm).map(p => p.id);
    if (byName('Maine').length) S.areas.maine = byName('Maine');
    if (byName('Kyoto').length) S.areas.kyoto = byName('Kyoto');
    const nm = [...byName('Neumark'), ...byName('Dramburg')]; if (nm.length) S.areas.neumark = nm; }
  // trade: downstream DAG order
  buildTradeOrder(S);
  // institutions: none yet
  S.institutions = [];
  S.riverX = riverCrossings(world);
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

// pairs of neighbouring land provinces split by a major river ("a-b", a<b): attacking across costs a die pip
export function riverCrossings(world) {
  const segs = [], G = 64, grid = new Map(), out = {};
  for (const r of world.rivers || []) { if (r.r > 5) continue; for (let k = 2; k < r.p.length; k += 2) segs.push([r.p[k - 2], r.p[k - 1], r.p[k], r.p[k + 1]]); }
  segs.forEach((sg, i) => { const x0 = Math.floor(Math.min(sg[0], sg[2]) / G), x1 = Math.floor(Math.max(sg[0], sg[2]) / G), y0 = Math.floor(Math.min(sg[1], sg[3]) / G), y1 = Math.floor(Math.max(sg[1], sg[3]) / G);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 4096 + y; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  for (const p of world.provinces) { if (!p || p.k !== 'l') continue;
    for (const j of p.adj) { if (j <= p.id) continue; const q = world.provinces[j]; if (!q || q.k !== 'l' || Math.abs(p.c[0] - q.c[0]) > 400) continue;
      const seen = new Set(); let hit = false;
      const x0 = Math.floor(Math.min(p.c[0], q.c[0]) / G), x1 = Math.floor(Math.max(p.c[0], q.c[0]) / G), y0 = Math.floor(Math.min(p.c[1], q.c[1]) / G), y1 = Math.floor(Math.max(p.c[1], q.c[1]) / G);
      for (let x = x0; x <= x1 && !hit; x++) for (let y = y0; y <= y1 && !hit; y++) for (const i of grid.get(x * 4096 + y) || []) { if (seen.has(i)) continue; seen.add(i); const sg = segs[i];
        if (cross(p.c, q.c, [sg[0], sg[1]], [sg[2], sg[3]])) { hit = true; break; } }
      if (hit) out[p.id + '-' + j] = 1; } }
  return out;
}
