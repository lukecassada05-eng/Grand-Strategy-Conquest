// Dynasties, heirs and succession. A ruler belongs to a house; monarchies may have an heir who takes the
// throne when the ruler dies. A ruler who dies without an heir opens a succession crisis: a realm tied to the
// throne by royal marriage may take it in a personal union, and other such realms may fight for it.
import { DYNASTY_1444, HEIRS_1444 } from '../data/dynasties.js';
import { newRuler } from './state.js';
import { alive, log, addMod, mod, opinion, atWar } from './core.js';
import { declareWar } from './diplomacy.js';

const hasHeirs = n => n.gov === 'monarchy' || n.gov === 'tribal';
export function houseName(n) {
  const g = n.techGroup || '';
  if (['muslim', 'ottoman', 'indian'].includes(g)) return `${n.name}i`;
  if (['nomadic'].includes(g)) return `${n.name} Khans`;
  if (['chinese'].includes(g)) return `House of ${n.name}`;
  return `de ${n.name}`;
}
export function initDynasties(S) {
  for (const n of Object.values(S.nations)) {
    if (!hasHeirs(n)) { n.ruler.dynasty = null; n.heir = null; continue; }
    n.ruler.dynasty = DYNASTY_1444[n.tag] || houseName(n);
    const h = HEIRS_1444[n.tag];
    if (h) n.heir = { name: h[0], age: h[1], adm: h[2], dip: h[3], mil: h[4], dynasty: n.ruler.dynasty };
    else n.heir = S.rng() < (n.ruler.age < 45 ? 0.35 : 0.2) ? makeHeir(S, n, 0 + S.rng.int(16)) : null;
  }
  // personal-union juniors share the senior's ruling house
  for (const n of Object.values(S.nations)) if (n.subjectType === 'union' && S.nations[n.subjectOf]) { n.ruler.dynasty = S.nations[n.subjectOf].ruler.dynasty; n.heir = null; }
}
export function makeHeir(S, n, age = 0) { const r = newRuler(S, n); return { name: r.name, adm: r.adm, dip: r.dip, mil: r.mil, age, dynasty: n.ruler.dynasty }; }

// yearly: heirs are born, grow up and sometimes die young
export function heirsYear(S) {
  for (const n of alive(S)) {
    if (!hasHeirs(n) || n.subjectType === 'union') continue;
    if (n.heir) { n.heir.age++; if (S.rng() < (n.heir.age < 5 ? 0.03 : 0.008)) { if (n.tag === S.player) S.popups.push({ type: 'info', title: 'The Heir Has Died', text: `${n.heir.name}, heir to the throne, has died at ${n.heir.age}.` }); n.heir = null; } continue; }
    const fertile = n.ruler.age >= 16 && n.ruler.age <= 60;
    if (fertile && S.rng() < 0.2 * Math.max(0.2, 1 + mod(n, 'heirChance'))) { n.heir = makeHeir(S, n, 0); if (n.tag === S.player) log(S, `An heir is born: ${n.heir.name} (${n.heir.adm}/${n.heir.dip}/${n.heir.mil}).`, n.tag); }
  }
}

// who could claim the throne of n if its ruler died now (married monarchies that are not subjects)
export function claimants(S, n) {
  const out = [];
  for (const t of n.marriages || []) { const c = S.nations[t]; if (!c?.alive || c.subjectOf || !hasHeirs(c) || c.tag === n.tag) continue;
    const kin = c.ruler.dynasty && c.ruler.dynasty === n.ruler.dynasty;
    const w = (0.5 + Math.min(1.5, c.dev / Math.max(10, n.dev))) * (1 + Math.max(0, c.prestige) / 100) * (kin ? 2 : 1) * (1 + c.ruler.dip / 10);
    out.push({ tag: t, w, kin }); }
  const tot = out.reduce((s, c) => s + c.w, 0);
  for (const c of out) c.chance = Math.max(1, Math.round(100 * 0.1 * c.w / Math.max(tot, 1) * Math.min(1, tot)));
  return out.sort((a, b) => b.w - a.w);
}
// realms whose ruler has no heir: the ones a death would throw into a succession crisis
export function successionRisks(S) {
  return alive(S).filter(n => hasHeirs(n) && !n.heir && !n.subjectOf).map(n => ({ n, cl: claimants(S, n), risk: Math.min(100, Math.round((0.0006 + Math.max(0, n.ruler.age - 40) * 0.00025) * 12 * 1000) / 10) }))
    .filter(x => x.cl.length).sort((a, b) => b.n.dev - a.n.dev);
}

// called when n's ruler dies
export function succession(S, n, dead) {
  if (n.subjectType === 'union' && S.nations[n.subjectOf]) { n.ruler = newRuler(S, n); n.ruler.age = S.nations[n.subjectOf].ruler.age; n.ruler.dynasty = S.nations[n.subjectOf].ruler.dynasty; return `${n.ruler.name}`; }
  if (n.heir) { const h = n.heir; n.ruler = { name: h.name, adm: h.adm, dip: h.dip, mil: h.mil, age: h.age, dynasty: h.dynasty || dead.dynasty }; n.heir = null;
    if (h.age < 15) addMod(S, n, 'Regency Council', (15 - h.age) * 12, { stabCost: 0.1, prestigeYearly: -0.5 });
    return `${h.name} succeeds ${dead.name}`; }
  n.ruler = newRuler(S, n); n.ruler.age = 15 + S.rng.int(20);
  if (!hasHeirs(n)) return n.ruler.name;
  // no heir: succession crisis
  const cl = claimants(S, n); let roll = S.rng() * 100, winner = null;
  for (const c of cl) { if (roll < c.chance) { winner = c; break; } roll -= c.chance; }
  if (winner && !n.subjectOf && n.tag !== S.player) {
    const W = S.nations[winner.tag];
    n.subjectOf = W.tag; n.subjectType = 'union'; n.subjectSince = 0; n.ruler.dynasty = W.ruler.dynasty; n.heir = null;
    log(S, `${dead.name} of ${n.name} died without an heir. ${W.name}'s ruler takes the throne: a personal union.`, W.tag, true);
    if (W.tag === S.player) S.popups.push({ type: 'info', title: 'A Crown Falls to Us', text: `${dead.name} of ${n.name} died without an heir, and the throne passes to our ruler. ${n.name} is now our junior partner in a personal union.` });
    // rival claimants may go to war for the throne
    for (const c of cl) { if (c.tag === W.tag) continue; const R = S.nations[c.tag];
      R.unionClaims = [...new Set([...(R.unionClaims || []), n.tag])];
      if (R.tag !== S.player && R.dev > W.dev * 0.6 && !atWar(S, R.tag) && opinion(S, R.tag, W.tag) < 50 && S.rng() < 0.6) { declareWar(S, R.tag, n.tag, 'union_claim'); log(S, `${R.name} disputes the succession in ${n.name}: war!`, R.tag, true); }
      else if (R.tag === S.player) S.popups.push({ type: 'info', title: 'A Disputed Succession', text: `${W.name} has taken the throne of ${n.name}. We have a claim of our own: we may declare war on ${n.name} to press it.` }); }
    return `${W.name}'s ruler`;
  }
  // usually a new native house (independent of any foreign house of the same name), sometimes a cousin of the old one
  if (S.rng() < 0.7) { n.ruler.dynasty = houseName(n) === dead.dynasty ? `${n.name}-${n.ruler.name}` : houseName(n); n.stab = Math.max(-3, n.stab - 1); n.prestige -= 10; log(S, `${dead.name} of ${n.name} died without an heir; a new house, ${n.ruler.dynasty}, takes the throne.`, n.tag); }
  else n.ruler.dynasty = dead.dynasty;
  return n.ruler.name;
}
