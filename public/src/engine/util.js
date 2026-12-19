// Shared helpers: seeded RNG, dates, geography, pathfinding.
export function makeRng(seed = 1444) {
  let s = seed >>> 0 || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[Math.floor(r() * a.length)];
  r.dice = () => Math.floor(r() * 10);
  r.state = () => s; r.setState = v => { s = v >>> 0; };
  return r;
}

const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function addDay(d) { d.d++; if (d.d > MDAYS[d.m - 1]) { d.d = 1; d.m++; if (d.m > 12) { d.m = 1; d.y++; } } return d; }
export const fmtDate = d => `${d.d} ${MONTHS[d.m - 1]} ${d.y}`;
export const dayNum = d => d.y * 365 + MDAYS.slice(0, d.m - 1).reduce((a, b) => a + b, 0) + d.d;

export function km(a, b) { // a, b: [lon, lat]
  let dl = Math.abs(a[0] - b[0]); if (dl > 180) dl = 360 - dl;
  const c = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180);
  return Math.hypot(dl * c, a[1] - b[1]) * 111;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sum = (arr, f = x => x) => arr.reduce((a, x) => a + f(x), 0);

// A* over land adjacency. passable(id) decides access.
export function findPath(S, from, to, passable) {
  if (from === to) return [];
  const P = S.provinces, goal = P[to];
  const open = [[0, from]], g = new Map([[from, 0]]), came = new Map();
  const push = e => { open.push(e); let i = open.length - 1; while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t; };
  let iter = 0;
  while (open.length && iter++ < 20000) {
    const [, cur] = pop();
    if (cur === to) { const path = [cur]; let c = cur; while (came.has(c)) { c = came.get(c); path.push(c); } path.pop(); return path.reverse(); }
    for (const n of P[cur].adj) {
      const q = P[n]; if (!q || (q.k !== 'l' && !(q.k === 's' && passable.sea && (!passable.seaOk || passable.seaOk(n))))) continue;
      if (q.k === 'l' && n !== to && !passable(n)) continue;
      if (passable.zoc && passable.zoc(cur, n)) continue;
      if (passable.strait && P[cur].st?.includes(n) && !passable.strait(cur, n)) continue; // strait crossing
      if (q.k === 'l' && P[cur].k === 's' && !passable.land(n)) continue; // can only land where allowed
      const ng = g.get(cur) + km(P[cur].ll, q.ll) * (q.t === 'mountains' ? 1.5 : q.k === 's' ? 0.8 : 1);
      if (ng < (g.get(n) ?? Infinity)) { g.set(n, ng); came.set(n, cur); push([ng + km(q.ll, goal.ll), n]); }
    }
  }
  return null;
}
