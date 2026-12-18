// Downloads the large public-domain source files the map generator needs (only for `npm run build:map`).
// The game itself never needs these: public/data/ already contains the generated map.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const RAW = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'raw');
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const files = { 'ne_10m_admin_1.geojson': NE + 'ne_10m_admin_1_states_provinces.geojson' };
fs.mkdirSync(RAW, { recursive: true });
for (const [name, url] of Object.entries(files)) {
  const dest = path.join(RAW, name);
  if (fs.existsSync(dest)) { console.log('have', name); continue; }
  process.stdout.write(`downloading ${name}… `);
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer())); console.log('done');
}
