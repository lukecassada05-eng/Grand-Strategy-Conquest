// Builds the world map: public/data/provinces.png (ID-encoded) + public/data/world.json
// Inputs: Natural Earth land polygons (public domain, via the world-atlas npm package)
//         Natural Earth populated places (public domain) for province names
//         tools/data/*.mjs (our own tables)
// Run:   npm run build:map
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as topojson from 'topojson-client';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { DENSITY, DENSITY_DEFAULT, WASTE, TERRAIN, GOODS, PRICES, RELIGION, NAME_FIX } from './data/geo.mjs';
import { NATIONS } from './data/nations1444.mjs';
import { REALMS } from './data/realms1444.mjs';
import { STATE_CENTERS } from './data/states.mjs';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dir, '..');
const OUT = path.join(ROOT, 'public', 'data');
const TMP = path.join(ROOT, '.build'); fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

export const LAND_PROVINCES = 3300;
const WASTE_PROVINCES = 70;
const SEA_ZONES = 340;
// Reference geometry (tools/reference/geometry.py): the game map uses the reference map's own shapes,
// with lon/lat per pixel for imagery, rivers and gameplay distances. Otherwise: plain equirectangular.
const GEO = (() => {
  const f = path.join(TMP, 'refgeo.bin'), m = path.join(TMP, 'refgeo.json');
  if (!fs.existsSync(f) || !fs.existsSync(m) || process.env.NO_REF === '1') return null;
  const meta = JSON.parse(fs.readFileSync(m)), buf = fs.readFileSync(f), N = meta.W * meta.H, IN = meta.IW * meta.IH;
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); let o = 0;
  const take = (T, n) => { const a = new T(ab, o, n); o += n * T.BYTES_PER_ELEMENT; return a; };
  return { ...meta, lon: take(Float32Array, N), lat: take(Float32Array, N), cls: take(Uint8Array, N), ref: take(Int32Array, N), ix: take(Float32Array, IN), iy: take(Float32Array, IN) };
})();
const W = GEO ? GEO.W : 4096, LAT_TOP = 78, LAT_BOT = -56;
const H = GEO ? GEO.H : Math.round(W * (LAT_TOP - LAT_BOT) / 360);
const KM_PER_PX = 40075 / W;

const toX = lon => (lon + 180) / 360 * W;
const toY = lat => (LAT_TOP - lat) / (LAT_TOP - LAT_BOT) * H;
const toLon = x => x / W * 360 - 180;
const toLat = y => LAT_TOP - y / H * (LAT_TOP - LAT_BOT);
// per-pixel lon/lat and lon/lat -> pixel, in either geometry
const pLon = (x, y) => GEO ? GEO.lon[Math.min(H - 1, y | 0) * W + (x | 0)] : toLon(x + 0.5);
const pLat = (x, y) => GEO ? GEO.lat[Math.min(H - 1, y | 0) * W + (x | 0)] : toLat(y + 0.5);
const toXY = (lon, lat) => { if (!GEO) return [toX(lon), toY(lat)];
  const i = Math.min(GEO.IW - 1, Math.max(0, Math.floor((lon + 180) * 10))), j = Math.min(GEO.IH - 1, Math.max(0, Math.floor((90 - lat) * 10)));
  return [GEO.ix[j * GEO.IW + i], GEO.iy[j * GEO.IW + i]]; };
// real-world area of a pixel, in units of KM_PER_PX²
const areaF = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x;
  if (!GEO) { areaF[i] = Math.cos(toLat(y + 0.5) * Math.PI / 180); continue; }
  const lat = GEO.lat[i], c = Math.cos(lat * Math.PI / 180), xr = x + 1 < W ? i + 1 : i - 1, yd = y + 1 < H ? i + W : i - W;
  let dlx = Math.abs(GEO.lon[xr] - GEO.lon[i]); if (dlx > 180) dlx = 360 - dlx;
  const kx = Math.hypot(dlx * c, GEO.lat[xr] - lat) * 111, ky = Math.hypot((((GEO.lon[yd] - GEO.lon[i] + 540) % 360) - 180) * c, GEO.lat[yd] - lat) * 111;
  areaF[i] = Math.min(4, Math.max(0.02, (kx * ky) / (KM_PER_PX * KM_PER_PX))); }
const inBox = (lon, lat, b) => lon >= b[0] && lon <= b[1] && lat >= b[2] && lat <= b[3];

// seeded RNG so builds are reproducible
let rs = 1444;
const rand = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
const pickWeighted = obj => { const e = Object.entries(obj); let t = e.reduce((a, [, w]) => a + w, 0), r = rand() * t; for (const [k, w] of e) { if ((r -= w) <= 0) return k; } return e[0][0]; };

// ---------- 1. rasterise land ----------
console.log(`map ${W}x${H}`);
const landTopo = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/world-atlas/land-10m.json')));
const land = topojson.feature(landTopo, landTopo.objects.land);
// drop Antarctica (it contains the pole and is outside our crop anyway)
land.features[0].geometry.coordinates = land.features[0].geometry.coordinates.filter(poly => poly[0].some(([, la]) => la > -60));
const cls = new Uint8Array(W * H); // 0 sea, 1 land, 2 waste
// planar even-odd fill per polygon; rings that cross the antimeridian are unwrapped
// and drawn at offsets -W, 0, +W so both halves land on the map
function fillPolygons(polys, set) {
for (const poly of polys) {
  const rows = new Map();
  const edges = [];
  for (const ringC of poly) {
    let prev = null, off = 0; const pts = [];
    for (const [lo, la] of ringC) { let lon = lo + off; if (prev !== null) { if (lon - prev > 180) { off -= 360; lon -= 360; } else if (prev - lon > 180) { off += 360; lon += 360; } } pts.push([toX(lon), toY(la)]); prev = lon; }
    for (let i = 0; i + 1 < pts.length; i++) edges.push([pts[i], pts[i + 1]]);
    if (pts.length) edges.push([pts[pts.length - 1], pts[0]]);
  }
  for (const shift of [-W, 0, W]) {
    rows.clear();
    for (const [a, b] of edges) {
      let x0 = a[0] + shift, y0 = a[1], x1 = b[0] + shift, y1 = b[1]; if (y0 === y1) continue;
      if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
      const ys = Math.max(0, Math.ceil(y0 - 0.5)), ye = Math.min(H - 1, Math.ceil(y1 - 0.5) - 1);
      for (let y = ys; y <= ye; y++) { const t = (y + 0.5 - y0) / (y1 - y0); (rows.get(y) || rows.set(y, []).get(y)).push(x0 + t * (x1 - x0)); }
    }
    for (const [y, r] of rows) { r.sort((a, b) => a - b);
      for (let i = 0; i + 1 < r.length; i += 2) { const xs = Math.max(0, Math.ceil(r[i] - 0.5)), xe = Math.min(W - 1, Math.ceil(r[i + 1] - 0.5) - 1); for (let x = xs; x <= xe; x++) set(y * W + x); } }
  }
}
}
if (GEO) cls.set(GEO.cls); else fillPolygons(land.features[0].geometry.coordinates, i => { cls[i] = 1; });
// open the Turkish Straits: the reference map has the Sea of Marmara but closes the Bosporus and the Dardanelles
// with a few land pixels; cut two narrow channels (map pixel coordinates in the reference geometry)
if (GEO) { const CH = [[[2364, 517], [2369, 514.5], [2375, 512]], [[2337, 522], [2349, 521.5], [2360, 521]]]; let carved = 0;
  for (const line of CH) for (let k = 1; k < line.length; k++) { const [ax, ay] = line[k - 1], [bx, by] = line[k], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
    for (let t = 0; t <= n; t++) { const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n;
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) { const i = (Math.round(y) + dy) * W + Math.round(x) + dx; if (cls[i] === 1) { cls[i] = 0; carved++; } } } }
  // and give the Sea of Marmara its true breadth (the reference draws it as a thin channel)
  for (let y = 515; y <= 526; y++) for (let x = 2352; x <= 2380; x++) { if (((x - 2366) / 12.5) ** 2 + ((y - 520.5) / 4.6) ** 2 <= 1) { const i = y * W + x; if (cls[i] === 1) { cls[i] = 0; carved++; } } }
  console.log('turkish straits opened:', carved, 'pixels'); }

// ---------- 1b. lakes, relief, satellite colour, rivers ----------
const RAW = path.join(__dir, 'data', 'raw');
const lakesGeo = JSON.parse(fs.readFileSync(path.join(RAW, 'ne_50m_lakes.geojson'))).features;
const lakePolys = f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
const bigLake = new Uint8Array(W * H);
if (!GEO) for (const f of lakesGeo) {
  const big = (f.properties.scalerank ?? 9) <= 1;
  fillPolygons(lakePolys(f), i => { if (cls[i] === 1 && big) { cls[i] = 0; bigLake[i] = 1; } });
}
const readJpg = f => jpeg.decode(fs.readFileSync(path.join(RAW, f)), { useTArray: true, maxMemoryUsageInMB: 1024 });
const satImg = readJpg('earth_atmos_2048.jpg'), nrmImg = readJpg('earth_normal_2048.jpg');
// soften JPEG blocking in the normal map (separable 7-tap box blur, two passes)
for (let pass = 0; pass < 2; pass++) for (const horiz of [true, false]) {
  const { width: iw, height: ih, data } = nrmImg; const src = Uint8Array.from(data); const R = 3;
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) for (let c = 0; c < 3; c++) {
    let acc = 0; for (let k = -R; k <= R; k++) { const xx = horiz ? (x + k + iw) % iw : x, yy = horiz ? y : Math.max(0, Math.min(ih - 1, y + k)); acc += src[(yy * iw + xx) * 4 + c]; }
    data[(y * iw + x) * 4 + c] = acc / (2 * R + 1);
  }
}
const sample = (img, lon, lat, out) => { // bilinear
  const u = ((lon + 180) / 360 * img.width - 0.5 + img.width) % img.width, v = Math.max(0, Math.min(img.height - 1.001, (90 - lat) / 180 * img.height - 0.5));
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, x1 = (x0 + 1) % img.width, y1 = y0 + 1;
  for (let c = 0; c < 3; c++) { const g = (x, y) => img.data[(y * img.width + x) * 4 + c]; out[c] = (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy; }
};
const sat = new Uint8Array(W * H * 3), shadeF = new Float32Array(W * H), steep = new Float32Array(W * H);
{ const a = [0, 0, 0], L = [-0.55, 0.6, 0.58]; const Ln = Math.hypot(...L); L.forEach((v, k) => L[k] = v / Ln);
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { const i = y * W + x, lon = pLon(x, y), lat = pLat(x, y);
    sample(satImg, lon, lat, a); sat[i * 3] = a[0]; sat[i * 3 + 1] = a[1]; sat[i * 3 + 2] = a[2];
    sample(nrmImg, lon, lat, a); let nx = a[0] / 127.5 - 1, ny = a[1] / 127.5 - 1, nz = a[2] / 127.5 - 1; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    shadeF[i] = (nx * L[0] + ny * L[1] + nz * L[2]) / L[2]; steep[i] = 1 - nz; } } }
// rivers: vector lines for drawing + raster barrier for province borders
const riverGeo = JSON.parse(fs.readFileSync(path.join(RAW, 'ne_10m_rivers_lake_centerlines.geojson'))).features.filter(f => f.properties.scalerank <= 8 && f.geometry);
const river = new Uint8Array(W * H);
const riverLines = [];
const dp = (pts, tol) => { if (pts.length < 3) return pts; let md = 0, mi = 0; const [a, b] = [pts[0], pts[pts.length - 1]]; const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  for (let i = 1; i < pts.length - 1; i++) { const t = Math.max(0, Math.min(1, ((pts[i][0] - a[0]) * dx + (pts[i][1] - a[1]) * dy) / L2)); const d = Math.hypot(pts[i][0] - a[0] - t * dx, pts[i][1] - a[1] - t * dy); if (d > md) { md = d; mi = i; } }
  return md > tol ? [...dp(pts.slice(0, mi + 1), tol).slice(0, -1), ...dp(pts.slice(mi), tol)] : [a, b]; };
for (const f of riverGeo) {
  const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const ln of lines) {
    const pts = ln.map(([lo, la]) => toXY(lo, la)).filter(p => p[1] >= 0 && p[1] < H);
    for (let k = 0; k + 1 < pts.length; k++) { // raster
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1]; if (Math.abs(x1 - x0) > W / 2) continue;
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) + 1;
      for (let t = 0; t <= n; t++) { const x = Math.floor(x0 + (x1 - x0) * t / n), y = Math.floor(y0 + (y1 - y0) * t / n); if (y >= 0 && y < H) river[y * W + ((x % W) + W) % W] = 1; }
    }
    const simp = dp(pts, 0.7); if (simp.length >= 2) riverLines.push({ r: f.properties.scalerank, p: simp.flatMap(p => [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2]) });
  }
}
const lakeLines = [];
for (const f of lakesGeo) for (const poly of lakePolys(f)) { const ring = poly[0].map(([lo, la]) => toXY(lo, la)); const simp = dp(ring, 0.6); if (simp.length >= 3) lakeLines.push(simp.flatMap(p => [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2])); }
console.log('rivers', riverLines.length, 'lakes', lakeLines.length);
// wasteland
if (!GEO) for (let y = 0; y < H; y++) { const lat = toLat(y + 0.5); for (let x = 0; x < W; x++) { const i = y * W + x; if (cls[i] !== 1) continue; const lon = toLon(x + 0.5); const n1 = Math.sin(lon * 0.9 + Math.sin(lat * 1.7) * 2) * 0.9 + Math.sin(lat * 1.3 + lon * 0.4) * 0.8, n2 = Math.cos(lat * 1.1 - Math.sin(lon * 0.8) * 2) * 0.9 + Math.sin(lon * 1.9) * 0.5; if (WASTE.some(b => inBox(lon + n1, lat + n2, b))) cls[i] = 2; } }

// ---------- 2. density weights ----------
const regionOf = (lon, lat) => { let r = -1; for (let k = 0; k < DENSITY.length; k++) if (inBox(lon, lat, DENSITY[k].box)) r = k; return r; };
const regIdx = new Int16Array(W * H).fill(-1);
const regArea = new Float64Array(DENSITY.length + 1);
let seaArea = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x, lat = pLat(x, y), c = areaF[i];
    if (cls[i] === 1) { const r = regionOf(pLon(x, y), lat); regIdx[i] = r; regArea[r < 0 ? DENSITY.length : r] += c; }
    else if (cls[i] === 0) seaArea += c;
  }
}
const totalLand = regArea.reduce((a, b) => a + b, 0);
const meanArea = totalLand / 1000; // "unit area" for DENSITY_DEFAULT
const targets = DENSITY.map(d => d.n);
targets.push(DENSITY_DEFAULT * regArea[DENSITY.length] / meanArea / 10);
const tSum = targets.reduce((a, b) => a + b, 0);
const dens = targets.map((t, k) => (t / tSum) / Math.max(regArea[k], 1e-9));
// sea: busier seas get smaller zones
const SEA_BOOST = [[-6, 42, 30, 46, 7], [-10, 30, 50, 66, 6], [26, 42, 40, 47.5, 5], [46, 55, 36, 47.5, 4], [32, 57, 12, 30, 3], [100, 145, 0, 42, 2.5], [-98, -58, 8, 31, 3], [-11, 10, 35, 62, 2]];
const wt = new Float32Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x, lat = pLat(x, y), c = areaF[i];
    if (cls[i] === 1) { const r = regIdx[i]; wt[i] = c * dens[r < 0 ? DENSITY.length : r] * 1e6; }
    else if (cls[i] === 2) wt[i] = c;
    else { const lon = pLon(x, y); let b = bigLake[i] ? 14 : 1; for (const s of SEA_BOOST) if (inBox(lon, lat, s)) b = Math.max(b, s[4]); wt[i] = c * b; }
  }
}
// border-shaping cost: fractal noise (organic edges) + rivers and ridges act as natural frontiers
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 1444; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; };
const costF = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; const n = vnoise(x / 16, y / 16) * 0.5 + vnoise(x / 7, y / 7) * 0.32 + vnoise(x / 3, y / 3) * 0.18;
  costF[i] = Math.exp((n - 0.5) * 3.6) * (river[i] ? 7 : 1) * (1 + Math.min(3, steep[i] * 14));
}
// 1444 realm outlines: province borders should follow them
if (!GEO) {
  const border = new Uint8Array(W * H);
  for (const r of REALMS) { if (!r.poly) continue; const pts = r.poly.map(([lo, la]) => [toX(lo), toY(la)]);
    for (let k = 0; k < pts.length; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % pts.length]; const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
      for (let t = 0; t <= n; t++) { const x = Math.floor(x0 + (x1 - x0) * t / n), y = Math.floor(y0 + (y1 - y0) * t / n); if (y >= 0 && y < H && x >= 0 && x < W) border[y * W + x] = 1; } } }
  for (let i = 0; i < W * H; i++) if (border[i]) costF[i] *= 9;
}
fs.writeFileSync(path.join(TMP, 'cost.bin'), Buffer.from(costF.buffer));
// ---------- 3. province groups ----------
// Preferred: a reference province map (tools/reference/*.png, registered by tools/reference/register.py).
// Fallback: real admin regions merged/split to LAND_PROVINCES.
let G, grp, counts, LANDN, LANDG, WASTEN = WASTE_PROVINCES, REFL = null, REFGROUPS = null;
const REF_LABELS = path.join(TMP, 'ref_labels.bin'), REF_META = path.join(TMP, 'ref_meta.json');
if (fs.existsSync(REF_LABELS) && fs.existsSync(REF_META) && process.env.NO_REF !== '1') {
  const meta = JSON.parse(fs.readFileSync(REF_META));
  const ref = GEO ? GEO.ref : new Int32Array(fs.readFileSync(REF_LABELS).buffer.slice(0)); REFL = ref;
  const wasteSet = new Set(meta.waste);
  const present = new Set(); for (let i = 0; i < W * H; i++) if (ref[i] && cls[i] !== 0) present.add(ref[i]);
  const landIdsR = [...present].filter(r => !wasteSet.has(r)).sort((x, y) => x - y), wasteIdsR = [...present].filter(r => wasteSet.has(r)).sort((x, y) => x - y);
  const gOf = new Map();
  // with the EU4 data (tools/eu4/match.py): reference shapes that are one EU4 province form one group, and a
  // group holding several EU4 provinces is split into that many
  const REFMAP = path.join(ROOT, 'tools', 'data', 'eu4', 'refmap.json'); let gCount = null; REFGROUPS = null;
  if (fs.existsSync(REFMAP) && process.env.NO_EU4 !== '1') {
    const rm = JSON.parse(fs.readFileSync(REFMAP)).groups; const presentL = new Set(landIdsR); REFGROUPS = [];
    for (const [labs, eu] of rm) { const ls = labs.filter(r => presentL.has(r)); if (!ls.length) continue; const k = REFGROUPS.length; REFGROUPS.push(eu); for (const r of ls) gOf.set(r, k); }
    for (const r of landIdsR) if (!gOf.has(r)) { gOf.set(r, REFGROUPS.length); REFGROUPS.push([]); }
    LANDG = REFGROUPS.length; gCount = REFGROUPS.map(eu => Math.max(1, eu.length));
  } else { landIdsR.forEach((r, k) => gOf.set(r, k)); LANDG = landIdsR.length; }
  LANDN = gCount ? gCount.reduce((a, b) => a + b, 0) : LANDG;   // land provinces after splitting
  wasteIdsR.forEach((r, k) => gOf.set(r, LANDG + k));
  WASTEN = wasteIdsR.length; G = LANDG + WASTEN;
  grp = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++) { if (cls[i] === 0) grp[i] = G; else if (ref[i] && gOf.has(ref[i])) grp[i] = gOf.get(ref[i]); }
  // land the reference missed (coastline differences) joins the nearest reference province
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  for (let i = 0; i < W * H; i++) if (grp[i] >= 0 && grp[i] < G) q[qt++] = i;
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ny = y + dy; if (ny < 0 || ny >= H) continue; const j = ny * W + (x + dx + W) % W; if (grp[j] === -1) { grp[j] = grp[i]; q[qt++] = j; } } }
  for (let i = 0; i < W * H; i++) if (grp[i] === -1) grp[i] = G;
  // the reference decides what is wasteland
  for (let i = 0; i < W * H; i++) if (cls[i] !== 0) cls[i] = grp[i] >= LANDG && grp[i] < G ? 2 : 1;
  counts = new Int32Array(G + 1).fill(1); counts[G] = SEA_ZONES; if (gCount) gCount.forEach((c, k) => { counts[k] = c; });
  console.log(`reference map: ${LANDN} land provinces in ${LANDG} groups, ${WASTEN} wastelands (overlap with coastlines ${(meta.overlap * 100).toFixed(1)}%)`);
} else {
// ---------- 3. real regions → province groups ----------
// Natural Earth admin-1 units (states, provinces, departments, voivodeships…) are the building blocks:
// small ones are merged with neighbours, large ones split, so borders follow real lines where they can.
const realmPolyAt = (lon, lat) => { let t = null; for (const r of REALMS) if (r.poly) { let c = false; const poly = r.poly; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c; } if (c) t = r.tag; } return t; };
const adminGeo = JSON.parse(fs.readFileSync(path.join(RAW, 'ne_10m_admin_1.geojson'))).features.filter(f => f.geometry);
const unit = new Int32Array(W * H).fill(-1);
adminGeo.forEach((f, k) => { const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; fillPolygons(polys.filter(pl => pl[0].some(([, la]) => la > LAT_BOT - 2)), i => { if (cls[i] === 1) unit[i] = k; }); });
{ // land pixels the admin polygons missed take the nearest unit
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  for (let i = 0; i < W * H; i++) if (unit[i] >= 0) q[qt++] = i;
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ny = y + dy; if (ny < 0 || ny >= H) continue; const j = ny * W + (x + dx + W) % W; if (cls[j] === 1 && unit[j] < 0) { unit[j] = unit[i]; q[qt++] = j; } } }
}
const U = adminGeo.length, uW = new Float64Array(U), uSx = new Float64Array(U), uSy = new Float64Array(U), uN = new Int32Array(U);
const uAdj = Array.from({ length: U }, () => new Map());
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, u = unit[i]; if (u < 0) continue; uW[u] += wt[i]; uSx[u] += x; uSy[u] += y; uN[u]++;
  const r = unit[y * W + (x + 1) % W], d = y + 1 < H ? unit[i + W] : -1;
  for (const v of [r, d]) if (v >= 0 && v !== u) { uAdj[u].set(v, (uAdj[u].get(v) || 0) + 1); uAdj[v].set(u, (uAdj[v].get(u) || 0) + 1); }
}
const uRealm = [], uCountry = [];
for (let u = 0; u < U; u++) { uCountry[u] = adminGeo[u].properties.adm0_a3; uRealm[u] = uN[u] ? realmPolyAt(toLon(uSx[u] / uN[u]), toLat(uSy[u] / uN[u])) : null; }
const totalW = uW.reduce((a, b) => a + b, 0);
let T = totalW / LAND_PROVINCES;
// union-find merge of regions too small to be a province on their own
const par = Array.from({ length: U }, (_, i) => i), gW = Float64Array.from(uW);
const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
const gAdj = uAdj.map(m => new Map(m));
for (let pass = 0; pass < 6; pass++) {
  const order = [...Array(U).keys()].filter(u => find(u) === u && uN[u] && gW[u] < 0.55 * T).sort((x, y) => gW[x] - gW[y]);
  for (const u0 of order) {
    const u = find(u0); if (u !== u0 || gW[u] >= 0.55 * T) continue;
    let best = -1, bs = -1e9;
    const cand = new Map(); for (const [v, len] of gAdj[u]) { const g = find(v); if (g !== u) cand.set(g, (cand.get(g) || 0) + len); }
    for (const [g, len] of cand) {
      if (gW[g] + gW[u] > 1.7 * T) continue;
      const sameCountry = uCountry[g] === uCountry[u], sameRealm = uRealm[g] && uRealm[g] === uRealm[u];
      const score = (sameRealm ? 4 : (uRealm[g] || uRealm[u]) ? -3 : 0) + (sameCountry ? 2 : 0) - gW[g] / T * 1.5 + Math.min(1, len / 40);
      if (score > bs) { bs = score; best = g; }
    }
    if (best >= 0) { par[u] = best; gW[best] += gW[u]; for (const [v, len] of gAdj[u]) gAdj[best].set(v, (gAdj[best].get(v) || 0) + len); gAdj[u] = new Map(); }
  }
}
const roots = [...new Set([...Array(U).keys()].filter(u => uN[u]).map(find))];
// how many provinces each group gets: scale T until the total is exactly LAND_PROVINCES
const countFor = t => roots.map(g => Math.max(1, Math.round(gW[g] / t)));
let lo = T * 0.3, hi = T * 3;
for (let it = 0; it < 50; it++) { const mid = (lo + hi) / 2; const s2 = countFor(mid).reduce((a, b) => a + b, 0); if (s2 > LAND_PROVINCES) lo = mid; else hi = mid; }
T = hi; let cnt = countFor(T); let diff = LAND_PROVINCES - cnt.reduce((a, b) => a + b, 0);
const fracOrder = roots.map((g, k) => [k, gW[g] / T - cnt[k]]).sort((a, b) => b[1] - a[1]);
for (let k = 0; diff > 0 && k < fracOrder.length; k++, diff--) cnt[fracOrder[k][0]]++;
const groupIdx = new Map(roots.map((g, k) => [g, k])); G = roots.length;
grp = new Int32Array(W * H);
for (let i = 0; i < W * H; i++) grp[i] = cls[i] === 0 ? G + 1 : cls[i] === 2 ? G : (unit[i] >= 0 ? groupIdx.get(find(unit[i])) : G);
counts = Int32Array.from([...cnt, WASTE_PROVINCES, SEA_ZONES]);
LANDN = cnt.reduce((a, b) => a + b, 0);
console.log(`regions ${U} → groups ${G}; one-region provinces ${cnt.filter(c => c === 1).length}; land provinces ${LANDN}`);
}
fs.writeFileSync(path.join(TMP, 'group.bin'), Buffer.from(grp.buffer));
fs.writeFileSync(path.join(TMP, 'counts.bin'), Buffer.from(counts.buffer));
fs.writeFileSync(path.join(TMP, 'weight.bin'), Buffer.from(wt.buffer));

// ---------- 3b. split groups (Voronoi + Lloyd in C) ----------
const bin = path.join(TMP, 'voronoi');
execFileSync('gcc', ['-O3', '-march=native', '-o', bin, path.join(__dir, 'voronoi.c'), '-lm']);
const total = +execFileSync(bin, [W, H, path.join(TMP, 'group.bin'), path.join(TMP, 'weight.bin'), path.join(TMP, 'counts.bin'), 5, 1444, path.join(TMP, 'labels.bin'), path.join(TMP, 'cost.bin')].map(String), { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const labels = Uint16Array.from(new Int32Array(fs.readFileSync(path.join(TMP, 'labels.bin')).buffer.slice(0)));
console.log('labels', total);

// fill unlabelled pixels (tiny islands) from the nearest labelled land pixel, BFS
{
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  // pass 1: islands near land take land labels; pass 2 (below) catches anything left
  for (let i = 0; i < W * H; i++) if (labels[i] && labels[i] <= LANDN + WASTEN) q[qt++] = i;
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ny = y + dy; if (ny < 0 || ny >= H) continue; const nx = (x + dx + W) % W, j = ny * W + nx; if (!labels[j]) { labels[j] = labels[i]; q[qt++] = j; } } }
}

{
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  for (let i = 0; i < W * H; i++) if (labels[i]) q[qt++] = i;
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ny = y + dy; if (ny < 0 || ny >= H) continue; const j = ny * W + (x + dx + W) % W; if (!labels[j]) { labels[j] = labels[i]; q[qt++] = j; } } }
}
// ---------- 4. per-province stats ----------
const N = total + 1;
const P = Array.from({ length: N }, (_, id) => ({ id, px: 0, sx: 0, sy: 0, w: 0, ref: -1, kind: id === 0 ? 'none' : id <= LANDN ? 'land' : id <= LANDN + WASTEN ? 'waste' : 'sea', adj: new Set(), coast: false, minx: W, maxx: 0, miny: H, maxy: 0 }));
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x, l = labels[i], p = P[l], c = areaF[i];
    if (p.ref < 0) p.ref = x;
    let dx = x - p.ref; if (dx > W / 2) dx -= W; if (dx < -W / 2) dx += W;
    p.px++; p.sx += dx; p.sy += y; p.w += c;
    p.cr = (p.cr || 0) + sat[i * 3]; p.cg = (p.cg || 0) + sat[i * 3 + 1]; p.cb = (p.cb || 0) + sat[i * 3 + 2]; p.st = (p.st || 0) + steep[i];
    if (x + 1 < W) { const r = labels[i + 1]; if (r !== l) { p.adj.add(r); P[r].adj.add(l); } } else { const r = labels[y * W]; if (r !== l) { p.adj.add(r); P[r].adj.add(l); } }
    if (y + 1 < H) { const d = labels[i + W]; if (d !== l) { p.adj.add(d); P[d].adj.add(l); } }
  }
}
for (const p of P) {
  if (!p.px) continue;
  let cx = p.ref + p.sx / p.px; cx = (cx + W) % W; const cy = p.sy / p.px;
  p.cx = cx; p.cy = cy; p.lon = pLon(cx, cy); p.lat = pLat(cx, cy);
  p.areaKm2 = p.w * KM_PER_PX * KM_PER_PX;
}
// a group that voronoi could not seed fully leaves pixel-less land ids: they become empty wasteland entries
for (const p of P) if (p.kind === 'land' && !p.px) { p.kind = 'waste'; p.cx = 0; p.cy = 0; p.lon = 0; p.lat = 0; p.areaKm2 = 0; }
console.log('land provinces without pixels', P.filter(p => p.kind === 'land' && !p.px).length, 'lon NaN', P.filter(p => p.kind === 'land' && p.px && !(p.lon > -999)).length);
// coastal flag + straits (narrow water crossings, ≤3px) between land provinces
const straits = new Set();
for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, l = labels[i]; if (P[l].kind !== 'land') continue;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1]]) {
    const j1 = y * W + ((x + dx + W) % W) + dy * W; if (P[labels[j1]].kind !== 'sea') continue;
    P[l].coast = true;
    for (let k = 2; k <= 4; k++) { const ny = y + dy * k; if (ny < 0 || ny >= H) break; const j = ny * W + ((x + dx * k + W * 4) % W), m = labels[j];
      if (P[m].kind === 'land') { if (m !== l && !P[l].adj.has(m)) straits.add(l < m ? `${l}-${m}` : `${m}-${l}`); break; } if (P[m].kind !== 'sea') break; }
  }
}
for (const s of straits) { const [a, b] = s.split('-').map(Number); P[a].adj.add(b); P[b].adj.add(a); P[a].straits = (P[a].straits || []).concat(b); P[b].straits = (P[b].straits || []).concat(a); }
console.log('straits', straits.size);

// ---------- 5. names ----------
const placesSrc = path.join(ROOT, 'tools', 'data', 'ne_10m_populated_places_simple.geojson');
const places = JSON.parse(fs.readFileSync(placesSrc)).features.map(f => ({ name: NAME_FIX[f.properties.name] || f.properties.name, lon: f.properties.longitude, lat: f.properties.latitude, pop: f.properties.pop_max || 0, rank: f.properties.scalerank }));
const used = new Set();
const byProv = new Map();
for (const pl of places) {
  const [fx, fy] = toXY(pl.lon, pl.lat), x = ((Math.floor(fx) % W) + W) % W, y = Math.floor(fy); if (y < 0 || y >= H) continue;
  const l = labels[y * W + x]; if (P[l].kind !== 'land' && P[l].kind !== 'waste') continue;
  (byProv.get(l) || byProv.set(l, []).get(l)).push(pl);
}
const SEA_NAMES = [[25, 38.6, 'Aegean Sea'], [16.5, 42.6, 'Adriatic Sea'], [18.5, 37, 'Ionian Sea'], [11, 40, 'Tyrrhenian Sea'], [-5, 45.5, 'Bay of Biscay'], [20.5, 62.5, 'Gulf of Bothnia'], [51, 27, 'Persian Gulf'], [134, 40, 'Sea of Japan'], [-84, 45, 'Great Lakes'], [75, 46, 'Lake Balkhash'], [-5.5, 36, 'Strait of Gibraltar'], [12, 56, 'Danish Straits'], [-30, 40, 'Atlantic'], [-50, 10, 'Atlantic'], [-20, -25, 'South Atlantic'], [75, -10, 'Indian Ocean'], [-150, 20, 'Pacific'], [160, 10, 'Pacific'], [-100, -30, 'Pacific'], [15, 38, 'Mediterranean'], [20, 57, 'Baltic'], [3, 56, 'North Sea'], [35, 43, 'Black Sea'], [50, 42, 'Caspian'], [38, 20, 'Red Sea'], [62, 15, 'Arabian Sea'], [88, 14, 'Bay of Bengal'], [115, 12, 'South China Sea'], [125, 30, 'East China Sea'], [-85, 23, 'Gulf of Mexico'], [-72, 15, 'Caribbean'], [135, 40, 'Sea of Japan'], [-80, 60, 'Hudson Bay'], [-60, -50, 'South Atlantic'], [40, 72, 'Barents Sea'], [-20, 70, 'Norwegian Sea'], [150, 55, 'Okhotsk'], [-170, 60, 'Bering Sea']];
const seaCount = {};
for (const p of P) {
  if (!p.px) continue;
  if (p.kind === 'sea') { let best = SEA_NAMES[0], bd = 1e9; for (const s of SEA_NAMES) { const d = (s[0] - p.lon) ** 2 + (s[1] - p.lat) ** 2; if (d < bd) { bd = d; best = s; } } seaCount[best[2]] = (seaCount[best[2]] || 0) + 1; p.name = `${best[2]} ${seaCount[best[2]]}`; continue; }
  const cand = (byProv.get(p.id) || []).sort((a, b) => a.rank - b.rank || b.pop - a.pop);
  let nm = cand.find(c => !used.has(c.name))?.name;
  if (!nm) {
    // nearest unused place within ~400km, else descriptive
    let best = null, bd = 1e9; const c = Math.cos(p.lat * Math.PI / 180);
    for (const pl of places) { const d = ((pl.lon - p.lon) * c) ** 2 + (pl.lat - p.lat) ** 2; if (d < bd && !used.has(pl.name)) { bd = d; best = pl; } }
    if (best && bd < 16) { const dir = Math.abs(best.lat - p.lat) > Math.abs((best.lon - p.lon) * c) ? (p.lat > best.lat ? 'North' : 'South') : (p.lon > best.lon ? 'East' : 'West'); nm = `${dir} ${best.name}`; if (used.has(nm)) nm = best.name + ' Hinterland'; }
    else nm = p.kind === 'waste' ? 'Wasteland' : 'Frontier';
  }
  let k = 2, base = nm; while (used.has(nm)) nm = `${base} ${k++}`;
  used.add(nm); p.name = nm;
}
// no army crossing of the Channel between Dover and Calais (EU4 has none there)
for (const [x, y] of [['Dover', 'South Calais']]) { const a = P.find(p => p.name === x), b = P.find(p => p.name === y);
  if (a && b && a.straits?.includes(b.id)) { a.adj.delete(b.id); b.adj.delete(a.id); a.straits = a.straits.filter(k => k !== b.id); b.straits = b.straits.filter(k => k !== a.id); console.log('strait removed:', x, '-', y); } }


// ---------- 6. terrain, goods, religion, development ----------
const stList = P.filter(p => p.kind === 'land').map(p => p.st / p.px).sort((a, b) => a - b);
const ST_MOUNT = stList[Math.floor(stList.length * 0.91)], ST_HILL = stList[Math.floor(stList.length * 0.79)];
for (const p of P) {
  if (p.kind !== 'land') continue;
  // classify from the satellite colour and relief under the province
  const r = p.cr / p.px, g = p.cg / p.px, b = p.cb / p.px, st = p.st / p.px, br = (r + g + b) / 3;
  let t;
  if (st > ST_MOUNT) t = 'mountains';
  else if (br > 150 && Math.abs(p.lat) > 50) t = 'tundra';
  else if (r > g * 1.1 && br > 105) t = 'desert';
  else if (st > ST_HILL) t = 'hills';
  else if (g > r * 1.02 && br < 62 && Math.abs(p.lat) < 20) t = 'jungle';
  else if (g >= r * 0.98 && br < 52) t = 'forest';
  else if (Math.abs(p.lat) > 62) t = 'tundra';
  else if (r > g * 0.98 && br > 70) t = 'steppe';
  else t = rand() < 0.3 ? 'farmlands' : 'grassland';
  for (const gg of TERRAIN) if (gg.t === 'marsh' && gg.boxes.some(bx => inBox(p.lon, p.lat, bx))) t = 'marsh';
  p.terrain = t;
  const gg = GOODS.find(g => inBox(p.lon, p.lat, g.box)); p.good = gg ? pickWeighted(gg.g) : 'grain';
  if (p.coast && rand() < 0.12 && !['spices', 'cloves', 'silk', 'gold', 'wine', 'cloth', 'wool', 'slaves', 'ivory'].includes(p.good)) p.good = 'fish';
  p.religion = (RELIGION.find(r => inBox(p.lon, p.lat, r.box)) || { r: 'catholic' }).r;
}

// ---------- 7. grow 1444 realms over the province graph ----------
const landIds = P.filter(p => p.kind === 'land').map(p => p.id);
const km = (a, b) => { const c = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180); return Math.hypot((a.lon - b.lon) * c, a.lat - b.lat) * 111; };
const nearestLand = (lon, lat) => { let best = null, bd = 1e18; const c = Math.cos(lat * Math.PI / 180); for (const id of landIds) { const p = P[id]; const d = ((p.lon - lon) * c) ** 2 + (p.lat - lat) ** 2; if (d < bd) { bd = d; best = id; } } return best; };
const owner = new Array(N).fill(null), best = new Float64Array(N).fill(Infinity);
const heap = []; const hpush = e => { heap.push(e); let i = heap.length - 1; while (i) { const pa = (i - 1) >> 1; if (heap[pa][0] <= heap[i][0]) break; [heap[pa], heap[i]] = [heap[i], heap[pa]]; i = pa; } };
const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
// 1444 owners: from the reference owners map when present (tools/reference/owners.py), else outlines + growth
const capitals = {};
let NATS = NATIONS;
const REF_OWN = path.join(TMP, 'ref_owners.json');
if (REFL && fs.existsSync(REF_OWN) && process.env.NO_REF !== '1') {
  const ro = JSON.parse(fs.readFileSync(REF_OWN));
  // which reference province covers most of each game province
  const votes = new Map();
  for (let i = 0; i < W * H; i++) { const l = labels[i], r = REFL[i]; if (!r || !l || P[l].kind !== 'land') continue; const k = l * 8192 + r; votes.set(k, (votes.get(k) || 0) + 1); }
  const refOf = new Int32Array(N), bestV = new Int32Array(N);
  for (const [k, v] of votes) { const l = Math.floor(k / 8192), r = k % 8192; if (v > bestV[l]) { bestV[l] = v; refOf[l] = r; } }
  // legend names → our nations (existing tags keep their missions, rulers and settings)
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/[^a-z]/g, '');
  const ALIAS = { 'Navarra': 'NAV', 'The Papal State': 'PAP', 'The Knights': 'KNI', 'Great Horde': 'GOL', 'Ajuuraan': 'AJU', 'Imerina': 'MER', 'Kochin': 'COC', 'Assam': 'AHM', 'Kathmandu': 'NPL', 'Tsang': 'UTS', 'Chompa': 'CHA', 'Makassar': 'GOW', 'Cusco': 'INC', 'Uzbek': 'SHY', 'Oirat': 'OIR', 'Mongolia': 'MGK', 'Kanem Bornu': 'BOR', 'Gelre': 'GEL', 'Munich': 'BAV', 'Wolgast': 'POM', 'Baluchistan': 'KLT', 'Garha': 'GDW', 'Sioux': 'SIO', 'Colla': 'LUP', 'Chalchaqui': 'CLL', 'Munster': 'MNS' };
  const exact = new Map(NATIONS.map(n => [n[1], n])), byNorm = new Map(); for (const n of NATIONS) byNorm.set(norm(n[1]), byNorm.has(norm(n[1])) ? null : n);
  const byTag = Object.fromEntries(NATIONS.map(n => [n[0], n])), used = new Set(), legendTag = [];
  NATS = [];
  const mkTag = name => { const L = norm(name).toUpperCase(); const cands = [L.slice(0, 3), L[0] + L.slice(2, 4), L[0] + L[1] + L[L.length - 1], L[0] + L[2] + L[L.length - 1]];
    for (const c of cands) if (c.length === 3 && !byTag[c] && !used.has(c)) return c;
    for (let k = 0; k < 900; k++) { const c = L[0] + String.fromCharCode(65 + k % 26) + String.fromCharCode(65 + ((k / 26) | 0) % 26); if (!byTag[c] && !used.has(c)) return c; } };
  const hex = ([r, g, b]) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  ro.legend.forEach((d, k) => {
    let n = ALIAS[d.name] ? byTag[ALIAS[d.name]] : exact.get(d.name) || byNorm.get(norm(d.name));
    if (n && used.has(n[0])) n = null;
    if (n) { used.add(n[0]); legendTag[k] = n[0]; NATS.push([n[0], ['Munich', 'Wolgast'].includes(d.name) ? d.name : n[1], n[2], n[3], n[4], [], { ...(n[6] || {}), color: hex(d.rgb) }]); } // Bavaria and Pomerania start divided: their heirs keep the tags until they reunite
    else { const t = mkTag(d.name); used.add(t); legendTag[k] = t; NATS.push([t, d.name, null, null, 0, [], { color: hex(d.rgb) }]); }
  });
  for (const id of landIds) { const k = ro.owner[refOf[id]]; if (k !== undefined) owner[id] = legendTag[k]; }
  // capitals: the historic seat if we know it, else the most central province
  for (const nt of NATS) { const [tag, , lon, lat] = nt; const mine = landIds.filter(i => owner[i] === tag); if (!mine.length) continue;
    if (lon !== null) capitals[tag] = mine.reduce((b, i) => (km(P[i], { lon, lat }) < km(P[b], { lon, lat }) ? i : b), mine[0]);
    else { const c = { lon: mine.reduce((s, i) => s + P[i].lon, 0) / mine.length, lat: mine.reduce((s, i) => s + P[i].lat, 0) / mine.length };
      capitals[tag] = mine.reduce((b, i) => (km(P[i], c) - P[i].areaKm2 / 4000 < km(P[b], c) - P[b].areaKm2 / 4000 ? i : b), mine[0]); nt[2] = P[capitals[tag]].lon; nt[3] = P[capitals[tag]].lat; } }
  // subjects whose overlord is not on the map become independent
  for (const nt of NATS) { const o = nt[6]; if (o.subjectOf && !capitals[o.subjectOf]) delete o.subjectOf; if (o.union && !capitals[o.union]) delete o.union; }
  // new realms in the Empire's lands join the HRE (1444 borders: Low Countries, Germany, Bohemia, Austria, northern Italy)
  const inHRE = (lon, lat) => (lon > 5.6 && lon < 17.2 && lat > 46.2 && lat < 54.9 && !(lon > 14.6 && lat > 53.3)) || (lon > 2.6 && lon <= 5.6 && lat > 49.4 && lat < 53.7) || (lon > 6.6 && lon < 12.4 && lat > 43.6 && lat <= 46.2) || (lon > 9.5 && lon < 12.4 && lat > 42.4 && lat <= 43.6);
  for (const nt of NATS) { const o = nt[6]; if (o.hre !== undefined || !capitals[nt[0]] || NATIONS.some(x => x[0] === nt[0])) continue; const p = P[capitals[nt[0]]]; if (inHRE(p.lon, p.lat) && p.religion === 'catholic') o.hre = true; }
  // tribes of the Americas, Siberia and Australia are tribal
  for (const nt of NATS) { const o = nt[6]; if (o.gov || !capitals[nt[0]]) continue; const p = P[capitals[nt[0]]];
    const meso = p.lon > -118 && p.lon < -82 && p.lat > 12 && p.lat < 24, andes = p.lon > -82 && p.lon < -63 && p.lat > -25 && p.lat < 6;
    if ((p.lon < -30 && !meso && !andes) || (p.lat < -10 && p.lon > 110) || (p.lat > 55 && p.lon > 90) || (p.lon > 165)) o.gov = 'tribal'; }
} else {
// 1) hand-drawn 1444 outlines
const inPoly = (lon, lat, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c; } return c; };
const fixed = new Array(N).fill(null);
for (const id of landIds) { const p = P[id];
  for (const r of REALMS) { if (r.poly ? inPoly(p.lon, p.lat, r.poly) : km(p, { lon: r.near[0], lat: r.near[1] }) <= r.near[2]) fixed[id] = r.tag; } }
// small circles that caught no province centre still get their nearest province
for (const r of REALMS) if (r.near && !landIds.some(id => fixed[id] === r.tag && km(P[id], { lon: r.near[0], lat: r.near[1] }) <= r.near[2])) { const id = nearestLand(r.near[0], r.near[1]); if (km(P[id], { lon: r.near[0], lat: r.near[1] }) < 150) fixed[id] = r.tag; }
for (const id of landIds) if (fixed[id]) { owner[id] = fixed[id]; best[id] = -1; }
// 2) everyone else grows from their capital into land nobody's outline covers
for (const [tag, , lon, lat, reach, extras = []] of NATIONS) {
  const pts = [[lon, lat, reach], ...extras];
  pts.forEach(([x, y, r], k) => { let id = nearestLand(x, y); if (k === 0) { const own = landIds.filter(i => fixed[i] === tag); if (own.length && fixed[id] !== tag) id = own.reduce((b, i) => (km(P[i], { lon: x, lat: y }) < km(P[b], { lon: x, lat: y }) ? i : b), own[0]); capitals[tag] = id; } else if (km(P[id], { lon: x, lat: y }) > 100) return; if (!fixed[id]) hpush([0, id, tag, Math.max(r, 30)]); });
}
while (heap.length) {
  const [d, id, tag, reach] = hpop();
  if (fixed[id]) continue;
  if (d >= best[id]) { if (!(d === 0 && owner[id] === null)) continue; }
  best[id] = d; owner[id] = tag;
  for (const n of P[id].adj) { const q = P[n]; if (q.kind !== 'land') continue;
    const step = km(P[id], q) * (P[id].straits?.includes(n) ? 2.5 : 1) * (q.terrain === 'mountains' ? 1.6 : 1);
    const nd = d + step / reach; if (nd <= 1 && nd < best[n] && !fixed[n]) hpush([nd, n, tag, reach]); }
}
for (const [tag] of NATIONS) owner[capitals[tag]] = tag; // capitals always held
// fill gaps between Old World realms (1444 had few empty pockets there); keep the colonial frontier open
const frontier = p => p.lon < -25 || (p.lat > 55 && p.lon > 60) || (p.lat < 8 && p.lon > -20 && p.lon < 55) || p.lon > 128 && p.lat < 0 || (p.lat > 47 && p.lon > 125);
for (let round = 0; round < 6; round++) {
  const take = [];
  for (const id of landIds) { const p = P[id]; if (owner[id] || frontier(p)) continue;
    const cnt = {}; for (const n of p.adj) if (owner[n] && P[n].kind === 'land') cnt[owner[n]] = (cnt[owner[n]] || 0) + 1;
    const bestT = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (bestT && (bestT[1] >= 2 || round >= 2)) take.push([id, bestT[0]]); }
  for (const [id, t] of take) owner[id] = t;
}
// outlines win over growth everywhere they apply (except where a capital sits)
for (const id of landIds) if (fixed[id] && !Object.values(capitals).includes(id)) owner[id] = fixed[id];

}
// religion: majors' provinces follow state religion near the core
const natByTag = Object.fromEntries(NATS.map(n => [n[0], n]));
for (const id of landIds) {
  const t = owner[id]; if (!t) continue; const o = natByTag[t][6] || {};
  if (o.rel && capitals[t] && km(P[id], P[capitals[t]]) < Math.max(natByTag[t][4], 300) * 0.8 && !(t === 'TUR' && P[id].lon < 28.5 && P[id].lat > 39.5 && P[id].lon > 19)) P[id].religion = o.rel;
}
// development: regional base + capital + coast + farmland + randomness
const DEV_BASE = { europe: 3.4, britain: 3.0, scandinavia: 2.2, e_europe: 2.4, balkans_anat: 2.8, persia: 2.6, arabia: 1.8, n_africa: 2.5, w_africa: 1.8, e_africa: 1.8, c_s_africa: 1.3, india: 3.4, china: 3.6, se_asia: 2.4, ne_asia: 1.6, japan: 3.0, insulindia: 2.0, philippines: 1.6, central_asia: 1.7, siberia: 1.0, n_america: 1.0, caribbean: 1.8, s_america: 1.4, oceania: 0.8 };
for (const id of landIds) {
  const p = P[id]; const r = regionOf(p.lon, p.lat); const base = r >= 0 ? DEV_BASE[DENSITY[r].id] : 1.0;
  let dev = base * (0.7 + rand() * 0.7) * (p.coast ? 1.15 : 1) * (p.terrain === 'farmlands' ? 1.3 : 1) * (['mountains', 'desert', 'tundra', 'jungle', 'marsh'].includes(p.terrain) ? 0.7 : 1);
  if (!owner[id]) dev *= 0.55;
  if (p.lat > 56) dev *= Math.max(0.45, 1 - (p.lat - 56) * 0.06);
  if (Object.values(capitals).includes(id)) dev = dev * 1.6 + 3;
  dev = Math.max(3, Math.round(dev * 3));
  const t = Math.max(1, Math.round(dev * (0.3 + rand() * 0.1))), m = Math.max(1, Math.round(dev * (0.3 + rand() * 0.1)));
  p.dev = [t, Math.max(1, dev - t - m), m];
  if (!owner[id]) p.natives = Math.round(500 + rand() * 4000 * base);
}
// HRE membership: provinces of HRE-flagged nations
// ---------- 8. trade nodes (our own layout) ----------
const NODES = [
  ['english_channel', 0.5, 50.8, []], ['north_sea', 4, 55, ['english_channel']], ['lubeck', 10.7, 54, ['english_channel']], ['baltic_sea', 20, 57, ['lubeck']],
  ['novgorod', 33, 59, ['baltic_sea', 'white_sea']], ['white_sea', 40, 65, ['north_sea']], ['champagne', 4, 48, ['english_channel', 'genoa']], ['bordeaux', -1, 44.5, ['english_channel']],
  ['sevilla', -5.5, 37.5, ['bordeaux', 'genoa']], ['valencia', 0, 39.5, ['genoa', 'sevilla']], ['genoa', 9, 43.5, []], ['venice', 12.5, 45, []], // end nodes, like the English Channel
  ['rheinland', 8, 50, ['english_channel', 'lubeck']], ['wien', 16, 48, ['venice', 'rheinland', 'saxony']], ['saxony', 13, 51, ['lubeck', 'rheinland']], ['krakow', 20, 50, ['saxony', 'wien', 'baltic_sea']],
  ['kiev', 31, 50, ['krakow', 'novgorod', 'crimea']], ['crimea', 34, 45, ['constantinople', 'kiev']], ['constantinople', 29, 41, ['venice', 'ragusa']], ['ragusa', 18, 43, ['venice', 'genoa']],
  ['kazan', 49, 55.5, ['novgorod', 'kiev']], ['astrakhan', 47, 46, ['crimea', 'kazan']], ['aleppo', 37, 36, ['constantinople', 'alexandria']], ['alexandria', 30, 30, ['venice', 'genoa', 'tunis']],
  ['tunis', 9, 35, ['genoa', 'sevilla', 'valencia']], ['safi', -8, 32, ['sevilla']], ['timbuktu', -3, 16, ['safi', 'tunis', 'ivory_coast']], ['ivory_coast', -2, 6, ['sevilla']],
  ['katsina', 8, 12, ['timbuktu', 'tunis']], ['kongo', 14, -6, ['ivory_coast']], ['zambezi', 32, -17, ['kilwa']], ['kilwa', 39, -8, ['zanzibar']], ['zanzibar', 40, -3, ['gulf_of_aden', 'gujarat']],
  ['ethiopia', 39, 10, ['gulf_of_aden', 'alexandria']], ['gulf_of_aden', 45, 12, ['alexandria', 'hormuz']], ['hormuz', 56, 27, ['basra', 'gujarat']], ['basra', 47, 30.5, ['aleppo', 'tabriz']],
  ['tabriz', 46, 38, ['aleppo', 'astrakhan', 'constantinople']], ['persia', 53, 33, ['tabriz', 'basra', 'hormuz']], ['samarkand', 67, 40, ['persia', 'astrakhan']], ['lahore', 73, 31, ['samarkand', 'persia', 'gujarat']],
  ['doab', 79, 27, ['lahore', 'bengal', 'deccan']], ['gujarat', 71, 22, ['hormuz', 'gulf_of_aden', 'zanzibar']], ['deccan', 77, 17, ['gujarat', 'comorin']], ['comorin', 77, 10, ['gujarat', 'ceylon']],
  ['ceylon', 81, 7, ['comorin', 'malacca']], ['bengal', 89, 23, ['ceylon', 'malacca', 'doab']], ['malacca', 102, 3, ['ceylon', 'bengal']], ['moluccas', 127, 0, ['malacca']],
  ['siam', 101, 14, ['malacca']], ['canton', 113, 23, ['malacca', 'siam']], ['hangzhou', 120, 30, ['canton', 'beijing']], ['beijing', 116, 40, ['hangzhou', 'yumen']],
  ['yumen', 98, 39, ['samarkand']], ['nippon', 136, 35, ['hangzhou']], ['girin', 126, 44, ['beijing']], ['siberia', 85, 60, ['kazan']],
  ['caribbean', -72, 18, ['sevilla']], ['mexico', -99, 19, ['caribbean']], ['panama', -80, 9, ['caribbean']], ['lima', -76, -12, ['panama']], ['cuiaba', -56, -15, ['brazil', 'la_plata']],
  ['brazil', -40, -10, ['ivory_coast']], ['la_plata', -58, -35, ['brazil']], ['chesapeake', -77, 38, ['north_atlantic']], ['st_lawrence', -72, 47, ['north_atlantic']], ['north_atlantic', -40, 50, ['english_channel']],
  ['ohio', -85, 40, ['chesapeake', 'st_lawrence']], ['mississippi', -91, 33, ['ohio', 'caribbean']], ['california', -120, 36, ['mexico']], ['hudson_bay', -90, 57, ['north_atlantic']], ['polynesia', -160, 0, ['lima', 'australia']], ['australia', 135, -25, ['moluccas']],
  // EU4 nodes added: Pest, Xian, Chengdu, Lhasa, Burma, the Philippines, the Cape, the African Great Lakes, Patagonia, Amazonas, Rio Grande
  ['pest', 20, 47, ['wien', 'ragusa']], ['xian', 108, 34.5, ['beijing', 'yumen']], ['chengdu', 104, 30.5, ['canton', 'xian', 'burma']], ['lhasa', 91, 30, ['doab', 'bengal']],
  ['burma', 96, 20, ['bengal', 'siam']], ['philippines', 122, 12, ['canton', 'malacca']], ['cape', 22, -32, ['ivory_coast']], ['african_great_lakes', 30, -3, ['kongo', 'zanzibar']],
  ['patagonia', -68, -45, ['la_plata']], ['amazonas', -62, -4, ['brazil']], ['rio_grande', -102, 29, ['mexico', 'mississippi']],
];
const nodeIdx = Object.fromEntries(NODES.map((n, i) => [n[0], i]));
for (const p of P) { if (p.kind !== 'land' && p.kind !== 'sea') continue; let bi = 0, bd = 1e18; const c = Math.cos(p.lat * Math.PI / 180);
  NODES.forEach((n, i) => { let dl = Math.abs(n[1] - p.lon); if (dl > 180) dl = 360 - dl; const d = (dl * c) ** 2 + (n[2] - p.lat) ** 2; if (d < bd) { bd = d; bi = i; } }); p.node = bi; }

// ---------- 8b. smooth vector borders ----------
// Pixel edges between two provinces are chained into polylines (junction to junction), simplified and
// rounded with Chaikin smoothing, so the client can draw borders and coasts as smooth lines at any zoom.
{
  const W1 = W + 1, segs = new Map();
  const put = (a, b, c1, c2) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let arr = segs.get(k); if (!arr) segs.set(k, arr = []); arr.push(c1, c2); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, l = labels[i];
    const r = labels[y * W + (x + 1) % W]; if (r !== l) put(l, r, y * W1 + x + 1, (y + 1) * W1 + x + 1);
    if (y + 1 < H) { const d = labels[i + W]; if (d !== l) put(l, d, (y + 1) * W1 + x, (y + 1) * W1 + x + 1); }
  }
  const chaikin = (pts, closed) => { let p = pts; for (let it = 0; it < 2; it++) { const o = closed ? [] : [p[0]]; const n = p.length;
    for (let k = 0; k < (closed ? n : n - 1); k++) { const a = p[k], b = p[(k + 1) % n]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    if (!closed) o.push(p[n - 1]); p = o; } return p; };
  const edges = [];
  for (const [k, arr] of segs) {
    const a = Math.floor(k / 65536), b = k % 65536; if (!a || !b) continue;
    const adj = new Map(); const link = (u, v) => { let l = adj.get(u); if (!l) adj.set(u, l = []); l.push(v); };
    for (let t = 0; t < arr.length; t += 2) { link(arr[t], arr[t + 1]); link(arr[t + 1], arr[t]); }
    const used = new Set(); const ekey = (u, v) => (u < v ? u + ':' + v : v + ':' + u);
    const walk = start => { const out = [start]; let prev = -1, cur = start;
      for (;;) { const nx = (adj.get(cur) || []).find(v => v !== prev && !used.has(ekey(cur, v))); if (nx === undefined) break; used.add(ekey(cur, nx)); out.push(nx); prev = cur; cur = nx; if (cur === start) break; if ((adj.get(cur) || []).length !== 2) break; }
      return out; };
    const starts = [...adj.keys()].filter(c => adj.get(c).length !== 2);
    const lines = [];
    for (const c of starts) for (const v of adj.get(c)) if (!used.has(ekey(c, v))) { const w = walk(c); if (w.length > 1) lines.push(w); }
    for (const c of adj.keys()) for (const v of adj.get(c)) if (!used.has(ekey(c, v))) { const w = walk(c); if (w.length > 1) lines.push(w); }
    for (const ln of lines) {
      let pts = ln.map(c => [c % W1, Math.floor(c / W1)]);
      // unwrap across the antimeridian
      for (let q = 1; q < pts.length; q++) { if (pts[q][0] - pts[q - 1][0] > W / 2) pts[q][0] -= W; else if (pts[q - 1][0] - pts[q][0] > W / 2) pts[q][0] += W; }
      const closed = ln[0] === ln[ln.length - 1] && ln.length > 3;
      pts = dp(pts, 0.75); if (pts.length >= 3) pts = chaikin(pts, closed);
      const flat = [a, b, Math.round(pts[0][0] * 4), Math.round(pts[0][1] * 4)];
      for (let q = 1; q < pts.length; q++) flat.push(Math.round(pts[q][0] * 4) - Math.round(pts[q - 1][0] * 4), Math.round(pts[q][1] * 4) - Math.round(pts[q - 1][1] * 4));
      edges.push(flat);
    }
  }
  fs.writeFileSync(path.join(OUT, 'borders.json'), JSON.stringify({ scale: 4, edges }));
  console.log('border lines', edges.length, (fs.statSync(path.join(OUT, 'borders.json')).size / 1e6).toFixed(2), 'MB');
}

// ---------- 8c. straits between seas ----------
// The reference map closes some straits (Gibraltar, the Bosporus, the Danish straits). Join every enclosed sea
// to its nearest neighbour sea if they are close, so fleets can sail between them. True lakes stay apart.
{
  const seaIds = P.filter(p => p.kind === 'sea' && p.px).map(p => p.id);
  const isLake = p => (p.lon > 46 && p.lon < 56 && p.lat > 36 && p.lat < 48) || (p.lon > -93 && p.lon < -75 && p.lat > 41 && p.lat < 50) || (p.lon > 72 && p.lon < 80 && p.lat > 43 && p.lat < 48);
  const dkm = (a, b) => { const c = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180); return Math.hypot((a.lon - b.lon) * c, a.lat - b.lat) * 111; };
  for (let round = 0; round < 12; round++) {
    const comp = new Map(); let c = 0;
    for (const id of seaIds) { if (comp.has(id)) continue; const q = [id]; comp.set(id, c); while (q.length) { const x = q.pop(); for (const j of P[x].adj) if (P[j]?.kind === 'sea' && !comp.has(j)) { comp.set(j, c); q.push(j); } } c++; }
    if (c <= 1) break;
    const size = new Map(); for (const [, k] of comp) size.set(k, (size.get(k) || 0) + 1);
    const main = [...size].sort((a, b) => b[1] - a[1])[0][0];
    let joined = 0;
    for (let k = 0; k < c; k++) {
      if (k === main) continue; const mem = seaIds.filter(id => comp.get(id) === k); if (mem.every(id => isLake(P[id]))) continue;
      let best = null, bd = 1e9; const suez = (a, b) => { const red = q => q.lon > 31 && q.lon < 45 && q.lat < 30.5 && q.lat > 11; return (red(a) && b.lat > 30.5) || (red(b) && a.lat > 30.5); };
      for (const a of mem) for (const b of seaIds) if (comp.get(b) !== k && !isLake(P[b]) && !suez(P[a], P[b])) { const d = dkm(P[a], P[b]); if (d < bd) { bd = d; best = [a, b]; } }
      if (best && bd < 1100) { P[best[0]].adj.add(best[1]); P[best[1]].adj.add(best[0]); joined++; console.log(`strait: ${P[best[0]].name} <-> ${P[best[1]].name} (${bd.toFixed(0)} km)`); }
    }
    if (!joined) break;
  }
}

// ---------- 8d. states: historical regions (tools/data/states.mjs), like EU4's areas ----------
const stateOf = new Int32Array(N).fill(-1), stateNames = [];
{
  const land = P.filter(p => p.kind === 'land' && p.px);
  const dkm = (a, lon, lat) => { const c = Math.cos((a.lat + lat) / 2 * Math.PI / 180); return Math.hypot((a.lon - lon) * c, a.lat - lat) * 111; };
  // 1) nearest historical centre within reach
  STATE_CENTERS.forEach(([name]) => stateNames.push(name));
  for (const p of land) { let best = -1, bd = 420; STATE_CENTERS.forEach(([, lon, lat], k) => { const d = dkm(p, lon, lat); if (d < bd) { bd = d; best = k; } }); stateOf[p.id] = best; }
  // 2) keep each state in one piece: stray pieces join the neighbouring state they touch most
  for (let pass = 0; pass < 3; pass++) {
    const byState = new Map(); for (const p of land) if (stateOf[p.id] >= 0) (byState.get(stateOf[p.id]) || byState.set(stateOf[p.id], []).get(stateOf[p.id])).push(p.id);
    for (const [k, ids] of byState) {
      const set = new Set(ids), seen = new Set(), comps = [];
      for (const id of ids) { if (seen.has(id)) continue; const c = [id]; seen.add(id); for (let i = 0; i < c.length; i++) for (const j of P[c[i]].adj) if (set.has(j) && !seen.has(j) && !P[c[i]].straits?.includes(j)) { seen.add(j); c.push(j); } comps.push(c); }
      if (comps.length < 2) continue;
      comps.sort((x, y) => y.length - x.length);
      for (const c of comps.slice(1)) { const cnt = new Map(); for (const id of c) for (const j of P[id].adj) { const o = stateOf[j]; if (P[j]?.kind === 'land' && o >= 0 && o !== k) cnt.set(o, (cnt.get(o) || 0) + 1); }
        const to = [...cnt].sort((x, y) => y[1] - x[1])[0]?.[0]; for (const id of c) stateOf[id] = to ?? -1; }
    }
  }
  // big historical regions keep their 8 provinces nearest the centre; the rest are grouped below
  { const byState = new Map(); for (const p of land) if (stateOf[p.id] >= 0 && stateOf[p.id] < STATE_CENTERS.length) (byState.get(stateOf[p.id]) || byState.set(stateOf[p.id], []).get(stateOf[p.id])).push(p);
    for (const [k, ps] of byState) if (ps.length > 9) { const [, lon, lat] = STATE_CENTERS[k]; ps.sort((a, b) => dkm(a, lon, lat) - dkm(b, lon, lat)); for (const p of ps.slice(8)) stateOf[p.id] = -1; } }
  // 3) land far from every centre (Siberia, Africa, the Americas…): groups of 3-6 neighbours named after their largest province
  const order = land.filter(p => stateOf[p.id] < 0).sort((a, b) => (Math.round(b.lat / 4) - Math.round(a.lat / 4)) || (a.lon - b.lon));
  for (const seed of order) {
    if (stateOf[seed.id] >= 0) continue;
    const k = stateNames.length, mem = [seed.id]; stateOf[seed.id] = k;
    const want = seed.areaKm2 > 60000 ? 3 : seed.areaKm2 > 25000 ? 4 : 5;
    while (mem.length < want) { let best = null, bd = 1e9;
      for (const m of mem) for (const j of P[m].adj) { const q = P[j]; if (!q || q.kind !== 'land' || stateOf[j] >= 0 || P[j].straits?.includes(m)) continue; const d = (q.lon - seed.lon) ** 2 + (q.lat - seed.lat) ** 2; if (d < bd) { bd = d; best = j; } }
      if (best == null) break; stateOf[best] = k; mem.push(best); }
    const top = mem.slice().sort((x, y) => (P[y].dev || [0]).reduce((u, v) => u + v, 0) - (P[x].dev || [0]).reduce((u, v) => u + v, 0))[0];
    stateNames.push(P[top].name);
  }
  const used = new Set(land.map(p => stateOf[p.id])); console.log('states', used.size, '(historical', [...used].filter(k => k < STATE_CENTERS.length).length + ')');
}

// ---------- 9. write outputs ----------
const png = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) { const l = labels[i]; png.data[i * 4] = l & 255; png.data[i * 4 + 1] = l >> 8; png.data[i * 4 + 2] = 0; png.data[i * 4 + 3] = 255; }
fs.writeFileSync(path.join(OUT, 'provinces.png'), PNG.sync.write(png, { colorType: 2 }));

// stylised terrain texture (terrain map mode) + hillshade (relief under political colours)
{
  const tex = new Uint8Array(W * H * 4), sh = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const land = cls[i] !== 0; const s = Math.max(0.55, Math.min(1.35, 1 + (shadeF[i] - 1) * 1.6));
    let r = sat[i * 3], g = sat[i * 3 + 1], b = sat[i * 3 + 2];
    // lift the dark Blue Marble tones into a painted palette
    const L = (r + g + b) / 3, k = 1.25; r = Math.min(235, (r - L) * 1.5 + L * k + 30); g = Math.min(225, (g - L) * 1.5 + L * k + 32); b = Math.min(200, (b - L) * 1.3 + L * k * 0.85 + 14);
    // filmic shoulder so deserts read as warm sand, not white
    const tone = v => 232 * (1 - Math.exp(-v / 150));
    r = tone(r) * 1.02; g = tone(g) * 0.97; b = tone(b) * 0.86;
    if (land) { r *= s; g *= s; b *= s; }
    tex[i * 4] = Math.min(255, r); tex[i * 4 + 1] = Math.min(255, g); tex[i * 4 + 2] = Math.min(255, b); tex[i * 4 + 3] = 255;
    const v = land ? Math.round(Math.min(255, s * 170)) : 170; sh[i * 4] = v; sh[i * 4 + 1] = Math.round(Math.min(255, steep[i] * 1200)); sh[i * 4 + 2] = river[i] ? 255 : 0; sh[i * 4 + 3] = 255;
  }
  fs.writeFileSync(path.join(OUT, 'terrain.jpg'), jpeg.encode({ data: tex, width: W, height: H }, 82).data);
  fs.writeFileSync(path.join(OUT, 'relief.jpg'), jpeg.encode({ data: sh, width: W, height: H }, 88).data);
}
// land province id -> its group (ids are numbered group by group, counts[g] each)
const groupOfId = new Int32Array(N).fill(-1);
if (REFGROUPS) { // by pixel vote (a group voronoi could not seed fully has fewer ids than asked)
  const vote = new Map();
  for (let i = 0; i < W * H; i++) { const l = labels[i], g = grp[i]; if (!l || g < 0 || g >= LANDG || P[l].kind !== 'land') continue; const k = l * 8192 + g; vote.set(k, (vote.get(k) || 0) + 1); }
  const bv = new Int32Array(N);
  for (const [k, v] of vote) { const l = Math.floor(k / 8192), g = k % 8192; if (v > bv[l]) { bv[l] = v; groupOfId[l] = g; } } }
const provinces = P.slice(1).map(p => {
  const o = { id: p.id, name: p.name, k: p.kind[0], c: [Math.round(p.cx), Math.round(p.cy)], ll: [+p.lon.toFixed(2), +p.lat.toFixed(2)], adj: [...p.adj].filter(a => a > 0).sort((a, b) => a - b), area: Math.round(p.areaKm2) };
  if (p.kind === 'land') Object.assign(o, { t: p.terrain, g: p.good, r: p.religion, d: p.dev, own: owner[p.id] || null, coast: p.coast || undefined, node: p.node, nat: p.natives, st: p.straits, sa: stateOf[p.id] });
  if (p.kind === 'sea') o.node = p.node;
  if (REFGROUPS && p.kind === 'land') o.rg = groupOfId[p.id];
  return o;
});
const nations = NATS.map(([tag, name, lon, lat, reach, extras = [], o = {}]) => {
  if (!capitals[tag]) return null;
  const hash = [...tag].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const color = o.color || `hsl(${hash % 360},${45 + hash % 30}%,${42 + (hash >> 3) % 22}%)`;
  return { tag, name, capital: capitals[tag], color, rel: o.rel || P[capitals[tag]].religion, tech: o.tech, gov: o.gov || 'monarchy', subjectOf: o.subjectOf, union: o.union, hre: !!o.hre || undefined, elector: o.elector, emperor: o.emperor, ruler: o.ruler, rn: o.rn };
}).filter(Boolean);
const world = { version: 2, stateNames, rivers: riverLines, lakes: lakeLines, width: W, height: H, latTop: LAT_TOP, latBot: LAT_BOT, landCount: LANDN, prices: PRICES, nodes: NODES.map(n => ({ id: n[0], ll: [n[1], n[2]], out: n[3].map(o => nodeIdx[o]) })), nations, provinces, ...(REFGROUPS ? { refGroups: REFGROUPS } : {}) };
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));
const owned = landIds.filter(i => owner[i]).length;
console.log(`land ${landIds.length}, owned ${owned}, waste ${P.filter(p => p.kind === 'waste').length}, sea ${P.filter(p => p.kind === 'sea').length}`);
const ownCounts = {}; for (const id of landIds) if (owner[id]) ownCounts[owner[id]] = (ownCounts[owner[id]] || 0) + 1;
console.log(Object.entries(ownCounts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([t, c]) => `${t}:${c}`).join(' '));
console.log('size', (fs.statSync(path.join(OUT, 'provinces.png')).size / 1e6).toFixed(2), 'MB png,', (fs.statSync(path.join(OUT, 'world.json')).size / 1e6).toFixed(2), 'MB json');
