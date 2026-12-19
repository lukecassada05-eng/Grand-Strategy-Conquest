// Effect helpers handed to event/mission scripts (the "E" argument).
import { addMod, log, provsOf, atWarWith, setOwner, alive, areaShare, devOf, opinion, atWar, invalidate } from './core.js';
import { takeMandate, news, greatSacrifice, shogunEnd } from './realms.js';
import { integrate, declareWar } from './diplomacy.js';
import { newArmy } from './military.js';
import { newRuler } from './state.js';

export function makeEffects(S) {
  const N = t => (typeof t === 'string' ? S.nations[t] : t);
  const E = {
    gold: (n, a) => { N(n).treasury += a; },
    // rebels of a kind ('pretender', 'peasant', 'separatist' with tag) in the realm's most developed provinces
    rebels: (n, kind, stacks = 2, size = 6, tag) => { const x = N(n); const ids = provsOf(S, x.tag).sort((a, b) => devOf(S.provinces[b]) - devOf(S.provinces[a]));
      for (let k = 0; k < Math.min(stacks, ids.length); k++) newArmy(S, 'REB:' + x.tag, ids[k * 2 % ids.length], Array.from({ length: size }, () => ({ type: 'inf', str: 1000, morale: 2.5 }))).rebel = { type: kind, tag }; },
    disaster: (n, name, fx) => { const x = N(n); x.disaster = { name, fx, since: S.day }; addMod(S, x, name, 2, fx); },
    war: (att, def, cb) => { const A = S.nations[att], D = S.nations[def]; if (!A?.alive || !D?.alive || atWarWith(S, att, def)) return; if (A.truces) delete A.truces[def]; if (D.truces) delete D.truces[att]; declareWar(S, att, def, cb || 'union_claim'); },
    newRuler: (n, stats) => { const x = N(n); const d = x.ruler?.dynasty; x.ruler = newRuler(S, x, S.rng, stats); x.ruler.dynasty = d; },
    unionClaim: (n, target) => { const x = N(n); x.unionClaims = [...new Set([...(x.unionClaims || []), target])]; },
    // create a nation out of an area (it must exist in the nation list), e.g. a city breaking free
    breakaway: (from, tag, area, allyTag) => { const T = S.nations[tag], F = S.nations[from]; if (!T || !F?.alive) return 0; let k = 0;
      for (const id of S.areas[area] || []) { const p = S.provinces[id]; if (p.own === from) { setOwner(S, id, tag); p.cores = [...new Set([...p.cores, tag])]; k++; } }
      if (k) { T.alive = true; if (!S.provinces[T.capital] || S.provinces[T.capital].own !== tag) T.capital = provsOf(S, tag)[0];
        if (allyTag && S.nations[allyTag]?.alive) { T.allies = [...new Set([...(T.allies || []), allyTag])]; S.nations[allyTag].allies = [...new Set([...(S.nations[allyTag].allies || []), tag])]; } }
      return k; },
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
    news: (title, text, tag) => news(S, title, text, tag),
    sacrifice: n => greatSacrifice(S, N(n)),
    endShogunate: () => shogunEnd(S),
    sellProvinces: (from, to, area, n, price) => { const F = S.nations[from], T = S.nations[to]; if (!F?.alive || !T?.alive) return 0; const ids = (S.areas[area] || []).filter(id => S.provinces[id].own === from).slice(0, n); for (const id of ids) { setOwner(S, id, to); S.provinces[id].cores.push(to); } T.treasury -= price; F.treasury += price; return ids.length; },
    unionClaims: (tags) => { for (const t of tags) { const n = S.nations[t]; if (!n?.alive) continue; n.unionClaims = tags.filter(x => x !== t); } },
    moveCapital: (n, area) => { const x = N(n); const id = (S.areas[area] || []).find(i => S.provinces[i].own === x.tag); if (id != null) x.capital = id; },
    endWar: (a, b) => { const w = S.wars.find(w => (w.att.includes(a) && w.def.includes(b)) || (w.att.includes(b) && w.def.includes(a))); if (w) { S.wars = S.wars.filter(x => x !== w); for (const t of [...w.att, ...w.def]) for (const u of [...w.att, ...w.def]) if (S.nations[t]) S.nations[t].truces[u] = S.day + 365 * 5; S._c = null; } },
    giveArea: (from, to, area) => { let k = 0; for (const id of S.areas[area] || []) if (S.provinces[id].own === from && S.nations[to]?.alive) { setOwner(S, id, to); k++; } return k; },
    claimArea: (n, area) => { const x = N(n); for (const id of S.areas[area] || []) { const p = S.provinces[id]; if (p.own !== x.tag && !p.claims.includes(x.tag)) p.claims.push(x.tag); } },
    imperialAuthority: d => { if (S.hre) S.hre.ia = Math.max(0, Math.min(100, S.hre.ia + d)); },
    owns: (n, area, pct = 0.8) => areaShare(S, N(n).tag, area) >= pct,
    isUnionJunior: (junior, senior) => S.nations[junior]?.alive && S.nations[junior].subjectOf === senior && S.nations[junior].subjectType === 'union',
    independence: n => { const x = N(n); const o = x.subjectOf; x.subjectOf = null; x.subjectType = null; log(S, `${x.name} has broken free of ${S.nations[o]?.name}.`, x.tag, true); },
    union: (senior, junior) => { const j = S.nations[junior]; if (!j?.alive || j.tag === S.player) return; j.subjectOf = senior; j.subjectType = 'union'; j.subjectSince = 0; j.allies = []; news(S, 'A Personal Union', `The crowns of ${S.nations[senior].name} and ${j.name} are now worn by one ruler. ${j.name} becomes the junior partner in a personal union under ${S.nations[senior].name}.`, senior); },
    integrate: (o, s) => { if (S.nations[s]?.alive) integrate(S, o, s); },
    rename: (t, name, color) => { const n = S.nations[t]; if (!n) return; log(S, `${n.name} is now known as ${name}.`, t, true); n.name = name; if (color) n.color = color; for (const id of provsOf(S, t)) S.dirty.add(id); S.renamed = (S.renamed || 0) + 1; },
    // The Burgundian inheritance: the heir's husband takes every Burgundian land; France keeps cores on the lands in its own kingdom
    // Burgundy takes in its own personal unions (Brabant, Flanders, Holland...); Nevers goes to France
    absorbUnions: (from) => {
      const B = S.nations[from]; if (!B?.alive) return;
      for (const n of Object.values(S.nations)) if (n.alive && n.subjectOf === from) {
        if (n.tag === 'NEV' && S.nations.FRA?.alive) { for (const id of provsOf(S, n.tag)) { setOwner(S, id, 'FRA'); const q = S.provinces[id]; if (!q.cores.includes('FRA')) q.cores.push('FRA'); } n.alive = false; n.subjectOf = null; continue; }
        if (n.subjectType === 'union') { for (const id of provsOf(S, n.tag)) { setOwner(S, id, from); const q = S.provinces[id]; if (!q.cores.includes(from)) q.cores.push(from); } n.alive = false; n.subjectOf = null; }
      }
      invalidate(S);
    },
    // the Burgundian inheritance: Burgundy absorbs its unions, then passes to the heir in a personal union;
    // the crown named in toB keeps cores on the Burgundian lands inside its kingdom
    inherit: (from, areasA, toA, areasB, toB) => {
      const B = S.nations[from], H = S.nations[toA]; if (!B?.alive || !H?.alive) return;
      E.absorbUnions(from);
      const frenchPart = new Set(areasB.flatMap(a => S.areas[a] || []));
      for (const id of provsOf(S, from)) { const p = S.provinces[id]; if (frenchPart.has(id) && S.nations[toB]?.alive && !p.cores.includes(toB)) p.cores.push(toB); }
      B.subjectOf = toA; B.subjectType = 'union'; B.subjectSince = 0; B.allies = []; B.ruler.dynasty = H.ruler.dynasty; B.heir = null;
      invalidate(S);
      news(S, 'The Burgundian Inheritance', `Mary of Burgundy has married into ${H.name}. Burgundy, now holding the whole of the Low Countries, passes into a personal union under ${H.name}${S.nations[toB]?.alive ? `. ${S.nations[toB].name} refuses to accept it and holds cores on the Burgundian lands within France` : ''}.`, toA);
    },
    reformation: (n, rel) => {
      const centre = n ? S.provinces[n.capital] : S.provinces[S.nations.SAX?.capital || 1];
      if (n) { n.rel = rel; }
      for (const p of S.provinces) if (p && p.k === 'l' && p.r === 'catholic' && Math.hypot(p.ll[0] - centre.ll[0], p.ll[1] - centre.ll[1]) < 3) p.r = rel;
      S.flags.reformation = true; log(S, 'The Protestant Reformation has begun.', n?.tag, true);
    },
  };
  return E;
}
