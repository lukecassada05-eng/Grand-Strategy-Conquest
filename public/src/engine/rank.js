// Government rank: Duchy (1), Kingdom (2), Empire (3). The Holy Roman Emperor is always of Empire rank while
// he holds the crown, and falls back to his own rank when he loses it. Princes of the Empire other than the
// electors cannot rise above Duchy.
import { alive, addMod, log } from './core.js';

const KINGDOMS = ['FRA', 'ENG', 'SCO', 'CAS', 'ARA', 'POR', 'NAV', 'NAP', 'HUN', 'BOH', 'POL', 'LIT', 'DAN', 'SWE', 'NOR', 'CYP', 'BOS', 'SER', 'GEO', 'GRA', 'KOR', 'DAI', 'AYU', 'JAP', 'BAH', 'DLH', 'JNP', 'GUJ', 'BNG', 'MLW', 'QAR', 'AKK', 'TUN', 'TLE', 'FEZ', 'MOS', 'NOV', 'GOL', 'CRI', 'KAZ', 'OIR', 'MGK', 'SON', 'ADA', 'KON', 'IRE'];
const EMPIRES = ['TUR', 'BYZ', 'TIM', 'MNG', 'MAM', 'MAL', 'VIJ', 'ETH'];
export const RANK_NAMES = ['', 'Duchy', 'Kingdom', 'Empire'];
export const rankOf = n => (n.emperor ? 3 : n.govRank || 1);
export const rankName = n => RANK_NAMES[rankOf(n)];
// diplomats by rank: Duchy 2, Kingdom 3, Empire 4
export const rankDiplomats = n => [0, 2, 3, 4][rankOf(n)];
export const hreLocked = n => n.hre && !n.elector && !n.emperor;

export function initRanks(S) {
  for (const n of Object.values(S.nations)) {
    n.govRank = EMPIRES.includes(n.tag) ? 3 : KINGDOMS.includes(n.tag) ? 2 : n.gov === 'republic' || n.gov === 'theocracy' ? 1 : n.dev >= 120 ? 2 : 1;
    if (hreLocked(n)) n.govRank = 1;
  }
}
// what raising the rank needs: Kingdom 100 development, 25 prestige, 400 ducats; Empire 300 development, 50 prestige, 1,000 ducats
export function rankUpProblem(S, n) {
  const r = n.govRank || 1; if (r >= 3) return 'Already an Empire';
  if (n.subjectOf) return 'Subjects cannot raise their rank';
  if (hreLocked(n)) return 'Princes of the Holy Roman Empire cannot rise above Duchy unless they are electors';
  if (r === 2 && n.hre && !n.emperor) return 'Princes of the Empire cannot claim an imperial title of their own';
  const [dev, pr, cost] = r === 1 ? [100, 25, 400] : [300, 50, 1000];
  if (n.dev < dev) return `Needs ${dev} development (we have ${Math.round(n.dev)})`;
  if (n.prestige < pr) return `Needs ${pr} prestige`;
  if (n.treasury < cost) return `Needs ${cost} ducats`;
  return null;
}
export function raiseRank(S, n) {
  const e = rankUpProblem(S, n); if (e) return e;
  const r = n.govRank || 1; n.treasury -= r === 1 ? 400 : 1000; n.govRank = r + 1; n.prestige = Math.min(100, n.prestige + 25);
  log(S, `${n.name} is now a${n.govRank === 2 ? ' Kingdom' : 'n Empire'}.`, n.tag, true); return null;
}
export function ranksMonth(S) {
  for (const n of alive(S)) {
    if (hreLocked(n) && n.govRank > 1) n.govRank = 1;
    // Empire rank: +400 governing capacity (the Emperor's comes with the crown)
    if (rankOf(n) === 3) addMod(S, n, 'Empire Rank', 2, { govCapFlat: 400 });
  }
  // the AI raises its rank when it can
  if (S.date.m === 1) for (const n of alive(S)) if (n.tag !== S.player && !rankUpProblem(S, n) && n.treasury > (n.govRank === 1 ? 700 : 1600)) raiseRank(S, n);
}
