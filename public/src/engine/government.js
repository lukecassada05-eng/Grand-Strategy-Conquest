// Government types (reforms) within each form of government, republican elections and Parliament.
// Reference: eu4_diplomacy_religions_hre_policies.Rmd Part VI, eu4-static-modifiers-parliament-unique-mechanics.md Part VII.
import { alive, addMod, log, provsOf, devOf } from './core.js';
import { newRuler } from './state.js';

// [id, name, effects, who can take it (S, n) => bool, parliament?]
export const GOV_TYPES = {
  monarchy: [
    ['feudal_monarchy', 'Feudal Monarchy', { manpower: 0.05, morale: 0.05 }, () => true],
    ['autocracy', 'Autocracy', { stabCost: -0.1, unrest: -0.5, admPts: 0 }, () => true],
    ['english_monarchy', 'English Monarchy', { tax: 0.05, prestigeYearly: 0.5 }, (S, n) => ['ENG', 'GBR'].includes(n.tag) || (n.formed || []).some(f => ['britain', 'angevin'].includes(f)), true],
    ['constitutional_monarchy', 'Constitutional Monarchy', { tax: 0.1, unrest: -1 }, (S, n) => n.tech.adm >= 20, true],
    ['prussian_monarchy', 'Prussian Monarchy', { discipline: 0.025, forceLimitPct: 0.1 }, (S, n) => (n.formed || []).includes('prussia')],
    ['tsardom', 'Tsardom', { manpower: 0.15, stabCost: -0.1 }, (S, n) => n.tag === 'RUS' || (n.formed || []).includes('russia')],
    ['mughal_diwan', 'Mughal Diwan', { tax: 0.1, govCap: 0.1 }, (S, n) => (n.formed || []).some(f => ['mughals', 'hindustan', 'bharat'].includes(f)) || n.tag === 'TIM' && n.techGroup === 'indian'],
  ],
  republic: [
    ['oligarchic_republic', 'Oligarchic Republic', { tax: 0.05, trade: 0.05 }, () => true],
    ['merchant_republic', 'Merchant Republic', { merchants: 1, trade: 0.1 }, (S, n) => ['VEN', 'GEN', 'HAN', 'LUB', 'NOV', 'RAG', 'HLL'].includes(n.tag) || Object.values(S.provinces).filter(p => p?.own === n.tag && p.coast).length >= 3],
    ['noble_republic', 'Noble Republic', { manpower: 0.05, stabCost: -0.05 }, () => true],
    ['dutch_republic', 'Dutch Republic', { trade: 0.1, tradeEfficiency: 0.1 }, (S, n) => (n.formed || []).includes('netherlands') || n.tag === 'NED'],
    ['constitutional_republic', 'Constitutional Republic', { tax: 0.1, unrest: -1 }, (S, n) => n.tech.adm >= 20, true],
  ],
  theocracy: [
    ['theocratic_government', 'Theocratic Government', { missionary: 0.01, stabCost: -0.1 }, () => true],
    ['monastic_order', 'Monastic Order', { morale: 0.1, manpower: 0.1 }, (S, n) => ['TEU', 'LVO', 'KNI', 'LIV'].includes(n.tag)],
    ['papal_government', 'Papal Government', { papalInfluence: 2, diploRep: 1 }, (S, n) => n.tag === 'PAP'],
  ],
  tribal: [
    ['steppe_horde', 'Steppe Horde', { cavalry: 0.15, loot: 0.5 }, (S, n) => n.techGroup === 'nomadic'],
    ['tribal_federation', 'Tribal Federation', { manpower: 0.1, unrest: -0.5 }, () => true],
    ['native_council', 'Native Council', { unrest: -1, colonistGrowth: 0 }, (S, n) => ['north_american', 'mesoamerican', 'andean', 'sub_saharan'].includes(n.techGroup)],
  ],
};
const GOV_NAME = { monarchy: 'Monarchy', republic: 'Republic', theocracy: 'Theocracy', tribal: 'Tribal' };
export const govTypeOf = (S, n) => { const list = GOV_TYPES[n.gov] || GOV_TYPES.monarchy; return list.find(t => t[0] === n.govType) || defaultType(S, n); };
function defaultType(S, n) { const list = GOV_TYPES[n.gov] || GOV_TYPES.monarchy; return list.slice(1).find(t => t[3](S, n) && ['english_monarchy', 'prussian_monarchy', 'tsardom', 'merchant_republic', 'monastic_order', 'papal_government', 'steppe_horde', 'native_council', 'mughal_diwan', 'dutch_republic'].includes(t[0])) || list[0]; }
export const govLabel = (S, n) => `${govTypeOf(S, n)[1]}`;
export const govChoices = (S, n) => (GOV_TYPES[n.gov] || []).filter(t => t[3](S, n));

export function initGovernments(S) { for (const n of Object.values(S.nations)) { n.govType = defaultType(S, n)[0]; if (n.gov === 'republic') n.termEnds = S.day + Math.round(365 * (1 + S.rng() * 3)); } }
// changing the reform within the same form of government: 100 administrative power, once every 20 years
export function changeGovType(S, n, id) {
  const t = govChoices(S, n).find(x => x[0] === id); if (!t) return 'That reform is not open to us';
  if (n.govType === id) return 'Already in place'; if ((n.govChanged || -1e9) + 365 * 20 > S.day) return 'Our government was reformed less than 20 years ago';
  if (n.pts.adm < 100) return 'Needs 100 administrative power'; n.pts.adm -= 100; n.govType = id; n.govChanged = S.day; return null;
}
// changing the form of government: monarchy <-> republic, tribal -> monarchy; 200 administrative power and −1 stability
export function changeGovForm(S, n, to) {
  const ok = (n.gov === 'monarchy' && to === 'republic') || (n.gov === 'republic' && to === 'monarchy') || (n.gov === 'tribal' && to === 'monarchy' && n.tech.adm >= 10);
  if (!ok) return n.gov === 'tribal' ? 'A tribal realm becomes a monarchy at administrative technology 10' : 'Not possible from our government';
  if (n.pts.adm < 200) return 'Needs 200 administrative power'; if (n.subjectOf) return 'Subjects cannot change their form of government';
  n.pts.adm -= 200; n.stab = Math.max(-3, n.stab - 1); n.gov = to; n.govType = defaultType(S, n)[0]; n.govChanged = S.day;
  if (to === 'republic') { n.heir = null; n.ruler.dynasty = null; n.termEnds = S.day + 365 * 4; } else n.ruler.dynasty ||= n.name;
  log(S, `${n.name} is now a ${GOV_NAME[to].toLowerCase()}.`, n.tag, true); return null;
}

// republics elect a new head of state every 4 years (the best of three candidates)
export function governmentMonth(S) {
  for (const n of alive(S)) {
    const t = govTypeOf(S, n); addMod(S, n, 'Government: ' + t[1], 2, t[2]);
    if (n.gov === 'republic' && n.termEnds && S.day >= n.termEnds && n.subjectType !== 'union') {
      const cands = [0, 1, 2].map(() => newRuler(S, n)); const best = cands.sort((a, b) => (b.adm + b.dip + b.mil) - (a.adm + a.dip + a.mil))[0];
      const old = n.ruler.name; n.ruler = { ...best, age: 35 + Math.floor(S.rng() * 25), dynasty: null }; n.termEnds = S.day + 365 * 4;
      if (n.tag === S.player) S.popups.push({ type: 'info', title: 'Elections', text: `The term of ${old} has ended. The councils have elected ${n.ruler.name} (${n.ruler.adm}/${n.ruler.dip}/${n.ruler.mil}) to lead the republic for the next four years.` });
    }
  }
  parliamentMonth(S);
}

// ---------- Parliament ----------
export const PARL_ISSUES = [['colonies', 'Charting of the Colonies', { colonists: 1, colonistGrowth: 0.2 }], ['integration', 'Integration Act', { coreCost: -0.15, tax: 0.1, annexCost: -0.1 }],
  ['marque', 'Letters of Marque', { navalMorale: 0.1, sailors: 0.2 }], ['conscription', 'Conscription Act', { manpowerRecovery: 0.2, recruitCost: -0.1 }],
  ['bureaucracy', 'Expand the Bureaucracy', { govCap: 0.1, stabCost: -0.1 }], ['trade_act', 'Navigation Act', { trade: 0.1, shipCost: -0.1 }]];
export const hasParliament = (S, n) => !!govTypeOf(S, n)[4];
export const maxSeats = (S, n) => Math.min(20, 3 + Math.floor(provsOf(S, n.tag).length / 8));
export const seatsOf = (S, n) => provsOf(S, n.tag).filter(id => S.provinces[id].seat).length;
export function toggleSeat(S, n, pid) {
  const p = S.provinces[pid]; if (!hasParliament(S, n)) return 'We have no parliament'; if (p.own !== n.tag || !p.cores.includes(n.tag)) return 'Only our cored provinces can send members';
  if (p.seat) { p.seat = false; return null; } if (seatsOf(S, n) >= maxSeats(S, n)) return `All ${maxSeats(S, n)} seats are taken`; p.seat = true; return null;
}
// a debate: choose an issue, then win support to 50% by bribing the seats
export function startDebate(S, n, id) {
  if (!hasParliament(S, n)) return 'We have no parliament'; const is = PARL_ISSUES.find(x => x[0] === id); if (!is) return 'No such issue';
  if (n.debate) return 'A debate is already under way'; if ((n.parlNext || 0) > S.day) return `Parliament sits again in ${Math.ceil((n.parlNext - S.day) / 365)} years`;
  n.debate = { id, support: Math.round(25 + seatsOf(S, n) * 1.5 + S.rng() * 20), until: S.day + 365 }; return null;
}
export const BRIBES = [['ducats', 'Pay the members', n => `${Math.round(Math.max(30, (n.income?.gross || 5) * 6))} ducats`], ['manpower', 'Promise commissions', n => `${Math.round(n.maxManpower * 0.1 / 1000)}k manpower`],
  ['adm', 'Patronage posts', () => '50 administrative power'], ['dip', 'Foreign honours', () => '50 diplomatic power'], ['mil', 'Officer posts', () => '50 military power'],
  ['prestige', 'Royal favour', () => '10 prestige'], ['tradition', 'Military glory', () => '10 army tradition'], ['nobles', 'Favour the nobility', () => 'nobility loyalty −10']];
export function bribe(S, n, kind) {
  const D = n.debate; if (!D) return 'No debate is under way';
  if (kind === 'ducats') { const c = Math.round(Math.max(30, (n.income?.gross || 5) * 6)); if (n.treasury < c) return `Needs ${c} ducats`; n.treasury -= c; }
  else if (kind === 'manpower') { const c = n.maxManpower * 0.1; if (n.manpower < c) return 'Not enough manpower'; n.manpower -= c; }
  else if (['adm', 'dip', 'mil'].includes(kind)) { if (n.pts[kind] < 50) return 'Needs 50 power'; n.pts[kind] -= 50; }
  else if (kind === 'prestige') { if (n.prestige < -90) return 'Not enough prestige'; n.prestige -= 10; }
  else if (kind === 'tradition') { if ((n.armyTradition || 0) < 10) return 'Needs 10 army tradition'; n.armyTradition -= 10; }
  else if (kind === 'nobles') { const e = n.estates?.nobility; if (!e || e.loyalty < 15) return 'The nobility cannot be asked'; e.loyalty -= 10; }
  else return 'Unknown bribe';
  D.support += 12; if (D.support >= 50) passDebate(S, n); return null;
}
function passDebate(S, n) {
  const is = PARL_ISSUES.find(x => x[0] === n.debate.id); n.debate = null; n.parlUntil = S.day + 3650; n.parlNext = S.day + Math.round(365 * (5 + S.rng() * 5)); n.parlIssue = is[0];
  addMod(S, n, 'Act of Parliament: ' + is[1], 120, is[2]); log(S, `Parliament has passed the ${is[1]}.`, n.tag);
}
function parliamentMonth(S) {
  for (const n of alive(S)) {
    if (!hasParliament(S, n)) { if (n.debate) n.debate = null; continue; }
    n.parlNext ??= S.day + 365 * 2;
    if (n.debate && S.day > n.debate.until) { n.debate = null; n.prestige = Math.max(-100, n.prestige - 20); n.parlNext = S.day + 365 * 2; if (n.tag === S.player) log(S, 'The debate in Parliament has failed. Prestige −20.', n.tag, true); }
    // a session is due and no issue was put forward for a year: prestige falls
    if (!n.debate && S.day > n.parlNext + 365) { n.prestige = Math.max(-100, n.prestige - 20); n.parlNext = S.day + 365 * 2; if (n.tag === S.player) log(S, 'Parliament sat with nothing to debate. Prestige −20.', n.tag, true); }
    if (n.tag !== S.player) {
      if (!n.debate && S.day >= n.parlNext) startDebate(S, n, PARL_ISSUES[Math.floor(S.rng() * PARL_ISSUES.length)][0]);
      if (n.debate) { for (const k of ['ducats', 'prestige', 'adm', 'nobles']) { if (!n.debate) break; if (S.rng() < 0.3) bribe(S, n, k); } }
      if (seatsOf(S, n) < maxSeats(S, n)) { const id = provsOf(S, n.tag).filter(i => S.provinces[i].cores.includes(n.tag) && !S.provinces[i].seat).sort((a, b) => devOf(S.provinces[b]) - devOf(S.provinces[a]))[0]; if (id != null) S.provinces[id].seat = true; }
    }
  }
}
