# Design notes

The baseline deliberately feels like EU4 so we have a known-good foundation. This document records
how each system works today, what we changed on purpose, and the options for changes later.

## 1. Map

* **3,300 land provinces.** EU4 has roughly 3,000–3,600 land provinces, very dense in Europe and very
  coarse in Siberia, inner Africa, the Americas and Australia. Here, density is set per region
  (`tools/data/geo.mjs → DENSITY`), then smoothed with weighted Lloyd relaxation. Europe still has the
  smallest provinces, but the coarse regions are split 2–4× finer than EU4, so expansion and
  colonisation there have real steps.
* **Reference province map.** Since the latest rebuild, shapes come from a reference province map
  (MapChart, CC BY-SA). `tools/reference/register.py` reads each flat-coloured province, warps the image
  onto our Natural Earth coastline (60 control points, then multi-scale "demons" registration; 97.9% land
  overlap) and writes a label grid. `build-map.mjs` then uses each reference province as one province and only
  smooths the edges and fills coast the reference missed. The fallback below is used when no reference is present.
* **Real regions as building blocks (fallback).** Natural Earth admin-1 units are merged (preferring the same
  country and the same 1444 realm) until each is big enough, then split with the noise/river/ridge
  cost field when too big. 1,500+ provinces are exactly one real region, so places like Silesia, Bavaria,
  Normandy or Andalusia have recognisable outlines. Borders are traced into smoothed vector lines
  (`borders.json`) so they stay smooth at any zoom.
* **Organic borders.** Provinces grow over a cost field of fractal noise, with rivers costing 7× and
  steep terrain up to 4×, so borders wiggle and tend to follow rivers and mountain ridges like
  hand-drawn maps.
* **Terrain** is classified from Blue Marble colour and relief steepness (percentile-based mountains
  and hills; desert, forest, jungle, steppe and tundra by colour and latitude).
* **Wastelands** (Sahara, Rub' al Khali, Tibet, Taklamakan, Gobi, Greenland ice, Australian interior,
  Arctic islands) are impassable.
* **Straits** connect land provinces across ≤ 3 pixels (~30 km) of water (Bosporus, Messina, Øresund,
  Gibraltar…).
* **Sea zones (340)** carry trade-node membership and let armies of coastal realms cross the sea
  (abstracted transports; no naval combat yet).

## 2. Economy

### Baseline (EU4-like, implemented)
* **Tax** = tax dev × 0.75 ducats/year × modifiers × (1 − autonomy).
* **Production** = prod dev × 0.2 goods × price.
* **Trade.** Every province's goods value enters its trade node. In each node, nations whose home node
  it is collect their share of trade power; everyone else steers value downstream towards their own
  home (+5% per hop). End nodes (English Channel, Genoa, Venice region…) are rich.
* **Buildings.** Temple, workshop, marketplace, barracks and fortress, plus tier-2 cathedral,
  manufactory, trade depot and training fields from adm tech 10.
* **Advisors** (+1–3 monarch points/month at rising cost), loans, inflation from gold, bankruptcy,
  coring (3 years) with 75% autonomy on non-cores, institutions (Renaissance 1450 … Industrialisation
  1760) that spread province to province and raise tech cost until embraced.

### Alternatives to make it more interesting (pick 1–2, all are self-contained)
| Option | What changes | Why it's fun | Cost |
|---|---|---|---|
| **A. Living prices** | Each good's price follows global supply vs. demand, plus shocks (New World silver crashes gold, spice prices fall once the Cape route opens, the Columbian Exchange adds goods). | Trade-good choices matter; history drives the economy. | Small. One monthly price pass plus a few events. |
| **B. Population & prosperity** | Provinces get a population that grows or shrinks (war, plague, famine, prosperity). Development becomes a ceiling that population fills. | Devastation and recovery feel real; plague events bite. | Medium. |
| **C. Physical trade routes** | Trade between nodes travels as caravans and fleets that can be raided, protected or blockaded. | War has economic targets beyond sieges; privateering. | Medium-large. |
| **D. Crown land & estates** | Each province is crown, noble, clergy or burgher land. Crown land pays full tax; estates give troops, stability or money in exchange for land. | A real internal-politics loop with choices every few years. | Medium. |
| **E. Credit market** | Banking houses (Fugger, Medici, Genoese) lend at rates set by your stability, debt and prestige. Defaults ruin your rate for decades. | Money becomes strategic; war financing matters. | Small-medium. |
| **F. Regional markets** | Goods are sold in regional markets; owning both ends of a chain (wool → cloth) gives a bonus. | Mercantilism and conquest for economic reasons. | Large. |

**Recommendation:** start with **A + E**. They are cheap, they make the 1500s Price Revolution and
war financing come alive, and they don't break the EU4 feel. **D** is the best next step after that.

## 3. Combat

EU4 rules: combat width, front/back rows, 3-day fire and shock phases, d10 rolls + general pips −
terrain, morale damage, discipline vs. tactics, 12-day stackwipe at 10:1.

### Making cannons less dominant late
In EU4, late artillery does roughly double fire damage from the back row and full damage from the
front, so late wars become artillery spam. Changes (all knobs in `config.js → military`):

1. Back-row artillery deals **25%** of its fire damage (EU4: 50%).
2. **Diminishing returns.** Artillery beyond half the combat width only adds 30% of its damage.
3. **Fire cap.** Artillery's fire modifier never scales past 2.2.
4. Front-row artillery takes **+25% casualties**.
5. Armies with more than 25% artillery move **15% slower**; artillery costs 40 ducats and 0.6/month.
6. From mil tech 20, **infantry gets +25% fire**, so line infantry is the late-game backbone.

The result: a 50/50 infantry–artillery stack no longer beats a 75/25 one, and cavalry flanks stay
useful. Tune with `npm run sim` and by playing.

## 4. AI

* **Strategic (monthly, staggered so not everyone thinks on the same day).** Buy tech, raise
  stability, develop only when cheap, build, hire advisors, repay loans, recruit towards the force
  limit within budget, find allies against threats (never allies it plans to conquer), colonise, sue
  for peace, and pick wars.
* **War choice.** Candidate targets are neighbours plus owners of mission/momentum provinces. Value =
  wanted development × mission weight × momentum. It needs a casus belli and a strength ratio
  (its side vs. defender + likely allies + coalition + HRE emperor) above `warRatio`.
* **Tactical (every 5–9 days per army).** Breadth-first search out to 14 provinces: attack weaker
  stacks, besiege the main war target's provinces (capital first), retake occupied land, retreat from
  stronger stacks. Allies' wars are fought only near home. If no land target exists, the army ships to
  the nearest enemy province.

### Staying historical as time passes
Three layers, from soft to hard. The **History** setting on the start screen controls them:
1. **Mission trees** (`missions.js`). Each opens on a historical date and grants claims so the AI has a
   reason to act. Urgency rises the longer a mission stays open past its date.
2. **Historical anchors** (`events.js → HISTORY_ANCHORS`). For example, "TUR should own
   Constantinople by 1453". If the AI is behind schedule it gets *Historical Momentum* (morale,
   siege, less AE, high war priority) until it catches up. Plausible mode = 1×, historical = 2×,
   free = off. The player never gets momentum.
3. **Historical decline** (`HISTORY_DECLINE`) weakens realms that really fell apart (Timurids, Golden
   Horde, Qara Qoyunlu, late Ming, Aztec and Inca epidemics…), and **spawns** add the Safavids,
   Mughals, Kazakhs and the Dutch Revolt.

Current results over 160 simulated years (two seeds): Constantinople falls and stays Ottoman, Spain
and Russia form, the Safavids rise, Portugal takes Brazil, Castile conquers part of Peru and Mexico,
the Reformation spreads. Muscovy now gathers the Rus by about 1470 but only partly absorbs Novgorod by 1600. Still too weak: the Mughals rarely take Delhi, the Qing don't form, and the
Ottomans under-expand into Egypt and Hungary. These are the next tuning targets (`npm run sim`).

## 5. Great Powers
Score = development × (1 + techs/90); the top 8 non-subjects are Great Powers.

Peace cost of a province = the larger of its share of the loser's development × 80% and 0.55% per point of development, plus 1. Unoccupied provinces cost 1.5×.
* GPs can intervene when a top-3 power attacks a minor that a GP's rival is fighting.
* Every non-GP gets −10 opinion of GPs, and other GPs get −25 opinion of the leader.
* Coalitions form at 50 aggressive expansion (40 against the leader). They join wars only when the
  target attacks one of their members.

## 6. Ideas, policies and estates

* **Idea groups** (`src/data/ideagroups.js`): 19 groups × 7 ideas plus a completion bonus. Slots open at
  administrative tech 4, 7, 10, 13, 16, 19, 22, 25. An idea costs 400 power, +4% for each idea already taken.
* **National ideas** (`src/data/ideas.js`): traditions apply at once; one national idea unlocks per 3 group
  ideas; the ambition comes with the seventh. 27 major realms have their own set, everyone else a regional set.
* **Policies**: 17, each needing two completed groups; up to 3 per category. They cost 1 power a month.
* **Estates**: loyalty drifts towards 45 plus privileges and stability; above 60 the estate's bonus applies,
  below 30 its penalty. Influence over 80 with low loyalty risks a revolt (stability −2).
* **AI**: picks groups in a per-region order (colonial realms favour Exploration once their colonial era nears),
  buys ideas when it has power to spare after technology, enacts one policy per category, grants a privilege when an
  estate sulks and revokes one when it grows too strong, sends missionaries, hires generals for big stacks and
  mercenaries when manpower runs dry in a war.

## 7. Empire, Church, Mandate, rebels, decisions

* **HRE** (`engine/realms.js`): imperial authority +0.12/month plus a little per member, −0.15 for every war between members, −0.1 if the Emperor is not Catholic. Reforms cost 50 and stack modifiers on members and the Emperor; the 4th bans wars between members, the 6th ends elections, the 7th vassalises every member.
* **Papacy**: Catholic realms gain influence each month (more for large, prestigious realms and the Papal States); the leader each New Year is Papal controller. 50 ducats buys 10 influence; 100 influence excommunicates a Catholic ruler for 10 years (−40 opinion from Catholics, stability costs +50%).
* **Mandate of Heaven**: 0–100; good effects above 50, unrest below. Rises with stability and peace, falls with war, loans, war exhaustion and occupied provinces. A realm that owns 60% of the Beijing region while the Emperor holds under 30% takes it.
* **Rebels**: on spawning, a revolt is separatist (land conquered in the last 40 years, for its old realm), pretender (monarchies, or negative stability) or peasant. Pretenders/peasants win if they hold the capital or a third of the realm's development for six months; separatist provinces held for a year join the restored realm.
* **Decisions** (`data/decisions.js`): requirements are listed with ✓/✗ in the Decisions window; the AI checks every third month and takes formable nations when it qualifies.

## 8. Navies, limits, supply

* **Ships** (`engine/navy.js`): heavy 40 ducats (fire 3, hull 30), light 18 (protects trade, +3% trade each up to +30%), galley 12 (×1.6 fire in inland seas), transport 10 (carries 2 regiments). Fleets move 70 km a day over sea zones.
* **Naval battles**: daily rounds of fire × dice × technology, damage spread over enemy ships, morale breaks after losses; the loser retreats to its nearest port; winners gain prestige. Fleets repair and recover next to a friendly port, and wear down slowly far from one.
* **Transports**: armies cross the sea only with transports for all their regiments, and not through a sea zone where a hostile fleet is stronger than ours. A hostile fleet next to a besieged port adds a blockade bonus to the siege.
* **Force limits**: land = 6 + development/10; naval = 4 + coastal development/12. Upkeep × (1 + 3 × fraction over), manpower recovery × (1 − 2 × fraction over), +0.2% inflation a month per 100% over.
* **Supply limit**: (5 + 0.75 × development) × terrain (mountains 0.7, desert/tundra 0.6, farmland 1.3) × 1.4 in friendly land. All of one realm's regiments in a province count. Over the limit: 0.5% + 2% per 100% over, up to 4% a month (on top of 1% in hostile land).

## 9. Peace, AE, states, Japan, the Mexica

* **Truces** are absolute: `declareWar` refuses while one runs, and allies or coalition members with a truce stay out.
* **AE** per province taken: development × 0.5 × distance falloff × 1.5 for the same faith × 2 without a reason for war (× 0.5 for reconquest), × 1.5 when princes of the Empire see Empire land taken by anyone but the Emperor.
* **Peace terms** cost warscore: provinces as before, 10% for half their treasury, 40–100% for vassalisation, 60% for a personal union (war for a union claim), 15% per released nation.
* **States**: limit 4 + 1.2 × admin tech + development/60; making one costs 10 + 1.5 × its development in ADM and needs a core.
* **Shogunate**: authority +0.1/month + 0.03 × Shogun's stability, −0.08 per war between daimyos. ≥60: no wars between daimyos; ≥50: 5% tribute.
* **Doom**: +0.3/month; −3 per battle won, −5 per province conquered, −25 per great sacrifice (20% manpower, every 5 years).

## 10. Sieges, late game and economy rules (from the reference notes)

* **Siege phase** every 15 × fort level days (max 30, shorter with siege ability, longer with fort defence): 1d14 + status + general siege + artillery (regiments ÷ fort level, max 5) − fort level − 2 (port not blockaded) + 3 per breach. 1–4 disease (−5% strength), 12–13 shortage (+2/+3 status), 14+ breach, 20+ surrender, otherwise status +1. Assault after a breach (20% infantry losses); barrage once per siege for 50 MIL.
* **River crossings** are worked out at load time from the major rivers that cut the line between two neighbouring provinces (about 1,900 pairs).
* **Governing capacity** = (200 + 20 × admin tech + 0.75 × development, capped at 1,500) × (1 + modifiers + absolutism × 0.2%). Overrun (capped at 100%) adds that much to core cost and half as much to AE, advisor and stability costs.
* **Absolutism** from 1620: +2 a year + stability + modifiers, −3 at negative stability, up to 30 + 0.7 × crownland − 4 per privilege (+20 after a won Court and Country). At 100: core cost −30%, AE −20%, discipline +5%.
* **Mercantilism** adds 0.5% provincial trade power per point (EU4 uses 2%; our trade power base is larger).
* **Bankruptcy** when loans hit 10 or interest exceeds income.
* **Hegemons** (from 1650): best income ≥ 90/month, most regiments ≥ 100, biggest navy score ≥ 120.
* **The Revolution** (1750+): revolutionary progress grows with negative stability, unrest, debt, war exhaustion and high absolutism; at 100 the realm becomes a Revolutionary Republic (+20% morale, +25% manpower and force limit).

## 11. Roadmap
2. A visual mission-tree view and more trees (Venice, Burgundy, the Mamluks, Japan, the Bahmanis…).
3. Hand-tuned 1444 borders and province names for Europe and the Middle East.
4. Economy option A + E.
5. The HRE reform track, Ages, naval combat. (Generals and mercenaries are in.)
6. Multiplayer via a shared seed + lockstep inputs (the engine is deterministic given the seed).
