# Realms 1444

A fast, browser-based grand strategy game that starts on 11 November 1444. It plays like the classic
"1444 start" formula: development, trade nodes, fire/shock battles, missions, Great Powers. It's built so
we can change the rules over time. Runs entirely in the browser. No server, no build step.

*"Realms 1444" is a working title.*

## Play locally

```bash
npm install          # only needed to regenerate the map
npm run serve        # then open http://localhost:8080
```

Any static file server works (`python3 -m http.server -d public 8080` too). Opening `index.html`
straight from disk won't work, because browsers block `fetch()` on `file://`.

**Controls**: drag to pan, scroll to zoom, click a province or army, right-click to move the selected army.
Space pauses, 1–5 set the speed, Esc clears the selection.

## Put it on GitHub Pages

1. Create a public repo and push this folder to `main`.
2. Repo → Settings → Pages → Source: **GitHub Actions**.
3. The workflow in `.github/workflows/pages.yml` publishes `public/` on every push.
   The game will be at `https://<user>.github.io/<repo>/`.

## What's in the box

| | |
|---|---|
| **Map** | 3,383 land provinces, 121 wastelands, 340 sea zones. Province shapes are traced from a reference province map (MapChart, see Credits) that was warped onto our coastline, so Silesia, Bohemia, Normandy and the rest have their familiar outlines. Borders and coasts are smooth vector lines at any zoom. Terrain types come from satellite imagery. |
| **1444 setup** | Hand-drawn 1444 outlines for Europe, the Near East and Russia (`tools/data/realms1444.mjs`): Portugal, Granada, Navarre, Aragon with Roussillon, France with its appanages, English Normandy, Gascony and Calais, Burgundy, the Italian states, the Teutonic and Livonian Orders, Muscovy, Novgorod, the Ottomans and their neighbours. Real 1444 rulers and familiar colours. |
| **Ideas and policies** | 19 idea groups of 7 ideas each (Administrative, Economic, Expansion, Humanist, Innovative, Religious, Diplomatic, Espionage, Influence, Trade, Exploration, Maritime, Offensive, Defensive, Quality, Quantity, Aristocratic, Plutocratic, Naval), a slot every 3 administrative techs, national ideas for 27 major realms plus regional sets for everyone else (one unlocks per 3 group ideas), and 17 policies unlocked by pairs of finished groups. |
| **Estates** | Clergy, Nobility and Burghers with loyalty and influence, three privileges each, a once-a-decade favour, bonuses when loyal, penalties when not, and revolts when a powerful estate turns disloyal. |
| **Missions** | 306 missions in 28 trees (Castile, Portugal, France, England, Austria, the Ottomans, Muscovy, Poland, Sweden, Venice, Ming, Japan…), five columns each, in a classic-style mission window with ✓/✗ requirement checklists. |
| **Map look** | Classic 2D strategy-map style: political colours lit by real relief, painted terrain mode, shallow coastal water, rivers and lakes, heavy country borders with an inner shadow, nation names curved along each realm, province names when zoomed in, hover tooltips. |
| **Interface** | Draggable event letters that list exactly what each choice does, an alerts column (mission ready, tech affordable, idle colonist, debt, unrest, wars), and a visual mission tree. |
| **Economy** | Tax / production / manpower development, trade goods & prices, 73 trade nodes with steering towards home nodes, buildings (2 tiers), advisors, loans, inflation, bankruptcy, coring & autonomy, institutions that spread from their origin. |
| **Combat** | Regiments of infantry/cavalry/artillery, combat width, front & back rows, 3-day fire/shock phases with dice, morale & discipline, terrain penalties, stackwipes, sieges with fort levels, attrition, reinforcement, rebels, generals with fire/shock/manoeuvre/siege pips, mercenaries (no manpower, paid in ducats), missionaries. **Late-game artillery is toned down** (see DESIGN.md). |
| **Diplomacy** | Improve relations, royal marriages, guarantees, military access, peaceful annexation of subjects, casus belli, call to arms, warscore (occupation + battles + ticking), peace deals, truces, aggressive expansion, coalitions, alliances, rivals, vassals & personal unions, HRE defence and elections. |
| **AI** | Every non-player nation runs a monthly strategic layer and a tactical army layer. Mission trees and "historical momentum" pull it towards a plausible history (Constantinople, the Reconquista, Spain, Russia, the Safavids, colonisation of the Americas…). |
| **Great Powers** | Top 8 by score, with intervention in wars, a "dominant power" opinion penalty and coalition pressure on the leader. |
| **Events** | Popup events with choices, fixed historical events (Kalmar Union, Wars of the Roses, Isabella & Ferdinand, Burgundian succession, Columbus, the Reformation, Spain, Russia, Qing, Prussia, Great Britain, the Revolution) and historical spawns (Kazakhs, Safavids, Mughals, Dutch Revolt). |

## Project layout

```
public/                 ← everything GitHub Pages serves
  index.html, style.css
  data/provinces.png    ← province ID map (R + G·256 = province id)
  data/terrain.jpg      ← painted terrain texture
  data/relief.jpg       ← hillshade (R) and steepness (G)
  data/borders.json     ← smooth vector borders between provinces
  data/world.json       ← provinces, nations, trade nodes, prices
  src/main.js           ← UI controller
  src/ui/map.js         ← map renderer (repaints only changed provinces)
  src/engine/           ← pure game logic, also runs in Node (preview.js explains event choices)
    state.js  core.js  economy.js  military.js  diplomacy.js
    ai.js  missions.js  events.js  effects.js  world.js  sim.js  util.js
    statecraft.js         ← ideas, policies, estates, diplomatic actions, generals, mercenaries, missionaries
  src/data/             ← content: config.js (all balance knobs), missions.js,
                          events.js, areas.js, ideas.js (national ideas), ideagroups.js (groups, policies)
tools/
  build-map.mjs         ← regenerates the map + 1444 setup
  reference/            ← reference province map (MapChart PNGs) and register.py, which warps it onto our coastline
  voronoi.c             ← fast province generator (compiled automatically)
  data/geo.mjs          ← density regions, wastelands, terrain, goods, religion
  data/nations1444.mjs  ← the 1444 nations, colours, rulers
  data/realms1444.mjs   ← hand-drawn 1444 realm outlines
  fetch-data.mjs        ← downloads large source data for map builds
  data/raw/             ← source imagery, rivers and lakes
  headless.mjs          ← run the AI for N years without a browser
  render-preview.mjs    ← PNG preview of the political map
```

## Common tasks

* **Change balance**: `public/src/data/config.js`.
* **Add or edit missions**: `public/src/data/missions.js` (goals and rewards are plain data).
* **Add events**: `public/src/data/events.js`.
* **Regenerate the map** after editing `tools/data/*`: `npm run build:map` (needs `gcc`; it downloads the 40 MB admin-regions file the first time).
* **Change province shapes**: edit `tools/reference/provinces.png` (one flat colour per province, black lines between them) or
  `wastelands.png`, then run `python3 tools/reference/register.py` (needs `numpy scipy pillow`) and `npm run build:map`.
  Without the files in `.build/` that `register.py` writes, the build falls back to provinces generated from Natural Earth regions.
* **Check the AI keeps history plausible**: `npm run sim -- 150 plausible`. It prints the
  top nations every 25 years and whether key historical outcomes happened.

## Tuning the map

1444 borders come from the outlines in `tools/data/realms1444.mjs` (a province belongs to the last outline
containing its centre). Everywhere else, realms grow from the capital and reach in `tools/data/nations1444.mjs`.
To fix a border, edit an outline (lon/lat points) and rebuild. Province names come from the
nearest real-world place, with 1444 overrides in `NAME_FIX` (`tools/data/geo.mjs`). Expect some
modern names until we do a naming pass.

## Credits and legal

All code, data tables, missions, ideas and event text are original to this project. No files, text or art from
any commercial game are included.

**Province reference map**: the province outlines in `tools/reference/` come from blank maps made with
[MapChart](https://www.mapchart.net/), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Our derived province map (`public/data/provinces.png`, `borders.json`) is shared under the same licence. Geography is from Natural Earth (public domain). The relief and colour imagery is NASA Blue Marble
(public domain), in the 2048-px versions distributed with three.js (MIT), stored in `tools/data/raw/`.
