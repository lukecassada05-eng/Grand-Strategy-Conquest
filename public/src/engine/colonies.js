// Colonial nations, after EU4: once a realm holds five finished colonies in a colonial region on another
// continent, they are handed to a new colonial nation under it (Thirteen Colonies, New Spain, French Canada…).
// Later colonies and conquests of the mother country in that region go to the colonial nation as they are made.
import { alive, provsOf, devOf, setOwner, setCtrl, log, invalidate } from './core.js';
import { makeNation } from './state.js';
import { initStatecraft } from './statecraft.js';

// colonial regions as groups of EU4 regions
export const COLONIAL_REGIONS = {
  canada: { name: 'Canada', regions: ['Canada', 'Hudson Bay'] },
  eastern_america: { name: 'Eastern America', regions: ['Northeast', 'Southeast', 'Great Lakes'] },
  louisiana: { name: 'Louisiana', regions: ['Mississippi', 'Great Plains'] },
  cascadia: { name: 'Cascadia', regions: ['Cascadia'] },
  california: { name: 'California', regions: ['California', 'Rio Grande'] },
  mexico: { name: 'Mexico', regions: ['Mexico', 'Central America'] },
  caribbean: { name: 'the Caribbean', short: 'Caribbean', regions: ['Caribbeans'] },
  colombia: { name: 'Colombia', regions: ['Colombia'] },
  peru: { name: 'Peru', regions: ['Peru', 'Upper Peru'] },
  brazil: { name: 'Brazil', regions: ['Brazil'] },
  la_plata: { name: 'La Plata', regions: ['La Plata'] },
  australia: { name: 'Australia', regions: ['Australia'] },
};

// the names colonial nations take, by the mother country's line
const LINES = [
  { tags: ['CAS', 'SPA', 'ARA', 'LEO', 'GAL'], adj: 'Spanish', names: { caribbean: 'Spanish Cuba', mexico: 'New Spain', colombia: 'New Granada', peru: 'Peru', la_plata: 'La Plata', brazil: 'Spanish Brazil', california: 'Alta California', louisiana: 'Spanish Louisiana', eastern_america: 'Florida', canada: 'Spanish Canada', cascadia: 'Spanish Cascadia', australia: 'Spanish Australia' } },
  { tags: ['ENG', 'GBR'], adj: 'British', names: { eastern_america: 'Thirteen Colonies', canada: 'British Canada', caribbean: 'British West Indies', louisiana: 'British Louisiana', mexico: 'British Mexico', colombia: 'British Guiana', brazil: 'British Brazil', peru: 'British Peru', la_plata: 'British La Plata', california: 'British California', cascadia: 'British Columbia', australia: 'Australia' } },
  { tags: ['FRA'], adj: 'French', names: { canada: 'French Canada', louisiana: 'Louisiana', caribbean: 'French Antilles', colombia: 'French Guiana', brazil: 'France Antarctique', eastern_america: 'French Carolina', mexico: 'French Mexico', australia: 'French Australia' } },
  { tags: ['POR'], adj: 'Portuguese', names: { brazil: 'Brazil', colombia: 'Portuguese Guiana', la_plata: 'Portuguese La Plata', caribbean: 'Portuguese Antilles' } },
  { tags: ['NED', 'HLL', 'HOL'], adj: 'Dutch', names: { eastern_america: 'New Netherland', caribbean: 'Dutch Antilles', colombia: 'Dutch Guiana', brazil: 'Dutch Brazil', australia: 'New Holland' } },
  { tags: ['SWE'], adj: 'Swedish', names: { eastern_america: 'New Sweden' } },
  { tags: ['DAN'], adj: 'Danish', names: { caribbean: 'Danish West Indies' } },
  { tags: ['SCO'], adj: 'Scottish', names: { canada: 'Nova Scotia', colombia: 'Darien' } },
  { tags: ['KUR'], adj: 'Courlander', names: { caribbean: 'Tobago' } },
  { tags: ['VEN'], adj: 'Venetian', names: {} }, { tags: ['GEN'], adj: 'Genoese', names: {} },
  { tags: ['HAB'], adj: 'Austrian', names: {} }, { tags: ['BRA', 'PRU'], adj: 'Prussian', names: {} },
  { tags: ['NOR'], adj: 'Norwegian', names: { canada: 'Vinland' } }, { tags: ['MOS', 'RUS'], adj: 'Russian', names: { cascadia: 'Russian America' } },
];
const lineOf = n => LINES.find(l => l.tags.includes(n.tag));
export function colonyName(n, key) {
  const R = COLONIAL_REGIONS[key], L = lineOf(n);
  if (L?.names[key]) return L.names[key];
  return `${L ? L.adj : n.name} ${R.short || R.name}`;
}

const CITIES = 5;

// province → colonial region, and each region's continent (cached; _ is not saved)
function regionMap(S) {
  if (S._colReg) return S._colReg;
  const of = {}, cont = {};
  const contOf = id => { for (const [k, ids] of Object.entries(S.areas)) if (k.startsWith('c:') && ids.includes(id)) return k; return null; };
  for (const [key, R] of Object.entries(COLONIAL_REGIONS)) {
    const ids = R.regions.flatMap(r => S.areas['r:' + r] || []); for (const id of ids) of[id] = key;
    const votes = {}; for (const id of ids.slice(0, 40)) { const c = contOf(id); if (c) votes[c] = (votes[c] || 0) + 1; }
    cont[key] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }
  const capCont = {}; // continent of a capital, looked up on demand
  return (S._colReg = { of, cont, contOf: id => (capCont[id] ??= contOf(id)) });
}

function tint(hex, k) { const v = parseInt((hex || '#888888').slice(1), 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255;
  const mix = (c, i) => Math.round(c * (1 - 0.35) + (((k * (i + 3) * 67) % 200) + 40) * 0.35); return '#' + [mix(r, 0), mix(g, 1), mix(b, 2)].map(x => x.toString(16).padStart(2, '0')).join(''); }

function newTag(S) { for (let i = 0; i < 1000; i++) { const t = 'C' + String(i).padStart(2, '0'); if (!S.nations[t]) return t; } return 'C' + Math.floor(S.rng() * 1e6); }

function found(S, M, key, ids) {
  const tag = newTag(S), cap = ids.slice().sort((a, b) => devOf(S.provinces[b]) - devOf(S.provinces[a]))[0];
  const n = makeNation(S, { tag, name: colonyName(M, key), color: tint(M.color, Object.keys(COLONIAL_REGIONS).indexOf(key) + 1), capital: cap, rel: M.rel, gov: 'monarchy' });
  Object.assign(n, { subjectOf: M.tag, subjectType: 'colony', subjectSince: 0, colonyOf: key, culture: M.culture, techGroup: M.techGroup, tech: { ...M.tech }, colonialFrom: S.date.y, treasury: 25, manpower: 2000, stab: 1, inst: [...(M.inst || [])] });
  n.ruler.dynasty = M.ruler?.dynasty || n.ruler.dynasty;
  initStatecraft(n);
  S.nations[tag] = n;
  return n;
}

function hand(S, M, C, ids) {
  for (const id of ids) { const p = S.provinces[id]; setOwner(S, id, C.tag); setCtrl(S, id, C.tag); if (!p.cores.includes(C.tag)) p.cores.push(C.tag); }
  invalidate(S);
}

// run every few months: found colonial nations and pass new colonies on to them
export function coloniesMonth(S) {
  const R = regionMap(S);
  const byKey = new Map(); // mother → region → colonial nation
  for (const c of alive(S)) if (c.subjectType === 'colony' && c.colonyOf) byKey.set(c.subjectOf + ':' + c.colonyOf, c);
  for (const M of alive(S)) {
    if (M.subjectType === 'colony') continue;
    const home = R.contOf(M.capital), held = {};
    for (const id of provsOf(S, M.tag)) { const key = R.of[id], p = S.provinces[id]; if (!key || p.colony || R.cont[key] === home || p.ctrl !== M.tag) continue; (held[key] ||= []).push(id); }
    for (const [key, ids] of Object.entries(held)) {
      if (ids.includes(M.capital)) continue;
      let C = byKey.get(M.tag + ':' + key);
      if (!C) { if (ids.length < CITIES) continue;
        if (S.wars.some(w => (w.att.includes(M.tag) || w.def.includes(M.tag)) && ids.some(id => S.provinces[id].siege))) continue;
        C = found(S, M, key, ids); byKey.set(M.tag + ':' + key, C);
        hand(S, M, C, ids);
        // the new colonial nation stands with its mother country in her wars
        for (const w of S.wars) { const side = w.att.includes(M.tag) ? 'att' : w.def.includes(M.tag) ? 'def' : null; if (side) w[side].push(C.tag); }
        log(S, `${M.name}'s colonies in ${COLONIAL_REGIONS[key].name} are organised as the colonial nation of ${C.name}.`, M.tag, true);
        if (M.tag === S.player) S.popups.push({ type: 'info', title: `The Colony of ${C.name}`, text: `Our ${ids.length} colonies in ${COLONIAL_REGIONS[key].name} are now governed as ${C.name}, a colonial nation under our crown. It pays us tariffs, fights in our wars and settles the region on its own; new colonies we found there will join it.` });
        continue; }
      hand(S, M, C, ids);
    }
  }
}
