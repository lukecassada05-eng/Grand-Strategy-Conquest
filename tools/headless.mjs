// Headless simulation: node tools/headless.mjs [years] [historyMode]
// Prints world snapshots so balance & AI behaviour can be checked without a browser.
import fs from 'node:fs';
import { createState } from '../public/src/engine/state.js';
import { initGame, tick } from '../public/src/engine/sim.js';
import { alive, areaShare } from '../public/src/engine/core.js';

const years = +(process.argv[2] || 100), mode = process.argv[3] || 'plausible';
const world = JSON.parse(fs.readFileSync(new URL('../public/data/world.json', import.meta.url)));
const S = createState(world, { historyMode: mode, seed: +(process.argv[4] || 1444) });
initGame(S);
const t0 = Date.now();
const snap = () => {
  const top = alive(S).filter(n => !n.subjectOf).sort((a, b) => b.dev - a.dev).slice(0, 12);
  console.log(`\n== ${S.date.y} == nations ${alive(S).length}, wars ${S.wars.length}, armies ${Object.keys(S.armies).length}, GP: ${S.gp.map(t => S.nations[t].name).join(', ')}`);
  console.log(top.map(n => `${n.name}(${n.nprov}p ${n.dev}d mil${n.tech.mil} ${Math.round(n.treasury)}g ${n.loans.length}L)`).join(' | '));
  const checks = [['constantinople', 'TUR'], ['granada', 'CAS'], ['novgorod', 'MOS'], ['egypt', 'TUR'], ['mexico', 'CAS'], ['peru', 'CAS'], ['delhi', 'MUG'], ['iran', 'SAF'], ['beijing', 'JZH'], ['hungary', 'TUR'], ['brazil_coast', 'POR'], ['normandy', 'FRA']];
  console.log(checks.map(([a, t]) => `${a}:${t}=${Math.round(areaShare(S, t, a) * 100)}%`).join(' '));
};
const end = S.date.y + years;
while (S.date.y < end) {
  tick(S);
  S.popups.length = 0;
  if (S.date.d === 1 && S.date.m === 1 && S.date.y % 25 === 0) snap();
}
snap();
console.log(`\n${years} years in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(S.log.filter(l => l.major).slice(-25).map(l => `${l.date}: ${l.text}`).join('\n'));
