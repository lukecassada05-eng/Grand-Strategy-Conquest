// Evaluates decisions (data/decisions.js) for the player and the AI.
import { DECISIONS } from '../data/decisions.js';
import { makeEffects } from './effects.js';
import { alive, log } from './core.js';

export function decisionState(S, n) {
  const E = makeEffects(S);
  return DECISIONS.filter(d => { try { return d.who(S, n); } catch { return false; } }).map(d => {
    const checks = d.req.map(([label, test]) => ({ label, ok: !!safe(() => test(S, n, E)) }));
    return { d, checks, ok: checks.every(c => c.ok) };
  });
}
const safe = f => { try { return f(); } catch { return false; } };
export function takeDecision(S, n, id) {
  const st = decisionState(S, n).find(x => x.d.id === id);
  if (!st) return 'Not available';
  if (!st.ok) return 'Requirements not met';
  st.d.fx(S, n, makeEffects(S));
  if (!st.d.repeat) log(S, `${n.name}: ${st.d.name}.`, n.tag, true);
  return null;
}
export function decisionsMonth(S) {
  for (const n of alive(S)) {
    if (n.tag === S.player) continue;
    if ((n.tag.charCodeAt(1) + S.date.m) % 3) continue; // spread the work
    for (const st of decisionState(S, n)) if (st.ok && S.rng() < (st.d.ai ?? 0.2)) { takeDecision(S, n, st.d.id); break; }
  }
}
