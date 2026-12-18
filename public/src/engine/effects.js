// Effect helpers handed to event/mission scripts (the "E" argument).
import { addMod, log, provsOf, atWarWith, setOwner, alive, areaShare, devOf, opinion, atWar } from './core.js';
import { takeMandate } from './realms.js';
import { integrate } from './diplomacy.js';

export function makeEffects(S) {
  const N = t => (typeof t === 'string' ? S.nations[t] : t);
  return {
    gold: (n, a) => { N(n).treasury += a; },
    prestige: (n, a) => { const x = N(n); x.prestige = Math.max(-100, Math.min(100, x.prestige + a)); },
    stab: (n, a) => { const x = N(n); x.stab = Math.max(-3, Math.min(3, x.stab + a)); },
    points: (n, c, a) => { N(n).pts[c] = Math.min(999, N(n).pts[c] + a); },
    manpower: (n, frac) => { const x = N(n); x.manpower = Math.max(0, x.manpower * (1 + frac)); },
    mod: (n, name, months, fx) => addMod(S, N(n), name, months, fx),
    income: n => Math.max(1, N(n).income?.gross || 1),
    dev: n => N(n).dev,
    loan: (n, rate) => { const x = N(n); const amt = Math.max(100, Math.round((x.income?.gross || 5) * 12)); x.loans.push({ amt, rate }); x.treasury += amt; },
    devCapital: (n, a) => { const p = S.provinces[N(n).capital]; p.d[1] = Math.max(1, p.d[1] + a); },
    exists: t => !!S.nations[t]?.alive,
    atWarWith: (a, b) => atWarWith(S, a, b),
    atWar: n => atWar(S, N(n).tag),
    opinion: (a, b) => opinion(S, a, b),
    takeMandate: n => takeMandate(S, N(n)),
    moveCapital: (n, area) => { const x = N(n); const id = (S.areas[area] || []).find(i => S.provinces[i].own === x.tag); if (id != null) x.capital = id; },
    endWar: (a, b) => { const w = S.wars.find(w => (w.att.includes(a) && w.def.includes(b)) || (w.att.includes(b) && w.def.includes(a))); if (w) { S.wars = S.wars.filter(x => x !== w); for (const t of [...w.att, ...w.def]) for (const u of [...w.att, ...w.def]) if (S.nations[t]) S.nations[t].truces[u] = S.day + 365 * 5; S._c = null; } },
    claimArea: (n, area) => { const x = N(n); for (const id of S.areas[area] || []) { const p = S.provinces[id]; if (p.own !== x.tag && !p.claims.includes(x.tag)) p.claims.push(x.tag); } },
    imperialAuthority: d => { if (S.hre) S.hre.ia = Math.max(0, Math.min(100, S.hre.ia + d)); },
    owns: (n, area, pct = 0.8) => areaShare(S, N(n).tag, area) >= pct,
    isUnionJunior: (junior, senior) => S.nations[junior]?.alive && S.nations[junior].subjectOf === senior && S.nations[junior].subjectType === 'union',
    independence: n => { const x = N(n); const o = x.subjectOf; x.subjectOf = null; x.subjectType = null; log(S, `${x.name} has broken free of ${S.nations[o]?.name}.`, x.tag, true); },
    union: (senior, junior) => { const j = S.nations[junior]; if (!j?.alive || j.tag === S.player) return; j.subjectOf = senior; j.subjectType = 'union'; j.subjectSince = 0; log(S, `${S.nations[senior].name} and ${j.name} are joined in a personal union.`, senior, true); },
    integrate: (o, s) => { if (S.nations[s]?.alive) integrate(S, o, s); },
    rename: (t, name, color) => { const n = S.nations[t]; if (!n) return; log(S, `${n.name} is now known as ${name}.`, t, true); n.name = name; if (color) n.color = color; for (const id of provsOf(S, t)) S.dirty.add(id); S.renamed = (S.renamed || 0) + 1; },
    inherit: (from, areasA, toA, areasB, toB) => {
      for (const [areas, to] of [[areasA, toA], [areasB, toB]]) {
        if (!S.nations[to]?.alive) continue;
        for (const a of areas) for (const id of S.areas[a] || []) if (S.provinces[id].own === from) setOwner(S, id, to);
      }
      log(S, `The Burgundian inheritance has been divided.`, toA, true);
    },
    reformation: (n, rel) => {
      const centre = n ? S.provinces[n.capital] : S.provinces[S.nations.SAX?.capital || 1];
      if (n) { n.rel = rel; }
      for (const p of S.provinces) if (p && p.k === 'l' && p.r === 'catholic' && Math.hypot(p.ll[0] - centre.ll[0], p.ll[1] - centre.ll[1]) < 3) p.r = rel;
      S.flags.reformation = true; log(S, 'The Protestant Reformation has begun.', n?.tag, true);
    },
  };
}
