// Great institutions of the world: the Holy Roman Empire, the Papacy, the Mandate of Heaven,
// and what happens when rebels win (pretenders take the throne, separatists break away).
import { electorVotesFor } from './diplomacy.js';
import { integrate } from './diplomacy.js';
import { alive, log, addMod, provsOf, devOf, setOwner, setCtrl, atWar, atWarWith, opinion, invalidate, areaShare, isLand, mod } from './core.js';
import { newRuler } from './state.js';

// ================= Holy Roman Empire =================
export const HRE_REFORMS = [
  { id: 'diet', name: 'Imperial Diet', text: 'Members: unrest −1. Emperor: diplomatic reputation +1.', member: { unrest: -1 }, emperor: { diploRep: 1 } },
  { id: 'penny', name: 'Common Penny', text: 'Emperor: tax income +10%, force limit +5.', emperor: { tax: 0.1, forceLimit: 5 } },
  { id: 'court', name: 'Imperial Chamber Court', text: 'Members: stability cost −10%. Princes may no longer seize each other\'s land without the Emperor.', member: { stabCost: -0.1 } },
  { id: 'peace', name: 'Perpetual Public Peace', text: 'Members can no longer declare war on each other.', member: { unrest: -1 } },
  { id: 'circles', name: 'Imperial Circles', text: 'Members: manpower +10%. Emperor: force limit +10.', member: { manpower: 0.1 }, emperor: { forceLimit: 10 } },
  { id: 'hereditary', name: 'Hereditary Emperorship', text: 'The imperial title no longer goes to election; it stays with the current dynasty.', emperor: { prestigeYearly: 1 } },
  { id: 'revoke', name: 'Revoke the Privilegia', text: 'Every prince becomes a vassal of the Emperor, taking no diplomatic slots.', emperor: { morale: 0.1 } },
  { id: 'renovatio', name: 'Renovatio Imperii', text: 'The vassal princes can all be annexed (each one over time, like any subject): the Empire becomes one realm.', emperor: { govCap: 0.1, morale: 0.1 } },
];
export const hreMembers = S => alive(S).filter(n => n.hre);
export const emperorOf = S => alive(S).find(n => n.emperor);
export const hreHas = (S, id) => S.hre?.reforms.includes(id);

export function hreMonth(S) {
  S.hre ||= { ia: 30, reforms: [] };
  if (S.hre.dissolved) return;
  const emp = emperorOf(S), mem = hreMembers(S);
  if (!emp) return;
  if (S.date.m === 1 || !S.hre.votes) electorVotesFor(S);   // electors weigh their votes each year
  // imperial authority: grows in peace, shrinks when princes fight each other or the Emperor is not Catholic
  // IA gainers (reference): many princes, free cities; losers: heretic princes, foreigners holding imperial land
  const free = mem.filter(m => m.gov === 'republic' && provsOf(S, m.tag).length <= 1).length;
  const heretics = mem.filter(m => m.rel !== emp.rel).length;
  let foreign = 0; for (const p of S.provinces) if (p && p.hreLand && p.own && !S.nations[p.own]?.hre) foreign++;
  // slow by design: roughly +1.2 to +1.6 a year in a calm Empire, so a reform takes decades
  let d = (0.09 + Math.min(0.04, mem.length * 0.0005) + free * 0.005) * (1 + mod(emp, 'iaGrowth')) - Math.min(0.08, heretics * 0.006) - Math.min(0.08, foreign * 0.004);
  let iw = 0; for (const w of S.wars) if (w.att.some(t => S.nations[t]?.hre) && w.def.some(t => S.nations[t]?.hre)) iw++;
  d -= Math.min(0.2, iw * 0.05);
  if (emp.rel !== 'catholic') d -= 0.1;
  S.hre.ia = Math.max(0, Math.min(100, S.hre.ia + d));
  // effects of passed reforms (refreshed each month as membership changes)
  // the Emperor (reference): per member state +2% tax, +500 manpower and +0.5 land force limit; per free city a
  // further +1% tax and +250 manpower; +10% spy network construction; Empire rank (+400 governing capacity, see rank.js)
  const m = mem.length, fxM = {}, fxE = { tax: 0.02 * m + 0.01 * free, manpowerFlat: 500 * m + 250 * free, forceLimit: Math.round(m / 2), spyNetwork: 0.1, diploRep: 1, prestigeYearly: 1, iaGrowth: 0 };
  for (const id of S.hre.reforms) { const r = HRE_REFORMS.find(x => x.id === id); for (const [k, v] of Object.entries(r.member || {})) fxM[k] = (fxM[k] || 0) + v; for (const [k, v] of Object.entries(r.emperor || {})) fxE[k] = (fxE[k] || 0) + v; }
  for (const n of mem) if (Object.keys(fxM).length) addMod(S, n, 'Imperial Reforms', 2, fxM);
  addMod(S, emp, 'Holy Roman Emperor', 2, fxE);
  // the AI Emperor pushes reforms when it can
  if (emp.tag !== S.player && S.hre.ia >= reformCost(S) && S.rng() < 0.1) passReform(S, emp);
}
export function passReform(S, n) {
  const h = S.hre; if (!n?.emperor) return 'Only the Emperor can propose reforms';
  const next = HRE_REFORMS[h.reforms.length]; if (!next) return 'All reforms passed';
  const cost = reformCost(S); if (h.ia < cost) return `Needs ${cost} imperial authority`;
  if (h.lastReform != null && S.day - h.lastReform < 365 * 10) return 'The Diet will not take up another reform within 10 years of the last';
  const v = electorVotes(S); if (v.yes * 2 <= v.total) return `Only ${v.yes} of ${v.total} electors would vote for it (each needs opinion of the Emperor of 50+, or to be his ally, subject or kin)`;
  h.ia -= cost; h.reforms.push(next.id); h.lastReform = S.day;
  news(S, 'Imperial Reform', `The Imperial Diet has passed the ${next.name}. ${next.text}`, n.tag);
  if (next.id === 'revoke') { for (const m of hreMembers(S)) if (m.tag !== n.tag && !m.subjectOf) { m.subjectOf = n.tag; m.subjectType = 'vassal'; m.subjectSince = 0; m.imperialVassal = true; } h.dissolved = false; invalidate(S); }
  if (next.id === 'renovatio') { for (const m of hreMembers(S)) if (m.tag !== n.tag && m.subjectOf === n.tag) { m.subjectType = 'vassal'; m.subjectSince = Math.max(m.subjectSince || 0, 10); } h.unified = true; h.renovatio = S.day; invalidate(S); }
  return null;
}
// later reforms cost more authority: 50, 55, 60 ... 85
export const reformCost = S => 50 + 5 * (S.hre?.reforms.length || 0);
// electors vote for a reform if they like the Emperor, are allied, married or his subjects; the Emperor's own vote counts
export function electorVotes(S) {
  const emp = emperorOf(S), el = alive(S).filter(n => n.elector && n.hre); let yes = 0; const who = [];
  for (const e of el) { const y = e.tag === emp?.tag || e.subjectOf === emp?.tag || emp?.allies.includes(e.tag) || emp?.marriages?.includes(e.tag) || opinion(S, e.tag, emp?.tag) >= 50; if (y) yes++; who.push([e.tag, y]); }
  return { yes, total: el.length, who };
}
export const hreNextReform = S => HRE_REFORMS[S.hre?.reforms.length || 0];
// Emperor: after a death, elect (unless hereditary)
export function hreSuccession(S) { return !hreHas(S, 'hereditary'); }
// princes of the Empire may not fight each other once the Public Peace passes
export const hreForbidsWar = (S, a, b) => hreHas(S, 'peace') && S.nations[a]?.hre && S.nations[b]?.hre;

// ================= Papacy =================
export function papacyMonth(S) {
  S.papacy ||= { controller: S.nations.PAP?.alive ? 'PAP' : null, inf: {}, curia: 0 };
  const P = S.papacy;
  const cath = alive(S).filter(n => n.rel === 'catholic' && !n.subjectOf);
  for (const n of cath) P.inf[n.tag] = (P.inf[n.tag] || 0) * 0.99 + (mod(n, 'papalInfluence') / 12 + 0.05 + Math.min(1, n.dev / 400) + Math.max(0, n.prestige) / 300 + (n.tag === 'PAP' ? 0.4 : 0));
  // the AI invests in the curia when rich
  for (const n of cath) if (n.tag !== S.player && n.treasury > 300 && S.rng() < 0.02) investCuria(S, n);
  if (S.date.m === 1) {
    let best = null, bv = 0; for (const n of cath) { const v = P.inf[n.tag] || 0; if (v > bv) { bv = v; best = n.tag; } }
    if (best && best !== P.controller) { const first = !P.controller || S.day - (P.since || 0) < 365 * 6; P.controller = best; P.since = S.day; if (!first) news(S, 'A New Pope', `The conclave in Rome has elected a new Pope, a candidate backed by ${S.nations[best].name}. ${S.nations[best].name} now controls the Curia.`, best); }
  }
  const c = S.nations[P.controller]; if (c?.alive && c.rel === 'catholic') addMod(S, c, 'Curia Controller', 2, { diploRep: 1, prestigeYearly: 1, ae: -0.2, advisorCost: -0.1, techCost: -0.05, stabCost: -0.1 });
  for (const n of alive(S)) if (n.excommunicated && S.day > n.excommunicated) { n.excommunicated = 0; if (n.tag === S.player) log(S, 'The excommunication has been lifted.', n.tag); }
}
export function investCuria(S, n) {
  if (n.rel !== 'catholic') return 'Only Catholic realms have a voice in the Curia';
  if (n.treasury < 50) return 'Needs 50 ducats';
  n.treasury -= 50; S.papacy.inf[n.tag] = (S.papacy.inf[n.tag] || 0) + 10; S.papacy.curia += 50; return null;
}
export function excommunicate(S, n, tag) {
  const T = S.nations[tag], P = S.papacy;
  if (P.controller !== n.tag) return 'Only the Papal controller can ask for this';
  if (T.rel !== 'catholic') return `${T.name} is not Catholic`;
  if ((P.inf[n.tag] || 0) < 100) return 'Needs 100 papal influence';
  P.inf[n.tag] -= 100; T.excommunicated = S.day + 365 * 10;
  addMod(S, T, 'Excommunicated', 120, { stabCost: 0.5, diploRep: -2, unrest: 1 });
  log(S, `The Pope has excommunicated ${T.name}.`, tag, true); return null;
}
// opinion hook used by core.opinion
export const papalOpinion = (A, B) => (B.excommunicated && A.rel === 'catholic' ? -40 : 0);

// ================= Mandate of Heaven =================
export function mandateMonth(S) {
  S.celestial ||= { tag: 'MNG', mandate: 80 };
  const C = S.celestial; let e = S.nations[C.tag];
  // a realm holding Beijing and most of the north takes the throne if the Emperor has lost it
  if (!e?.alive || areaShare(S, C.tag, 'beijing') < 0.3) {
    const claimant = alive(S).filter(n => areaShare(S, n.tag, 'beijing') >= 0.6).sort((a, b) => b.dev - a.dev)[0];
    if (claimant && claimant.tag !== C.tag) return takeMandate(S, claimant);
    if (!e?.alive) return;
  }
  let d = 0.05 + mod(e, 'mandateGrowth') * 0.5 + 0.04 * e.stab + (atWar(S, e.tag) ? -0.02 : 0.05) - e.loans.length * 0.03 - Math.max(0, e.warExhaustion - 5) * 0.03;
  let occ = 0; for (const id of provsOf(S, e.tag)) if (S.provinces[id].ctrl !== e.tag) occ++; d -= Math.min(0.3, occ * 0.015);
  C.mandate = Math.max(0, Math.min(100, C.mandate + d));
  const m = C.mandate;
  // below 50: +50% damage taken, −50% manpower (reference/eu4_diplomacy_religions_hre_policies.Rmd)
  addMod(S, e, 'Mandate of Heaven', 2, m >= 50 ? { stabCost: -(m - 50) / 250, tax: (m - 50) / 500, production: (m - 50) / 500, manpower: (m - 50) / 500, unrest: -1 } : { unrest: (50 - m) / 15, stabCost: (50 - m) / 120, damageTaken: 0.5, manpower: -0.5 });
}
export function takeMandate(S, n) {
  const C = S.celestial; const old = S.nations[C.tag];
  C.tag = n.tag; C.mandate = 60;
  news(S, 'The Mandate of Heaven', `${n.name} has claimed the Mandate of Heaven${old ? ` from ${old.name}` : ''}. A new dynasty sits on the Dragon Throne.`, n.tag);
  if (n.tag === S.player) S.popups.push({ type: 'info', title: 'Mandate of Heaven', text: 'Heaven has passed its Mandate to our dynasty. We are now the Emperor of China.' });
}

// ================= rebels =================
// Called when a revolt spawns: decides who the rebels fight for.
export function rebelKind(S, p) {
  const n = S.nations[p.own];
  // separatists: land taken within the last 40 years still remembers its old realm
  const recent = p.orig && p.orig !== p.own && S.nations[p.orig] && S.day - (p.since || 0) < 365 * 40 && !p.cores.includes(p.own); // only land not yet cored
  if (recent && S.rng() < (S.nations[p.orig].alive ? 0.3 : 0.6)) return { type: 'separatist', tag: p.orig };
  if (n && (n.stab < 0 || n.gov === 'monarchy' && S.rng() < 0.5)) return { type: 'pretender' };
  return { type: 'peasant' };
}
export function rebelsMonth(S) {
  const held = new Map(); // owner -> {dev, capital, provs[]}
  for (const p of S.provinces) if (isLand(p) && p.own && typeof p.ctrl === 'string' && p.ctrl.startsWith('REB')) {
    const h = held.get(p.own) || { dev: 0, cap: false, provs: [] }; h.dev += devOf(p); h.provs.push(p); if (S.nations[p.own]?.capital === p.id) h.cap = true; held.set(p.own, h);
  }
  for (const [tag, h] of held) {
    const n = S.nations[tag]; if (!n?.alive) continue;
    const share = h.dev / Math.max(1, n.dev);
    // separatists: provinces held for a year declare for their old realm
    const sep = h.provs.filter(p => p.revolt?.type === 'separatist' && (p.rebelMonths || 0) >= 12);
    const byTag = new Map(); for (const p of sep) (byTag.get(p.revolt.tag) || byTag.set(p.revolt.tag, []).get(p.revolt.tag)).push(p);
    for (const [rt, ps] of byTag) releaseSeparatists(S, n, rt, ps);
    // pretenders (and peasants with the capital) win when they hold the capital or a third of the realm for half a year
    // rebels win by holding the capital and a quarter of the realm for a year, or half the realm for six months
    const held = m => h.provs.some(p => p.revolt?.type !== 'separatist' && (p.rebelMonths || 0) >= m);
    const won = (held(12) && h.cap && share >= 0.25) || (held(6) && share >= 0.5);
    if (won) rebelsWin(S, n, h);
  }
}
function releaseSeparatists(S, from, tag, ps) {
  const T = S.nations[tag];
  for (const p of ps) { setOwner(S, p.id, tag); setCtrl(S, p.id, tag); p.rebelMonths = 0; p.revolt = null; }
  if (!T.alive) { T.alive = true; T.capital = ps[0].id; T.treasury = 30; T.stab = 1; T.loans = []; T.allies = []; T.rivals = []; T.subjectOf = null; T.subjectType = null; T.manpower = 3000; T.ruler = newRuler(S, T); }
  for (const a of Object.values(S.armies)) if (a.owner === 'REB:' + from.tag && ps.some(p => p.id === a.loc)) { a.owner = tag; }
  from.truces[tag] = S.day + 365 * 5; T.truces[from.tag] = S.day + 365 * 5;
  invalidate(S);
  log(S, `Separatists in ${ps.map(p => p.name).slice(0, 3).join(', ')} have broken away from ${from.name}: ${T.name} is free again.`, from.tag, true);
  if (from.tag === S.player) S.popups.push({ type: 'info', title: 'Separatists Break Away', text: `${T.name} has declared independence, taking ${ps.length} province${ps.length > 1 ? 's' : ''} with it.` });
}
function rebelsWin(S, n, h) {
  for (const p of h.provs) { if (p.revolt?.type === 'separatist') continue; setCtrl(S, p.id, n.tag); p.rebelMonths = 0; p.revolt = null; }
  for (const a of Object.values(S.armies)) if (a.owner === 'REB:' + n.tag) delete S.armies[a.id];
  const old = n.ruler.name;
  n.ruler = newRuler(S, n); n.ruler.dynasty = `${n.name}-${n.ruler.name}`; n.heir = null; n.stab = 1; n.prestige = Math.max(-100, n.prestige - 20);
  n.estates && Object.values(n.estates).forEach(e => { e.loyalty = Math.min(100, e.loyalty + 10); });
  log(S, `Rebels have triumphed in ${n.name}: ${old} is deposed and the pretender ${n.ruler.name} takes the throne.`, n.tag, true);
  if (n.tag === S.player) S.popups.push({ type: 'info', title: 'The Pretender Triumphs', text: `The rebels have won. ${old} has been deposed and ${n.ruler.name} (${n.ruler.adm}/${n.ruler.dip}/${n.ruler.mil}) now rules. Stability is reset to 1.` });
  invalidate(S);
}

// ================= Shogunate =================
// Every Japanese clan is a daimyo under the Shogun. Unlike the Empire there is no diet: the daimyos wage
// war on each other freely once the Shogun's authority is low, owe him a share of their taxes while it is high,
// and whoever holds Kyoto when the Shogun loses it can claim the title.
const inJapan = (S, n) => { const p = S.provinces[n.capital]; return p && p.ll[0] > 128.5 && p.ll[0] < 146 && p.ll[1] > 30 && p.ll[1] < 42 && n.gov !== 'tribal'; };
export const daimyos = S => alive(S).filter(n => n.daimyo === S.shogun?.tag && n.tag !== S.shogun?.tag);
export function shogunInit(S) {
  // the EU4 data names the Shogun as the overlord of the daimyos; otherwise the Ashikaga
  const N = S._eu4?.nations || {};
  const fromData = Object.values(N).find(d => d.subjectType === 'daimyo' && S.nations[d.overlord]?.alive)?.overlord;
  const sh = fromData || ['ASH', 'ASK'].find(t => S.nations[t]?.alive); if (!sh) return;
  S.shogun = { tag: sh, authority: 35 }; // the Sengoku: a weak shogun, daimyos at each other's throats
  for (const n of alive(S)) if (n.tag !== sh && (N[n.tag]?.subjectType === 'daimyo' && N[n.tag].overlord === sh || !fromData && inJapan(S, n))) n.daimyo = sh;
  S.nations[sh].shogunate = true;
}
export function shogunMonth(S) {
  const G = S.shogun; if (!G || G.unified) return;
  let sh = S.nations[G.tag];
  // Kyoto lost: a daimyo holding it takes the shogunate
  if (!sh?.alive || areaShare(S, G.tag, 'kyoto') < 0.5) {
    const c = daimyos(S).filter(n => areaShare(S, n.tag, 'kyoto') >= 0.6).sort((a, b) => b.dev - a.dev)[0];
    if (c) { const old = sh?.name; for (const n of alive(S)) if (n.daimyo === G.tag || n.tag === G.tag) n.daimyo = c.tag; c.daimyo = null; G.tag = c.tag; G.authority = 50; sh = c;
      news(S, 'A New Shogun', `${c.name} has taken Kyoto${old ? ` from ${old}` : ''} and claims the title of Shogun. The daimyos of Japan now answer to them.`, c.tag); }
    if (!sh?.alive) return;
  }
  const mem = daimyos(S);
  let warring = 0; for (const w of S.wars) if (w.att.some(t => S.nations[t]?.daimyo === G.tag) && w.def.some(t => S.nations[t]?.daimyo === G.tag)) warring++;
  G.authority = Math.max(0, Math.min(100, G.authority + 0.04 + sh.stab * 0.02 - warring * 0.05));
  // tribute while authority holds; loyal daimyos follow the Shogun to war
  if (G.authority >= 50) for (const n of mem) { const t = (n.income?.tax || 0) * 0.05; n.treasury -= t; sh.treasury += t; }
  addMod(S, sh, 'Shogun', 2, { prestigeYearly: 1, diploRep: G.authority >= 50 ? 1 : 0, unrest: G.authority < 30 ? 1 : 0 });
}
// daimyos keep the peace among themselves while the Shogun is strong
export const shogunForbidsWar = (S, a, b) => { const G = S.shogun; if (!G || G.unified) return false; const A = S.nations[a], B = S.nations[b]; return G.authority >= 80 && ((A?.daimyo === G.tag && (B?.daimyo === G.tag || b === G.tag)) || (B?.daimyo === G.tag && a === G.tag)); };
export function shogunEnd(S) { if (S.shogun) S.shogun.unified = true; for (const n of Object.values(S.nations)) n.daimyo = null; }

// ================= Aztec doom =================
// The Mexica must feed the gods. Doom rises every month; sacrifices and conquest lower it; at 100 the realm falls into crisis.
export function doomMonth(S) {
  S.doom ||= {}; const n = S.nations.AZT;
  if (!n?.alive || n.rel === 'catholic') { delete S.doom.AZT; return; }
  if (S.doom.AZT === undefined) { S.doom.AZT = 20; n.flowerWars = true; }
  S.doom.AZT = Math.min(100, S.doom.AZT + 0.3 + (n.stab < 0 ? 0.2 : 0));
  const d = S.doom.AZT;
  if (d >= 50) addMod(S, n, 'Doom', 2, { unrest: (d - 50) / 20, stabCost: (d - 50) / 100 });
  if (d >= 100) {
    S.doom.AZT = 40; n.stab = Math.max(-3, n.stab - 3); n.prestige -= 20;
    addMod(S, n, 'Wrath of the Gods', 60, { unrest: 3, tax: -0.25, manpower: -0.2 });
    if (n.tag === S.player) S.popups.push({ type: 'info', title: 'The Fifth Sun Darkens', text: 'Doom has overwhelmed the realm. The priests proclaim the gods unfed; the people despair and the nobles turn on each other. Stability −3.' });
    log(S, 'Doom has overwhelmed the Mexica.', n.tag, true);
  }
  // the AI holds a great sacrifice when doom runs high
  if (n.tag !== S.player && d > 70 && n.manpower > n.maxManpower * 0.3) greatSacrifice(S, n);
}
export function greatSacrifice(S, n) {
  if (S.doom?.[n.tag] === undefined) return 'Only the Mexica practise this';
  if ((n.lastSacrifice || -1e9) + 365 * 5 > S.day) return 'The priests ask us to wait (once every 5 years)';
  if (n.manpower < n.maxManpower * 0.2) return 'Not enough captives: needs 20% of our manpower';
  n.manpower -= n.maxManpower * 0.2; n.lastSacrifice = S.day; S.doom[n.tag] = Math.max(0, S.doom[n.tag] - 25); n.prestige = Math.min(100, n.prestige + 5);
  return null;
}
// a battle won by the Mexica feeds the gods
export function doomVictory(S, tag) { if (S.doom?.[tag] !== undefined) S.doom[tag] = Math.max(0, S.doom[tag] - 3); }

// ================= news: global pop-ups for events every ruler hears about =================
export function news(S, title, text, tag) {
  log(S, text, tag, true);
  if (S.player && S.nations[S.player]?.alive && !(S.muteNews)) S.popups.push({ type: 'info', title, text, news: true });
}

// papal favours bought with influence (20 years each), or instant stability
export const PAPAL_BUFFS = [['usury', 'Usury Forgiven', { inflationReduction: 0.1, interest: -0.0025 }], ['taxes', 'Sanction for Increased Taxes', { tax: 0.15, buildCost: -0.1 }],
  ['war', 'Sanction of War', { reinforce: 0.15, upkeep: -0.05 }], ['dynasty', 'Sanction for our Dynasty', { improveRelations: 0.1, stabCost: -0.05 }]];
export function papalBuff(S, n, id) {
  const P = S.papacy; if (!P || n.rel !== 'catholic') return 'Only Catholic realms deal with the Curia';
  const cost = id === 'stab' ? 50 : 30; if ((P.inf[n.tag] || 0) < cost) return `Needs ${cost} papal influence`;
  if (id === 'stab') { if (n.stab >= 3) return 'Stability is at its maximum'; n.stab++; }
  else { const b = PAPAL_BUFFS.find(x => x[0] === id); if (!b) return 'Unknown favour'; addMod(S, n, b[1], 240, b[2]); }
  P.inf[n.tag] -= cost; return null;
}

// Dismantle the HRE: hold the Emperor's capital and every elector's capital that is not our ally
export function canDismantle(S, n) {
  const emp = emperorOf(S); if (!emp || emp.tag === n.tag || S.hre?.dissolved) return false;
  const need = [emp, ...alive(S).filter(x => x.elector && x.tag !== n.tag && !n.allies.includes(x.tag))];
  return need.every(x => { const c = S.provinces[x.capital]; return c && (c.ctrl === n.tag || n.allies.includes(c.ctrl) || c.own === n.tag); });
}
export function dismantleHRE(S, n) {
  if (!canDismantle(S, n)) return "Occupy the Emperor's capital and every elector capital not allied to us first";
  S.hre.dissolved = true; for (const m of alive(S)) { m.hre = false; m.elector = false; m.emperor = false; }
  n.prestige = Math.min(100, n.prestige + 50); news(S, 'The Empire Dissolved', `${n.name} has dismantled the Holy Roman Empire.`, n.tag); invalidate(S); return null;
}
