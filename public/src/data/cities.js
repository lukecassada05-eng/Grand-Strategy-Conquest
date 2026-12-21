// Named cities used by formable requirements in reference/eu4_events_decisions_ideas.Rmd: [name, lon, lat].
// Each resolves at game start to the province of that name near the spot, or else the nearest province.
export const CITIES = [
  ['Königsberg', 20.51, 54.71], ['Danzig', 18.65, 54.35], ['Warmia', 20.49, 54.1], ['Stolp', 17.03, 54.46], ['Neumark', 15.2, 52.75],
  ['Berlin', 13.4, 52.52], ['Frankfurt', 8.68, 50.11], ['Munich', 11.58, 48.14], ['Nuremberg', 11.08, 49.45], ['Hamburg', 9.99, 53.55], ['Cologne', 6.96, 50.94],
  ['London', -0.12, 51.5], ['Oxfordshire', -1.26, 51.75], ['Wessex', -1.31, 51.06], ['Lothian', -3.19, 55.95], ['Aberdeen', -2.1, 57.15], ['York', -1.08, 53.96],
  ['Madrid', -3.7, 40.42], ['Barcelona', 2.17, 41.39], ['Seville', -5.98, 37.39], ['Granada', -3.6, 37.18], ['Zaragoza', -0.88, 41.65], ['Valencia', -0.38, 39.47],
  ['Córdoba', -4.78, 37.89], ['Toledo', -4.02, 39.86], ['Badajoz', -6.97, 38.88],
  ['Paris', 2.35, 48.85], ['Chartres', 1.49, 48.45], ['Orléans', 1.91, 47.9], ['Blois', 1.33, 47.59], ['Champagne', 4.03, 48.3],
  ['Dijon', 5.04, 47.32], ['Metz', 6.18, 49.12], ['Luxembourg', 6.13, 49.61], ['Liège', 5.57, 50.63], ['Aachen', 6.08, 50.78],
  ['Breda', 4.78, 51.59], ['Zeeland', 3.6, 51.5], ['Holland', 4.9, 52.37], ['Utrecht', 5.12, 52.09], ['Gelre', 5.9, 51.98], ['Friesland', 5.8, 53.2],
  ['Genoa', 8.93, 44.41], ['Milan', 9.19, 45.46], ['Verona', 10.99, 45.44], ['Mantua', 10.79, 45.16], ['Florence', 11.25, 43.77], ['Siena', 11.33, 43.32], ['Roma', 12.5, 41.9], ['Ancona', 13.52, 43.62],
  ['Turin', 7.69, 45.07], ['Nice', 7.26, 43.7], ['Savoy', 5.92, 45.57], ['Sassari', 8.56, 40.73], ['Cagliari', 9.11, 39.22],
  ['Marienburg', 19.03, 54.04], ['Warsaw', 21.01, 52.23], ['Krakow', 19.94, 50.06],
  ['Stockholm', 18.07, 59.33], ['Copenhagen', 12.57, 55.68], ['Oslo', 10.75, 59.91], ['Akershus', 11.0, 60.0], ['Sjælland', 11.8, 55.5], ['Skåne', 13.2, 55.7],
  ['Moscow', 37.62, 55.75], ['Novgorod', 31.27, 58.52], ['Tver', 35.9, 56.86], ['Yaroslavl', 39.89, 57.63], ['Smolensk', 32.05, 54.78], ['Ryazan', 39.74, 54.63],
  ['Vienna', 16.37, 48.21], ['Cairo', 31.24, 30.04], ['Tunis', 10.18, 36.81], ['Fez', -5.0, 34.03],
  ['Beijing', 116.4, 39.9], ['Nanjing', 118.8, 32.06], ['Xian', 108.94, 34.34], ['Shenyang', 123.43, 41.8],
  ['Delhi', 77.2, 28.6], ['Lahore', 74.34, 31.55], ['Sirhind', 76.39, 30.64], ['Central Doab', 79.4, 27.2], ['Agra', 78.01, 27.18], ['Bengal', 88.13, 24.87], ['Vijayanagar', 76.46, 15.33], ['Golconda', 78.4, 17.38],
  ['Tabriz', 46.29, 38.08], ['Isfahan', 51.67, 32.65], ['Qazvin', 50.0, 36.27], ['Shiraz', 52.53, 29.59], ['Hamadan', 48.51, 34.8], ['Yazd', 54.37, 31.9],
  ['Constantinople', 28.98, 41.01], ['Edirne', 26.56, 41.68], ['Thessaly', 22.42, 39.64], ['Morea', 22.4, 37.5], ['Achaea', 21.73, 38.25],
  ['Landshut', 12.15, 48.54],
  ['Ingolstadt', 11.42, 48.76],
  ['Regensburg', 12.1, 49.02],
  ['Stettin', 14.55, 53.43],
  ['Wolgast', 13.77, 54.05],
  ['Kolberg', 15.58, 54.18],
  ['Dublin', -6.26, 53.35],
  ['Cork', -8.47, 51.9],
  ['Galway', -9.05, 53.27],
  ['Armagh', -6.65, 54.35],
  ['Athens', 23.73, 37.98],
  ['Thessaloniki', 22.94, 40.64],
  ['Ioannina', 20.85, 39.66],
  ['Münster', 7.63, 51.96],
  ['Paderborn', 8.75, 51.72],
  ['Osnabrück', 8.05, 52.28],
  ['Hanover', 9.73, 52.37],
  ['Lüneburg', 10.41, 53.25],
  ['Bremen', 8.8, 53.08],
  ['Brunswick', 10.52, 52.27],
  ['Mainz', 8.27, 50.0],
  ['Trier', 6.64, 49.75],
  ['Ulm', 9.99, 48.4],
  ['Augsburg', 10.9, 48.37],
  ['Stuttgart', 9.18, 48.78],
  ['Breslau', 17.04, 51.11],
  ['Glogau', 16.09, 51.66],
  ['Oppeln', 17.92, 50.67],
  ['Riga', 24.11, 56.95],
  ['Reval', 24.75, 59.44],
  ['Dorpat', 26.72, 58.38],
  ['Mecca', 39.83, 21.42],
  ['Medina', 39.61, 24.47],
  ['Sanaa', 44.21, 15.35],
  ['Muscat', 58.4, 23.6],
  ['Konya', 32.49, 37.87],
  ['Ankara', 32.85, 39.93],
  ['Bursa', 29.06, 40.19],
  ['Alexandria', 29.92, 31.2],
  ['Damietta', 31.81, 31.42],
  ['Aswan', 32.9, 24.09],
];
const norm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// the EU4 1444 province names for cities listed above under another name
const EU4_NAME = { Munich: 'München', Nuremberg: 'Nürnberg', Cologne: 'Köln', Oxfordshire: 'Oxford', Wessex: 'Hampshire', Seville: 'Sevilla', 'Orléans': 'Orleanais',
  Champagne: 'Reims', Dijon: 'Dijonnais', Luxembourg: 'Luxemburg', Holland: 'Amsterdam', Florence: 'Firenze', Savoy: 'Chambery', Warsaw: 'Warszawa', Copenhagen: 'Sjælland',
  Oslo: 'Akershus', 'Skåne': 'Lund', Moscow: 'Moskva', Vienna: 'Wien', Xian: "Xi'an", Bengal: 'Bengal Delta', Dublin: 'Leinster', Galway: 'Connaught', Armagh: 'Tyrone',
  Thessaloniki: 'Thessaly', Ioannina: 'Epirus', Oppeln: 'Opole', Sanaa: "Sana'a", Bursa: 'Hüdavendigar', Agra: 'Central Doab' };
export function resolveCities(S) {
  const out = {}, land = S.provinces.filter(p => p && p.k === 'l');
  for (const [name, lon, lat] of CITIES) {
    const d = p => Math.hypot((p.ll[0] - lon) * Math.cos(lat * Math.PI / 180), p.ll[1] - lat);
    const want = S.eu4 && EU4_NAME[name] ? [name, EU4_NAME[name]] : [name];
    const named = land.filter(p => want.some(w => norm(p.name) === norm(w)) && d(p) < (S.eu4 ? 8 : 3.5)).sort((a, b) => d(a) - d(b))[0];
    out[name] = (named || land.reduce((b, p) => (d(p) < d(b) ? p : b), land[0])).id;
  }
  return out;
}
