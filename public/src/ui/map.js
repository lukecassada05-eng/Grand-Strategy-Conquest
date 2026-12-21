// Map renderer in the style of a classic 2D grand-strategy map:
// political colours lit by real relief, painted terrain, shallow coastal water, rivers and lakes,
// strong country borders with an inner shadow, faint province borders, curved nation names.
import { devOf, atWarWith } from '../engine/core.js';
import { fortLevel } from '../engine/military.js';

const DEEP = [40, 78, 104], SHALLOW = [66, 116, 136], COAST = [22, 44, 58], RIVER = 'rgba(62,108,134,0.95)';
const RELIGION = { catholic: [214, 190, 92], protestant: [72, 112, 192], reformed: [92, 160, 200], orthodox: [152, 84, 172], coptic: [120, 160, 200], sunni: [58, 140, 72], shiite: [38, 104, 62], hindu: [220, 122, 44], buddhist: [232, 182, 64], confucian: [202, 82, 82], shinto: [230, 122, 140], animist: [130, 100, 70], nahuatl: [120, 160, 60], mesoamerican: [90, 150, 120], inti: [210, 150, 60], tengri: [150, 190, 210], ibadi: [96, 168, 110], hussite: [150, 90, 70], jewish: [70, 110, 200], zoroastrian: [230, 90, 40] };

export function parseColor(c) {
  if (c.startsWith('#')) { const h = c.slice(1); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
  const m = c.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/); if (!m) return [128, 128, 128];
  let [h, s, l] = m.slice(1).map(Number); s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round);
}
const loadPixels = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };

export class MapView {
  constructor(canvas, imgs, S, world, borders) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.S = S;
    const { provinces: img, terrain, relief } = imgs;
    const W = img.width, H = img.height; this.W = W; this.H = H;
    const src = loadPixels(img), ter = loadPixels(terrain), rel = loadPixels(relief);
    const N = S.provinces.length;
    this.label = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i++) this.label[i] = src[i * 4] | (src[i * 4 + 1] << 8);
    this.terrain = new Uint8Array(W * H * 3); this.shade = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { this.terrain[i * 3] = ter[i * 4]; this.terrain[i * 3 + 1] = ter[i * 4 + 1]; this.terrain[i * 3 + 2] = ter[i * 4 + 2]; this.shade[i] = rel[i * 4] / 170; }
    // pixel lists per province (counting sort)
    const count = new Int32Array(N + 1); for (let i = 0; i < W * H; i++) count[this.label[i] + 1]++;
    for (let i = 1; i <= N; i++) count[i] += count[i - 1];
    this.start = count.slice(); this.pix = new Int32Array(W * H); const pos = count.slice();
    for (let i = 0; i < W * H; i++) this.pix[pos[this.label[i]]++] = i;
    // neighbour label for border pixels; distance from coast for water
    this.nb = new Uint16Array(W * H);
    const isSea = l => S.provinces[l]?.k === 's';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, l = this.label[i];
      const r = this.label[y * W + (x + 1) % W], d = y + 1 < H ? this.label[i + W] : l, le = this.label[y * W + (x - 1 + W) % W], u = y > 0 ? this.label[i - W] : l;
      this.nb[i] = r !== l ? r : d !== l ? d : le !== l ? le : u !== l ? u : 0;
    }
    this.coast = new Uint8Array(W * H).fill(255);
    { const q = new Int32Array(W * H); let h = 0, t = 0;
      for (let i = 0; i < W * H; i++) if (!isSea(this.label[i])) { this.coast[i] = 0; q[t++] = i; }
      while (h < t) { const i = q[h++], d = this.coast[i]; if (d >= 60) continue; const x = i % W, y = (i / W) | 0;
        for (const j of [y * W + (x + 1) % W, y * W + (x - 1 + W) % W, i + W, i - W]) if (j >= 0 && j < W * H && this.coast[j] === 255) { this.coast[j] = d + 1; q[t++] = j; } } }
    // paper grain
    this.grain = new Int8Array(W * H);
    for (let i = 0; i < W * H; i++) { let h = (i * 2654435761) >>> 0; h ^= h >>> 15; this.grain[i] = (h % 9) - 4; }
    this.off = document.createElement('canvas'); this.off.width = W; this.off.height = H;
    this.octx = this.off.getContext('2d'); this.img = this.octx.createImageData(W, H); this.buf = new Uint32Array(this.img.data.buffer);
    // rivers & lakes as vector paths in map space
    this.rivers = [new Path2D(), new Path2D(), new Path2D()];
    for (const r of world.rivers || []) { const p = this.rivers[r.r <= 4 ? 0 : r.r <= 6 ? 1 : 2]; p.moveTo(r.p[0], r.p[1]); for (let k = 2; k < r.p.length; k += 2) p.lineTo(r.p[k], r.p[k + 1]); }
    this.layer = document.createElement('canvas'); this.version = 0; this.layerKey = '';
    this.lakes = new Path2D(); for (const l of world.lakes || []) { this.lakes.moveTo(l[0], l[1]); for (let k = 2; k < l.length; k += 2) this.lakes.lineTo(l[k], l[k + 1]); this.lakes.closePath(); }
    // smooth vector borders between provinces (traced at build time)
    this.edges = [];
    if (borders) { const k = borders.scale; for (const e of borders.edges) { const pts = new Float32Array(e.length - 2); let x = e[2], y = e[3]; pts[0] = x / k; pts[1] = y / k; for (let q = 4, o = 2; q < e.length; q += 2, o += 2) { x += e[q]; y += e[q + 1]; pts[o] = x / k; pts[o + 1] = y / k; } this.edges.push({ a: e[0], b: e[1], pts }); } }
    this.bordersDirty = true;
    this.mode = 'political'; this.view = { x: 0, y: 0, z: 1 }; this.sel = null; this.hover = null; this.armySel = null;
    this.labels = []; this.colors = {};
    this.resize(); this.repaintAll();
  }
  setState(S) { this.S = S; this.repaintAll(); }
  resize() { const r = this.canvas.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1; this.canvas.width = r.width * dpr; this.canvas.height = r.height * dpr; this.dpr = dpr; }
  nationColor(tag) { if (!this.colors[tag]) { const n = this.S.nations[tag]; this.colors[tag] = n ? parseColor(n.color) : [60, 52, 48]; } return this.colors[tag]; }
  ownerKey(l) { const p = this.S.provinces[l]; if (!p) return '~'; if (p.k === 's') return '~sea'; if (p.k === 'w') return '~waste'; return p.own || '~'; }

  flat(p) { // flat mode colour, or null to use the painted terrain
    const S = this.S;
    switch (this.mode) {
      case 'terrain': return null;
      case 'religion': return RELIGION[p.r] || [128, 128, 128];
      case 'dynasty': { const o = S.nations[p.own]; const d = o?.ruler?.dynasty; if (!o) return null; if (!d) return [118, 112, 104];
        const hh = [...d].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17); return parseColor(`hsl(${hh % 360},${45 + hh % 20}%,${42 + (hh >> 8) % 18}%)`); }
      case 'development': { const d = Math.min(1, devOf(p) / 40); return [70 + 170 * d, 90 + 120 * d * d, 60 + 10 * d]; }
      case 'trade': { const h = (p.node * 47) % 360; return parseColor(`hsl(${h},38%,${46 + (p.node % 3) * 8}%)`); }
      case 'goods': { const h = [...(p.g || 'x')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 360; return parseColor(`hsl(${h},42%,52%)`); }
      case 'diplomatic': {
        if (!p.own) return null; const me = S.player; if (!me) return this.nationColor(p.own);
        const n = S.nations[me]; if (p.own === me) return [72, 150, 84];
        if (S.nations[p.own]?.subjectOf === me) return [124, 190, 120];
        if (n.allies.includes(p.own)) return [82, 132, 200];
        if (atWarWith(S, me, p.own)) return [192, 62, 52];
        if (n.rivals.includes(p.own)) return [204, 132, 62];
        if (p.claims.includes(me)) return [212, 190, 92];
        return [150, 140, 122];
      }
      case 'states': {
        if (p.sa == null || p.sa < 0) return null;
        const h = (p.sa * 137) % 360, own = S.nations[p.own];
        const stated = own?.states?.includes(p.sa);
        return parseColor(`hsl(${h},${p.own ? 42 : 12}%,${!p.own ? 40 : stated ? 56 : 30}%)`);
      }
      case 'subjects': {
        if (!p.own) return null; const o = S.nations[p.own];
        if (o?.subjectOf) { const c = this.nationColor(o.subjectOf); const k = o.subjectType === 'union' ? 0.55 : 0.35; return [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k]; }
        if (Object.values(S.nations).some(x => x.alive && x.subjectOf === p.own)) return this.nationColor(p.own);
        return [118, 110, 98];
      }
      default: return p.own ? this.nationColor(p.own) : null;
    }
  }
  paint(id) {
    const S = this.S, p = S.provinces[id]; if (!p) return;
    const W = this.W, H = this.H, T = this.terrain, base = p.k === 'l' ? this.flat(p) : null;
    const occ = p.k === 'l' && p.own && p.ctrl && p.ctrl !== p.own && this.mode === 'political';
    const occC = occ ? (p.ctrl.startsWith('REB') ? [40, 36, 34] : this.nationColor(p.ctrl)) : null;
    const colony = p.colony && this.mode === 'political';
    const ovn = p.k === 'l' && p.own && this.mode === 'political' ? S.nations[p.own] : null, ov = ovn ? (ovn.subjectOf || ovn.daimyo) : null, ovC = ov ? this.nationColor(ov) : null;
    const lit = this.sel === id ? 0.32 : this.hover === id ? 0.14 : 0;
    const myKey = this.ownerKey(id);
    const pack = (r, g, b) => (255 << 24) | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
    for (let k = this.start[id], e = this.start[id + 1]; k < e; k++) {
      const i = this.pix[k], x = i % W, y = (i / W) | 0, gr = this.grain[i];
      let r, g, b;
      if (p.k === 's') {
        const t = Math.min(1, this.coast[i] / 20), tt = Math.sqrt(t * (2 - t));
        r = SHALLOW[0] + (DEEP[0] - SHALLOW[0]) * tt; g = SHALLOW[1] + (DEEP[1] - SHALLOW[1]) * tt; b = SHALLOW[2] + (DEEP[2] - SHALLOW[2]) * tt;
        const wave = ((x * 3 + ((y * 7) ^ (x >> 2))) % 23 === 0) ? 6 : 0; r += gr * 0.6 + wave; g += gr * 0.6 + wave; b += gr * 0.6 + wave;
        if (this.coast[i] <= 2) { r = r * 0.8 + 255 * 0.07; g = g * 0.8 + 255 * 0.09; b = b * 0.8 + 255 * 0.09; }
        this.buf[i] = pack(r | 0, g | 0, b | 0); continue;
      }
      const s = this.shade[i];
      if (p.k === 'w') { const tr = T[i * 3], tg = T[i * 3 + 1], tb = T[i * 3 + 2], L = (tr + tg + tb) / 3; r = L * 0.62 + tr * 0.18; g = L * 0.6 + tg * 0.18; b = L * 0.58 + tb * 0.16; }
      else if (!base) {
        r = T[i * 3]; g = T[i * 3 + 1]; b = T[i * 3 + 2];
        if (this.mode === 'political' || this.mode === 'diplomatic') { const L = (r + g + b) / 3; r = L * 0.55 + r * 0.45 + 8; g = L * 0.55 + g * 0.45 + 4; b = L * 0.55 + b * 0.45 - 6; } // uncolonised: faded terrain
      } else {
        let c = base;
        if (occ && ((x + y) >> 2) % 2 === 0) c = occC; // occupied: diagonal bands of the occupier
        else if (ovC && y % 8 < 2) c = ovC; // subjects (vassals, unions, daimyos): horizontal lines of the overlord's colour
        const f = Math.pow(s, 0.85);
        r = c[0] * f * 0.88 + T[i * 3] * 0.12; g = c[1] * f * 0.88 + T[i * 3 + 1] * 0.12; b = c[2] * f * 0.88 + T[i * 3 + 2] * 0.12;
        if (colony && ((x - y) >> 1) % 3 === 0) { r *= 0.72; g *= 0.72; b *= 0.72; }
      }
      r += gr; g += gr; b += gr;
      // borders
      const nb = this.nb[i];
      if (nb) {
        const q = S.provinces[nb];
        if (base && this.mode !== 'terrain' && q?.k !== 's' && this.ownerKey(nb) !== myKey) { r *= 0.7; g *= 0.7; b *= 0.7; }
      } else if (base) {
        // inner shadow along country borders (2-4px)
        for (let d = 2; d <= 4; d++) {
          const ls = [y * W + (x + d) % W, y * W + (x - d + W) % W, y + d < H ? i + d * W : i, y - d >= 0 ? i - d * W : i];
          let hit = false; for (const j of ls) { const l = this.label[j]; if (l !== id && S.provinces[l]?.k !== 's' && this.ownerKey(l) !== myKey) { hit = true; break; } }
          if (hit) { const f = 0.7 + d * 0.065; r *= f; g *= f; b *= f; break; }
        }
      }
      if (lit) { r += (255 - r) * lit; g += (245 - g) * lit; b += (205 - b) * lit; }
      this.buf[i] = pack(r | 0, g | 0, b | 0);
    }
  }
  repaintAll() { this.version++; this.bordersDirty = true; this.colors = {}; for (let id = 0; id < this.S.provinces.length; id++) this.paint(id); this.octx.putImageData(this.img, 0, 0); this.computeLabels(); }
  repaint(ids) {
    this.bordersDirty = true; this.version++;
    const set = new Set(); for (const id of ids) { if (id == null) continue; set.add(id); for (const j of this.S.provinces[id]?.adj || []) set.add(j); }
    let x0 = this.W, x1 = 0, y0 = this.H, y1 = 0;
    for (const id of set) { this.paint(id); for (const k of [this.start[id], this.start[id + 1] - 1]) { if (k < this.start[id]) continue; const i = this.pix[k], y = (i / this.W) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    if (y1 >= y0) this.octx.putImageData(this.img, 0, 0, 0, y0, this.W, y1 - y0 + 1);
  }
  buildBorders() {
    const S = this.S, P = S.provinces, mk = () => new Path2D();
    const g = { sea: mk(), coast: mk(), prov: mk(), country: mk() };
    for (const e of this.edges) {
      const A = P[e.a], B = P[e.b]; if (!A || !B) continue;
      let k;
      if (A.k === 's' && B.k === 's') k = 'sea';
      else if (A.k === 's' || B.k === 's') k = 'coast';
      else if (this.mode !== 'terrain' && this.ownerKey(e.a) !== this.ownerKey(e.b)) k = 'country';
      else k = 'prov';
      const p = g[k], pts = e.pts; p.moveTo(pts[0], pts[1]); for (let q = 2; q < pts.length; q += 2) p.lineTo(pts[q], pts[q + 1]);
    }
    this.paths = g; this.bordersDirty = false;
  }
  setHover(id) { if (id === this.hover) return; const old = this.hover; this.hover = id; this.repaint([old, id].filter(x => x != null && x !== this.sel)); }

  // Nation names follow the realm's long axis with a gentle arc, as on classic strategy maps.
  computeLabels() {
    const S = this.S, groups = {};
    // largest connected piece of each realm carries its name
    const seen = new Set();
    for (const p of S.provinces) {
      if (!p || p.k !== 'l' || !p.own || seen.has(p.id)) continue;
      const comp = [], q = [p.id]; seen.add(p.id);
      while (q.length) { const id = q.pop(); comp.push(id); for (const j of S.provinces[id].adj) { const r = S.provinces[j]; if (r && r.k === 'l' && r.own === p.own && !seen.has(j)) { seen.add(j); q.push(j); } } }
      const area = comp.reduce((a, id) => a + this.start[id + 1] - this.start[id], 0);
      if (!groups[p.own] || groups[p.own].area < area) groups[p.own] = { comp, area };
    }
    this.labels = [];
    for (const [tag, g] of Object.entries(groups)) {
      if (g.area < 220) continue;
      let w = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; const ref = S.provinces[g.comp[0]].c[0], pts = [];
      for (const id of g.comp) { const p = S.provinces[id]; let x = p.c[0]; if (x - ref > this.W / 2) x -= this.W; if (ref - x > this.W / 2) x += this.W; const a = this.start[id + 1] - this.start[id]; w += a; sx += x * a; sy += p.c[1] * a; sxx += x * x * a; syy += p.c[1] * p.c[1] * a; sxy += x * p.c[1] * a; pts.push([x, p.c[1], a]); }
      const mx = sx / w, my = sy / w, cxx = sxx / w - mx * mx, cyy = syy / w - my * my, cxy = sxy / w - mx * my;
      const l1 = (cxx + cyy) / 2 + Math.sqrt(((cxx - cyy) / 2) ** 2 + cxy * cxy), l2 = Math.max(4, cxx + cyy - l1);
      let ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      if (Math.sqrt(l1 / l2) < 1.4) ang *= 0.3; // round realms stay nearly level
      ang = Math.max(-0.55, Math.min(0.55, ang));
      // single-province realms: spread a bit
      const len = Math.max(Math.sqrt(g.area) * 0.9, Math.sqrt(l1) * 3.0), thick = Math.max(Math.sqrt(g.area) * 0.55, Math.sqrt(l2) * 2.6);
      const ca = Math.cos(ang), sa = Math.sin(ang); let bend = 0, bw = 0;
      for (const [x, y, a] of pts) { const u = (x - mx) * ca + (y - my) * sa, v = -(x - mx) * sa + (y - my) * ca; const t = u / (len / 2); bend += v * (t * t - 0.33) * a; bw += a; }
      bend = Math.max(-0.08, Math.min(0.08, bend / bw / Math.max(10, len) * 2));
      this.labels.push({ tag, x: mx, y: my, ang, len, thick, bend, area: g.area });
    }
    this.version++;
  }

  // ---- view transforms ----
  toMap(sx, sy) { const v = this.view; return [(sx * this.dpr) / v.z + v.x, (sy * this.dpr) / v.z + v.y]; }
  provinceAt(sx, sy) { let [x, y] = this.toMap(sx, sy); x = ((Math.floor(x) % this.W) + this.W) % this.W; y = Math.floor(y); if (y < 0 || y >= this.H) return 0; return this.label[y * this.W + x]; }
  zoomAt(sx, sy, f) { this.lastMove = performance.now(); const v = this.view; const [mx, my] = this.toMap(sx, sy); v.z = Math.max(0.25, Math.min(12, v.z * f)); v.x = mx - (sx * this.dpr) / v.z; v.y = my - (sy * this.dpr) / v.z; this.clamp(); }
  // smooth zoom: the wheel sets a target and each frame eases towards it around the cursor
  zoomTo(sx, sy, f) { this.zT = Math.max(0.3, Math.min(12, (this.zT || this.view.z) * f)); this.zAnchor = [sx, sy]; }
  step(dt) {
    if (this.zT && Math.abs(this.zT - this.view.z) > 0.002) { const k = 1 - Math.pow(0.0005, dt); const nz = this.view.z + (this.zT - this.view.z) * k; this.zoomAt(this.zAnchor[0], this.zAnchor[1], nz / this.view.z); this.zooming = true; }
    else if (this.zooming) { this.zooming = false; this.zT = null; }
    if (this.vel && (Math.abs(this.vel[0]) > 0.05 || Math.abs(this.vel[1]) > 0.05)) { this.pan(this.vel[0] * dt * 60, this.vel[1] * dt * 60); const f = Math.pow(0.04, dt); this.vel[0] *= f; this.vel[1] *= f; }
  }
  pan(dx, dy) { this.lastMove = performance.now(); this.view.x -= dx * this.dpr / this.view.z; this.view.y -= dy * this.dpr / this.view.z; this.clamp(); }
  clamp() { const v = this.view, h = this.canvas.height / v.z; v.x = ((v.x % this.W) + this.W) % this.W; v.y = h >= this.H ? (this.H - h) / 2 : Math.max(-h * 0.06, Math.min(this.H - h * 0.94, v.y)); }
  centerOn(id) { const p = this.S.provinces[id]; const v = this.view; v.z = Math.max(v.z, 2.5); v.x = p.c[0] - this.canvas.width / v.z / 2; v.y = p.c[1] - this.canvas.height / v.z / 2; this.clamp(); }
  fleetAt(sx, sy) { for (const m of this.fleetMarks || []) if (Math.abs(sx * this.dpr - m.x) < m.w / 2 + 4 && Math.abs(sy * this.dpr - m.y) < m.h / 2 + 4) return m.id; return null; }
  armyAt(sx, sy) { for (const m of this.armyMarks || []) if (Math.abs(sx * this.dpr - m.x) < m.w / 2 + 4 && Math.abs(sy * this.dpr - m.y) < m.h / 2 + 4) return m.id; return null; }

  draw() {
    const { canvas, view: v } = this;
    // The static layer is drawn with a margin around the screen, so panning just slides it (smooth, full detail);
    // it is redrawn when the view leaves the margin, zooms, or the map changes. Detail drops only mid-zoom.
    this.fast = !!this.zooming;
    const cw = canvas.width, ch = canvas.height, mw = Math.round(cw * 0.45), mh = Math.round(ch * 0.45);
    const key = `${v.z},${cw},${ch},${this.version},${this.mode},${this.fast}`;
    const L = this.lay || { x: 0, y: 0 }; let ddx = v.x - L.x; if (ddx > this.W / 2) ddx -= this.W; if (ddx < -this.W / 2) ddx += this.W;
    const dx = ddx * v.z, dy = (v.y - L.y) * v.z;
    if (key !== this.layerKey || Math.abs(dx) > mw * 0.95 || Math.abs(dy) > mh * 0.95) {
      if (this.layer.width !== cw + 2 * mw || this.layer.height !== ch + 2 * mh) { this.layer.width = cw + 2 * mw; this.layer.height = ch + 2 * mh; }
      this._sv = { x: v.x - mw / v.z, y: v.y - mh / v.z, z: v.z }; this._sc = { width: cw + 2 * mw, height: ch + 2 * mh };
      this.drawStatic(this.layer.getContext('2d')); this._sv = this._sc = null;
      this.layerKey = key; this.lay = { x: v.x, y: v.y };
      return this.draw();
    }
    const ctx = this.ctx; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1d3a4c'; ctx.fillRect(0, 0, cw, ch); ctx.drawImage(this.layer, -mw - dx, -mh - dy);
    this.drawDynamic(ctx);
  }
  drawStatic(ctx) {
    const canvas = this._sc || this.canvas, v = this._sv || this.view, W = this.W, S = this.S, d = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${DEEP.join(',')})`; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = v.z < 1 ? 'high' : 'low';
    const offs = [-W, 0, W].filter(o => (o - v.x) * v.z < canvas.width && (o + W - v.x) * v.z > 0);
    for (const off of offs) {
      ctx.setTransform(v.z, 0, 0, v.z, (off - v.x) * v.z, -v.y * v.z);
      ctx.drawImage(this.off, 0, 0);
      ctx.fillStyle = `rgb(${SHALLOW.join(',')})`; ctx.fill(this.lakes);
      if (this.bordersDirty) this.buildBorders();
      const px = n => (n * d) / v.z;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (v.z > 1.0 && !this.fast) { ctx.strokeStyle = 'rgba(16,36,50,0.28)'; ctx.lineWidth = px(0.8); ctx.stroke(this.paths.sea); }
      if (v.z > 0.55 && !(this.fast && v.z < 2)) { ctx.strokeStyle = `rgba(30,22,18,${v.z > 2 ? 0.55 : 0.42})`; ctx.lineWidth = px(v.z > 2 ? 1.15 : 0.8); ctx.stroke(this.paths.prov); }
      ctx.strokeStyle = 'rgba(22,44,58,0.75)'; ctx.lineWidth = 0.9 / v.z * d; ctx.stroke(this.lakes);
      if (v.z > 0.55 && !this.fast) {
        ctx.strokeStyle = RIVER; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const widths = [2.2, 1.5, 1.0];
        for (let k = 0; k < 3; k++) { if (k === 2 && v.z < 1.6) continue; if (k === 1 && v.z < 0.9) continue; ctx.lineWidth = Math.max(widths[k] * d / v.z, 0.45); ctx.stroke(this.rivers[k]); }
      }
      ctx.strokeStyle = 'rgba(18,36,48,0.9)'; ctx.lineWidth = px(1.3); ctx.stroke(this.paths.coast);
      ctx.strokeStyle = 'rgba(22,16,12,0.88)'; ctx.lineWidth = px(v.z > 2 ? 2.6 : 1.9); ctx.stroke(this.paths.country);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const proj = (x, y) => { let sx = (x - v.x) * v.z; if (sx < -300) sx += W * v.z; if (sx > canvas.width + 300) sx -= W * v.z; return [sx, (y - v.y) * v.z]; };
    // nation names
    if (this.mode === 'political' || this.mode === 'diplomatic') {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const L of this.labels) {
        const name = (S.nations[L.tag]?.name || L.tag).toUpperCase();
        const lenPx = L.len * v.z; let size = Math.min(lenPx * 0.85 / (name.length * 0.78), L.thick * v.z * 0.62);
        if (size < 8 * d) continue; if (size > 80 * d) size = 80 * d;
        const [cx, cy] = proj(L.x, L.y); if (cx < -lenPx || cx > canvas.width + lenPx || cy < -100 || cy > canvas.height + 100) continue;
        ctx.font = `600 ${size}px "Alegreya SC", Georgia, serif`;
        const widths = [...name].map(ch => ctx.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0);
        const span = Math.max(total * 1.04, Math.min(lenPx * 0.85, total * 1.9)), gap = (span - total) / Math.max(1, name.length - 1);
        const ca = Math.cos(L.ang), sa = Math.sin(L.ang);
        let u = -span / 2;
        const alpha = size > 44 * d ? Math.max(0.35, 0.93 - (size / d - 44) / 70) : 0.93; ctx.lineWidth = Math.max(1.5, size / 9); ctx.strokeStyle = `rgba(28,20,16,${alpha * 0.48})`; ctx.fillStyle = `rgba(246,238,220,${alpha})`;
        for (let k = 0; k < name.length; k++) {
          const mid = u + widths[k] / 2, t = mid / (span / 2);
          const off = L.bend * span * (t * t - 0.5) * 0.9, slope = L.bend * 2 * t * 0.9;
          const px = cx + mid * ca - off * sa, py = cy + mid * sa + off * ca;
          ctx.save(); ctx.translate(px, py); ctx.rotate(L.ang + Math.atan(slope));
          ctx.strokeText(name[k], 0, 0); ctx.fillText(name[k], 0, 0); ctx.restore();
          u += widths[k] + gap;
        }
      }
    }
    // province names when zoomed in
    if (v.z >= 3 && !this.fast) {
      ctx.font = `500 ${Math.min(13, 2.6 * v.z) * d / 1.5}px "Alegreya Sans", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(28,20,16,0.78)';
      for (const p of S.provinces) { if (!p || p.k === 's') continue; const [x, y] = proj(p.c[0], p.c[1]); if (x < 0 || y < 0 || x > canvas.width || y > canvas.height) continue; ctx.fillText(p.name, x, y + 5 * v.z); }
    }
  }
  drawDynamic(ctx) {
    const { canvas, view: v, W } = this, S = this.S, d = this.dpr;
    const proj = (x, y) => { let sx = (x - v.x) * v.z; if (sx < -300) sx += W * v.z; if (sx > canvas.width + 300) sx -= W * v.z; return [sx, (y - v.y) * v.z]; };
    // sieges
    for (const p of S.provinces) if (p && p.siege) { const [x, y] = proj(p.c[0], p.c[1]); ctx.fillStyle = 'rgba(30,20,18,0.85)'; ctx.fillRect(x - 15 * d, y + 12 * d, 30 * d, 5 * d); ctx.fillStyle = '#c9a24b'; ctx.fillRect(x - 14 * d, y + 13 * d, Math.min(28, 28 * p.siege.progress / 6) * d, 3 * d); }
    // forts (towers) when zoomed in
    if (v.z >= 1.6) {
      for (const p of S.provinces) { if (!p || p.k !== 'l') continue; const lv = fortLevel(S, p); if (lv < 2) continue;
        const [x, y] = proj(p.c[0] + 6, p.c[1] - 7); if (x < -20 || y < -20 || x > canvas.width + 20 || y > canvas.height + 20) continue;
        const s = d * Math.min(1.4, 0.6 + v.z * 0.15); ctx.fillStyle = p.siege ? '#c0473a' : 'rgba(40,30,26,0.92)'; ctx.strokeStyle = '#d9c79c'; ctx.lineWidth = s * 0.8;
        ctx.beginPath(); ctx.moveTo(x - 5 * s, y + 5 * s); ctx.lineTo(x - 5 * s, y - 4 * s); ctx.lineTo(x - 3 * s, y - 4 * s); ctx.lineTo(x - 3 * s, y - 2 * s); ctx.lineTo(x - 1 * s, y - 2 * s); ctx.lineTo(x - 1 * s, y - 4 * s); ctx.lineTo(x + 1 * s, y - 4 * s); ctx.lineTo(x + 1 * s, y - 2 * s); ctx.lineTo(x + 3 * s, y - 2 * s); ctx.lineTo(x + 3 * s, y - 4 * s); ctx.lineTo(x + 5 * s, y - 4 * s); ctx.lineTo(x + 5 * s, y + 5 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (lv > 1) { ctx.fillStyle = '#d9c79c'; ctx.font = `600 ${8 * s}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(lv, x, y + 3 * s); } }
    }
    // armies
    this.armyMarks = [];
    const byLoc = {}; for (const a of Object.values(S.armies)) (byLoc[a.loc] ||= []).push(a);
    const minMen = v.z < 1 ? 30000 : v.z < 2.2 ? 12000 : 0;
    for (const [loc, list] of Object.entries(byLoc)) {
      const p = S.provinces[loc]; const [x0, y0] = proj(p.c[0], p.c[1]);
      if (x0 < -40 || y0 < -40 || x0 > canvas.width + 40 || y0 > canvas.height + 40) continue;
      list.forEach((a, k) => {
        const men = a.regs.reduce((s, r) => s + r.str, 0); const mine = a.owner === S.player;
        if (men < minMen && !mine && !a.battle) return;
        const x = x0 + k * 6 * d, y = y0 - k * 6 * d, txt = men >= 1000 ? (men / 1000).toFixed(men < 10000 ? 1 : 0) + 'k' : Math.round(men) + '';
        ctx.font = `600 ${12 * d}px "Alegreya Sans", sans-serif`; const w = ctx.measureText(txt).width + 16 * d, h = 18 * d;
        const col = a.owner.startsWith('REB') ? [40, 36, 34] : this.nationColor(a.owner);
        ctx.fillStyle = `rgb(${col.join(',')})`; ctx.strokeStyle = this.armySel === a.id ? '#f6e7b0' : a.battle ? '#c0473a' : 'rgba(25,18,16,0.9)'; ctx.lineWidth = (this.armySel === a.id || a.battle ? 2.5 : 1.5) * d;
        ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 3 * d); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(25,18,16,0.85)'; ctx.fillRect(x - w / 2 + 2 * d, y - h / 2 + 2 * d, 4 * d, h - 4 * d);
        const morale = a.regs.length ? a.regs.reduce((s, r) => s + Math.max(0, r.morale), 0) / a.regs.length / 5 : 0;
        ctx.fillStyle = '#7cc46a'; ctx.fillRect(x - w / 2 + 2 * d, y + h / 2 - 2 * d - (h - 4 * d) * Math.min(1, morale), 4 * d, (h - 4 * d) * Math.min(1, morale));
        ctx.fillStyle = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 150 ? '#1f1715' : '#f5ecd6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 3 * d, y + d);
        if (mine && a.path.length && this.armySel === a.id) {
          ctx.strokeStyle = 'rgba(246,231,176,0.9)'; ctx.setLineDash([5 * d, 4 * d]); ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.moveTo(x, y);
          for (const id of a.path) { const q = S.provinces[id]; const [px, py] = proj(q.c[0], q.c[1]); ctx.lineTo(px, py); } ctx.stroke(); ctx.setLineDash([]);
        }
        if (a.battle) { ctx.font = `${16 * d}px serif`; ctx.fillText('⚔', x, y - 18 * d); }
        this.armyMarks.push({ id: a.id, x, y, w, h });
      });
    }
    // fleets
    this.fleetMarks = [];
    const fl = {}; for (const f of Object.values(S.fleets || {})) (fl[f.loc] ||= []).push(f);
    for (const [loc, list] of Object.entries(fl)) {
      const p = S.provinces[loc]; const [x0, y0] = proj(p.c[0], p.c[1]);
      if (x0 < -40 || y0 < -40 || x0 > canvas.width + 40 || y0 > canvas.height + 40) continue;
      list.forEach((f, k) => {
        const mine = f.owner === S.player; if (v.z < 1.2 && !mine && !f.battle) return;
        const x = x0 + k * 7 * d, y = y0 + 14 * d + k * 7 * d, col = this.nationColor(f.owner), txt = String(f.ships.length);
        ctx.font = `600 ${11 * d}px "Alegreya Sans", sans-serif`; const w = ctx.measureText(txt).width + 26 * d, h = 17 * d;
        ctx.fillStyle = `rgb(${col.join(',')})`; ctx.strokeStyle = this.fleetSel === f.id ? '#f6e7b0' : f.battle ? '#c0473a' : 'rgba(20,30,40,0.9)'; ctx.lineWidth = (this.fleetSel === f.id ? 2.5 : 1.4) * d;
        ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8 * d); ctx.fill(); ctx.stroke();
        // little hull and sail
        const lx = x - w / 2 + 5 * d; ctx.fillStyle = 'rgba(20,16,14,0.85)';
        ctx.beginPath(); ctx.moveTo(lx, y + 2 * d); ctx.lineTo(lx + 12 * d, y + 2 * d); ctx.lineTo(lx + 10 * d, y + 5 * d); ctx.lineTo(lx + 2 * d, y + 5 * d); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx + 6 * d, y - 6 * d); ctx.lineTo(lx + 6 * d, y + 1 * d); ctx.lineTo(lx + 11 * d, y + 1 * d); ctx.closePath(); ctx.fill();
        ctx.fillStyle = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 150 ? '#1f1715' : '#f5ecd6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 8 * d, y + d);
        if (mine && f.path.length && this.fleetSel === f.id) { ctx.strokeStyle = 'rgba(200,230,255,0.9)'; ctx.setLineDash([5 * d, 4 * d]); ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.moveTo(x, y); for (const id of f.path) { const q = S.provinces[id]; const [px, py] = proj(q.c[0], q.c[1]); ctx.lineTo(px, py); } ctx.stroke(); ctx.setLineDash([]); }
        this.fleetMarks.push({ id: f.id, x, y, w, h });
      });
    }
  }
}
