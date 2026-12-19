// Flags drawn as small SVGs. Major realms get hand-made designs based on their historical banners;
// everyone else gets a heraldic design generated from their tag and colour, so every realm is recognisable.
const W = 30, H = 20;
const FLAGS = {
  ENG: [['field', '#fff'], ['cross', '#c8102e']],
  SCO: [['field', '#0065bd'], ['saltire', '#fff']],
  FRA: [['field', '#1f3fa8'], ['fleur', '#f3d36b', 3]],
  CAS: [['quarterly', '#b71c1c', '#f2f2f2'], ['tower', '#f3d36b', 0], ['tower', '#f3d36b', 1], ['lion', '#7a2a8f', 4], ['lion', '#7a2a8f', 5]],
  ARA: [['pales', '#f3c731', '#c8102e', 9]],
  POR: [['field', '#f4f4f4'], ['shield', '#1f4fa8'], ['bezants', '#fff']],
  HAB: [['fess3', '#c8102e', '#fff', '#c8102e']],
  BOH: [['field', '#c8102e'], ['lion', '#fff']],
  HUN: [['bars', '#c8102e', '#fff', 8]],
  POL: [['field', '#dc143c'], ['eagle', '#fff']],
  LIT: [['field', '#a52a2a'], ['rider', '#fff']],
  MOS: [['field', '#c8102e'], ['rider', '#fff']],
  NOV: [['field', '#f2f2f2'], ['bear', '#2b2b2b']],
  TUR: [['field', '#c8102e'], ['crescent', '#fff'], ['star_r', '#fff']],
  BYZ: [['field', '#7a1f8a'], ['eagle2', '#f3d36b']],
  MAM: [['field', '#f3d36b'], ['crescent', '#2b2b2b']],
  VEN: [['field', '#b71c1c'], ['lion', '#f3d36b']],
  MLO: [['field', '#fff'], ['cross', '#c8102e', 'centred']],
  FLO: [['field', '#fff'], ['fleur', '#c8102e', 1]],
  NAP: [['field', '#1f3fa8'], ['fleur', '#f3d36b', 3], ['label', '#c8102e']],
  PAP: [['pales', '#f3d36b', '#fff', 2], ['keys', '#c8a000']],
  BUR: [['bends', '#1f3fa8', '#f3d36b', 6], ['border', '#c8102e']],
  BRI: [['field', '#fff'], ['ermine', '#111']],
  DAN: [['field', '#c8102e'], ['nordic', '#fff']],
  SWE: [['field', '#005aa7'], ['nordic', '#fecc00']],
  NOR: [['field', '#c8102e'], ['lion', '#f3d36b']],
  TEU: [['field', '#fff'], ['cross', '#111', 'centred']],
  LVO: [['field', '#fff'], ['cross', '#8b0000', 'centred']],
  BRA: [['field', '#fff'], ['eagle', '#c8102e']],
  SAX: [['bars', '#111', '#f3d36b', 10], ['bend', '#2e7d32']],
  PAL: [['field', '#111'], ['lion', '#f3d36b']],
  BAV: [['lozenges', '#fff', '#3a7fd0']],
  SWI: [['field', '#d52b1e'], ['cross', '#fff', 'centred']],
  SAV: [['field', '#d52b1e'], ['cross', '#fff', 'centred']],
  GEN: [['field', '#fff'], ['cross', '#d52b1e', 'centred']],
  NAV: [['field', '#c8102e'], ['chains', '#f3d36b']],
  GRA: [['field', '#2e7d32'], ['pomegranate', '#d52b1e']],
  MOR: [['field', '#c1272d'], ['star', '#2e7d32']],
  TIM: [['field', '#111'], ['circles3', '#f3d36b']],
  MNG: [['field', '#f3d36b'], ['sun', '#c8102e']],
  JZH: [['field', '#f3d36b'], ['dragon', '#1f3fa8']],
  KOR: [['field', '#fff'], ['taeguk', '#c8102e', '#1f3fa8']],
  ASH: [['field', '#fff'], ['circles2', '#111']],
  VIJ: [['field', '#c8102e'], ['boar', '#f3d36b']],
  BAH: [['field', '#2e7d32'], ['crescent', '#fff']],
  DLH: [['field', '#2e7d32'], ['crescent', '#f3d36b']],
  QAR: [['field', '#111'], ['sheep', '#fff']],
  AKK: [['field', '#fff'], ['sheep', '#111']],
  GOL: [['field', '#f3d36b'], ['tamga', '#c8102e']],
  CRI: [['field', '#5ab4e5'], ['tamga', '#f3d36b']],
  ETH: [['fess3', '#078930', '#fcdd09', '#da121a']],
  MAL: [['field', '#f3d36b'], ['circle', '#14a33a']],
  SON: [['field', '#c58b2b'], ['circle', '#111']],
  AZT: [['field', '#2e7d32'], ['sun', '#f3d36b']],
  INC: [['fess7', ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982', '#5bcefa']]],
  SPA: [['fess3', '#c60b1e', '#ffc400', '#c60b1e']],
};
// forms that replace the realm's flag (by the new name)
const FORMED = {
  'Spain': [['fess3', '#c60b1e', '#ffc400', '#c60b1e']],
  'Great Britain': [['field', '#012169'], ['saltire', '#fff'], ['cross', '#c8102e']],
  'Prussia': [['bars', '#fff', '#111', 2], ['eagle', '#111']],
  'Russia': [['fess3', '#fff', '#0039a6', '#d52b1e']],
  'Italy': [['pales3', '#009246', '#fff', '#ce2b37']],
  'Tuscany': [['field', '#f3d36b'], ['balls', '#c8102e']],
  'Netherlands': [['fess3', '#ff7f00', '#fff', '#1f3fa8']],
  'Germany': [['fess3', '#111', '#c8102e', '#f3d36b']],
  'Japan': [['field', '#fff'], ['circle', '#bc002d']],
  'Commonwealth': [['quarterly', '#dc143c', '#a52a2a'], ['eagle', '#fff', 0], ['rider', '#fff', 1]],
  'Scandinavia': [['field', '#b03040'], ['nordic', '#f3d36b']],
  'Roman Empire': [['field', '#7a1f8a'], ['eagle2', '#f3d36b']],
  'Qing': [['field', '#f3d36b'], ['dragon', '#1f3fa8']],
};

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const lum = hex => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
const toHex = c => { if (c.startsWith('#')) return c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c; const m = c.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/); if (!m) return '#888888';
  const h = +m[1] / 360, s = +m[2] / 100, l = +m[3] / 100; const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
const METALS = ['#f3d36b', '#f2f2f2'];

function generated(n) {
  const h = hash(n.tag), base = toHex(n.color || '#888'), metal = lum(base) > 150 ? '#222222' : METALS[h % 2], alt = toHex(`hsl(${(h >> 5) % 360},55%,${lum(base) > 150 ? 32 : 70}%)`);
  const div = ['field', 'fess2', 'pale2', 'chief', 'bend', 'cross', 'saltire', 'quarterly', 'border', 'canton', 'pales3', 'fess3'][h % 12];
  const g = n.techGroup || '', r = n.rel || '';
  const pool = ['sunni', 'shiite', 'ibadi'].includes(r) ? ['crescent', 'crescent', 'star', null] : ['nomadic'].includes(g) || r === 'tengri' ? ['tamga', 'sun', 'crescent', null]
    : ['chinese'].includes(g) || ['confucian', 'buddhist', 'shinto', 'mahayana', 'theravada'].includes(r) ? ['circle', 'sun', null, null] : ['indian'].includes(g) || r === 'hindu' ? ['sun', 'circle', 'lozenge', null]
    : ['north_american', 'mesoamerican', 'andean', 'sub_saharan'].includes(g) ? ['sun', 'lozenge', 'circle', null] : ['lion', 'eagle', 'cross_small', 'star', 'tower', null];
  const ch = pool[(h >> 4) % pool.length];
  const spec = [];
  if (div === 'field') spec.push(['field', base]);
  else if (div === 'fess2') spec.push(['fess2', base, metal]);
  else if (div === 'pale2') spec.push(['pale2', base, metal]);
  else if (div === 'chief') spec.push(['field', base], ['chief', metal]);
  else if (div === 'quarterly') spec.push(['quarterly', base, metal]);
  else if (div === 'pales3') spec.push(['pales3', base, metal, base]);
  else if (div === 'fess3') spec.push(['fess3', base, metal, alt]);
  else spec.push(['field', base], [div, div === 'border' || div === 'canton' ? alt : metal]);
  if (ch && !['quarterly', 'cross', 'saltire', 'bend'].includes(div)) spec.push([ch, ['fess2', 'pale2', 'fess3', 'pales3'].includes(div) ? (div === 'pales3' ? base : '#ffffff') : metal]);
  return spec;
}
// simplified charges: shapes only, readable at 30×20
const C = { cx: W / 2, cy: H / 2 };
function charge(kind, col, col2, q) {
  const [x, y, s] = q === 0 ? [W / 4, H / 4, 0.5] : q === 1 ? [3 * W / 4, 3 * H / 4, 0.5] : q === 4 ? [3 * W / 4, H / 4, 0.5] : q === 5 ? [W / 4, 3 * H / 4, 0.5] : q === 3 ? [W / 2, H / 2, 0.85] : [C.cx, C.cy, 1];
  const t = `transform="translate(${x} ${y}) scale(${s})"`;
  switch (kind) {
    case 'star': return `<path ${t} fill="${col}" d="M0-6 1.8-1.9 6.3-1.9 2.6 0.8 4 5.2 0-2.4-4 5.2-2.6 0.8-6.3-1.9-1.8-1.9z"/>`;
    case 'star_r': return `<path transform="translate(${x + 4.2} ${y}) scale(0.38) rotate(-18)" fill="${col}" d="M0-6 1.8-1.9 6.3-1.9 2.6 0.8 4 5.2 0-2.4-4 5.2-2.6 0.8-6.3-1.9-1.8-1.9z"/>`;
    case 'circle': return `<circle ${t} r="5" fill="${col}"/>`;
    case 'sun': return `<g ${t} fill="${col}"><circle r="3.6"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="-0.6" y="-7" width="1.2" height="3" transform="rotate(${a})"/>`).join('')}</g>`;
    case 'crescent': return `<path transform="translate(${x - 1.2 * s} ${y}) scale(${s})" fill="${col}" d="M0-6a6 6 0 1 0 0 12a7.6 7.6 0 0 1 0-12z"/>`;
    case 'lozenge': return `<path ${t} fill="${col}" d="M0-6 4 0 0 6-4 0z"/>`;
    case 'cross_small': return `<path ${t} fill="${col}" d="M-1.3-6h2.6v4.7h4.7v2.6h-4.7v4.7h-2.6v-4.7h-4.7v-2.6h4.7z"/>`;
    case 'tower': return `<path ${t} fill="${col}" d="M-4 6v-8h-1v-3h2v1.5h1.4v-1.5h3.2v1.5h1.4v-1.5h2v3h-1v8z"/>`;
    case 'lion': case 'bear': case 'boar': return `<path ${t} fill="${col}" d="M-2-6.5L0-6l1 1.5-.5 1.5 2 1.5 1 2 1.5-2 1-2 .8.5-1 2.5-1.3 2v2l1 2 1 1H4l-1-2-1.5-.5-1 2.5H-1l.5-2.5-1-2-1-1.5-2 1-.5-.7 2-1.3-1.5-1-.5-1h2l-.5-1.5h-1.5l1-1.5z"/>`;
    case 'sheep': return `<g ${t} fill="${col}"><ellipse cx="0.6" cy="0" rx="4.6" ry="3"/><ellipse cx="-4.6" cy="-2" rx="1.8" ry="1.3"/><rect x="-3" y="2" width="1.1" height="3.6"/><rect x="-0.6" y="2" width="1.1" height="3.6"/><rect x="2" y="2" width="1.1" height="3.6"/><rect x="3.8" y="1.6" width="1.1" height="4"/></g>`;
    case 'eagle': case 'eagle2': return `<path ${t} fill="${col}" d="M0-6.5c.9 0 1.5.6 1.4 1.5l.6.5 1.1-1.4.9.6 1.1-1.3.9.8.9-.9.6.7-.3 3.1-1.3 1.3-1.9.3-1.3.7.7 1.4 1.5.6-1.1.8-1.3-.5-.3 1.3.7 1.5-1.6-.4L0 6.5l-.6-1.5-1.6.4.7-1.5-.3-1.3-1.3.5-1.1-.8 1.5-.6.7-1.4-1.3-.7-1.9-.3L-6.5-2l-.3-3.1.6-.7.9.9.9-.8 1.1 1.3.9-.6L-1.3-4.5l.6-.5C-.8-5.9-.9-6.5 0-6.5z"/>`;
    case 'rider': return `<path ${t} fill="${col}" d="M-7 5.5l1.2-3 .5-2.4 2.6-1.4 2.4-.1.8-1.8-.4-1.6 1-1.2 1 .5-.1 1.4 1.6.3L5-6.6l.9.4-1.8 2.9.6.5 2.2-.4.8 1-1.9 1.2.2 2.9 1 3.6H5.6L4.8 2.3H1.1L.3 5.5h-1.4l.5-3.1-1.6-.2-1.7 3.3z"/>`;
    case 'dragon': return `<path ${t} fill="none" stroke="${col}" stroke-width="1.6" d="M-7 3c3-6 5 4 8-2s4 2 6-3"/>`;
    case 'fleur': return (q === 3 ? [[-7, -3], [7, -3], [0, 4]] : [[0, 0]]).map(([dx, dy]) => `<path transform="translate(${C.cx + dx} ${C.cy + dy}) scale(${q === 3 ? 0.5 : 0.9})" fill="${col}" d="M0-7c2 2 2 4 0 7c-2-3-2-5 0-7zM0 0c3-3 6-2 5 1-1 2-3 1-3 0M0 0c-3-3-6-2-5 1 1 2 3 1 3 0M-4 1h8v1.6h-8zM-1 2h2v4h-2z"/>`).join('');
    case 'keys': return `<g ${t} stroke="${col}" stroke-width="1.4" fill="none"><path d="M-5-5 5 5M5-5-5 5"/><circle cx="-5" cy="5" r="1.3"/><circle cx="5" cy="5" r="1.3"/></g>`;
    case 'chains': return `<g ${t} stroke="${col}" stroke-width="1.2" fill="none"><rect x="-6" y="-6" width="12" height="12"/><path d="M-6-6 6 6M6-6-6 6M0-6v12M-6 0h12"/></g>`;
    case 'pomegranate': return `<g ${t}><circle r="4.5" fill="${col}"/><path fill="#2e7d32" d="M-1-4 0-7 1-4z"/></g>`;
    case 'tamga': return `<path ${t} fill="none" stroke="${col}" stroke-width="1.6" d="M-5-5v6c0 4 10 4 10 0v-6M0-6v11"/>`;
    case 'circles2': return `<g fill="none" stroke="${col}" stroke-width="1.4"><circle cx="${C.cx}" cy="${C.cy}" r="6"/><path d="M${C.cx - 6} ${C.cy - 1.5}h12M${C.cx - 6} ${C.cy + 1.5}h12"/></g>`;
    case 'circles3': return [[-4, -2.5], [4, -2.5], [0, 3]].map(([dx, dy]) => `<circle cx="${C.cx + dx}" cy="${C.cy + dy}" r="2.6" fill="${col}"/>`).join('');
    case 'balls': return [[-5, -4], [0, -5], [5, -4], [-5, 2], [5, 2], [0, 5]].map(([dx, dy]) => `<circle cx="${C.cx + dx}" cy="${C.cy + dy}" r="1.9" fill="${col}"/>`).join('');
    case 'taeguk': return `<g ${t}><path fill="${col}" d="M-5 0a5 5 0 0 1 10 0a2.5 2.5 0 0 1-5 0a2.5 2.5 0 0 0-5 0z"/><path fill="${col2}" d="M-5 0a5 5 0 0 0 10 0a2.5 2.5 0 0 1-5 0a2.5 2.5 0 0 0-5 0z"/></g>`;
    case 'bezants': return [[-2.5, -1.5], [2.5, -1.5], [0, 1.5], [-2.5, 4], [2.5, 4]].map(([dx, dy]) => `<circle cx="${C.cx + dx}" cy="${C.cy + dy - 1}" r="1.1" fill="${col}"/>`).join('');
    case 'ermine': return [[-8, -5], [0, -5], [8, -5], [-4, 0], [4, 0], [-8, 5], [0, 5], [8, 5]].map(([dx, dy]) => `<path fill="${col}" d="M${C.cx + dx} ${C.cy + dy - 2}l1 2.5h-2z"/>`).join('');
    case 'label': return `<path fill="${col}" d="M6 2h18v2H6zM9 4h2v3H9zM14 4h2v3h-2zM19 4h2v3h-2z"/>`;
    default: return '';
  }
}
function layer([kind, a, b, c]) {
  switch (kind) {
    case 'field': return `<rect width="${W}" height="${H}" fill="${a}"/>`;
    case 'cross': return b === 'centred' ? `<path fill="${a}" d="M12.5 3h5v5.5H25v3h-7.5V17h-5v-5.5H5v-3h7.5z"/>` : `<path fill="${a}" d="M13 0h4v${H}h-4zM0 8h${W}v4H0z"/>`;
    case 'nordic': return `<path fill="${a}" d="M8.5 0h4v${H}h-4zM0 8h${W}v4H0z"/>`;
    case 'saltire': return `<path stroke="${a}" stroke-width="3.4" d="M0 0L${W} ${H}M${W} 0L0 ${H}"/>`;
    case 'fess2': return `<rect width="${W}" height="${H / 2}" fill="${a}"/><rect y="${H / 2}" width="${W}" height="${H / 2}" fill="${b}"/>`;
    case 'pale2': return `<rect width="${W / 2}" height="${H}" fill="${a}"/><rect x="${W / 2}" width="${W / 2}" height="${H}" fill="${b}"/>`;
    case 'fess3': return [a, b, c].map((col, k) => `<rect y="${k * H / 3}" width="${W}" height="${H / 3 + 0.2}" fill="${col}"/>`).join('');
    case 'pales3': return [a, b, c].map((col, k) => `<rect x="${k * W / 3}" width="${W / 3 + 0.2}" height="${H}" fill="${col}"/>`).join('');
    case 'fess7': return a.map((col, k) => `<rect y="${k * H / 7}" width="${W}" height="${H / 7 + 0.2}" fill="${col}"/>`).join('');
    case 'bars': return `<rect width="${W}" height="${H}" fill="${a}"/>` + Array.from({ length: c }, (_, k) => k % 2 ? `<rect y="${k * H / c}" width="${W}" height="${H / c}" fill="${b}"/>` : '').join('');
    case 'pales': return `<rect width="${W}" height="${H}" fill="${a}"/>` + Array.from({ length: c }, (_, k) => k % 2 ? `<rect x="${k * W / c}" width="${W / c}" height="${H}" fill="${b}"/>` : '').join('');
    case 'bends': { const st = (W + H) / c; return `<rect width="${W}" height="${H}" fill="${a}"/>` + Array.from({ length: c }, (_, k) => k % 2 ? `<path fill="${b}" d="M${-H + k * st} 0h${st}l${H} ${H}h${-st}z"/>` : '').join(''); }
    case 'chief': return `<rect width="${W}" height="${H / 3}" fill="${a}"/>`;
    case 'bend': return `<path stroke="${a}" stroke-width="4" d="M0 0L${W} ${H}"/>`;
    case 'quarterly': return `<rect width="${W}" height="${H}" fill="${a}"/><rect x="${W / 2}" width="${W / 2}" height="${H / 2}" fill="${b}"/><rect y="${H / 2}" width="${W / 2}" height="${H / 2}" fill="${b}"/>`;
    case 'border': return `<rect x="1.2" y="1.2" width="${W - 2.4}" height="${H - 2.4}" fill="none" stroke="${a}" stroke-width="2.4"/>`;
    case 'canton': return `<rect width="${W / 2.2}" height="${H / 2}" fill="${a}"/>`;
    case 'lozenges': { let s = `<rect width="${W}" height="${H}" fill="${a}"/>`; for (let y = -1; y < 5; y++) for (let x = -1; x < 7; x++) if ((x + y) % 2 === 0) s += `<path fill="${b}" d="M${x * 5 + 2.5} ${y * 5}l2.5 2.5-2.5 2.5-2.5-2.5z" transform="translate(0 ${(x % 2) * 2.5})"/>`; return s; }
    case 'shield': return `<path fill="${a}" d="M10 4h10v7c0 4-5 6-5 6s-5-2-5-6z"/>`;
    default: return typeof b === 'number' ? charge(kind, a, null, b) : charge(kind, a, b, c);
  }
}
const cache = new Map();
export function flagSVG(n, size = 24) {
  if (!n) return '';
  const spec = FORMED[n.name] || FLAGS[n.tag] || generated(n);
  const key = n.tag + n.name + size;
  if (!cache.has(key)) cache.set(key, `<svg class="flag" viewBox="0 0 ${W} ${H}" width="${size}" height="${Math.round(size * H / W)}" aria-hidden="true">${spec.map(layer).join('')}<rect width="${W}" height="${H}" rx="1.5" fill="none" stroke="rgba(0,0,0,.45)" stroke-width=".8"/></svg>`);
  return cache.get(key);
}
