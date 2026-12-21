// Trust, favours, AI personalities and calls to arms (EU4 Diplomacy, AI, Religion & Key Events.pdf).
// * Trust (0–100) is what one realm thinks of another's word. It drifts towards 50 (70 for a subject towards its
//   overlord, 30 between rivals). Honouring a call raises it; refusing one, a separate peace that leaves allies in the
//   war, or a broken promise of land lowers it. Below 30 the AI will not ally.
// * Favours are owed for fighting at someone's side; calling them in makes an ally likelier to answer.
// * Personality comes with the ruler and colours how bold the AI is.
// * A call to arms is weighed openly: trust, opinion, whether the war is defensive, the strength of each side,
//   distance, other wars, rivals, a promise of land and favours called in. The reasons are shown to the player.
import { alive, opinion, potentialStrength, distTags, atWar, atWarWith, subjectsOf } from './core.js';

const truce = (S, a, b) => (S.nations[a]?.truces?.[b] || 0) > S.day;
export const PERSONALITIES = {
  balanced: { name: 'Balanced', war: 1, ally: 0, call: 0 },
  aggressive: { name: 'Aggressive', war: 0.85, ally: -5, call: 10 },
  cautious: { name: 'Cautious', war: 1.35, ally: 10, call: -10 },
  diplomat: { name: 'Diplomat', war: 1.15, ally: 20, call: 5 },
  honourable: { name: 'Honourable', war: 1.1, ally: 10, call: 25 },
  greedy: { name: 'Greedy', war: 0.95, ally: -5, call: 0 },
};
export function personalityOf(n) {
  if (!n.personality || n.personalityOf !== n.ruler?.name) {
    // from the ruler's skills: a soldier is bolder, a diplomat seeks friends, a cautious ruler waits
    const r = n.ruler || {}, a = r.adm ?? 2, d = r.dip ?? 2, m = r.mil ?? 2, h = [...(r.name || n.tag)].reduce((x, c) => x * 31 + c.charCodeAt(0), 7) >>> 0;
    n.personality = m >= 5 && m > d ? 'aggressive' : d >= 5 && d >= m ? (h % 2 ? 'diplomat' : 'honourable') : a + d + m <= 6 ? 'cautious' : ['balanced', 'balanced', 'greedy', 'cautious', 'honourable'][h % 5];
    n.personalityOf = r.name;
  }
  return PERSONALITIES[n.personality] || PERSONALITIES.balanced;
}
export function baseTrust(S, a, b) { const A = S.nations[a]; if (A?.subjectOf === b) return 70; if (A?.rivals?.includes(b) || S.nations[b]?.rivals?.includes(a)) return 30; return 50; }
export const trust = (S, a, b) => S.nations[a]?.trust?.[b] ?? baseTrust(S, a, b);
export function addTrust(S, a, b, d) { const A = S.nations[a]; if (!A) return; A.trust ||= {}; A.trust[b] = Math.max(0, Math.min(100, trust(S, a, b) + d)); }
export const favors = (S, holder, debtor) => S.nations[holder]?.favors?.[debtor] || 0;
export function addFavors(S, holder, debtor, d) { const A = S.nations[holder]; if (!A) return; A.favors ||= {}; A.favors[debtor] = Math.max(0, Math.min(100, favors(S, holder, debtor) + d)); if (!A.favors[debtor]) delete A.favors[debtor]; }
// monthly: trust drifts back (1 point a year), favours accrue for fighting beside a war leader
export function trustMonth(S) {
  for (const n of alive(S)) {
    if (n.trust) for (const t in n.trust) { if (!S.nations[t]?.alive) { delete n.trust[t]; continue; } const b = baseTrust(S, n.tag, t), v = n.trust[t]; n.trust[t] = v + Math.sign(b - v) * Math.min(Math.abs(b - v), 1 / 12); if (Math.abs(n.trust[t] - b) < 0.01) delete n.trust[t]; }
    if (n.favors) for (const t in n.favors) if (!S.nations[t]?.alive) delete n.favors[t];
  }
  for (const w of S.wars) for (const side of ['att', 'def']) { const lead = w[side][0]; for (const t of w[side].slice(1)) if (S.nations[t]?.subjectOf !== lead) addFavors(S, t, lead, 0.25); }
}

// who would come to a side's aid, with the odds; used both to answer calls and by the AI when it weighs a war
export function sideOf(w, tag) { return w.att.includes(tag) ? 'att' : w.def.includes(tag) ? 'def' : null; }
export function ctaScore(S, ally, caller, enemy, defensive, opts = {}) {
  const A = S.nations[ally], C = S.nations[caller], E = S.nations[enemy];
  const R = [], add = (v, text) => { if (v) R.push({ v: Math.round(v), text }); };
  if (!A?.alive || !C?.alive || !E?.alive) return { score: -1000, reasons: [{ v: -1000, text: 'Gone' }], ok: false };
  if (A.subjectOf === caller && A.subjectType !== 'tributary') { add(1000, 'Our subject'); }
  if (truce(S, ally, enemy)) add(-1000, `Truce with ${E.name}`);
  if (A.allies.includes(enemy) || A.subjectOf === enemy || E.subjectOf === ally) add(-1000, `Bound to ${E.name}`);
  if (atWarWith(S, ally, caller)) add(-1000, `At war with ${C.name}`);
  const t = trust(S, ally, caller); add(t - 50, `Trust ${Math.round(t)}`);
  const op = opinion(S, ally, caller); add(Math.max(-40, Math.min(40, op / 5)), `Opinion of ${C.name}`);
  const opE = opinion(S, ally, enemy); add(Math.max(-30, Math.min(30, -opE / 6)), `Opinion of ${E.name}`);
  add(defensive ? 40 : -15, defensive ? 'Defensive war' : 'Offensive war');
  if (A.rivals?.includes(enemy)) add(40, `${E.name} is our rival`);
  if (C.rivals?.includes(enemy) && A.rivals?.includes(enemy)) add(10, 'Common rival');
  if (A.marriages?.includes(caller)) add(10, 'Royal marriage');
  if (atWar(S, ally)) add(-50, 'Already at war');
  add(-Math.min(50, (A.warExhaustion || 0) * 5), 'War exhaustion');
  if (A.stab < 0) add(-20, 'Unstable');
  const d = distTags(S, ally, enemy); add(-Math.min(40, Math.max(0, d - 600) / 60), 'Distance');
  // the odds: our side with this ally against the enemy and those likely to stand with it
  let our = potentialStrength(S, caller) + potentialStrength(S, ally), their = potentialStrength(S, enemy) + subjectsOf(S, enemy).reduce((s, x) => s + potentialStrength(S, x), 0);
  if (opts.war) { const w = opts.war, mine = w.att.includes(caller) ? w.att : w.def, foe = mine === w.att ? w.def : w.att;
    our = mine.reduce((s, x) => s + potentialStrength(S, x), 0) + potentialStrength(S, ally); their = foe.reduce((s, x) => s + potentialStrength(S, x), 0); }
  const ratio = our / Math.max(0.5, their); add(ratio > 1.5 ? 20 : ratio > 1 ? 10 : ratio > 0.6 ? -10 : -40, ratio >= 1 ? 'Our side is stronger' : 'The enemy is stronger');
  if (!defensive && opts.promise) add(40, 'Promised land');
  if (!defensive && !opts.promise) add(-10, 'Nothing promised');
  if (opts.favor && favors(S, caller, ally) >= 10) add(25, 'Favours called in');
  add(personalityOf(A).call, `${personalityOf(A).name} ruler`);
  const score = R.reduce((s, r) => s + r.v, 0);
  return { score, reasons: R, ok: score >= 0 };
}
// the realms that would join `target` if `att` declared war on it, each with the chance they come
export function likelyDefenders(S, att, target) {
  const T = S.nations[target], out = new Map(), put = (tag, p) => { if (!tag || tag === att || tag === target || !S.nations[tag]?.alive) return; out.set(tag, Math.max(out.get(tag) || 0, p)); };
  for (const s of subjectsOf(S, target)) if (S.nations[s].subjectType !== 'tributary') put(s, 1);
  if (T.subjectOf && T.subjectType !== 'tributary') put(T.subjectOf, 1);
  for (const a of T.allies) { const c = ctaScore(S, a, target, att, true); put(a, c.ok ? Math.min(1, 0.6 + c.score / 200) : Math.max(0, 0.15 + c.score / 400)); }
  for (const g of alive(S)) if (g.guarantees?.includes(target)) put(g.tag, 0.8);
  if ((S.coalitions?.[att] || []).includes(target)) for (const c of S.coalitions[att]) put(c, 0.9);
  const emp = alive(S).find(m => m.emperor), A = S.nations[att];
  if (emp && T.hre && !A.hre && emp.tag !== att) put(emp.tag, 0.7);
  if (A.rank && A.rank <= 3 && (!T.rank || T.rank > 8)) for (const g of S.gp || []) if (S.nations[g]?.rivals?.includes(att)) put(g, 0.25);
  return out;
}
export function likelyAttackers(S, att, target) {
  const A = S.nations[att], out = new Map();
  for (const s of subjectsOf(S, att)) if (!['tributary', 'march'].includes(S.nations[s].subjectType)) out.set(s, 1);
  for (const a of A.allies) { const c = ctaScore(S, a, att, target, false, { promise: true }); if (c.ok) out.set(a, Math.min(1, 0.5 + c.score / 200)); }
  return out;
}
// the strength each side could expect (armies and raisable manpower, weighted by the odds of joining and by distance)
export function expectedSides(S, att, target) {
  const def = likelyDefenders(S, att, target), atk = likelyAttackers(S, att, target);
  const w = (tag, foe) => Math.max(0.25, 1 - distTags(S, tag, foe) / 3000);
  let a = potentialStrength(S, att), d = potentialStrength(S, target);
  for (const [t, p] of atk) a += potentialStrength(S, t) * p * w(t, target);
  for (const [t, p] of def) d += potentialStrength(S, t) * p * w(t, att);
  return { att: a, def: d, defenders: def, attackers: atk };
}
