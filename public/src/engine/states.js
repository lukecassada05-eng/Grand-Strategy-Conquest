// States and territories, as in EU4: provinces are grouped into states (areas of 3–6 provinces).
// A realm can run a limited number of states; owned land outside them is territory, which yields
// half the taxes, production and manpower, but is quicker to hold down (less unrest).
import { alive, provsOf, devOf, log } from './core.js';

export const stateOfProv = (S, id) => S.provinces[id]?.sa ?? -1;
export const stateName = (S, k) => S.stateNames?.[k] || `State ${k}`;
export function stateLimit(S, n) { return Math.round(4 + n.tech.adm * 1.2 + n.dev / 60 + (n.mods || []).reduce((s, m) => s + (m.fx.states || 0), 0)); }
export const isStated = (S, n, k) => !!n.states && n.states.includes(k);
export function isTerritory(S, p) { const n = S.nations[p.own]; return !!n && n.states && p.sa != null && p.sa >= 0 && !n.states.includes(p.sa); }
// the states a realm owns land in, with its development there
export function ownedStates(S, n) {
  const m = new Map();
  for (const id of provsOf(S, n.tag)) { const p = S.provinces[id]; if (p.sa == null || p.sa < 0) continue; const e = m.get(p.sa) || { k: p.sa, dev: 0, provs: [], cored: false }; e.dev += devOf(p); e.provs.push(id); if (p.cores.includes(n.tag)) e.cored = true; m.set(p.sa, e); }
  return [...m.values()].sort((a, b) => b.dev - a.dev);
}
export const stateCost = (S, n, k) => 10 + Math.round((ownedStates(S, n).find(x => x.k === k)?.dev || 0) * 1.5);
export function makeState(S, n, k) {
  n.states ||= [];
  if (n.states.includes(k)) return 'Already a state';
  const e = ownedStates(S, n).find(x => x.k === k); if (!e) return 'We own nothing there';
  if (!e.cored) return 'We need a core in the state first';
  if (n.states.length >= stateLimit(S, n)) return `We can only run ${stateLimit(S, n)} states (more with administrative technology)`;
  const c = stateCost(S, n, k); if (n.pts.adm < c) return `Needs ${c} ADM`;
  n.pts.adm -= c; n.states.push(k); return null;
}
export function revokeState(S, n, k) { n.states = (n.states || []).filter(x => x !== k); return null; }

export function initStates(S) {
  if (!S.stateNames) return;
  for (const n of alive(S)) {
    n.states = [];
    const cap = S.provinces[n.capital]?.sa; if (cap != null && cap >= 0) n.states.push(cap);
    for (const e of ownedStates(S, n)) { if (n.states.length >= stateLimit(S, n)) break; if (!n.states.includes(e.k) && e.cored) n.states.push(e.k); }
  }
}
// yearly: drop states we no longer own; the AI states its richest territories
export function statesYear(S) {
  if (!S.stateNames) return;
  for (const n of alive(S)) {
    n.states ||= [];
    const own = new Set(ownedStates(S, n).map(e => e.k)); n.states = n.states.filter(k => own.has(k));
    const cap = S.provinces[n.capital]?.sa; if (cap != null && cap >= 0 && !n.states.includes(cap)) n.states.push(cap);
    if (n.tag === S.player) continue;
    for (const e of ownedStates(S, n)) { if (n.states.length >= stateLimit(S, n)) break; if (!n.states.includes(e.k) && e.cored && n.pts.adm > stateCost(S, n, e.k) + 200) makeState(S, n, e.k); }
  }
}
