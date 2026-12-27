// Event engine. Player events become popups (game pauses); AI picks by weight.
import { EVENTS as BASE } from '../data/events.js';
import { RANDOM_EVENTS } from '../data/events_random.js';
import { MORE_EVENTS } from '../data/events_more.js';
// the reference's random events replace the older generic ones of the same kind
const REPLACED = new Set(['harvest', 'plague', 'comet', 'scandal']);
export const EVENTS = [...BASE.filter(e => !REPLACED.has(e.id)), ...RANDOM_EVENTS, ...MORE_EVENTS];
const tagHash = t => [...t].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
function pulse(S, n, kind) {
  const pool = EVENTS.filter(ev => ev.pulse === kind && (!ev.group || (n.ideas?.groups || []).some(g => ev.group.includes(g.id) && g.taken > 0)) && (!ev.trigger || ev.trigger(S, n, E)));
  const w = pool.map(ev => (ev.weight ?? 1) * (kind === 'five' ? Math.max(1, ...(n.ideas?.groups || []).filter(g => ev.group.includes(g.id)).map(g => g.taken)) : 1));
  let r = S.rng() * w.reduce((a, b) => a + b, 0); for (let k = 0; k < pool.length; k++) if ((r -= w[k]) <= 0) return fire(S, pool[k], n);
}
import { alive } from './core.js';
import { makeEffects } from './effects.js';

let E = null;
export function eventsMonth(S) {
  E = E || makeEffects(S); E = makeEffects(S);
  // pulses: every 2 years (60% of the time an event from the bi-yearly pool), every 5 years an idea group event
  const m = S.date.y * 12 + S.date.m;
  for (const n of alive(S)) { const h = tagHash(n.tag);
    if ((m + h) % 24 === 0 && S.rng() < 0.6) pulse(S, n, 'bi');
    if ((m + h) % 60 === 30 && n.ideas?.groups?.some(g => g.taken > 0)) pulse(S, n, 'five');
    if ((m + h) % 36 === 12 && S.rng() < 0.7) pulse(S, n, 'prov'); // a province event about every three to four years
    if (S.rng() < 1 / 36 && S.wars.some(w => w.att.includes(n.tag) || w.def.includes(n.tag))) pulse(S, n, 'war'); }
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
    if (ev.pulse) continue;
    for (const n of alive(S)) {
      if (ev.who && !ev.who.includes(n.tag)) continue;
      if (S.rng() >= 1 / ev.mtth) continue;
      if (ev.trigger && !ev.trigger(S, n, E)) continue;
      fire(S, ev, n);
    }
  }
}
function fire(S, ev, n) {
  // province events pick their province first; it is passed to the text and to each option
  const pid = ev.pick ? ev.pick(S, n) : null; if (ev.pick && pid == null) return;
  const P = pid != null ? S.provinces[pid] : null, text = typeof ev.text === 'function' ? ev.text(S, n, P) : ev.text;
  if (n.tag === S.player) { S.popups.push({ type: 'event', id: ev.id, tag: n.tag, title: ev.title, text, prov: pid, options: ev.options.map(o => o.t) }); return; }
  const w = ev.options.map(o => o.ai ?? 1), tot = w.reduce((a, b) => a + b, 0); let r = S.rng() * tot, k = 0;
  for (; k < w.length - 1; k++) if ((r -= w[k]) <= 0) break;
  ev.options[k].fx(S, n, makeEffects(S), P);
}
export function resolveEvent(S, popup, choice) {
  const ev = EVENTS.find(e => e.id === popup.id); const n = S.nations[popup.tag];
  const P = popup.prov != null ? S.provinces[popup.prov] : null;
  if (ev && n && (!ev.pick || (P && P.own === n.tag))) ev.options[choice].fx(S, n, makeEffects(S), P);
}
