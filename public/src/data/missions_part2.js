// Mission trees following the reference list "Remaining Unique National Mission Trees (Part 2)".
// Requirements and rewards follow the reference, mapped to this game's goals and modifiers; descriptions are our own.
// Row format: [id, column 0-4, title, description, goal, reward, requires[], earliest year, AI weight]
const T = rows => rows.map(([id, col, title, desc, goal, reward, req = [], year = 1444, ai = 1]) => ({ id: 'p2_' + id, col, title, desc, goal, reward, req: req.map(r => 'p2_' + r), year, ai }));
const M = (name, fx, years = 100) => ({ name, years, fx });

export const PART2_MISSIONS = {
  // ---------------- Europe ----------------
  TUR: T([
    ['tur_city', 0, "City of World's Desire", 'Take Constantinople and make it the seat of the Sultan.', { own: ['constantinople'], pct: 1 }, { prestige: 10, claims: ['greece', 'serbia_bosnia', 'danubia'] }],
    ['tur_mamluks', 1, 'Subjugate the Mamluks', 'Break the Mamluk sultanate and rule from Cairo.', { anyOf: [{ own: ['egypt'], pct: 0.6 }, { gone: ['MAM'] }] }, { claims: ['levant', 'hejaz', 'alexandria'], mod: M('Eyalet Administration', { vassalIncome: 0.1 }) }, ['tur_city'], 1480],
    ['tur_eyalets', 1, 'Expand the Eyalet Network', 'Rule a ring of tributary provinces from the Danube to the Nile.', { subjects: 3 }, { claims: ['hungary', 'tunisia', 'iran'], mod: M('Eyalet Network', { vassalIncome: 0.1 }) }, ['tur_mamluks']],
    ['tur_vienna', 2, 'The Siege of Vienna', 'Take Vienna and Buda.', { own: ['vienna', 'hungary'], pct: 0.6 }, { prestige: 25, claims: ['bavaria', 'lombardy'], mod: M('Conquerors of Vienna', { siege: 0.1 }) }, ['tur_city'], 1500],
    ['tur_med', 3, 'Dominate the Mediterranean', 'Hold Crete and Cyprus with the largest fleet in the sea.', { own: ['crete', 'cyprus'], pct: 1, ships: 40 }, { mod: M('Lords of the Sea', { navalMorale: 0.15, trade: 0.1 }) }, ['tur_city']],
    ['tur_pax', 4, 'Pax Ottomana', 'An empire of a thousand development, at peace within.', { dev: 1000, stab: 2 }, { mod: M('Pax Ottomana', { coreCost: -0.15, govCap: 0.05 }, 200) }, ['tur_vienna', 'tur_eyalets'], 1550],
  ]),
  POL: T([
    ['pol_lit', 0, 'The Lithuanian Union', 'Hold Lithuania under the Polish crown.', { unionOver: ['LIT'] }, { claims: ['prussia', 'livonia'] }],
    ['pol_teu', 1, 'Conquer the Teutonic Order', 'Take Danzig, Marienburg and Königsberg.', { own: ['danzig', 'prussia'], pct: 0.8 }, { mod: M('Baltic Ports', { trade: 0.15 }) }, ['pol_lit']],
    ['pol_commonwealth', 0, 'Form the Commonwealth', 'Unite Poland and Lithuania for good.', { formed: 'commonwealth' }, { mod: M('Winged Hussars', { cavalry: 0.15 }, 300) }, ['pol_lit']],
    ['pol_horde', 2, 'Break the Golden Horde / Crimea', 'Take Crimea or destroy the Golden Horde.', { anyOf: [{ own: ['crimea'], pct: 0.6 }, { gone: ['GOL'] }] }, { claims: ['wild_fields', 'ruthenia'], mod: M('Steppe Frontier', { manpower: 0.1 }) }, ['pol_lit'], 1480],
    ['pol_crowns', 3, 'The Crown of Bohemia & Hungary', 'A Jagiellon on every throne of the east.', { anyOf: [{ unionOver: ['BOH'] }, { unionOver: ['HUN'] }, { own: ['bohemia', 'hungary'], pct: 0.6 }] }, { unionCB: ['BOH', 'HUN'], prestige: 15 }, ['pol_commonwealth']],
    ['pol_sejm', 4, 'Abolish the Sejm', 'End the noble veto and rule as an absolute king.', { stab: 3, tech: { adm: 15 } }, { mod: M('Absolute Monarchy', { discipline: 0.05, absolutism: 0.1 }, 300) }, ['pol_commonwealth'], 1600],
  ]),
  SWE: T([
    ['swe_kalmar', 0, 'Break the Kalmar Union', 'Be free of Copenhagen.', { independent: true }, { prestige: 15, claims: ['scania', 'gotland'] }],
    ['swe_copper', 1, 'Dalaskogen Copper Mine', 'Grow the mining districts of the realm.', { capitalDev: 20 }, { mod: M('Falun Copper', { production: 0.15 }) }],
    ['swe_baltic', 2, 'Dominium Maris Baltici', 'Hold Stockholm, Copenhagen, Riga and Danzig.', { own: ['sweden_core', 'denmark', 'riga', 'danzig'], pct: 0.6 }, { mod: M('Baltic Dominion', { trade: 0.15, production: 0.1 }) }, ['swe_kalmar'], 1550],
    ['swe_carolean', 3, 'The Carolean Army', 'A drilled, disciplined army of the nation.', { tech: { mil: 15 }, army: 40 }, { mod: M('Caroleans', { discipline: 0.05, infantry: 0.1 }, 200) }, ['swe_kalmar'], 1600],
    ['swe_lion', 4, 'Lion of the North', 'Lead the Protestant cause to victory.', { religion: 'protestant', prestige: 50 }, { prestige: 25, mod: M('Lion of the North', { morale: 0.1, artillery: 0.15 }, 200) }, ['swe_carolean']],
  ]),
  DAN: T([
    ['dan_kalmar', 0, 'Preserve the Kalmar Union', 'Keep Sweden and Norway under our crown.', { unionOver: ['SWE', 'NOR'] }, { mod: M('Kalmar Monarchy', { diploRep: 1, annexCost: -0.15 }) }],
    ['dan_sound', 1, 'Sound Toll Supremacy', 'Hold both shores of the Sound.', { own: ['denmark', 'scania'], pct: 1 }, { claims: ['holstein'], mod: M('Sound Toll', { trade: 0.15, merchants: 1 }) }],
    ['dan_danelaw', 2, 'Conquer the Danelaw', 'Take York, Northumberland and London.', { own: ['england_north', 'london'], pct: 0.8 }, { prestige: 20, claims: ['england', 'scotland'] }, ['dan_sound'], 1500],
    ['dan_scand', 0, 'Integrate Scandinavia', 'Rule Stockholm, Oslo and Copenhagen as one realm.', { formed: 'scandinavia' }, { mod: M('Scandinavian Fleet', { navalMorale: 0.1, colonists: 1 }, 200) }, ['dan_kalmar']],
  ]),
  NOR: T([
    ['nor_free', 0, 'Free Norway', 'Throw off the Danish crown.', { independent: true }, { claims: ['iceland', 'hebrides'] }],
    ['nor_heritage', 1, 'Revive the Norse Heritage', 'Make Bergen and Trondheim thrive again.', { capitalDev: 15 }, { mod: M('Norse Revival', { morale: 0.05, prestigeYearly: 1 }) }, ['nor_free']],
    ['nor_vinland', 2, 'Vinland', 'Settle the lands across the western sea.', { colonies: { area: 'new_england', n: 2 } }, { mod: M('Vinland', { colonistGrowth: 0.15, colonialRange: 1 }) }, ['nor_free'], 1500],
    ['nor_northsea', 3, 'North Sea Empire', 'Hold London, Edinburgh, Oslo and Copenhagen.', { own: ['london', 'scotland', 'norway', 'denmark'], pct: 0.6 }, { mod: M('North Sea Empire', { navalMorale: 0.1, steering: 0.15 }, 200) }, ['nor_heritage']],
  ]),
  VEN: T([
    ['ven_terra', 0, 'Expand the Terraferma', 'Hold Verona, Brescia and Friuli.', { own: ['north_italy'], pct: 0.7 }, { claims: ['lombardy'], mod: M('Terraferma', { manpower: 0.1 }) }],
    ['ven_adriatic', 1, 'Control the Adriatic', 'Dalmatia, Ragusa and Corfu under the Lion of St Mark.', { own: ['dalmatia'], pct: 0.8 }, { mod: M('Gulf of Venice', { trade: 0.15, navalMorale: 0.1 }) }],
    ['ven_spice', 2, 'Monopolize the Spice Trade', 'Take Alexandria and its route to the Indies.', { own: ['alexandria'], pct: 0.8 }, { mod: M('Spice Monopoly', { trade: 0.15 }) }, ['ven_adriatic'], 1480],
    ['ven_crusade', 3, 'The Fourth Crusade', 'Plant the banner of St Mark in Constantinople.', { own: ['constantinople'], pct: 1 }, { prestige: 30, claims: ['greece', 'anatolia'] }, ['ven_adriatic']],
    ['ven_serene', 4, 'Serene Empire', 'The richest realm in the world, ruling Venice, Genoa and Alexandria.', { own: ['venice_city', 'genoa_city', 'alexandria'], pct: 1, income: 40 }, { mod: M('Serene Empire', { production: 0.15, merchants: 1 }, 200) }, ['ven_spice']],
  ]),
  GEN: T([
    ['gen_blacksea', 0, 'Trade Posts in the Black Sea', 'Hold Kaffa and the Crimean coast.', { own: ['crimea'], pct: 0.3 }, { mod: M('Black Sea Factories', { trade: 0.15 }) }],
    ['gen_gibraltar', 1, 'Control Gibraltar & Tangiers', 'Guard the gate of the Mediterranean.', { anyOf: [{ own: ['gibraltar'], pct: 1 }, { own: ['morocco_coast'], pct: 0.3 }] }, { claims: ['tunisia'], mod: M('Pillars of Hercules', { trade: 0.15 }) }],
    ['gen_node', 2, 'Monopolize the Genoa Node', 'Be the first bank of Europe.', { income: 15, buildings: 10 }, { mod: M('Banco di San Giorgio', { steering: 0.15, interest: -0.01 }, 200) }, ['gen_gibraltar']],
  ]),
  MLO: T([
    ['mlo_ambrosian', 0, 'The Ambrosian Republic', 'Settle the succession of Milan.', { stab: 1 }, { mod: M('Sforza Rule', { tax: 0.1, morale: 0.05 }, 30) }],
    ['mlo_lombardy', 1, 'Subdue Lombardy', 'Hold Milan, Pavia, Cremona and Brescia.', { own: ['lombardy'], pct: 0.9 }, { claims: ['savoy', 'emilia', 'north_italy'] }, ['mlo_ambrosian']],
    ['mlo_po', 2, 'Control the Po Valley', 'Rule from Genoa to Venice.', { own: ['north_italy', 'genoa_city', 'venice_city'], pct: 0.8 }, { mod: M('Po Valley', { production: 0.1 }, 200) }, ['mlo_lombardy']],
  ]),
  SAV: T([
    ['sav_alpine', 0, 'Alpine Stronghold', 'Fortify the passes of Savoy and Piedmont.', { buildings: 6 }, { mod: M('Alpine Forts', { fortDefense: 0.15, reinforce: 0.1 }) }],
    ['sav_form', 1, 'Form Sardinia-Piedmont', 'Turin, Nice, Savoy and Sardinia under one king.', { formed: 'sardinia_piedmont' }, { prestige: 20 }, ['sav_alpine']],
    ['sav_power', 2, 'Powerhouse of the North', 'A rich and developed Turin.', { capitalDev: 25, own: ['genoa_city'], pct: 1 }, { mod: M('Powerhouse of the North', { coreCost: -0.05, production: 0.1, annexCost: -0.1 }, 200) }, ['sav_form']],
  ]),
  NAP: T([
    ['nap_free', 0, 'Break Free from Aragon', 'Rule Naples without a foreign king.', { independent: true }, { prestige: 15, claims: ['sicily', 'sardinia'] }],
    ['nap_sicilies', 1, 'The Two Sicilies', 'Hold Naples, Palermo and Messina.', { own: ['naples', 'sicily'], pct: 0.9 }, { claims: ['rome', 'tuscany', 'tunisia'], prestige: 15 }, ['nap_free']],
    ['nap_tyrrhenian', 2, 'Dominate the Tyrrhenian', 'The strongest fleet in the western sea.', { ships: 25 }, { mod: M('Tyrrhenian Fleet', { navalMorale: 0.1, trade: 0.15 }) }, ['nap_sicilies']],
  ]),
  PAP: T([
    ['pap_states', 0, 'Secure the Papal States', 'Rome, Urbino, Ancona and Bologna under the Holy See.', { own: ['rome', 'romagna'], pct: 0.9 }, { claims: ['ferrara', 'naples', 'tuscany'] }],
    ['pap_library', 1, 'The Vatican Library', 'Make Rome a city of learning.', { capitalDev: 25 }, { mod: M('Vatican Library', { techCost: -0.05, prestigeYearly: 1 }, 200) }],
    ['pap_kingdom', 2, 'The Kingdom of God', 'Rule all of northern and central Italy.', { own: ['rome', 'tuscany', 'lombardy', 'north_italy', 'emilia'], pct: 0.8 }, { mod: M('Kingdom of God', { manpower: 0.1, devCost: -0.1, prestigeYearly: 1 }, 300) }, ['pap_states']],
  ]),
  HUN: T([
    ['hun_black', 0, 'The Black Army', 'A standing army paid from the crown.', { army: 25 }, { mod: M('Black Army', { morale: 0.1, discipline: 0.025, mercCost: -0.1 }) }],
    ['hun_balkans', 1, 'Subjugate the Balkans', 'Bosnia, Serbia and Wallachia under Hungary.', { own: ['serbia_bosnia', 'danubia'], pct: 0.6 }, { claims: ['thrace', 'greece'], mod: M('Balkan Banates', { manpower: 0.15 }) }, ['hun_black']],
    ['hun_turks', 2, 'Defeat the Ottomans', 'Take Constantinople and Edirne.', { own: ['constantinople', 'thrace'], pct: 0.8 }, { mod: M('Bulwark of Christendom', { morale: 0.1, missionary: 0.02 }, 200) }, ['hun_balkans']],
    ['hun_crowns', 3, 'Bohemian & Polish Crowns', 'Prague and Kraków under a Hungarian king.', { anyOf: [{ unionOver: ['BOH'] }, { unionOver: ['POL'] }, { own: ['bohemia'], pct: 0.6 }] }, { unionCB: ['BOH', 'POL'] }, ['hun_black']],
  ]),
  BOH: T([
    ['boh_hussite', 0, 'The Hussite Legacy', 'Keep faith with the Chalice.', { anyOf: [{ religion: 'hussite' }, { stab: 2 }] }, { mod: M('Hussite Spirit', { morale: 0.1, warscoreCost: -0.1 }) }],
    ['boh_neighbours', 1, 'Brandenburg & Saxony', 'Bring the northern electorates into our orbit.', { anyOf: [{ unionOver: ['SAX'] }, { unionOver: ['BRA'] }, { own: ['saxony'], pct: 0.6 }] }, { unionCB: ['SAX', 'BRA'] }],
    ['boh_moravia', 2, 'Polish & Hungarian Unions', 'Warsaw and Pest under Prague.', { anyOf: [{ unionOver: ['POL'] }, { unionOver: ['HUN'] }, { own: ['masovia', 'hungary'], pct: 0.5 }] }, { mod: M('Great Moravia', { coreCost: -0.05, govCap: 0.05 }, 200) }, ['boh_neighbours']],
  ]),
  BAV: T([
    ['bav_unite', 0, 'Unite the Duchies', 'One Bavaria from Munich, Landshut and Ingolstadt.', { formed: 'bavaria' }, { claims: ['rhineland', 'franconia'] }],
    ['bav_emperor', 1, 'Bavarian Imperialism', 'Wear the imperial crown.', { emperor: true }, { mod: M('Wittelsbach Emperors', { diploRep: 1, iaGrowth: 0.1 }, 200) }, ['bav_unite']],
  ]),
  SAX: T([
    ['sax_meissen', 0, 'Meissen Porcelain', 'Make Dresden and Meissen famous for their craft.', { capitalDev: 20 }, { mod: M('Meissen Porcelain', { production: 0.1 }, 200) }],
    ['sax_poland', 1, 'Union with Poland', 'Put a Saxon on the Polish throne.', { prestige: 30 }, { unionCB: ['POL'] }],
  ]),
  SWI: T([
    ['swi_fortress', 0, 'Alpine Fortress', 'Fortify Bern, Geneva and Graubünden.', { buildings: 6 }, { mod: M('Alpine Fortress', { fortDefense: 0.2 }, 200) }],
    ['swi_mercs', 1, 'Swiss Mercenaries', 'The best pikemen in Europe, for hire.', { army: 15 }, { mod: M('Swiss Pikes', { mercCost: -0.15, discipline: 0.025 }, 200) }],
  ]),
  TEU: T([
    ['teu_confed', 0, 'Curtail the Prussian Confederation', 'Keep Danzig and the towns loyal.', { own: ['danzig', 'prussia'], pct: 0.8, stab: 1 }, { stab: 1, mod: M('Loyal Towns', { unrest: -1 }) }],
    ['teu_path', 1, 'Branching Path (Lions of the North)', 'Secularise the Order and look west to Germany.', { anyOf: [{ formed: 'prussia' }, { own: ['pomerania', 'brandenburg'], pct: 0.5 }] }, { claims: ['brandenburg', 'pomerania'], mod: M('Militarised State', { morale: 0.1 }) }, ['teu_confed']],
  ]),
  LVO: T([
    ['lvo_riga', 0, 'Secure Riga & Estonia', 'Hold Riga and Reval.', { own: ['riga', 'reval'], pct: 0.9 }, { claims: ['novgorod'] }],
    ['lvo_livonia', 1, 'Form Livonia', 'Rule all of Livonia and Courland.', { own: ['livonia'], pct: 0.9 }, { mod: M('Livonian Estates', { tax: 0.1, morale: 0.05 }, 200) }, ['lvo_riga']],
  ]),
  BYZ: T([
    ['byz_greece', 0, 'Reclaim Greece', 'Take Edirne, Thessaly and Macedonia.', { own: ['thrace', 'thessaly'], pct: 0.8 }, { prestige: 15, mod: M('Restored Army', { morale: 0.1 }) }],
    ['byz_anatolia', 1, 'Recover Anatolia', 'Bithynia, Smyrna and Konya.', { own: ['anatolia'], pct: 0.6 }, { mod: M('Theme System', { manpower: 0.25, coreCost: -0.1 }, 200) }, ['byz_greece']],
    ['byz_pentarchy', 2, 'Restore the Pentarchy', 'Rome, Antioch, Jerusalem and Alexandria under the Patriarch.', { own: ['rome', 'levant', 'alexandria'], pct: 0.6 }, { mod: M('Pentarchy', { missionary: 0.02, prestigeYearly: 1 }, 300) }, ['byz_anatolia']],
    ['byz_rome', 3, 'Restore the Roman Empire', 'Italy, the Balkans, Anatolia, the Levant, Iberia and Gaul.', { formed: 'roman_empire' }, { mod: M('Imperium Restored', { govCap: 0.1, discipline: 0.05 }, 300) }, ['byz_pentarchy']],
  ]),
  // ---------------- Middle East & North Africa ----------------
  MAM: T([
    ['mam_hejaz', 0, 'Subjugate Arabia & Hejaz', 'Mecca and Medina under the Sultan.', { own: ['hejaz'], pct: 0.8 }, { mod: M('Protector of the Holy Cities', { prestigeYearly: 1, missionary: 0.01 }, 200) }],
    ['mam_turks', 1, 'Defeat the Ottomans', 'Take Anatolia and Constantinople.', { own: ['anatolia', 'constantinople'], pct: 0.6 }, { prestige: 25, mod: M('Victors over the Turks', { morale: 0.1 }) }, ['mam_hejaz']],
    ['mam_suez', 2, 'Construct the Suez Canal', 'A rich Egypt can link two seas.', { income: 30, own: ['egypt'], pct: 1 }, { mod: M('Canal Works', { trade: 0.1 }) }],
    ['mam_egypt', 3, 'Form Egypt', 'A modern Egyptian state.', { tech: { adm: 20 } }, { mod: M('Egyptian State', { production: 0.1 }, 200) }, ['mam_suez']],
  ]),
  ARD: T([
    ['ard_iran', 0, 'Unite Iran', 'Tabriz, Isfahan, Qazvin, Shiraz and Yazd.', { formed: 'persia' }, { mod: M('Qizilbash', { cavalry: 0.1, morale: 0.05 }, 200) }],
    ['ard_faith', 1, 'Branching Religion Path', 'Settle the faith of the realm.', { stab: 2 }, { mod: M('Faith of the Shahs', { unrest: -1, missionary: 0.02 }) }, ['ard_iran']],
    ['ard_silk', 2, 'The Persian Silk Road', 'Grow the bazaars of Persia and Hormuz.', { own: ['ormuz'], pct: 0.5, income: 20 }, { mod: M('Silk Road', { production: 0.15 }) }, ['ard_iran']],
  ]),
  TIM: T([
    ['tim_vassals', 0, 'Integrate the Vassals', 'Hold Transoxiana, Fars and Khorasan directly.', { own: ['transoxiana', 'fars', 'khorasan'], pct: 0.8 }, { adm: 200, dip: 200 }],
    ['tim_delhi', 1, 'Conquer Delhi', 'Delhi, Lahore and Sirhind.', { anyOf: [{ formed: 'mughals' }, { own: ['delhi'], pct: 0.8 }] }, { claims: ['hindustan', 'deccan'] }, ['tim_vassals']],
    ['tim_deccan', 2, 'Deccan Subjugation', 'The Deccan and the south.', { own: ['deccan'], pct: 0.6 }, { mod: M('Deccan Viceroyalty', { govCap: 0.1, coreCost: -0.1 }, 200) }, ['tim_delhi']],
    ['tim_peacock', 3, 'The Peacock Throne', 'The most splendid court in Asia.', { prestige: 70, income: 40 }, { mod: M('Peacock Throne', { trade: 0.15, morale: 0.1 }, 200) }, ['tim_deccan']],
  ]),
  MOR: T([
    ['mor_tafilalt', 0, 'Tafilalt Gold Mine', 'Develop the oases and their gold.', { capitalDev: 15 }, { gold: 6 }],
    ['mor_sudan', 1, 'The Sudanese Expedition', 'Cross the desert to Timbuktu.', { own: ['timbuktu'], pct: 0.6 }, { claims: ['mali_core'], mod: M('Trans-Saharan Trade', { trade: 0.1 }) }, ['mor_tafilalt'], 1500],
    ['mor_andalus', 2, 'Reconquer Al-Andalus', 'Granada, Seville, Córdoba and Toledo.', { anyOf: [{ formed: 'andalusia_f' }, { own: ['granada', 'andalusia'], pct: 0.9 }] }, { mod: M('Al-Andalus', { morale: 0.15, ideaCost: -0.1 }, 200) }],
  ]),
  TUN: T([
    ['tun_corsairs', 0, 'Barbary Pirates', 'Ships to raid the Christian sea lanes.', { ships: 15 }, { mod: M('Barbary Corsairs', { trade: 0.1, navalMorale: 0.1 }) }],
    ['tun_sicily', 1, 'Conquer Sicily & Malta', 'Palermo, Messina and Malta.', { own: ['sicily'], pct: 0.8 }, { claims: ['naples'] }, ['tun_corsairs']],
  ]),
  GRA: T([
    ['gra_survive', 0, 'Survive Castile', 'Win back Gibraltar, Córdoba and Seville.', { own: ['gibraltar', 'andalusia'], pct: 0.6 }, { claims: ['castile'], prestige: 20 }],
    ['gra_colonies', 1, 'Al-Andalus Colonial Empire', 'Settle the Caribbean or Brazil.', { anyOf: [{ colonies: { area: 'caribbean', n: 2 } }, { colonies: { area: 'brazil_coast', n: 2 } }] }, { mod: M('Andalusian Colonies', { colonistGrowth: 0.15, tax: 0.1 }) }, ['gra_survive'], 1500],
  ]),
  ETH: T([
    ['eth_capital', 0, 'The Roving Capital', 'Settle the court in a great highland city.', { capitalDev: 15 }, { mod: M('Highland Court', { devCost: -0.1, stabCost: -0.1 }, 200) }],
    ['eth_cawa', 1, 'The Cawa Regiments', 'An army at the force limit.', { forceLimitPct: 1 }, { mod: M('Cawa Regiments', { manpower: 0.1, infantry: 0.05 }, 200) }],
    ['eth_west', 2, 'Contact the West', 'Reach the Portuguese.', { allied: ['POR', 'CAS', 'SPA'] }, { mod: M('Portuguese Gunners', { discipline: 0.1 }, 30) }, ['eth_cawa']],
  ]),
  // ---------------- Asia ----------------
  ASH: T([
    ['ash_unite', 0, 'Unite Japan', 'Kyoto and 25 provinces of Japan.', { formed: 'japan' }, { mod: M('Samurai', { discipline: 0.05, morale: 0.1 }, 300) }],
    ['ash_korea', 1, 'Conquer Korea', 'Hansong, Pyongyang and Busan.', { own: ['korea'], pct: 0.8 }, { claims: ['manchuria', 'china_south'] }, ['ash_unite']],
    ['ash_mandate', 2, 'Claim the Mandate of Heaven', 'Beijing, Nanjing and Canton.', { own: ['beijing'], pct: 0.8 }, { mandate: 20, mod: M('Heavenly Mandate', { morale: 0.1, coreCost: -0.1 }, 300) }, ['ash_korea']],
  ]),
  KOR: T([
    ['kor_tripitaka', 0, 'The Tripitaka Koreana', 'A peaceful, stable realm.', { stab: 2 }, { mod: M('Tripitaka Koreana', { ideaCost: -0.1 }, 200) }],
    ['kor_turtle', 1, 'Turtle Ships', 'Build a fleet to guard the coasts.', { ships: 15 }, { mod: M('Turtle Ships', { navalMorale: 0.15 }, 200) }],
    ['kor_inward', 2, 'Inward Perfection', 'Develop the Korean provinces.', { dev: 250 }, { mod: M('Inward Perfection', { devCost: -0.1, production: 0.15 }, 200) }, ['kor_tripitaka']],
  ]),
  AYU: T([
    ['ayu_vassals', 0, 'Subjugate Sukhothai & Lanna', 'Bring the northern Thai realms to heel.', { provinces: 12 }, { claims: ['dai_viet'] }],
    ['ayu_elephant', 1, 'The White Elephant', 'Build a palace worthy of Bangkok.', { capitalDev: 25 }, { mod: M('Grand Palace', { govCap: 0.15, diploRep: 1 }, 200) }, ['ayu_vassals']],
  ]),
  MAJ: T([
    ['maj_fall', 0, 'End the Fall of Majapahit', 'Restore order across Java.', { stab: 1, own: ['java'], pct: 0.6 }, { mod: M('Majapahit Campaigns', { warscoreCost: -0.2 }, 100) }],
    ['maj_spice', 1, 'Control Malacca & Moluccas', 'Command the spice routes.', { own: ['malacca', 'moluccas'], pct: 0.5 }, { mod: M('Spice Lords', { steering: 0.2, merchants: 1 }) }, ['maj_fall']],
  ]),
  DAI: T([
    ['dai_champa', 0, 'Conquer Champa & Lan Xang', 'Push the frontier south.', { provinces: 15 }, { mod: M('Southern March', { morale: 0.1, fortDefense: 0.15 }) }],
    ['dai_ming', 1, 'Resist the Ming', 'Hold firm against the north.', { army: 30, stab: 1 }, { mod: M('Bulwark of the South', { infantry: 0.1 }, 200) }, ['dai_champa']],
  ]),
  VIJ: T([
    ['vij_south', 0, 'Unite the South', 'Rule the Carnatic and Malabar.', { own: ['carnatic', 'malabar'], pct: 0.8 }, { claims: ['deccan'] }],
    ['vij_bahmanis', 1, 'Crush the Bahmanis', 'End the sultans of the Deccan.', { anyOf: [{ gone: ['BAH'] }, { own: ['deccan'], pct: 0.7 }] }, { claims: ['hindustan', 'bengal', 'gujarat'] }, ['vij_south']],
    ['vij_bharat', 2, 'Form Bharat', 'One empire for all of India.', { formed: 'bharat' }, { mod: M('Bharat', { production: 0.1 }, 300) }, ['vij_bahmanis']],
  ]),
  BAH: T([
    ['bah_deccan', 0, 'Unite the Deccan', 'Hold the Deccan plateau.', { own: ['deccan'], pct: 0.8 }, { claims: ['carnatic', 'goa'] }],
    ['bah_hindustan', 1, 'Form Hindustan', 'A Muslim empire for India.', { formed: 'hindustan' }, { mod: M('Hindustan', { morale: 0.1, trade: 0.15 }, 300) }, ['bah_deccan']],
  ]),
  DLH: T([
    ['dlh_doab', 0, 'Secure the Doab', 'Restore the Sultanate over the heartland.', { own: ['delhi', 'hindustan'], pct: 0.7 }, { mod: M('Doab Heartland', { tax: 0.15, coreCost: -0.1 }, 200) }],
  ]),
  BNG: T([
    ['bng_trade', 0, 'Dominate the Bengal Trade', 'Grow the looms and markets of Bengal.', { own: ['bengal'], pct: 0.9, buildings: 6 }, { mod: M('Bengal Looms', { production: 0.15 }, 200) }],
    ['bng_burma', 1, 'Expand into Burma and Tibet', 'Push past the hills.', { provinces: 25 }, { prestige: 15 }, ['bng_trade']],
  ]),
  MLC: T([
    ['mlc_straits', 0, 'Dominate the Straits', 'Hold both shores of the Strait of Malacca.', { own: ['malacca'], pct: 0.9 }, { mod: M('Straits Toll', { trade: 0.15, steering: 0.1 }, 200) }],
    ['mlc_malaya', 1, 'Form Malaya', 'Sumatra, Java and Malaya.', { own: ['malacca', 'java'], pct: 0.6 }, { mod: M('Malaya', { navalMorale: 0.1, trade: 0.1 }, 200) }, ['mlc_straits']],
  ]),
  // ---------------- Americas ----------------
  AZT: T([
    ['azt_reforms', 0, 'Pass 5 Nahuatl Reforms', 'Bind the altepetl to Tenochtitlan with flower wars.', { subjects: 5 }, { mod: M('Nahuatl Reforms', { coreCost: -0.2, morale: 0.1, discipline: 0.05, colonists: 1 }, 300) }],
    ['azt_tech', 1, 'High American Tech (Winds of Change)', 'Adopt the weapons of the newcomers.', { tech: { mil: 10 } }, { mod: M('High American Arms', { discipline: 0.05 }, 200) }, ['azt_reforms'], 1520],
    ['azt_sunset', 2, 'The Sunset Invasion', 'Take Lisbon, Madrid, Paris, London and Rome.', { own: ['london', 'paris', 'rome_city'], pct: 1 }, { prestige: 100, mod: M('Sunset Empire', { govCap: 0.1 }, 300) }, ['azt_tech']],
  ]),
  INC: T([
    ['inc_form', 0, 'Form Inca', 'Cusco, Quito and the Andes.', { own: ['peru', 'ecuador'], pct: 0.8 }, { mod: M('Inti Reforms', { morale: 0.1, colonists: 1, coreCost: -0.1 }, 300) }],
    ['inc_potosi', 1, 'Potosí Silver Mine', 'Develop the mines of Potosí.', { capitalDev: 20 }, { gold: 12 }, ['inc_form']],
    ['inc_tech', 2, 'High American Tech (Winds of Change)', 'Adopt the weapons of the newcomers.', { tech: { mil: 10 } }, { mod: M('High American Arms', { discipline: 0.05 }, 200) }, ['inc_form'], 1520],
  ]),
};


// Maya (reference: "Maya" — Pass 5 Mayan Reforms, Form Maya), for each Yucatán state
const MAYA = tag => T([
  [tag + '_reforms', 0, 'Pass 5 Mayan Reforms', 'Unite the Yucatán and the Mesoamerican states.', { own: ['yucatan'], pct: 0.8, subjects: 2 }, { mod: M('Mayan Reforms', { coreCost: -0.2, infantry: 0.1, colonists: 1 }, 300) }],
  [tag + '_form', 1, 'Form Maya', 'Complete the reforms and proclaim the Maya.', { formed: 'maya' }, { mod: M('High American Arms', { discipline: 0.05 }, 200) }, [tag + '_reforms']],
]);
for (const t of ['XIU', 'ITZ', 'CCO', 'KIC']) PART2_MISSIONS[t] = MAYA(t.toLowerCase());
