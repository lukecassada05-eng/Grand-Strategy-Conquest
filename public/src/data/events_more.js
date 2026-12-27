// More events in the manner of EU4's province, war, religion and trade events, in original wording.
// pulse: 'prov' - every three years or so a realm may get one of these about one of its provinces
//                 (pick chooses the province; text and options may use it)
//        'war'  - while at war, about once every three years of fighting
//        'bi'   - joins the bi-yearly pool of events_random.js
const inc = n => Math.max(1, n.income?.gross || 3);
const dev = p => p.d[0] + p.d[1] + p.d[2];
const own = (S, n) => S.provinces.filter(p => p?.own === n.tag && p.k === 'l');
const pickBy = (S, n, f) => { const a = own(S, n).filter(p => f(p)); return a.length ? a[Math.floor(S.rng() * a.length)].id : null; };
const bump = (p, i, a) => { p.d[i] = Math.max(1, p.d[i] + a); };
const unrest = (p, a) => { p.unrestBonus = (p.unrestBonus || 0) + a; };
const atWar = (S, n) => S.wars.some(w => w.att.includes(n.tag) || w.def.includes(n.tag));
const enemyOf = (S, n) => { const w = S.wars.find(w => w.att.includes(n.tag) || w.def.includes(n.tag)); if (!w) return null; const side = w.att.includes(n.tag) ? w.def : w.att; return S.nations[side[0]]; };
const merc = (n, d) => { n.mercantilism = Math.max(0, Math.min(100, (n.mercantilism ?? 10) + d)); };

export const MORE_EVENTS = [
  // ---------- province events ----------
  { id: 'pv_fire', pulse: 'prov', weight: 3, title: 'Fire in the Town', pick: (S, n) => pickBy(S, n, p => dev(p) >= 6),
    text: (S, n, p) => `A fire started in a bakehouse has spread through the timber houses of ${p.name}. Whole streets are ash.`,
    options: [{ t: 'Rebuild at the crown\'s expense', fx: (S, n, E, p) => E.gold(n, -inc(n) * 2) }, { t: 'The townsfolk must rebuild themselves', ai: 0.7, fx: (S, n, E, p) => { bump(p, 1, -1); unrest(p, 3); } }] },
  { id: 'pv_flood', pulse: 'prov', weight: 2, title: 'The River Floods', pick: (S, n) => pickBy(S, n, p => p.coast || p.adj.length > 4),
    text: (S, n, p) => `Spring rains have burst the banks around ${p.name}, drowning fields and carrying off livestock.`,
    options: [{ t: 'Raise new dykes', fx: (S, n, E, p) => E.gold(n, -inc(n) * 3) }, { t: 'Let the waters recede', ai: 0.8, fx: (S, n, E, p) => bump(p, 0, -1) }] },
  { id: 'pv_gold', pulse: 'prov', weight: 0.4, title: 'Gold in the Hills', pick: (S, n) => pickBy(S, n, p => ['iron', 'copper', 'salt', 'gems'].includes(p.g)),
    text: (S, n, p) => `Miners digging near ${p.name} have struck a vein of gold. Prospectors are already on the roads.`,
    options: [{ t: 'Open royal mines', fx: (S, n, E, p) => { p.g = 'gold'; bump(p, 1, 1); } }] },
  { id: 'pv_boomtown', pulse: 'prov', weight: 2, title: 'A Town Prospers', pick: (S, n) => pickBy(S, n, p => dev(p) >= 8 && (p.unrest || 0) < 2),
    text: (S, n, p) => `Peace and good roads have drawn craftsmen and traders to ${p.name}, and its market grows each year.`,
    options: [{ t: 'Grant it a town charter', fx: (S, n, E, p) => bump(p, 1, 1) }, { t: 'Raise its dues', fx: (S, n, E, p) => { E.gold(n, inc(n) * 2); unrest(p, 2); } }] },
  { id: 'pv_settlers', pulse: 'prov', weight: 2, title: 'Settlers Arrive', pick: (S, n) => pickBy(S, n, p => dev(p) <= 6),
    text: (S, n, p) => `Families from the crowded lands of the realm have come to clear forest and marsh around ${p.name}.`,
    options: [{ t: 'Give them land', fx: (S, n, E, p) => bump(p, 2, 1) }, { t: 'Tax the new farms', fx: (S, n, E, p) => bump(p, 0, 1) }] },
  { id: 'pv_banditry', pulse: 'prov', weight: 2, title: 'Bandits on the Roads', pick: (S, n) => pickBy(S, n, p => (p.unrest || 0) >= 1 || !p.cores.includes(n.tag)),
    text: (S, n, p) => `Outlaws hiding in the woods around ${p.name} rob merchants and burn the farms of those who inform on them.`,
    options: [{ t: 'Send soldiers to hunt them', fx: (S, n, E, p) => { E.manpower(n, -0.03); unrest(p, -2); } }, { t: 'Pay the village militias', fx: (S, n, E, p) => E.gold(n, -inc(n)) }, { t: 'Leave it be', ai: 0.4, fx: (S, n, E, p) => { unrest(p, 4); bump(p, 1, -1); } }] },
  { id: 'pv_local_noble', pulse: 'prov', weight: 2, title: 'An Overmighty Lord', pick: (S, n) => pickBy(S, n, p => dev(p) >= 10 && p.id !== n.capital),
    text: (S, n, p) => `The lord of ${p.name} keeps a private army and ignores the crown's judges.`,
    options: [{ t: 'Bring him to heel', fx: (S, n, E, p) => { E.stab(n, -1); E.prestige(n, 5); } }, { t: 'Buy his loyalty', fx: (S, n, E, p) => E.gold(n, -inc(n) * 3) }, { t: 'Let him rule there', ai: 0.5, fx: (S, n, E, p) => { unrest(p, 5); if (n.estates?.nobility) n.estates.nobility.loyalty = Math.min(100, n.estates.nobility.loyalty + 5); } }] },
  { id: 'pv_university', pulse: 'prov', weight: 1, title: 'Scholars Gather', pick: (S, n) => pickBy(S, n, p => dev(p) >= 15),
    text: (S, n, p) => `Masters and students have begun meeting in the halls of ${p.name}, and ask for the crown's protection.`,
    options: [{ t: 'Found a college', fx: (S, n, E, p) => { E.gold(n, -inc(n) * 3); E.points(n, 'adm', 40); } }, { t: 'They may teach, but at their own cost', fx: (S, n, E, p) => E.points(n, 'adm', 15) }] },
  { id: 'pv_harbour', pulse: 'prov', weight: 1.5, title: 'A Harbour Silts Up', pick: (S, n) => pickBy(S, n, p => p.coast && dev(p) >= 6),
    text: (S, n, p) => `Sand carried by the tides is closing the harbour of ${p.name}; ships must anchor far out.`,
    options: [{ t: 'Dredge it', fx: (S, n, E, p) => E.gold(n, -inc(n) * 2) }, { t: 'Trade will find other ports', ai: 0.6, fx: (S, n, E, p) => bump(p, 1, -1) }] },
  { id: 'pv_separatists', pulse: 'prov', weight: 2, title: 'Old Loyalties', pick: (S, n) => pickBy(S, n, p => !p.cores.includes(n.tag) || p.cores.some(c => c !== n.tag && S.nations[c] && !S.nations[c].alive)),
    text: (S, n, p) => `The people of ${p.name} still remember who ruled them before us, and songs of the old rulers are sung in the taverns.`,
    options: [{ t: 'Grant local privileges', fx: (S, n, E, p) => { unrest(p, -3); E.gold(n, -inc(n)); } }, { t: 'Forbid the songs', ai: 0.6, fx: (S, n, E, p) => unrest(p, 4) }] },
  { id: 'pv_good_soil', pulse: 'prov', weight: 2, title: 'Rich Harvests', pick: (S, n) => pickBy(S, n, p => ['grain', 'wine', 'livestock'].includes(p.g)),
    text: (S, n, p) => `The fields of ${p.name} have given three good harvests in a row, and the granaries are full.`,
    options: [{ t: 'Sell the surplus', fx: (S, n, E, p) => E.gold(n, inc(n) * 2) }, { t: 'Feed more mouths', fx: (S, n, E, p) => bump(p, 2, 1) }] },
  // ---------- religion ----------
  { id: 'pv_heretic', pulse: 'prov', weight: 2, title: 'A Heretic Preacher', pick: (S, n) => pickBy(S, n, p => p.r === n.rel && p.id !== n.capital),
    trigger: (S, n) => (n.stab ?? 0) < 2 || !!S.flags.reformation,
    text: (S, n, p) => `A wandering preacher in ${p.name} denounces our clergy as corrupt, and crowds follow him from village to village.`,
    options: [{ t: 'Burn him', fx: (S, n, E, p) => { unrest(p, 3); E.prestige(n, -5); } }, { t: 'Let the bishops argue with him', ai: 0.7, fx: (S, n, E, p) => { if (S.rng() < 0.3) { const alt = n.rel === 'catholic' && S.flags.reformation ? 'protestant' : null; if (alt) p.r = alt; else unrest(p, 2); } } }] },
  { id: 'pv_miracle', pulse: 'prov', weight: 1, title: 'A Miracle Is Reported', pick: (S, n) => pickBy(S, n, p => p.r === n.rel),
    text: (S, n, p) => `Pilgrims say a spring near ${p.name} has healed the sick. A shrine is being built.`,
    options: [{ t: 'Endorse the shrine', fx: (S, n, E, p) => { E.prestige(n, 10); unrest(p, -2); } }, { t: 'Have it investigated', fx: (S, n, E, p) => E.points(n, 'adm', 15) }] },
  { id: 'pv_tolerance', pulse: 'prov', weight: 2, title: 'Faiths in Conflict', pick: (S, n) => pickBy(S, n, p => p.r !== n.rel),
    text: (S, n, p) => `Believers of our faith and of the old faith of ${p.name} have rioted in the market square.`,
    options: [{ t: 'Protect the minority', fx: (S, n, E, p) => { unrest(p, -2); if (n.estates?.clergy) n.estates.clergy.loyalty = Math.max(0, n.estates.clergy.loyalty - 5); } },
      { t: 'Send missionaries', fx: (S, n, E, p) => { E.gold(n, -inc(n)); if (S.rng() < 0.35) p.r = n.rel; else unrest(p, 2); } }, { t: 'Punish the rioters', ai: 0.5, fx: (S, n, E, p) => unrest(p, 3) }] },
  // ---------- trade ----------
  { id: 'tr_merchants', pulse: 'bi', weight: 2, title: 'Foreign Merchants', text: 'Merchants from distant lands ask leave to open a warehouse in our capital and trade on equal terms.',
    options: [{ t: 'Welcome them', fx: (S, n, E) => { merc(n, -2); E.mod(n, 'Foreign Merchants', 60, { trade: 0.1 }); } }, { t: 'Our own guilds come first', fx: (S, n, E) => merc(n, 3) }] },
  { id: 'tr_pirates', pulse: 'bi', weight: 2, title: 'Pirates Raid Our Shipping', trigger: (S, n) => S.provinces.some(p => p?.own === n.tag && p.coast),
    text: 'Corsairs have taken several of our merchant ships and sold their crews into bondage.',
    options: [{ t: 'Arm the merchantmen', fx: (S, n, E) => E.gold(n, -inc(n) * 2) }, { t: 'Accept the losses', ai: 0.6, fx: (S, n, E) => E.mod(n, 'Piracy', 36, { trade: -0.1 }) }] },
  { id: 'tr_guilds', pulse: 'bi', weight: 2, title: 'The Guilds Petition', trigger: (S, n) => n.dev >= 30,
    text: 'The craft guilds of our towns ask for the sole right to make and sell their wares.',
    options: [{ t: 'Grant the monopolies', fx: (S, n, E) => { merc(n, 2); E.mod(n, 'Guild Monopolies', 120, { production: 0.1, techCost: 0.05 }); } }, { t: 'Keep the markets open', fx: (S, n, E) => E.mod(n, 'Open Markets', 60, { trade: 0.05 }) }] },
  { id: 'tr_debasement', pulse: 'bi', weight: 1.5, trigger: (S, n) => n.treasury < inc(n) * 2, title: 'Clip the Coinage?', text: 'The mint master suggests striking our coins with less silver. The treasury would gain at once.',
    options: [{ t: 'Debase the coin', ai: 0.6, fx: (S, n, E) => { E.gold(n, inc(n) * 4); n.inflation = (n.inflation || 0) + 0.02; } }, { t: 'Keep the coin honest', fx: (S, n, E) => E.prestige(n, 5) }] },
  // ---------- court ----------
  { id: 'ct_envoy', pulse: 'bi', weight: 2, title: 'A Foreign Envoy', text: 'An envoy with fine gifts has come to our court. His master wishes for closer ties.',
    options: [{ t: 'Receive him warmly', fx: (S, n, E) => { E.points(n, 'dip', 25); E.prestige(n, 5); } }, { t: 'Keep him waiting', fx: (S, n, E) => E.prestige(n, 2) }] },
  { id: 'ct_astrologer', pulse: 'bi', weight: 1, title: 'The Court Astrologer', text: 'Our astrologer has drawn the ruler\'s chart and foretells either great victories or a sudden death, depending on how he is paid.',
    options: [{ t: 'Pay for the victories', fx: (S, n, E) => { E.gold(n, -inc(n)); E.mod(n, 'Favourable Stars', 24, { morale: 0.05 }); } }, { t: 'Dismiss him', fx: (S, n, E) => E.points(n, 'adm', 10) }] },
  { id: 'ct_tutor', pulse: 'bi', weight: 1.5, trigger: (S, n) => !!n.heir, title: 'A Tutor for the Heir', text: 'A learned man offers to teach the heir statecraft, languages and war.',
    options: [{ t: 'Statecraft', fx: (S, n) => { n.heir.adm = Math.min(6, (n.heir.adm || 2) + 1); } }, { t: 'Languages', fx: (S, n) => { n.heir.dip = Math.min(6, (n.heir.dip || 2) + 1); } }, { t: 'War', fx: (S, n) => { n.heir.mil = Math.min(6, (n.heir.mil || 2) + 1); } }] },
  { id: 'ct_drinking', pulse: 'bi', weight: 1, title: 'The Ruler Drinks', text: 'The ruler has taken to wine and spends whole days at table. Petitioners are turned away.',
    options: [{ t: 'Nobody may speak of it', fx: (S, n, E) => E.mod(n, 'Neglected Government', 24, { techCost: 0.05 }) }, { t: 'The council takes over the work', fx: (S, n, E) => { E.prestige(n, -10); E.points(n, 'adm', 20); } }] },
  { id: 'ct_pretender', pulse: 'bi', weight: 1, trigger: (S, n) => (n.legitimacy ?? 100) < 50 || (n.stab ?? 0) < 0, title: 'A Pretender Appears', text: 'A young man claims to be a lost child of the old ruling house, and some nobles believe him.',
    options: [{ t: 'Imprison him', fx: (S, n, E) => E.stab(n, -1) }, { t: 'Ignore the claims', ai: 0.5, fx: (S, n, E) => E.rebels(n, 'pretender', 2, 5) }] },
  // ---------- war ----------
  { id: 'wr_desertion', pulse: 'war', weight: 3, trigger: (S, n) => (n.warExhaustion || 0) >= 4, title: 'Desertion', text: 'Unpaid and hungry, soldiers slip away from camp by night.',
    options: [{ t: 'Pay the arrears', fx: (S, n, E) => E.gold(n, -inc(n) * 2) }, { t: 'Hang deserters', ai: 0.6, fx: (S, n, E) => { E.manpower(n, -0.08); n.warExhaustion = Math.max(0, n.warExhaustion - 0.5); } }] },
  { id: 'wr_volunteers', pulse: 'war', weight: 2, trigger: (S, n) => (n.warExhaustion || 0) < 3, title: 'Volunteers Flock to the Banners', text: 'Young men from every province come to fight, hoping for plunder and glory.',
    options: [{ t: 'Arm them', fx: (S, n) => { n.manpower = Math.min(n.maxManpower * 1.2, n.manpower + n.maxManpower * 0.1); } }] },
  { id: 'wr_war_tax', pulse: 'war', weight: 2, title: 'The Cost of War', text: 'The treasurer warns that the war is emptying our coffers faster than taxes fill them.',
    options: [{ t: 'Levy a war tax', fx: (S, n, E) => { E.gold(n, inc(n) * 3); n.warExhaustion = (n.warExhaustion || 0) + 1; } }, { t: 'Borrow from the bankers', fx: (S, n, E) => E.loan(n, 0.05) }, { t: 'We shall manage', fx: () => {} }] },
  { id: 'wr_plunder', pulse: 'war', weight: 2, title: 'Plunder', text: 'Our soldiers have looted a rich enemy town and bring back carts of silver.',
    trigger: (S, n) => S.provinces.some(p => p?.ctrl === n.tag && p.own && p.own !== n.tag),
    options: [{ t: 'Into the treasury', fx: (S, n, E) => E.gold(n, inc(n) * 2) }, { t: 'Let the soldiers keep it', fx: (S, n, E) => E.mod(n, 'Rich Soldiers', 12, { morale: 0.1 }) }] },
  { id: 'wr_hero', pulse: 'war', weight: 1.5, title: 'A Hero of the War', text: 'A captain who held a bridge against great odds is the talk of the realm.',
    options: [{ t: 'Make him a general', fx: (S, n, E) => { n.armyTradition = Math.min(100, (n.armyTradition || 0) + 5); } }, { t: 'Reward him with land', fx: (S, n, E) => E.prestige(n, 5) }] },
  { id: 'wr_peace_party', pulse: 'war', weight: 2, trigger: (S, n) => (n.warExhaustion || 0) >= 6, title: 'The Peace Party', text: 'Merchants and churchmen beg the ruler to end the war on any terms.',
    options: [{ t: 'We will fight on', fx: (S, n, E) => E.stab(n, -1) }, { t: 'Promise to seek peace', fx: (S, n) => { n.warExhaustion = Math.max(0, n.warExhaustion - 1); n.ai = n.ai || {}; n.ai.wantPeace = S.day; } }] },
  { id: 'wr_spies', pulse: 'war', weight: 1.5, title: 'Spies in the Camp', text: (S, n) => `A man caught counting our tents carries letters ${enemyOf(S, n) ? 'from ' + enemyOf(S, n).name : 'from the enemy'}.`,
    options: [{ t: 'Turn him and feed them lies', fx: (S, n, E) => E.mod(n, 'False Reports', 6, { morale: 0.05 }) }, { t: 'Hang him', fx: (S, n, E) => E.prestige(n, 2) }] },
];
