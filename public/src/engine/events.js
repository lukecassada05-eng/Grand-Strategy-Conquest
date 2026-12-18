// Event engine. Player events become popups (game pauses); AI picks by weight.
import { EVENTS } from '../data/events.js';
import { alive } from './core.js';
import { makeEffects } from './effects.js';

let E = null;
export function eventsMonth(S) {
  E = E || makeEffects(S); E = makeEffects(S);
  for (const ev of EVENTS) {
    if (ev.date) {
      if (S.flags['ev_' + ev.id] || S.date.y < ev.date.y || (S.date.y === ev.date.y && S.date.m < ev.date.m)) continue;
      // repeatUntil: keep checking every month until the trigger is met (or the year passes)
      if (ev.repeatUntil) { if (S.date.y > ev.repeatUntil) { S.flags['ev_' + ev.id] = true; continue; }
        for (const t of ev.who || alive(S).map(n => n.tag)) { const n = S.nations[t]; if (n?.alive && !S.flags[`ev_${ev.id}_${t}`] && (!ev.trigger || ev.trigger(S, n, E))) { S.flags[`ev_${ev.id}_${t}`] = true; fire(S, ev, n); } }
        continue; }
      S.flags['ev_' + ev.id] = true;
      for (const t of ev.who || alive(S).map(n => n.tag)) { const n = S.nations[t]; if (n?.alive && (!ev.trigger || ev.trigger(S, n, E))) fire(S, ev, n); }
      continue;
    }
    for (const n of alive(S)) {
      if (ev.who && !ev.who.includes(n.tag)) continue;
      if (S.rng() >= 1 / ev.mtth) continue;
      if (ev.trigger && !ev.trigger(S, n, E)) continue;
      fire(S, ev, n);
    }
  }
}
function fire(S, ev, n) {
  if (n.tag === S.player) { S.popups.push({ type: 'event', id: ev.id, tag: n.tag, title: ev.title, text: ev.text, options: ev.options.map(o => o.t) }); return; }
  const w = ev.options.map(o => o.ai ?? 1), tot = w.reduce((a, b) => a + b, 0); let r = S.rng() * tot, k = 0;
  for (; k < w.length - 1; k++) if ((r -= w[k]) <= 0) break;
  ev.options[k].fx(S, n, makeEffects(S));
}
export function resolveEvent(S, popup, choice) {
  const ev = EVENTS.find(e => e.id === popup.id); const n = S.nations[popup.tag];
  if (ev && n) ev.options[choice].fx(S, n, makeEffects(S));
}
