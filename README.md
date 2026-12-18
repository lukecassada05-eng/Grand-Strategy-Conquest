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

**Controls**: drag (with momentum) or WASD/arrow keys to pan; scroll, +/− or double-click to zoom; Home jumps to your capital. Click a province, army or fleet; right-click to move the selected army or fleet (shift + right-click adds a waypoint). Space pauses, 1–5 set the speed, Esc clears the selection.

**Interface**: menus along the top left (Court, Economy, Trade, Technology, Ideas, Diplomacy, Subjects, Military, Navy, Estates, Missions, Decisions, Ledger, Log) open a panel on the left; the province view opens bottom left; the outliner (armies, fleets, wars) sits top right; map modes and the Empire, Papacy and Mandate buttons sit bottom right.

## Put it on GitHub Pages

1. Create a public repo and push this folder to `main`.
2. Repo → Settings → Pages → Source: **GitHub Actions**.
3. The workflow in `.github/workflows/pages.yml` publishes `public/` on every push.
   The game will be at `https://<user>.github.io/<repo>/`.

## What's in the box

| | |
|---|---|
| **Map** | 3,436 land provinces, 121 wastelands, 340 sea zones. The map uses the reference province map's own geometry (MapChart, see Credits), like EU4's enlarged Europe and Mediterranean, so every province has exactly the drawn shape. Terrain imagery and rivers are warped onto it. Borders and coasts are smooth vector lines at any zoom. Terrain types come from satellite imagery. |
| **1444 setup** | Owners and colours of every province come from a 1444 reference map (`tools/reference/owners.png` + `owners_legend.json`, read by `owners.py`): about 640 nations, from England and the Ottomans to the Iroquois tribes, Japanese clans and Holy Roman Empire minors. Without that file the build falls back to hand-drawn 1444 outlines for Europe, the Near East and Russia (`tools/data/realms1444.mjs`): Portugal, Granada, Navarre, Aragon with Roussillon, France with its appanages, English Normandy, Gascony and Calais, Burgundy, the Italian states, the Teutonic and Livonian Orders, Muscovy, Novgorod, the Ottomans and their neighbours. Real 1444 rulers and familiar colours. |
| **Ideas and policies** | 19 idea groups of 7 ideas each (Administrative, Economic, Expansion, Humanist, Innovative, Religious, Diplomatic, Espionage, Influence, Trade, Exploration, Maritime, Offensive, Defensive, Quality, Quantity, Aristocratic, Plutocratic, Naval), a slot every 3 administrative techs, national ideas for 27 major realms plus regional sets for everyone else (one unlocks per 3 group ideas), and 17 policies unlocked by pairs of finished groups. |
| **Navies** | Heavy ships, light ships, galleys and transports built in coastal ports; fleets sail the sea zones, fight naval battles, retreat to port, repair, and blockade besieged ports. Armies need transports to cross the sea, and a stronger hostile fleet blocks the crossing. Light ships protect trade. Naval force limit from coastal development. |
| **Limits** | Land and naval force limits: every 10% over costs 30% more upkeep, slows manpower recovery and raises inflation. Each province feeds a number of regiments set by its development and terrain (supply limit); bigger stacks suffer attrition. |
| **Economy** | Loans you can take and repay, merchants who steer or collect in trade nodes, institutions you can embrace (cost falls as they spread; each missing one makes technology 10% dearer). |
| **Peace deals** | An EU4-style negotiation window: pick provinces (with cores, claims and occupation shown), gold, vassalisation, personal unions (from union claims) or releasing nations; see the warscore cost, whether they will accept, and the aggressive expansion each nearby realm will gain. You can also offer concessions when losing. Truces can never be broken. |
| **States** | 882 states of 3–6 provinces. Land in your states pays full taxes and manpower; territories pay half but are calmer. The number of states grows with administrative technology. States map mode. |
| **Forts** | Fort icons on the map; enemy forts exert a zone of control (you cannot march past them without taking them); blockades speed up sieges of ports. |
| **Shogunate** | Every Japanese clan is a daimyo under the Shogun; daimyos keep the peace and pay tribute while his authority is high, fight each other when it is low, and whoever holds Kyoto can take the title. |
| **Aztec doom** | Doom rises every month; victories, conquests and great sacrifices hold it back; Flower Wars give a reason to fight every Mesoamerican neighbour. |
| **Holy Roman Empire** | Emperor, seven electors, ~70 member states, imperial authority, seven reforms from the Imperial Diet to the Renewal of the Empire (which vassalises every prince), the Public Peace that bans wars between princes, elections on the Emperor's death. |
| **Papacy** | Papal influence for Catholic realms, a yearly Papal controller with bonuses, investing in the Curia, excommunication. |
| **Mandate of Heaven** | The Emperor of China's mandate rises and falls with stability, peace, debt and occupation; whoever takes Beijing from a failing Emperor claims it. |
| **Rebels** | Pretenders, separatists and peasant revolts. Pretenders who hold the capital or a third of the realm for six months depose the ruler; separatists who hold land for a year restore their old realm. |
| **Decisions** | Form Spain, Great Britain, Prussia, Italy, Tuscany, Russia, Japan, the Netherlands, Germany, Scandinavia, the Commonwealth, the Roman Empire; the Iberian Wedding, the Union of the Crowns, the Union of Lublin, claiming the Mandate. |
| **Flags** | Every realm has a flag: hand-made designs for the major powers and formed nations, heraldic designs generated from colour and tag for the rest. |
| **Estates** | Clergy, Nobility and Burghers with loyalty and influence, three privileges each, a once-a-decade favour, bonuses when loyal, penalties when not, and revolts when a powerful estate turns disloyal. |
| **Missions** | 393 missions in 46 trees (Castile, Portugal, France, England, Austria, the Ottomans, Muscovy, Poland, Sweden, Venice, Ming, Japan, the Papal States, Milan, Florence, Naples, Saxony, Bavaria, the Teutonic Order, Korea, Vijayanagar, Ethiopia, Mali, Morocco, the Hordes…), five columns each, in a classic-style mission window with ✓/✗ requirement checklists. |
| **Map look** | Classic 2D strategy-map style: political colours lit by real relief, painted terrain mode, shallow coastal water, rivers and lakes, heavy country borders with an inner shadow, nation names curved along each realm, province names when zoomed in, hover tooltips. |
| **Interface** | Draggable event letters that list exactly what each choice does, an alerts column (mission ready, tech affordable, idle colonist, debt, unrest, wars), and a visual mission tree. |
| **Economy** | Tax / production / manpower development, trade goods & prices, 73 trade nodes with steering towards home nodes, buildings (2 tiers), advisors, loans, inflation, bankruptcy, coring & autonomy, institutions that spread from their origin. |
| **Combat** | Regiments of infantry/cavalry/artillery, combat width, front & back rows, 3-day fire/shock phases with dice, morale & discipline, terrain penalties, stackwipes, sieges with fort levels, attrition, reinforcement, rebels, generals with fire/shock/manoeuvre/siege pips, mercenaries (no manpower, paid in ducats), missionaries. **Late-game artillery is toned down** (see DESIGN.md). |
| **Diplomacy** | A relations overview (allies, rivals, subjects, marriages, who rivals you, power projection), improve relations, send gifts, insults, support rebels, offer vassalage, royal marriages, guarantees, military access, peaceful annexation of subjects, casus belli, call to arms, warscore (occupation + battles + ticking), peace deals, truces, aggressive expansion, coalitions, alliances, rivals, vassals & personal unions, HRE defence and elections. |
| **AI** | Every non-player nation runs a monthly strategic layer and a tactical army layer. Mission trees and "historical momentum" pull it towards a plausible history (Constantinople, the Reconquista, Spain, Russia, the Safavids, colonisation of the Americas…). |
| **Great Powers** | Top 8 by score, with intervention in wars, a "dominant power" opinion penalty and coalition pressure on the leader. |
| **Events** | Popup events with choices (dozens of flavour events), world-news pop-ups for the great moments (new popes and emperors, the Burgundian Inheritance, the Iberian Wedding, new nations), fixed historical events (the Surrender of Maine, the Sale of the Neumark, the Wittelsbach inheritance claims, Kalmar Union, Skanderbeg, the Fall of Constantinople, the end of the Hundred Years' War, the Peace of Lodi, the Ōnin War, the Stand on the Ugra, Wars of the Roses, Isabella & Ferdinand, the Burgundian Inheritance, Columbus, Tordesillas, da Gama, Mohács, the Council of Trent, the Peace of Augsburg, Westphalia, the Reformation, Spain, Russia, Qing, Prussia, Great Britain, the Revolution) and historical spawns (Kazakhs, Safavids, Mughals, Dutch Revolt). |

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
    realms.js             ← Holy Roman Empire, Papacy, Mandate of Heaven, rebel outcomes
    navy.js               ← ships, fleets, naval battles, blockades, transports
    states.js             ← states and territories
    decisions.js          ← evaluates data/decisions.js for player and AI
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
* **Map geometry**: after `register.py`, run `python3 tools/reference/geometry.py` so the build uses the reference map's own shapes.
* **Change 1444 owners**: recolour `tools/reference/owners.png` (colours must match `owners_legend.json`), then run `python3 tools/reference/owners.py` and `npm run build:map`.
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
