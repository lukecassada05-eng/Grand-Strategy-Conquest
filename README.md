# Realms 1444

A fast, browser-based grand strategy game that starts on 11 November 1444. It plays like the classic
"1444 start" formula: development, trade nodes, fire/shock battles, missions, Great Powers. It's built so
we can change the rules over time. Runs entirely in the browser. No server, no build step.

*"Realms 1444" is a working title.*

The design notes the game follows are in [`reference/`](reference/).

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
| **Ideas and policies** | All 23 base idea groups — Administrative, Economic, Expansion, Humanist, Infrastructure, Innovative, Religious; Court, Diplomatic, Espionage, Exploration, Influence, Maritime, Trade; Aristocratic (monarchies), Plutocratic (republics), Divine (theocracies), Horde (tribes and nomads), Defensive, Mercenary, Offensive, Quality, Quantity — each with 7 named ideas and a finisher. A slot every 3 administrative techs, national ideas for every major realm (England, France, Brandenburg/Prussia, Austria, Spain/Castile, Aragon, Burgundy, Portugal, Florence, the Netherlands, Scotland, Muscovy and Ming following the reference list), regional sets for everyone else, 20 policies from pairs of finished groups, and a quick-picks table by campaign goal in the Ideas window. |
| **Navies** | Heavy ships, light ships, galleys and transports built in coastal ports; fleets sail the sea zones, fight naval battles, retreat to port, repair, and blockade besieged ports. Armies need transports to cross the sea, and a stronger hostile fleet blocks the crossing. Light ships protect trade. Naval force limit from coastal development. |
| **Limits** | Land and naval force limits: every 10% over costs 30% more upkeep, slows manpower recovery and raises inflation. Each province feeds a number of regiments set by its development and terrain (supply limit); bigger stacks suffer attrition. |
| **Economy** | Loans at 4% (five at 1% while the burghers hold *Indebted to the Burghers*), reducing inflation for 75 administrative power, five-year bankruptcies (−50% morale, no manpower recovery, stability −3, monarch power lost, recent buildings destroyed), gold inflation in proportion to income, mercantilism, provincial trade power reaching 20% upstream, merchants who steer or collect (collecting away from home at half), manufactories (+1 goods), institutions from Feudalism to Industrialization that spawn where the reference rules say (Italy, Iberian ports, Protestant Germany, the richest trade node, a developed manufactory town, a university, a coal province). |
| **Peace deals** | An EU4-style negotiation window: pick provinces (with cores, claims and occupation shown), gold, vassalisation, personal unions (from union claims) or releasing nations; see the warscore cost, whether they will accept, and the aggressive expansion each nearby realm will gain. You can also offer concessions when losing. Truces can never be broken. |
| **States** | 963 states. About 390 are historical regions (Silesia, Pomerania, Normandy, Bohemia, Lombardy…) defined in `tools/data/states.mjs`; land far from any of them is grouped automatically. Land in your states pays full taxes and manpower; territories pay half but are calmer. The number of states grows with administrative technology. States map mode. |
| **Forts and sieges** | Capitals have level-1 walls with no zone of control; a Fortress building is a Castle (level 2) that becomes a Bastion (4) at military tech 14, a Star Fort (6) at 19 and a Fortress (8) at 24. Only level 2+ forts project a zone of control. Forts can be mothballed in peace for half upkeep. Sieges roll 1d14 every phase + siege status + the general's siege pips + artillery (up to +5) − fort level − 2 for an unblockaded port: 12–13 a shortage, 14+ a breach (then you can assault), 20+ surrender, low rolls bring disease. Barrage for 50 military power. Besiegers suffer at least 1% attrition. |
| **Terrain and battles** | Attackers lose a die pip in woods, hills, marsh and jungle, two in mountains, one more crossing a major river and two landing from the sea. Whoever holds the fort in a province defends. Supply limits grow with military tech. |
| **Late game** | Ages of Discovery, Reformation, Absolutism and Revolutions with five objectives each; three objectives unlock your one 50-year golden era. Absolutism from 1620 (max set by crownland and privileges) gives administrative efficiency and discipline. Governing capacity (states at full development, territories at 25%, courthouses and town halls lower it). Crownland, seizing and granting estate land. Hegemonies from 1650, coal from 1700 and furnaces (+5% goods each), Court and Country, and the Revolution after 1750. |
| **Shogunate** | Every Japanese clan is a daimyo under the Shogun; daimyos keep the peace and pay tribute while his authority is high, fight each other when it is low, and whoever holds Kyoto can take the title. |
| **Aztec doom** | Doom rises every month; victories, conquests and great sacrifices hold it back; Flower Wars give a reason to fight every Mesoamerican neighbour. |
| **Holy Roman Empire** | Emperor, seven electors, ~70 member states, imperial authority, seven reforms from the Imperial Diet to the Renewal of the Empire (which vassalises every prince), the Public Peace that bans wars between princes, elections on the Emperor's death. |
| **Papacy** | Papal influence for Catholic realms, a yearly Papal controller with bonuses, investing in the Curia, excommunication. |
| **Mandate of Heaven** | The Emperor of China's mandate rises and falls with stability, peace, debt and occupation; whoever takes Beijing from a failing Emperor claims it. |
| **Unrest** | An Unrest panel: every restless province with its causes and monthly revolt risk, Suppress (military power, −5 unrest for two years), uncored provinces with Core buttons (administrative power, 3 years), overextension and rebel armies. Conquered land is no longer cored for you. |
| **Rebels** | Pretenders, separatists and peasant revolts. Pretenders who hold the capital or a third of the realm for six months depose the ruler; separatists who hold land for a year restore their old realm. |
| **Decisions** | Form Spain (diplomatic or military path), Great Britain, Prussia (Protestant, Reformed or Hussite), Italy, Tuscany, Russia, Japan (Kyoto and 25 provinces), the Netherlands, Germany (admin tech 20, 50 German provinces), Scandinavia (admin tech 18), the Commonwealth, France, the Angevin Empire, Lotharingia, Sardinia-Piedmont, Qing, the Mughals, Persia, Bharat, Hindustan, Andalusia, Byzantium and the Roman Empire; the Iberian Wedding, the Union of the Crowns, the Union of Lublin, claiming the Mandate. |
| **Flags** | Every realm has a flag: hand-made designs for the major powers and formed nations, heraldic designs generated from colour and tag for the rest. |
| **Estates** | Clergy, Nobility and Burghers with loyalty and influence, three privileges each, a once-a-decade favour, bonuses when loyal, penalties when not, and revolts when a powerful estate turns disloyal. |
| **Missions** | Exactly the trees in `reference/eu4_missions_expanded.Rmd` (England, France, Brandenburg, Austria, Castile, Aragon, Burgundy, Portugal, Florence, the Netherlands, Scotland, Muscovy, Ming) and `reference/eu4_missions_part2.Rmd` (the rest of Europe, the Middle East, Asia and the Americas) — 216 missions, laid out like EU4's mission screen. Nations without a tree in those files have none. Missions grant claims, permanent modifiers, monarch power and union claims as the files list. |
| **Statecraft extras** | The Holy Roman Emperor gets +1% tax, +300 manpower and +⅓ force limit per member state, empire-rank governing capacity and +1 diplomatic reputation; the Curia controller −20% AE, cheaper advisors, stability and technology; papal favours bought with influence. Defender of the Faith (500 ducats, five tiers by the number of realms of the faith). Religious choices (Protestant aspects, Reformed focus, Orthodox icons, Sunni/Shia schools, Hindu deities, Shinto policy). Power projection 50+ gives +1/+1/+1 monarch power; prestige scales morale, trade and AE. Army professionalism (cheaper barrages, siege and combat bonuses), innovativeness, Prussian militarization, an English Parliament with acts every ten years, special units (Janissaries, Streltsy, Banners, Cossacks, Tercios, Musketeers, Samurai, Winged Hussars), monuments (Alhambra, Malta, Parthenon, Kaaba, Himeji, Grand Palace…), overextension above 100% causing separatism, the Mandate needing Beijing and Canton, coalitions only from 4+ realms with 50 AE, negative opinion and no truce, CB-specific AE and warscore costs (reconquest, holy war, imperialism at diplomatic tech 23), unions annexable after 50 years, Dutch minors joining the Netherlands, and 1444 development for the great cities. |
| **1444 subjects** | Every union and subject listed in `reference/eu4_1444_vassals_and_pus.Rmd`: the Kalmar Union, the Burgundian Low Countries and Nevers, Aragon–Naples, Provence–Lorraine, the French appanages (which may fight each other), Muscovy's principalities, Mazovia, the Silesian duchies, the Isles, Athens, the Timurid, Qara Qoyunlu, Mamluk, Moroccan, Oirat, Ayutthayan, Delhi, Bahmani and Vijayanagara subjects, and Ming's tributaries (they pay tribute, fight their own wars and cannot be annexed). Early events: the Throne of Delhi, Moldavia's choice to become a march, the Crown of Naples, the death of Shah Rukh and Swedish discontent. |
| **Engine rules** | Following `reference/eu4_engine_internals_1444.Rmd`: monthly power 3 + ruler + advisor + national focus (+2/−1/−1, 25-year cooldown), capped at 999 (+100 per 10% institution penalty); technology 600 base, +10% per year ahead of time, −5% per level behind the best neighbour (max −75%), +1% per year per unembraced institution (max +50% each); cores 10 admin per development (discount capped at −80%), 36 months (at least 6); annexation 8 diplomatic per development; truces 5 years + 0.1 per warscore taken; battles worth at most 40% warscore and the war goal 25%, five years of full occupation wins the war; combat width 20 → 40; unit costs 10/25/30 and upkeep 0.2/0.5/0.6; forts cost 1–4 ducats a month by level (capital walls free); sieges at least 3 days a phase; interest never below 1%; development cost +3% per point above 10, accelerating; forced march from admin tech 15; Castile–Granada truce until 1448. |
| **Expansion features** | From `reference/eu4_all_other_dlcs.Rmd` and `eu4_winds_of_change_dlc.Rmd`: trade companies, provoking revolts, concentrating development, razing for hordes, Celestial reforms, Golden Bulls, Heathen Royal Marriage for Trebizond, Tonalli (Aztecs), Divine Authority (Inca), Arabic Trade Influence (Hormuz, Oman), the Council of Ten (Venice), the Glorious Revolution (Netherlands), Soyurghal and Mongol Brother Realm subjects, the Sunset Invasion, Sunrise Invasion, Roman Ambition and Dismantle the HRE casus belli, Austria-Hungary, Greater Moravia, the Ayyubid Empire and the Mughal Divine Faith, and mission trees for Hormuz, Oman, Hisn Kayfa, Trebizond, Theodoro, the Mayan states and the steppe hordes. |
| **1444 diplomacy** | Starting alliances (the Auld Alliance, France–Castile, England–Portugal, the two Orders, Venice–Florence, Milan–Aragon, Venice–Albania and more), royal marriages, guarantees of independence, historical rivals (England–France, Castile–Granada, Poland–Teutonic Order, Muscovy–Lithuania, Ottomans–Hungary, Bahmanis–Vijayanagar…) and historic friends, all in `public/src/data/diplomacy1444.js`. |
| **Estates by realm** | Christian realms have Clergy, Nobility and Burghers; Muslim realms Ulema and Dhimmi; Hindu realms Brahmins, Rajputs and Vaishyas; steppe hordes Tribes; Poland, Lithuania and Russia Cossacks; the Emperor of China Eunuchs; Japan Samurai; republics Patricians. |
| **Controls** | Select one of your armies (or fleets), press **Move…** in the bar at the bottom (or the **M** key) and click where it should go. With the "next click moves it" box ticked (the default on a Mac), selecting the army is enough: the next click is its destination. Right-click still works. If the move is impossible — no military access, an enemy fort's zone of control, no transports, a blockade, the sea or wasteland — a red note says why. |
| **Map look** | Classic 2D strategy-map style: political colours lit by real relief, painted terrain mode, shallow coastal water, rivers and lakes, heavy country borders with an inner shadow, nation names curved along each realm, province names when zoomed in, hover tooltips. |
| **Interface** | Draggable event letters that list exactly what each choice does, an alerts column (mission ready, tech affordable, idle colonist, debt, unrest, wars), and a visual mission tree. |
| **Economy** | Tax / production / manpower development, trade goods & prices, 73 trade nodes with steering towards home nodes, buildings (2 tiers), advisors, loans, inflation, bankruptcy, coring & autonomy, institutions that spread from their origin. |
| **Combat** | Regiments of infantry/cavalry/artillery, combat width, front & back rows, 3-day fire/shock phases with dice, morale & discipline, terrain penalties, stackwipes, sieges with fort levels, attrition, reinforcement, rebels, generals with fire/shock/manoeuvre/siege pips, mercenaries (no manpower, paid in ducats), missionaries. **Late-game artillery is toned down** (see DESIGN.md). |
| **Diplomacy** | A relations overview (allies, rivals, subjects, marriages, who rivals you, power projection), improve relations, send gifts, insults, support rebels, offer vassalage, royal marriages, guarantees, military access, peaceful annexation of subjects, casus belli, call to arms, warscore (occupation + battles + ticking), peace deals, truces, aggressive expansion, coalitions, alliances, rivals, vassals & personal unions, HRE defence and elections. |
| **AI** | Every non-player nation runs a monthly strategic layer and a tactical army layer. Mission trees and "historical momentum" pull it towards a plausible history (Constantinople, the Reconquista, Spain, Russia, the Safavids, colonisation of the Americas…). |
| **Great Powers** | Top 8 by score, with intervention in wars, a "dominant power" opinion penalty and coalition pressure on the leader. |
| **Events** | Popup events with choices (dozens of flavour events), world-news pop-ups for the great moments (new popes and emperors, the Burgundian Inheritance, the Iberian Wedding, new nations), fixed historical events (the Jagiellon Election — union with Lithuania or a strong local king; the Surrender of Maine — refusing starts a war with a claim to the French crown; the Burgundian Inheritance with four outcomes; the Hungarian Succession of 1457 — stay under Austria or crown Corvinus; George of Poděbrady; the Castilian Civil War and the Wars of the Roses as pretender disasters that end at stability +1 with the rebels gone; the Prussian Confederation; the Religious Leagues whose war settles the Empire's faith; the Unguarded Nomadic Frontier draining Ming's mandate; trade booms in spices, silk, gems and the triangle trade; the Dutch Revolt, which can break out from 1560 once the Reformation has spread if the Low Countries' ruler is not Protestant and rules from outside them; the Surrender of Maine, the Sale of the Neumark, the Wittelsbach inheritance claims, Kalmar Union, Skanderbeg, the Fall of Constantinople, the end of the Hundred Years' War, the Peace of Lodi, the Ōnin War, the Stand on the Ugra, Wars of the Roses, Isabella & Ferdinand, the Burgundian Inheritance, Columbus, Tordesillas, da Gama, Mohács, the Council of Trent, the Peace of Augsburg, Westphalia, the Reformation, Spain, Russia, Qing, Prussia, Great Britain, the Revolution) and historical spawns (Kazakhs, Safavids, Mughals, Dutch Revolt). |

### Armies, supply and peace
- **Supply limit** is 4 + 0.35 × development per province, scaled by terrain, ×1.25 in friendly land, plus military tech and modifiers. Stacks above it suffer attrition (up to 5% a month).
- **AI stacks stay within supply.** It splits oversized armies, recruits into a new army when the old one is full, and only merges idle stacks that fit. It spreads its sieges and garrisons across provinces, and it falls back on its other stacks to fight together when outnumbered.
- **Ticking warscore** goes up to ±25. Holding the enemy war leader's capital gives +1 a month. Each enemy fort of level 2 or higher that you hold gives +0.25 a month. With nothing held, it drifts back toward zero.
- **Capital penalty:** a realm whose capital is not occupied is 30% less willing to give up land, unless warscore is 80 or more.
- **Annexing subjects takes time.** It costs 8 diplomatic power per development, paid month by month over half a month per development (6–60 months). It pauses in months you lack the power, you can only annex one subject at a time, and you can stop it. Renovatio Imperii makes the princes annexable instead of absorbing them at once.
- **Great Power score** is a realm's own score plus half its subjects' scores.

### Court, diplomats and the Empire
- **Dynasties and heirs:** every monarch belongs to a house (Valois, Habsburg, Trastámara, Jagiellon, Osmanoğlu and others, as of 1444), and many start with their real heir.
  - Heirs are born, grow up and can die young. An heir under 15 rules under a regency council.
  - A monarch who dies without an heir opens a succession crisis. A realm tied by royal marriage (twice as likely if it shares the house) may take the throne in a personal union, and the other claimants get a casus belli and may go to war over it.
  - The **Succession** button lists every heirless throne with its claimants. The **Dynasty** map mode colours realms by ruling house.
- **Government rank:** Duchy, Kingdom or Empire, as of 1444.
  - Duchies have 2 diplomats, Kingdoms 3 and Empires 4. Empire rank gives +400 governing capacity.
  - The Holy Roman Emperor holds Empire rank while he wears the crown, and falls back to his own rank if he loses it.
  - Princes of the Empire cannot rise above Duchy unless they are electors.
  - Raising the rank costs: Kingdom 100 development, 25 prestige and 400 ducats; Empire 300 development, 50 prestige and 1,000 ducats.
- **Diplomats:** improving relations (6 months), fabricating a claim (12 months) and each annexation keep one busy, so you can annex several subjects at once, one diplomat each.
- **Diplomatic relations:** the limit is 4. Alliances, royal marriages, guarantees, vassals and marches count toward it. Each relation over the limit costs 1 diplomatic power a month.
  - The Nobility privilege **Noble Diplomatic Corps** adds +2 while you have 2 or more subjects.
- **Merchants:** there are 2 merchants, plus more from ideas (Trade +3, Expansion +1, Plutocratic +1), policies (Mercantile Empire and Naval Supremacy, +1 each), the Colonialism and Global Trade institutions (+1 each) and missions.
- **Holy Roman Emperor bonuses** (reference):
  - For each member state: +2% tax, +500 manpower and +0.5 land force limit.
  - For each free city: +0.005 imperial authority a month, +1% tax and +250 manpower.
  - +10% spy network construction, +1 diplomatic reputation, yearly prestige.
  - In elections, the sitting Emperor gets +1 vote score per point of imperial authority.
  - **Defend the Empire:** when a foreign power attacks a prince, the Emperor is called in. Answering gives +50 opinion with every prince and +100 with the electors.
  - **Bestow Imperial Grace:** +50 opinion for 1 imperial authority.
  - **Demand Unlawful Territory:** a much weaker foreign realm returns imperial land; one that refuses gives the Emperor a claim on it.
- **Construction takes time:** 12 months for most buildings and 60 for manufactories and furnaces, scaled by construction time modifiers. A province builds one thing at a time. Cancelling refunds half the cost.
- **Imperial reforms are hard to pass.** Imperial authority grows about 1–1.5 a year in a calm Empire. Each reform costs 50, then 5 more per reform passed, and the next reform must wait 10 years after the last.
  - A majority of electors must back it. An elector backs it if it is the Emperor, his subject, ally or in-law, or likes him (opinion 50+).
  - The AI Emperor sends diplomats to court the electors.
- **Idea groups** follow `reference/eu4_ideas.Rmd` idea by idea, with the EU4 modifier for each.
  - New modifiers in effect:
    - Technology: per-category tech cost.
    - Diplomacy: diplomats, diplomatic relations, claim fabrication time.
    - Economy and religion: construction time, prestige decay, tolerance of heretics and heathens, religious unity.
    - Military: monthly war exhaustion, % land force limit, leader fire/shock/maneuver/siege, attrition for enemies, morale recovery, mercenary maintenance, yearly army tradition.
  - Modifiers for systems the game doesn't have yet are shown in the tooltips but do nothing for now: spies, corruption, sailors, autonomy, envoys, building slots, culture promotion.

### Succession, subjects, armies and straits
- **Succession:** heirs are born at about 20% a year. A monarch who dies heirless is usually followed by a new native house (70%), sometimes a cousin. Only about 1 time in 10 does a married realm inherit in a personal union. A new house is independent of any other realm.
- **AI annexes its subjects:** vassals and appanages after 10 years, personal unions after 50 (marches and tributaries excepted), each over time with a diplomat.
- **Burgundian inheritance:** Burgundy first absorbs its own personal unions (Brabant, Flanders, Holland...), Nevers goes to France, and then Burgundy itself passes into a personal union under the heir.
- **England's** first mission, *Levy the Troops*, gives a casus belli for a personal union over Scotland. Scotland starts with *Clan Feuds* for 30 years: −25% manpower, −10% tax, −10% morale, −4 force limit.
- **Armies and navies at EU4 scale:**
  - Major realms start with their 1444 armies (France 22 regiments, England 18, Ottomans 30, Ming 60...) and navies (Venice 28 ships, Ottomans 34, England 19...).
  - Land force limit is 5 + development/12. Naval force limit is 6 + coastal development/11.
- **Straits:** armies cross a strait (Dover–Calais, the Bosporus, Messina...) on foot only if no stronger hostile fleet holds its sea zone, as in EU4. Elsewhere water needs transports, and no stronger hostile fleet may be on the route.
- **More decisions:**
  - Bavaria and Pomerania can now be formed: they now require the real cities, where before they required impossible regions.
  - New decisions to form Ireland, Greece, Westphalia, Hanover, the Rhineland, Swabia, Silesia, Livonia, Arabia, Rûm and Egypt.
- **Estate privileges** (up to 4 per estate), all from EU4:
  - Clergy: Clergy Land Rights, Exemption from Taxation, Religious Diplomats, Inwards Perfection, Indebted to the Church (5 loans at 1%) and Supremacy over the Crown.
  - Nobility: Exemption from Taxation, Strong Duchies, Noble Cavalry Supremacy and Supremacy over the Crown.
  - Burghers: Burgher Land Rights, Statutes of the Merchants, Merchant Navy, Monopolies on Glass and Paper and Supremacy over the Crown.
  - Supremacy over the Crown needs the estate at 60 influence.

### Estates, advisors and random events (reference/eu4_estates_privileges_and_advisors.Rmd, eu4_random_fireable_events.Rmd)
- **Estate privileges** follow the reference, up to 5 per estate.
  - Clergy: Religious State (+1 ADM), Clerical Ministers, Clerical Oversight, Clerical Advisory Council, Religious Diplomats (+1 diplomatic reputation, +25 opinion from realms of our faith), Enforced Interfaith Dialogue, One Faith, One Culture, Monastic Breweries (lump sum, +1 mercantilism), Expansionist Zealotry, Establish Religious Orders (Catholic), Grant New World Charters, Inwards Perfection (East Asian faiths).
  - Nobility: Primacy of the Nobility (+1 MIL), Increased Levies (up to +50% manpower with noble land), Aristocratic Counselors, Right of Counsel, Strong Duchies (+2 diplomatic relations with 2+ subjects, −10% liberty desire), Supremacy over the Crown (+10 loyalty and influence for every estate), Nobility Integration Policy, Command of the Military, Junker Primacy (Brandenburg or Prussia), Grant Generalship.
  - Burghers: Land of Commerce (+1 DIP), Patronage of the Arts, Commercial Advisory Board, Free Enterprise, Indebted to the Burghers, Exclusive Trade Rights, Control over Monetary Policy, Private Trade Fleets, Burgher Bookkeeping, Promote Mercantilist Trade, Grant Trade Company Rights, Encouraged Development.
  - Special estates and their privileges: Dhimmi, Cossacks, Tribes, Eunuchs, and new ones for Janissaries (Ottomans), Qizilbash (Persia), Ghilman (Mamluks, Qara and Aq Qoyunlu, Timurids), and Jains and Marathas (Hindu India).
- **Advisors:** each seat (administrative, diplomatic, military) has a type from the reference's 21, chosen in the Court tab, plus its level (1–3) for monarch power.
  - Examples: Treasurer +10% tax, Statesman +1 diplomatic reputation, Army Reformer +10% morale, Commandant +5% discipline, Trader +10% trade efficiency.
  - Advisor-cost privileges discount their category. The AI picks types that suit it.
- **Random events:**
  - **Bi-yearly pulse:** every 2 years a realm may draw one event from the reference pool, by weight. Bad: Comet Sighted, Peasant Unrest, Corrupt Officials, Plague, Border Friction, Nobles Demand Recompense, Crops Fail, Scandal at the Court, Hunting Accident. Good: Radical Reforms (Trader plus Master of Mint), Excellent Minister, Good Harvest, Prospering Times, Rush of Merchants, Diplomatic Coup, Military Reform, Saint Performs a Miracle, Gifts from Loyal Subjects. The pool also holds an event for each advisor and estate demands.
  - **Five-year idea group pulse:** good and bad events for the idea groups you have taken.
  - **Overextension above 100%:** Separatist Sentiment (+15 unrest in provinces that fades), Merchants Suffer, Discontent, Officers Deserting.
  - **Ruler and heir:** The Heir Falls Ill, A Talented and Ambitious Daughter, Lux Stella (Alexander, Caesar or Johan), The Beloved Heir Dies, Dynastic Dispute.

### Governments, Parliament, claims, trade and institutions
- **Government reforms** (Court tab) within each form of government. Changing the reform costs 100 administrative power, once every 20 years.
  - Monarchy: Feudal Monarchy, Autocracy, English Monarchy (England and Britain, with a Parliament), Constitutional Monarchy (administrative technology 20, Parliament), Prussian Monarchy (Prussia), Tsardom (Russia), Mughal Diwan.
  - Republic: Oligarchic, Merchant (Venice, Genoa, the Hansa...), Noble, Dutch, Constitutional (Parliament).
  - Theocracy: Theocratic Government, Monastic Order (Teutonic and Livonian Orders, Knights), Papal Government.
  - Tribal: Steppe Horde, Tribal Federation, Native Council.
  - Changing the form of government itself (monarchy and republic, or tribal to monarchy) costs 200 administrative power and 1 stability.
  - Republics hold elections every 4 years, and the best of three candidates wins.
- **Parliament** (reference Part VII):
  - Give seats to cored provinces (3 + 1 per 8 provinces, at most 20). Each seat gives +10% local tax, production and manpower.
  - Every 5–10 years Parliament sits. Put an issue forward and win support to 50% by bribing the members with ducats, manpower, monarch power, prestige, army tradition or noble loyalty, each worth +12%.
  - A failed or skipped session costs 20 prestige.
  - Acts last 10 years: Charting of the Colonies, Integration Act, Letters of Marque, Conscription Act, Expand the Bureaucracy, Navigation Act.
- **Fabricating claims** (now only a diplomat, no power): possible on a province bordering us or a subject, or a coastal province within 600 km of our coast. It takes a diplomat for 12 months. About 15% of forgeries are discovered (fewer with a good spy network), which angers the owner and costs 5 prestige.
- **Dropdowns:** click Diplomats or Merchants in the top bar to see what each one is doing, and recall them from there.
- **Trade:** as in EU4, the English Channel, Genoa and Venice are the three end nodes. Ragusa now flows to Venice and Genoa.
- **Institutions:** as in EU4, you can embrace an institution for ducats once it is present in 10% of your development, and the cost falls as it spreads. It is taken up for free at 100%. The AI embraces when it can afford to.
- **Straits:** the Dover–Calais crossing is gone. Armies need ships to cross the Channel.

### Peace deals and subjects at war
- **Connected land:** a peace deal can take any province touching the receiver's realm or touching another province taken in the same deal, so you can take land deep inside an enemy as long as the chain connects. Coasts within 600 km of the receiver's land still count.
- **Separate peace:**
  - The war leader can negotiate with any enemy member (the *Negotiate with* row in the peace window). A deal with the enemy leader ends the war. A deal with anyone else is a separate peace: only that realm and its subjects leave.
  - A member that is not the war leader can make a separate peace with the enemy leader, by white peace or by offering concessions, to leave the war early.
- **Subjects:** vassals, appanages and the junior partners of personal unions have no diplomatic power and keep no alliances or guarantees of their own.
  - Subjects are drawn into every war their overlord fights. Marches join only its defensive wars, and tributaries stay out.
  - A realm that becomes a subject while defending a war brings its new overlord into that war.
- **Claims** cost only a diplomat (12 months), no diplomatic power.

### The EU4 1444 data (the `eu4 info` folder)
The map, the realms, the missions and many decisions now come from the EU4 1444 tables kept next to the repository in `eu4 info`.
- **Provinces:** the map is the reference map's own EU4 shapes, and each shape is matched to its EU4 province (`tools/eu4/match.py`).
  - The MapChart owner colours decide which country holds each shape. Within a country, EU4 provinces are placed by their names: Natural Earth and GeoNames places, with alternate and historical names, plus a short list of regions and islands (`tools/eu4/locate.py`).
  - Each country's real-world layout is fitted onto its shapes, with an affine fit plus a local correction from the provinces whose names were found, so the map's stretching (Scandinavia, the Baltic) does not scramble names.
  - Island fragments join the province beside them. Countries with more EU4 provinces than shapes have their largest shapes split.
  - Tiny islands such as Malta are kept and drawn a little larger. Narrow straits (the Sound, the Bosporus, Messina) stay open water.
  - Every province carries its EU4 name, owner, cores, claims, base tax, production and manpower, trade good, trade node, religion, culture, centre of trade and HRE membership.
  - Land the EU4 list leaves out (empty frontier in Siberia, Australia, the Amazon) stays unowned and is named after the EU4 area it borders.
- **States:** the 823 EU4 areas, with the regions, subcontinents and continents above them, are used by missions and decisions.
- **Countries:** all 665 EU4 countries, with their government reforms, rank, technology group, ruler, armies, fleets, treasury, prestige and stability.
  - Subjects (unions, vassals, tributaries, appanages) and the Empire (electors, the Emperor, free cities) come from the same tables.
  - Daimyos stay under the Shogun.
- **Diplomacy:** the alliances, guarantees, royal marriages and casus belli of 1444 come from the tables. Each 1444 casus belli lasts ten years.
  - The 40 wars that ended in 1444 leave truces until 1449.
  - The Hundred Years' War and the crusade against the Ottomans are over at the start, as in EU4.
- **Missions:** all 209 EU4 mission trees (5,924 missions), with titles, columns and rows.
  - Every country gets the tree EU4 gives it.
  - Requirements and rewards are read from the mission list (`tools/eu4/missions.py`).
    - Requirements read: provinces and areas to own, development, armies, navies, allies, subjects, religion, institutions, trade shares and the Empire.
    - Rewards read: monarch power, prestige, claims on areas, regions or provinces, base development, ducats, casus belli and timed modifiers.
  - About 40% of the missions ask for things the game does not have (estates' agendas, DLC mechanics). These need development growth and stability instead.
  - Claims on every neighbouring province go to the player only: the AI picks its own targets.
  - The AI moves through later rows no faster than one row every 8 years.
- **Decisions:** 40 more formable nations from the EU4 list (`tools/eu4/decisions.py`). Each one needs its listed provinces, gives the rename and prestige, and grants any rank or claims the list names. The EU4 list also opens the existing decisions to the countries and cultures it names.
- **Formulas** (from `EU4 Formulas and Core Mechanics.pdf`):
  - Land force limit: 6 (subjects 3) + 0.1 per development + 0.5 per grain province, reduced by autonomy. Vassals add 1 + 10% of their own limit, marches 1 + 20%.
  - Core provinces give 75% more manpower.
  - Base tax: 1 ducat a year per point.
  - Aggressive expansion: 0.6 per development, counted up to 30.
  - Core cost: 10 administrative power per development, counted up to 30, and 10% less with a claim.
  - Prestige decays 5% a year (Great Powers 4%).
- **Japan:** the Ashikaga shogunate starts with every daimyo the EU4 list names.
- **1444 events:** the Surrender of Maine hands over the one province of Maine. The Sale of the Neumark sells Brandenburg the Order's two provinces there (Neumark and Dramburg).
- **Imperial elections:** every elector backs a candidate at all times, and the Empire window shows who.
  - Electors weigh opinion, alliances, marriages, rivalries, faith, the Emperor's authority, development and prestige, and may not vote for themselves.
  - As an elector, the player picks their vote from a list.
  - When the Emperor dies, the candidate with most votes wins.
- **Mission rewards:** rewards are read from the mission list.
  - Rewards read: monarch power, prestige, claims, timed modifiers, base development (including the capital's), ducats, casus belli, mercantilism, army and navy tradition, ruler skills, reform progress and legitimacy.
  - Where a reward uses mechanics the game lacks, the mission gives 50 monarch power of its kind and 10 prestige, and says so.
- **Technology** (`reference/eu4_technology_levels.Rmd`, `public/src/data/technology.js`): every level from 1 to 32 in administrative, diplomatic and military technology has its year and what it unlocks, shown in the Court panel.
  - Buildings unlock by technology:
    - Administrative: temple 4, workshop 6, courthouse 8, manufactory 11, university 17, cathedral 19, furnace 21, town hall 22.
    - Diplomatic: marketplace 4, trade depot 15.
    - Military: barracks 6, training fields 16.
  - Idea group slots open at administrative 5, 7, 10, 14, 18, 22, 25 and 29.
  - Administrative technology brings production efficiency, governing capacity and administrative efficiency (cheaper cores, less aggressive expansion). Diplomatic technology brings trade efficiency, colonial range, naval force limit and naval morale.
  - Military tactics, land morale and combat width follow the military levels: tactics from 0.5 to 3.75, morale from 2 to 5.5, width from 15 to 40.
  - Technology cost uses each level's year for the ahead-of-time penalty.
- **Rebuilding:** `npm run build:eu4` (`tools/eu4/build.sh`) runs the whole chain: geometry and owners of the reference map, locate, match, `build-map.mjs`, apply, missions and decisions.
  - It needs Python with numpy, scipy, Pillow, `reverse_geocoder` and `geonamescache`.
  - `npm run build:map` fetches the source data first.
  - To refresh the tables from the CSVs, run `python3 tools/eu4/extract.py` first.
  - It writes `missions.json` and `decisions.json`, which keep the raw requirement text and are not committed.

### Trust, favours, calls to arms and a careful AI (EU4 Diplomacy PDF)
- **Trust** (0–100): each realm trusts each other one.
  - It drifts back to 50, or to 70 for a subject towards its overlord and 30 between rivals.
  - Answering a call raises it.
  - Refusing a call lowers it: −20 for a defensive call, −5 for an offensive one.
  - A separate peace costs −10 with everyone left in the war.
  - A broken promise of land costs −20.
  - Below 30 trust, the AI will not ally.
- **Favours** build up while fighting beside a war leader. Calling them in (10 favours) adds +25 to a call to arms.
- **Personalities** come with the ruler's skills: balanced, aggressive, cautious, diplomat, honourable or greedy. They change how bold the AI is, how readily it allies and how it answers calls.
- **Calls to arms are weighed openly:** trust, opinion of the caller and of the enemy, whether the war is defensive, rivals, royal marriages, other wars, war exhaustion, stability, distance, the strength of each side, a promise of land and favours called in. Truces, alliances with the enemy and being its subject rule a call out.
  - Defensive allies are called automatically. A defensive refusal ends the alliance and costs the refuser 25 prestige.
  - The AI calls its allies into its own wars and promises land to those bordering the target.
  - As war leader you call each ally from the war panel: plain, with a promise of land, or calling in favours. The score and its reasons are shown on each button.
  - A diplomacy page shows trust, favours, the ruler's personality and who would likely defend that realm if you attacked.
- **The AI looks before it leaps:** before declaring, it counts everyone likely to join on each side, with their odds and distance: allies weighing the call, guarantors, the Emperor, coalitions, great powers, subjects and overlords.
  - It needs a 1.4:1 edge, adjusted by personality, and more when its aggressive expansion is high or a great power would probably defend.
  - It waits six years after a peace and rarely starts a new war within eight years of its last.
  - The AI now gets the claims missions give it, including those on every neighbouring province or area. This careful logic is what keeps it from using them all.
- **Aggressive expansion (EU4 1.37):**
  - Base: development, counted up to 30, × 0.6 for each province taken.
  - Casus belli: conquest 100%, holy war and imperialism 75%, reconquest 25%.
  - Observer: same religion +50%, other religious group −50%, same culture +50%, both in the Empire +50%; falls off with distance in steps of 100 km. An ally feels two thirds of it, a subject a tenth.
  - Forcing a vassal costs 0.5 per development and a union 0.2.
  - A war without a casus belli gives +20 AE to every realm nearby, −2 stability and +2 war exhaustion.
  - AE is now an opinion penalty point for point, as in EU4, and coalitions still form at 50.
- **Mission trees follow EU4's layout:**
  - Columns and rows come from the 210 mission tree PDFs, stored as `tools/data/eu4/mission_layout.json`. Missions only in the CSV (variants for other DLC set-ups) are left out, which is what was scrambling the order.
  - Each tooltip shows EU4's own requirement and reward lines (`public/data/mission_text.json`, loaded the first time a tree is opened), then what the game tracks (✓/✗) and the rewards it gives.
  - More EU4 conditions are tracked: monetary power per month, navy tradition, battles won, government reforms, advisors, buildings, manufactories, centres of trade, no rebels, no Empire, and more.
- **Colonial nations (`engine/colonies.js`):**
  - Five finished colonies in a colonial region on another continent become a colonial nation under the mother country. Later colonies and conquests there go to it.
  - The regions are Canada, Eastern America, Louisiana, Cascadia, California, Mexico, the Caribbean, Colombia, Peru, Brazil, La Plata and Australia.
  - Names follow the mother country: Spanish Cuba, New Spain, New Granada and Peru; the Thirteen Colonies and British Canada; French Canada and Louisiana; Brazil; New Netherland; New Sweden; the Danish West Indies; and so on. Others get "<adjective> <region>".
  - Colonial nations pay tariffs, fight in their mother country's wars and keep colonising. They cannot be annexed.
- **Centres of trade:** EU4's level 1–3 centres add +5/+10/+25 trade power to their province. Levels 2 and 3 also raise the trade value made there by 10% and 25%. Missions that ask for one now check them.
- **Flanking:** battle lines are centred, with cavalry on the wings. A regiment with no enemy opposite strikes only if an enemy is within its flanking range: infantry 1, cavalry and artillery 2.
- **Centres of reformation:** once the Reformation begins, three Protestant centres appear in the Empire, and from 1536 three Reformed ones around Switzerland and France. Each converts Catholic provinces within reach, with nearby, poorer provinces turning fastest. They can't be converted while active and last up to a hundred years. Countries follow once most of their land has turned; the Emperor stays Catholic.
- **Defence of subjects:**
  - Every liege up the chain defends its vassals, marches, appanages and personal-union juniors. Tributaries are on their own.
  - The Emperor now always defends princes of the Empire from outside attackers.
  - The Shogun defends its daimyos from attackers outside the shogunate. Daimyo feuds are left alone.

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
* **Add or edit missions**: the EU4 trees are generated into `public/src/data/missions_1444.js` by `tools/eu4/missions.py`; the older hand-written trees are in `public/src/data/missions.js`.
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

All code, ideas and event text are original to this project. The 1444 setup follows EU4 as factual data only: province and country names, numbers, owners, relations, mission titles and the structure of missions and decisions. No files, descriptive text or art from
any commercial game are included.

**Province reference map**: the province outlines in `tools/reference/` come from blank maps made with
[MapChart](https://www.mapchart.net/), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Our derived province map (`public/data/provinces.png`, `borders.json`) is shared under the same licence. Geography is from Natural Earth (public domain). The relief and colour imagery is NASA Blue Marble
(public domain), in the 2048-px versions distributed with three.js (MIT), stored in `tools/data/raw/`.
