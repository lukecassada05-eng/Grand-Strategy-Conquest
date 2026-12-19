// Historical regions used as states (like EU4's areas). [name, lon, lat]. Each land province joins the
// nearest centre within reach; land far from any centre is grouped automatically and named after its
// largest province. Names are the usual historical regions, not modern borders.
export const STATE_CENTERS = [
  // British Isles
  ['Home Counties', -0.3, 51.6], ['Wessex', -2.2, 51.0], ['Cornwall', -4.8, 50.4], ['East Anglia', 1.0, 52.5], ['Midlands', -1.6, 52.6], ['Wales', -3.7, 52.3],
  ['Yorkshire', -1.3, 54.0], ['Northumbria', -1.9, 55.0], ['Lancashire', -2.6, 53.8], ['Lowlands', -3.6, 55.7], ['Highlands', -4.6, 57.3], ['The Isles', -6.6, 57.6],
  ['Leinster', -6.6, 53.0], ['Munster', -8.8, 52.2], ['Connacht', -9.0, 53.7], ['Ulster', -6.8, 54.7],
  // France
  ['Île-de-France', 2.4, 48.8], ['Normandy', 0.3, 49.2], ['Brittany', -3.0, 48.1], ['Picardy', 2.3, 49.9], ['Champagne', 4.2, 48.9], ['Lorraine', 6.2, 48.7],
  ['Alsace', 7.5, 48.3], ['Burgundy', 4.8, 47.2], ['Franche-Comté', 6.0, 47.0], ['Orléanais', 1.8, 47.6], ['Anjou', -0.5, 47.4], ['Poitou', -0.3, 46.4],
  ['Berry', 2.2, 46.8], ['Bourbonnais', 3.2, 46.4], ['Lyonnais', 4.6, 45.8], ['Auvergne', 3.0, 45.4], ['Limousin', 1.5, 45.6], ['Guyenne', 0.2, 44.7],
  ['Gascony', -0.6, 43.7], ['Languedoc', 3.0, 43.6], ['Toulouse', 1.4, 43.6], ['Provence', 6.0, 43.6], ['Dauphiné', 5.6, 45.0], ['Savoy', 6.5, 45.6], ['Corsica', 9.1, 42.1],
  // Low Countries
  ['Flanders', 3.2, 51.0], ['Brabant', 4.6, 50.9], ['Hainaut', 3.9, 50.4], ['Holland', 4.7, 52.2], ['Zeeland', 3.8, 51.5], ['Utrecht', 5.2, 52.0], ['Gelre', 5.9, 52.0],
  ['Friesland', 5.8, 53.1], ['Liège', 5.6, 50.5], ['Luxembourg', 6.1, 49.7],
  // Holy Roman Empire
  ['Lower Rhine', 6.8, 51.4], ['Westphalia', 7.6, 51.9], ['Rhineland', 7.3, 50.3], ['Palatinate', 8.1, 49.4], ['Hesse', 9.0, 50.8], ['Franconia', 10.2, 49.8],
  ['Swabia', 9.4, 48.4], ['Upper Bavaria', 11.7, 48.0], ['Lower Bavaria', 12.7, 48.8], ['Upper Palatinate', 12.0, 49.6], ['Thuringia', 11.0, 50.9], ['Saxony', 13.2, 51.1],
  ['Lusatia', 14.4, 51.4], ['Brandenburg', 13.2, 52.5], ['Altmark', 11.6, 52.6], ['Neumark', 15.3, 52.8], ['Lower Saxony', 9.8, 52.4], ['Brunswick', 10.6, 52.1],
  ['Oldenburg', 8.2, 53.1], ['Holstein', 10.0, 54.1], ['Mecklenburg', 12.0, 53.7], ['Pomerania', 13.8, 53.8], ['Farther Pomerania', 16.2, 54.0], ['Magdeburg', 11.6, 52.1],
  ['Bohemia', 14.4, 50.0], ['Moravia', 16.9, 49.3], ['Silesia', 17.0, 51.0], ['Upper Silesia', 18.6, 50.4], ['Austria', 15.6, 48.2], ['Styria', 15.2, 47.2],
  ['Carinthia', 14.0, 46.7], ['Carniola', 14.5, 46.0], ['Tyrol', 11.3, 47.1], ['Salzburg', 13.0, 47.6], ['Switzerland', 8.0, 46.9], ['Breisgau', 7.9, 47.9],
  // Italy
  ['Piedmont', 7.7, 45.0], ['Liguria', 8.9, 44.4], ['Lombardy', 9.5, 45.5], ['Venetia', 12.0, 45.6], ['Friuli', 13.2, 46.1], ['Emilia', 10.6, 44.7],
  ['Romagna', 11.8, 44.2], ['Tuscany', 11.2, 43.5], ['Umbria', 12.5, 43.0], ['Marche', 13.2, 43.4], ['Lazio', 12.6, 41.9], ['Abruzzo', 14.0, 42.2],
  ['Campania', 14.6, 40.9], ['Apulia', 16.6, 41.0], ['Calabria', 16.3, 39.0], ['Sicily', 14.0, 37.5], ['Sardinia', 9.0, 40.1],
  // Iberia
  ['Galicia', -8.0, 42.7], ['Asturias', -5.8, 43.3], ['León', -5.6, 42.2], ['Old Castile', -4.0, 41.7], ['New Castile', -3.7, 40.0], ['La Mancha', -3.0, 39.0],
  ['Extremadura', -6.2, 39.2], ['Andalusia', -5.5, 37.4], ['Granada', -3.6, 37.2], ['Murcia', -1.3, 38.0], ['Valencia', -0.5, 39.3], ['Aragon', -0.9, 41.6],
  ['Catalonia', 1.8, 41.8], ['Navarre', -1.6, 42.8], ['Basque Country', -2.6, 43.1], ['Balearic Islands', 2.9, 39.6],
  ['Minho', -8.3, 41.6], ['Beira', -7.6, 40.5], ['Estremadura', -9.0, 39.0], ['Alentejo', -7.8, 38.3], ['Algarve', -8.2, 37.2],
  // Scandinavia & Baltic
  ['Jutland', 9.2, 56.2], ['Zealand', 11.8, 55.5], ['Scania', 13.5, 55.9], ['Svealand', 16.0, 59.5], ['Östergötland', 15.6, 58.4], ['Småland', 15.0, 57.1],
  ['Västergötland', 13.0, 58.1], ['Norrland', 17.5, 62.5], ['Finland', 23.5, 61.0], ['Karelia', 30.5, 61.8], ['Eastern Norway', 10.8, 60.2], ['Western Norway', 6.0, 60.5],
  ['Trøndelag', 10.8, 63.5], ['Northern Norway', 16.0, 68.0], ['Iceland', -19.0, 64.8], ['Gotland', 18.5, 57.5],
  ['Estonia', 25.5, 58.8], ['Livonia', 25.0, 57.3], ['Courland', 22.5, 56.8], ['Prussia', 20.5, 54.5], ['Royal Prussia', 18.5, 53.9], ['Samogitia', 22.5, 55.7],
  // Poland, Lithuania, Ruthenia
  ['Greater Poland', 17.0, 52.3], ['Lesser Poland', 20.5, 50.2], ['Masovia', 21.0, 52.4], ['Kuyavia', 18.5, 52.8], ['Red Ruthenia', 24.0, 49.8], ['Podlasie', 22.8, 53.2],
  ['Lithuania', 24.5, 54.7], ['Black Ruthenia', 25.8, 53.4], ['White Ruthenia', 28.0, 54.6], ['Polesia', 27.0, 52.0], ['Volhynia', 25.5, 50.8], ['Podolia', 27.5, 48.9],
  ['Kiev', 30.5, 50.4], ['Chernigov', 31.5, 51.6], ['Smolensk', 32.0, 54.8],
  // Russia
  ['Novgorod', 31.3, 58.5], ['Pskov', 28.3, 57.8], ['Ingria', 30.0, 59.7], ['Tver', 35.8, 56.9], ['Moscow', 37.6, 55.7], ['Vladimir', 40.4, 56.1], ['Ryazan', 39.7, 54.6],
  ['Yaroslavl', 39.9, 57.6], ['Beloozero', 37.8, 60.0], ['Vologda', 40.0, 59.3], ['Nizhny Novgorod', 44.0, 56.3], ['Tula', 37.6, 54.2], ['Severia', 34.0, 52.5],
  ['Kursk', 36.2, 51.7], ['Arkhangelsk', 41.0, 64.5], ['Ustyug', 46.3, 60.7], ['Perm', 56.2, 58.6], ['Kazan', 49.1, 55.8], ['Mordovia', 45.0, 54.2],
  ['Samara', 50.1, 53.2], ['Astrakhan', 47.0, 46.6], ['Don', 40.5, 48.5], ['Wild Fields', 35.0, 48.0], ['Crimea', 34.2, 44.9], ['Kuban', 39.0, 45.0],
  ['Bashkiria', 56.0, 54.7], ['Sibir', 68.3, 57.6], ['Ural', 60.5, 56.8], ['Nogai Steppe', 52.0, 48.5],
  // Danube & Balkans
  ['Austria Below the Enns', 16.2, 48.3], ['Upper Hungary', 19.8, 48.6], ['Transdanubia', 17.8, 47.0], ['Alföld', 20.3, 46.9], ['Transylvania', 24.0, 46.5],
  ['Banat', 21.3, 45.6], ['Croatia', 15.9, 45.5], ['Slavonia', 18.0, 45.4], ['Dalmatia', 16.4, 43.5], ['Bosnia', 18.1, 44.1], ['Serbia', 20.8, 44.0],
  ['Zeta', 19.2, 42.6], ['Albania', 19.9, 41.2], ['Macedonia', 21.4, 41.6], ['Bulgaria', 25.3, 42.8], ['Dobruja', 28.0, 44.0], ['Wallachia', 25.5, 44.6],
  ['Moldavia', 27.3, 47.1], ['Bessarabia', 28.6, 46.5], ['Thrace', 26.5, 41.6], ['Thessaly', 22.4, 39.6], ['Epirus', 20.8, 39.5], ['Morea', 22.2, 37.5],
  ['Attica', 23.7, 38.2], ['Crete', 24.9, 35.2], ['Aegean Islands', 25.6, 37.4], ['Cyprus', 33.2, 35.0],
  // Anatolia & Caucasus
  ['Bithynia', 30.0, 40.4], ['Constantinople', 28.9, 41.0], ['Aydin', 27.8, 38.0], ['Karasi', 27.7, 39.7], ['Germiyan', 29.9, 39.1], ['Teke', 30.7, 36.9],
  ['Karaman', 33.2, 37.2], ['Konya', 32.5, 38.0], ['Ankara', 32.9, 39.9], ['Kastamonu', 33.8, 41.4], ['Sivas', 37.0, 39.7], ['Trebizond', 39.7, 41.0],
  ['Dulkadir', 36.9, 37.6], ['Cilicia', 35.3, 37.0], ['Erzurum', 41.3, 39.9], ['Diyarbakir', 40.2, 37.9], ['Van', 43.4, 38.5],
  ['Georgia', 44.8, 41.7], ['Imereti', 42.7, 42.2], ['Shirvan', 48.5, 40.6], ['Armenia', 44.5, 40.2], ['Circassia', 40.0, 44.0], ['Dagestan', 47.5, 42.8],
  // Levant, Mesopotamia, Arabia, Persia
  ['Aleppo', 37.2, 36.2], ['Damascus', 36.3, 33.5], ['Palestine', 35.2, 31.8], ['Lebanon', 35.6, 34.0], ['Jazira', 41.0, 36.5], ['Mosul', 43.1, 36.3],
  ['Baghdad', 44.4, 33.3], ['Basra', 47.8, 30.5], ['Hejaz', 39.8, 21.5], ['Medina', 39.6, 24.5], ['Najd', 45.0, 25.0], ['Al-Hasa', 49.6, 25.4], ['Yemen', 44.2, 15.4],
  ['Hadramaut', 49.0, 15.5], ['Oman', 57.5, 23.0], ['Azerbaijan', 46.3, 38.1], ['Gilan', 49.6, 37.3], ['Mazandaran', 52.5, 36.5], ['Jibal', 48.5, 34.5],
  ['Isfahan', 51.7, 32.7], ['Fars', 52.5, 29.6], ['Kerman', 57.1, 30.3], ['Khuzestan', 48.7, 31.3], ['Luristan', 48.3, 33.5], ['Khorasan', 59.6, 36.3],
  ['Herat', 62.2, 34.3], ['Sistan', 61.5, 31.0], ['Kabul', 69.2, 34.5], ['Kandahar', 65.7, 31.6], ['Baluchistan', 65.0, 28.0], ['Makran', 61.0, 26.0], ['Hormuz', 56.3, 27.2],
  // North Africa
  ['Lower Egypt', 31.0, 30.6], ['Upper Egypt', 32.6, 26.0], ['Cyrenaica', 21.5, 32.3], ['Tripolitania', 13.2, 32.5], ['Tunisia', 10.0, 36.0], ['Constantine', 6.6, 36.3],
  ['Algiers', 3.0, 36.6], ['Tlemcen', -1.3, 34.9], ['Rif', -4.5, 35.0], ['Fez', -5.0, 34.0], ['Marrakesh', -8.0, 31.6], ['Sous', -9.0, 30.0], ['Tafilalt', -4.3, 31.3],
  ['Nubia', 32.5, 19.5], ['Sennar', 33.6, 13.5], ['Abyssinia', 38.7, 12.0], ['Shewa', 38.8, 9.0], ['Adal', 43.5, 10.5], ['Somalia', 45.3, 4.0],
  // India
  ['Punjab', 74.3, 31.5], ['Sindh', 68.4, 25.4], ['Multan', 71.5, 30.2], ['Kashmir', 74.8, 34.1], ['Delhi', 77.2, 28.6], ['Doab', 79.5, 27.0], ['Awadh', 81.0, 26.8],
  ['Bihar', 85.1, 25.6], ['Bengal', 88.4, 23.5], ['East Bengal', 90.4, 23.8], ['Assam', 92.0, 26.2], ['Orissa', 85.8, 20.3], ['Gondwana', 81.0, 22.5],
  ['Malwa', 76.0, 23.0], ['Rajputana', 74.0, 26.5], ['Gujarat', 72.5, 22.5], ['Khandesh', 75.5, 21.0], ['Berar', 77.5, 20.7], ['Konkan', 73.2, 17.5],
  ['Deccan', 76.0, 18.5], ['Telingana', 79.0, 17.5], ['Golconda', 78.5, 16.0], ['Karnataka', 75.7, 14.5], ['Coromandel', 79.8, 12.0], ['Malabar', 76.0, 10.5],
  ['Madurai', 78.1, 9.9], ['Ceylon', 80.7, 7.6], ['Nepal', 85.3, 27.7],
  // China, Korea, Japan, Southeast Asia
  ['Beizhili', 116.4, 39.9], ['Shandong', 117.5, 36.5], ['Shanxi', 112.5, 37.8], ['Shaanxi', 108.9, 34.3], ['Henan', 113.7, 34.7], ['Nanzhili', 118.8, 32.0],
  ['Zhejiang', 120.2, 29.5], ['Jiangxi', 115.9, 28.0], ['Huguang', 112.5, 29.5], ['Fujian', 118.5, 26.0], ['Guangdong', 113.3, 23.1], ['Guangxi', 108.3, 23.5],
  ['Sichuan', 104.0, 30.6], ['Yunnan', 102.7, 25.0], ['Guizhou', 106.7, 26.6], ['Gansu', 103.8, 36.0], ['Liaodong', 123.4, 41.8], ['Jianzhou', 125.0, 43.5],
  ['Hainan', 109.8, 19.2], ['Taiwan', 120.9, 23.7], ['Joseon', 127.0, 37.5], ['Gyeongsang', 128.6, 35.8], ['Hamgyong', 129.0, 41.0], ['Pyongan', 125.8, 39.5],
  ['Kinai', 135.6, 34.8], ['Kanto', 139.6, 35.9], ['Tokai', 137.5, 35.0], ['Hokuriku', 137.0, 36.8], ['Tohoku', 140.8, 38.8], ['Dewa', 140.1, 39.7],
  ['Chugoku', 133.0, 34.8], ['Shikoku', 133.5, 33.7], ['Kyushu', 130.6, 32.8], ['Ezo', 142.8, 43.2],
  ['Dai Viet', 105.8, 21.0], ['Champa', 108.5, 14.0], ['Cambodia', 104.9, 11.6], ['Ayutthaya', 100.5, 14.4], ['Lan Na', 99.0, 18.8], ['Lan Xang', 102.6, 18.0],
  ['Pegu', 96.5, 17.3], ['Ava', 96.0, 21.9], ['Arakan', 93.2, 20.5], ['Malaya', 101.7, 3.5], ['Sumatra', 101.0, 0.0], ['Java', 110.4, -7.3], ['Borneo', 113.9, 0.5],
  ['Luzon', 121.0, 15.5], ['Mindanao', 125.0, 7.5], ['Sulawesi', 120.5, -2.0], ['Moluccas', 128.0, -2.5],
  // Central Asia & steppe
  ['Transoxiana', 66.9, 39.6], ['Khwarezm', 60.6, 41.5], ['Ferghana', 71.8, 40.6], ['Kashgar', 76.0, 39.5], ['Zhetysu', 77.0, 44.0], ['Mongolia', 104.0, 47.5],
  // Americas (broad)
  ['Valley of Mexico', -99.1, 19.4], ['Oaxaca', -96.7, 17.1], ['Yucatán', -89.0, 20.5], ['Michoacán', -101.5, 19.5], ['Guatemala', -90.5, 14.8], ['Cuba', -79.5, 21.8],
  ['Hispaniola', -70.5, 19.0], ['Cusco', -72.0, -13.5], ['Quito', -78.5, -0.2], ['Chimú', -79.0, -8.1], ['Charcas', -65.3, -19.0], ['Chile', -71.0, -33.4],
  ['New Granada', -74.1, 4.6], ['Bahia', -38.5, -12.9], ['Pernambuco', -35.0, -8.0], ['Rio de la Plata', -58.4, -34.6],
  ['Venezuela', -66.9, 10.0], ['Guiana', -58.0, 5.5], ['Amazonas', -60.0, -3.1], ['Pará', -48.5, -1.5], ['São Paulo', -46.6, -23.5], ['Minas Gerais', -44.0, -19.9],
  ['Paraguay', -57.6, -25.3], ['Tucumán', -65.2, -26.8], ['Cuyo', -68.8, -32.9], ['Pampas', -62.0, -37.5], ['Patagonia', -68.0, -45.0], ['Araucania', -72.5, -38.7],
  ['Lima', -77.0, -12.0], ['Collao', -70.0, -15.8], ['Panama', -79.5, 8.9], ['Honduras', -87.2, 14.1], ['Nicaragua', -86.2, 12.1], ['Jamaica', -77.3, 18.1], ['Puerto Rico', -66.5, 18.2],
  ['Huasteca', -98.5, 21.9], ['Zacatecas', -102.6, 22.8], ['Sonora', -110.9, 29.1], ['Florida', -82.0, 28.5], ['Georgia Coast', -82.5, 32.0], ['Carolinas', -79.0, 35.0],
  ['Virginia', -77.5, 37.5], ['Chesapeake', -76.5, 39.2], ['New Netherland', -74.0, 41.0], ['New England', -71.5, 42.5], ['Acadia', -65.0, 45.0], ['Laurentia', -72.0, 46.8],
  ['Iroquoisia', -76.0, 42.8], ['Ohio', -82.0, 40.0], ['Illinois', -89.0, 40.0], ['Great Lakes', -85.0, 44.5], ['Mississippi', -90.5, 32.5], ['Louisiana', -91.5, 30.5],
  ['Texas', -97.5, 30.5], ['Great Plains', -99.0, 40.0], ['Dakota', -100.0, 46.0], ['Rockies', -108.0, 41.0], ['California', -120.0, 36.5], ['Cascadia', -122.5, 46.5],
  ['Rupert\'s Land', -95.0, 55.0], ['Labrador', -62.0, 53.5], ['Newfoundland', -56.0, 48.5],
  // Sub-Saharan Africa
  ['Jolof', -16.0, 15.0], ['Futa Toro', -14.0, 16.0], ['Futa Jallon', -12.0, 11.0], ['Mali', -7.5, 12.6], ['Timbuktu', -3.0, 16.8], ['Songhai', 0.0, 16.3],
  ['Mossi', -1.5, 12.4], ['Gold Coast', -1.5, 6.0], ['Ivory Coast', -5.0, 6.5], ['Sierra Leone', -12.5, 8.5], ['Dahomey', 2.3, 7.0], ['Oyo', 4.0, 8.0], ['Benin', 5.6, 6.3],
  ['Hausa', 8.5, 12.0], ['Kanem-Bornu', 13.5, 12.5], ['Air', 8.0, 17.0], ['Wadai', 20.8, 13.8], ['Darfur', 25.0, 13.6], ['Kordofan', 30.2, 13.2],
  ['Cameroon', 11.5, 4.5], ['Kongo', 14.5, -5.5], ['Ndongo', 15.0, -9.5], ['Loango', 12.5, -3.5], ['Luba', 26.0, -7.5], ['Lunda', 23.0, -9.5], ['Kuba', 22.0, -4.5],
  ['Great Lakes', 31.0, -1.0], ['Buganda', 32.5, 0.5], ['Kenya', 37.5, -0.5], ['Swahili Coast', 39.3, -6.5], ['Kilwa', 39.5, -9.0], ['Mozambique', 37.5, -15.0],
  ['Mutapa', 31.0, -17.0], ['Zimbabwe', 30.5, -20.3], ['Lozi', 23.5, -15.5], ['Kalahari', 22.0, -23.0], ['Cape', 19.0, -33.5], ['Natal', 30.0, -29.0], ['Madagascar', 47.0, -19.0],
  // Siberia, Tibet, Oceania
  ['Sibir', 68.3, 58.2], ['Ob', 82.9, 55.0], ['Yenisei', 92.9, 56.0], ['Baikal', 105.0, 52.5], ['Yakutia', 129.7, 62.0], ['Okhotsk', 143.0, 59.4], ['Kamchatka', 158.6, 53.0],
  ['Amur', 132.0, 49.5], ['Manchuria', 126.5, 46.0], ['Khalkha', 107.0, 47.9], ['Oirat Lands', 92.0, 47.5], ['Kumul', 93.5, 42.8], ['Tibet', 91.1, 29.6], ['Kham', 97.0, 31.0], ['Amdo', 101.8, 36.6],
  ['New South Wales', 150.5, -33.5], ['Victoria', 145.0, -37.5], ['Queensland', 149.0, -23.0], ['Western Australia', 116.0, -31.5], ['Aotearoa', 175.0, -39.0],
];
