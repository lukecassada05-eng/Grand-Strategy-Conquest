// Geographic tables used by the map generator.
// Boxes are [lonMin, lonMax, latMin, latMax]. Later entries override earlier ones.
// All of this is original data written for this project (no game files used).

// Province density regions. `n` = target share of land provinces in the region.
// The generator normalises these so the total is exactly LAND_PROVINCES.
// Compared with EU4 this deliberately splits Siberia, Africa, the Americas,
// Central Asia and Australia more finely so province sizes are more even worldwide.
export const DENSITY = [
  { id: 'siberia',      box: [50, 180, 50, 78],   n: 150 },
  { id: 'n_america',    box: [-170, -50, 15, 75], n: 300 },
  { id: 'caribbean',    box: [-118, -59, 7, 25],  n: 95 },
  { id: 's_america',    box: [-82, -34, -56, 13], n: 235 },
  { id: 'c_s_africa',   box: [8, 52, -35, 3],     n: 150 },
  { id: 'e_africa',     box: [22, 52, -12, 20],   n: 120 },
  { id: 'w_africa',     box: [-18, 16, 3, 20],    n: 150 },
  { id: 'n_africa',     box: [-18, 36, 20, 37],   n: 135 },
  { id: 'arabia',       box: [34, 60, 12, 33],    n: 80 },
  { id: 'central_asia', box: [50, 90, 36, 55],    n: 145 },
  { id: 'persia',       box: [38, 63, 29, 43],    n: 135 },
  { id: 'e_europe',     box: [25, 50, 44, 62],    n: 230 },
  { id: 'europe',       box: [-11, 25, 36, 56],   n: 640 },
  { id: 'britain',      box: [-11, 2, 49, 61],    n: 75 },
  { id: 'scandinavia',  box: [4, 32, 54, 72],     n: 115 },
  { id: 'balkans_anat', box: [19, 45, 35, 44],    n: 165 },
  { id: 'india',        box: [60, 93, 5, 36],     n: 330 },
  { id: 'se_asia',      box: [92, 110, 5, 28],    n: 125 },
  { id: 'china',        box: [97, 123, 21, 42],   n: 270 },
  { id: 'ne_asia',      box: [88, 135, 38, 55],   n: 135 },
  { id: 'japan',        box: [128, 146, 30, 46],  n: 65 },
  { id: 'insulindia',   box: [95, 141, -11, 7],   n: 145 },
  { id: 'philippines',  box: [117, 127, 5, 20],   n: 30 },
  { id: 'oceania',      box: [110, 180, -50, -10],n: 85 },
];
export const DENSITY_DEFAULT = 6; // provinces per "unit area" elsewhere (Greenland, Pacific…)

// Wastelands: impassable, uncolonisable, like EU4's wasteland provinces.
export const WASTE = [
  [-12, 29, 18.5, 28.5],   // Sahara core
  [45, 55, 17.5, 21.5],    // Rub' al Khali
  [79, 95, 31.5, 35.8],    // Tibetan plateau
  [79, 87, 37.5, 40],      // Taklamakan
  [98, 109, 41.5, 44],     // Gobi
  [-55, -20, 66, 78],      // Greenland ice sheet
  [123, 139, -29, -20],    // Australian interior
  [-125, -60, 72.5, 78],   // Canadian Arctic archipelago
  [60, 180, 73.5, 78],     // Siberian arctic coast/islands
];

// Mountains / hills / desert / marsh / forest boxes for terrain.
export const TERRAIN = [
  { t: 'mountains', boxes: [[5, 16, 44.3, 47.6], [-1.5, 3, 42.3, 43.2], [40, 49, 40.5, 43.5], [69, 97, 27, 36.5], [-80, -64, -40, 5], [-118, -105, 35, 49], [-109, -104, 36, 45], [44, 52, 30, 38], [70, 75, 34, 40], [22, 26, 41, 43], [100, 104, 25, 32], [138, 139, 35, 37]] },
  { t: 'hills', boxes: [[-8, -1, 40, 43], [15, 18, 39, 42], [19, 21, 40, 44], [29, 40, 37, 40], [-4, 4, 44, 46], [10, 14, 48, 51], [53, 63, 26, 37], [-123, -112, 39, 49], [-85, -78, 34, 38], [34, 40, 7, 13], [-5, -3, 56, 58], [74, 79, 12, 21], [105, 112, 22, 30]] },
  { t: 'desert', boxes: [[-17, 35, 16, 31], [34, 58, 15, 31], [52, 68, 25, 32], [55, 66, 37, 46], [90, 112, 38, 45], [118, 141, -32, -18], [-116, -108, 28, 37], [-71, -69, -28, -18], [12, 20, -27, -18], [69, 73, 24, 29]] },
  { t: 'marsh', boxes: [[24, 30, 51, 53], [-92, -89, 29, 31], [30, 33, 6, 10], [-81, -80, 25, 27]] },
  { t: 'jungle', boxes: [[-79, -45, -15, 7], [9, 30, -6, 5], [95, 141, -9, 7], [97, 108, 8, 22], [-92, -76, 7, 19]] },
  { t: 'steppe', boxes: [[30, 60, 44, 52], [60, 90, 42, 52], [90, 120, 42, 50], [-64, -58, -40, -32], [-105, -96, 32, 50]] },
  { t: 'forest', boxes: [[22, 60, 54, 64], [60, 140, 52, 66], [-140, -60, 47, 62], [5, 25, 59, 66], [-90, -70, 34, 47]] },
  { t: 'tundra', boxes: [[-170, 180, 64, 78]] },
];

// Trade goods by box with weights. First matching group is used.
export const GOODS = [
  { box: [-11, 2, 49, 59], g: { wool: 4, grain: 2, fish: 2, cloth: 1 } },
  { box: [2, 7, 49.5, 53.5], g: { cloth: 4, grain: 1, fish: 1 } },
  { box: [7, 13, 43, 46.5], g: { cloth: 3, wine: 2, glass: 1, grain: 1 } },
  { box: [-10, 4, 36, 44], g: { wool: 3, wine: 3, grain: 1, salt: 1 } },
  { box: [4, 20, 36, 45], g: { wine: 4, grain: 2, olive: 2 } },
  { box: [-5, 8, 42, 50], g: { wine: 3, grain: 4, salt: 1 } },
  { box: [8, 20, 46, 55], g: { grain: 4, iron: 2, copper: 1, wine: 1, cloth: 1 } },
  { box: [4, 32, 55, 70], g: { naval_supplies: 3, fish: 3, iron: 2, copper: 1, grain: 1 } },
  { box: [14, 40, 47, 56], g: { grain: 6, livestock: 2, naval_supplies: 1 } },
  { box: [30, 60, 55, 70], g: { fur: 4, naval_supplies: 2, grain: 1 } },
  { box: [19, 45, 35, 47], g: { grain: 3, livestock: 2, wool: 2, wine: 1, cotton: 1 } },
  { box: [30, 63, 25, 43], g: { silk: 2, cotton: 2, grain: 2, livestock: 2, dyes: 1 } },
  { box: [34, 60, 12, 30], g: { incense: 3, livestock: 3, salt: 1, coffee: 2 } },
  { box: [-18, 36, 20, 37], g: { grain: 3, livestock: 2, salt: 2, wool: 1 } },
  { box: [-18, 16, 3, 20], g: { gold: 2, ivory: 2, grain: 3, salt: 1 } },
  { box: [8, 52, -35, 20], g: { ivory: 3, livestock: 3, grain: 2, gold: 1, copper: 1 } },
  { box: [72, 78, 7, 16], g: { spices: 4, cotton: 2, gems: 1 } },
  { box: [60, 93, 5, 36], g: { cotton: 4, grain: 3, spices: 1, dyes: 1, gems: 1 } },
  { box: [97, 123, 21, 42], g: { silk: 3, chinaware: 3, tea: 3, grain: 3, iron: 1 } },
  { box: [125, 146, 30, 46], g: { grain: 3, copper: 2, iron: 1, silk: 1 } },
  { box: [124, 132, -9, 3], g: { cloves: 6 } },
  { box: [95, 141, -11, 28], g: { spices: 4, grain: 2, cloves: 1, sugar: 1 } },
  { box: [50, 180, 45, 78], g: { fur: 5, livestock: 2, grain: 1 } },
  { box: [-170, -50, 40, 75], g: { fur: 5, fish: 2, grain: 1 } },
  { box: [-118, -59, 7, 25], g: { sugar: 4, cocoa: 2, tobacco: 2, gold: 1 } },
  { box: [-125, -60, 25, 40], g: { tobacco: 3, cotton: 2, grain: 2, livestock: 1 } },
  { box: [-82, -60, -40, 5], g: { gold: 3, livestock: 2, grain: 2, copper: 1 } },
  { box: [-60, -34, -30, 5], g: { sugar: 4, tropical_wood: 2, coffee: 1 } },
  { box: [-180, 180, -60, 90], g: { grain: 3, livestock: 2, fish: 1 } },
];

// Base goods prices (ducats per unit) — the "EU4-like" baseline.
export const PRICES = {
  grain: 2.5, wine: 2.5, wool: 2.5, cloth: 3.0, fish: 2.5, fur: 3.0, salt: 3.0,
  naval_supplies: 2.0, copper: 3.0, gold: 0, iron: 3.0, livestock: 2.5, ivory: 4.0,
  spices: 3.0, cloves: 4.5, silk: 4.0, cotton: 3.0, dyes: 4.0, incense: 3.5,
  chinaware: 3.5, tea: 2.5, coffee: 3.0, cocoa: 4.0, sugar: 3.0, tobacco: 3.0,
  gems: 3.5, glass: 3.0, olive: 2.5, tropical_wood: 2.0,
};

// Religion zones (first match wins after owner-based assignment for majors).
export const RELIGION = [
  { box: [26, 45, 35, 42.2], r: 'sunni' },
  { box: [-18, 12, 10, 37.2], r: 'sunni' },
  { box: [-6, -1.8, 36, 37.6], r: 'sunni' },
  { box: [19.5, 30, 36, 46], r: 'orthodox' },
  { box: [22, 60, 46, 70], r: 'orthodox' },
  { box: [-11, 32, 36, 72], r: 'catholic' },
  { box: [22, 60, 46, 70], r: 'orthodox' },
  { box: [40, 47, 40, 44], r: 'orthodox' },
  { box: [44, 63, 25, 40], r: 'shiite' },
  { box: [-18, 75, 10, 46], r: 'sunni' },
  { box: [68, 93, 5, 32], r: 'hindu' },
  { box: [95, 141, -11, 7], r: 'sunni' },
  { box: [92, 110, 7, 28], r: 'buddhist' },
  { box: [97, 123, 21, 45], r: 'confucian' },
  { box: [124, 132, 33, 43], r: 'confucian' },
  { box: [128, 146, 30, 46], r: 'shinto' },
  { box: [76, 106, 26, 55], r: 'buddhist' },
  { box: [-180, 180, -60, 90], r: 'animist' },
];

// Real city -> 1444 name overrides for nearest-place naming.
export const NAME_FIX = {
  'Istanbul': 'Constantinople', 'Izmir': 'Smyrna', 'Volgograd': 'Tsaritsyn', 'St. Petersburg': 'Ingria',
  'Mumbai': 'Bombay', 'Chennai': 'Madras', 'Kolkata': 'Satgaon', 'Beijing': 'Shuntian', 'Nanjing': 'Yingtian',
  'Ho Chi Minh City': 'Gia Dinh', 'Kaliningrad': 'Königsberg', 'Gdansk': 'Danzig', 'Wroclaw': 'Breslau',
  'Szczecin': 'Stettin', 'Tallinn': 'Reval', 'Tartu': 'Dorpat', 'Bratislava': 'Pressburg', 'Ljubljana': 'Laibach',
  'Lviv': 'Lemberg', 'Kyiv': 'Kiev', 'Vilnius': 'Wilno', 'Plovdiv': 'Philippopolis', 'Edirne': 'Adrianople',
  'Thessaloniki': 'Salonica', 'Trabzon': 'Trebizond', 'Antakya': 'Antioch', 'Mexico City': 'Tenochtitlan',
  'Cusco': 'Qosqo', 'Jakarta': 'Sunda Kelapa', 'Singapore': 'Temasek', 'Tokyo': 'Edo', 'Osaka': 'Ishiyama',
  'Kaunas': 'Kaunas', 'Riga': 'Riga', 'Helsinki': 'Uusimaa', 'Oslo': 'Akershus', 'New York': 'Manahatta',
  'Ankara': 'Angora', 'Aleppo': 'Halab', 'Tbilisi': 'Tiflis', 'Yerevan': 'Erivan', 'Almaty': 'Almaty',
  'Saint-Denis': 'Bourbon', 'Brasília': 'Goiás', 'Buenos Aires': 'Río de la Plata', 'Lagos': 'Eko',
  'Dhaka': 'Sonargaon', 'Karachi': 'Debal', 'Delhi': 'Delhi', 'New Delhi': 'Indraprastha', 'Bangkok': 'Thonburi',
  'Yangon': 'Dagon', 'Kuala Lumpur': 'Klang', 'Seoul': 'Hanseong', 'Ulaanbaatar': 'Karakorum', 'Hanoi': 'Thang Long',
};
