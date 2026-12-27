#!/usr/bin/env python3
"""Turn the EU4 mission trees (tools/data/eu4/missions.json, from the user's CSV) into game data.

The requirement and reward bullet text is parsed into conditions and effects the engine can check and
apply. Only titles, the tree layout and the parsed rules are written out: none of the CSV's own text is
copied into the game. Lines the parser does not understand are left out (counted at the end).

Writes public/src/data/missions_1444.js.
Run after tools/eu4/apply_map.py (it needs the eu4map table in public/data/world.json).
"""
import json, os, re, csv, collections

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = os.path.join(ROOT, 'tools/data/eu4')
M = json.load(open(os.path.join(D, 'missions.json')))
E = {e['id']: e for e in json.load(open(os.path.join(D, 'provinces.json')))}
C = json.load(open(os.path.join(D, 'countries.json')))
W = json.load(open(os.path.join(ROOT, 'public/data/world.json')))
EU2MAP = {int(k): v for k, v in W['eu4map'].items()}
AREAS = set(W['eu4geo']['areas']); REGIONS = set(W['eu4geo']['regions'])
# the 'eu4 info' folder next to the repository (or EU4_INFO=/path)
SRC = os.environ.get('EU4_INFO') or next((p for p in (os.path.join(os.path.dirname(ROOT), 'eu4 info'), '/mnt/user-data/uploads/eu4 info') if os.path.isdir(p)), '')

# country names to tags (with the formable nations the 1444 list lacks)
NAME2TAG = {}
for c in C:
    NAME2TAG[c['name'].lower()] = c['tag']; NAME2TAG['the ' + c['name'].lower()] = c['tag']
NAME2TAG.update({k.lower(): v for k, v in {
    'Russia': 'RUS', 'Great Britain': 'GBR', 'Scandinavia': 'SCA', 'The Commonwealth': 'PLC', 'The Netherlands': 'NED', 'The Mughals': 'MUG',
    'Qing': 'QNG', 'Spain': 'SPA', 'Italy': 'ITA', 'Germany': 'GER', 'Prussia': 'PRU', 'Japan': 'JAP', 'Persia': 'PER', 'Hindustan': 'HIN',
    'Austria': 'HAB', 'The Ottomans': 'TUR', 'The Timurids': 'TIM', 'Byzantium': 'BYZ', 'The Papal State': 'PAP', 'The Teutonic Order': 'TEU',
    'The Livonian Order': 'LVO', 'Arabia': 'ARB', 'Rûm': 'RUM', 'Romania': 'RMN', 'Bharat': 'BHA', 'Egypt': 'EGY', 'Malaya': 'MLY',
    'Indonesia': 'INO', 'Andalusia': 'ADL', 'Hungary': 'HUN', 'Bohemia': 'BOH', 'Lithuania': 'LIT', 'Poland': 'POL', 'Portugal': 'POR',
    'Norway': 'NOR', 'Korea': 'KOR', 'Inca': 'INC', 'Maya': 'MAY', 'Oman': 'OMA', 'Milan': 'MLO', 'Kilwa': 'KIL', 'Theodoro': 'CRT',
    'Trebizond': 'TRE', 'Qara Qoyunlu': 'QAR', 'Aq Qoyunlu': 'AKK', 'Hisn Kayfa': 'HSN', 'Lübeck': 'LUB', 'Riga': 'RIG', 'Holy Roman Empire': 'HRE',
}.items()})
REL = {'catholic': 'catholic', 'orthodox': 'orthodox', 'protestant': 'protestant', 'reformed': 'reformed', 'coptic': 'coptic', 'sunni': 'sunni',
       'shia': 'shiite', 'shiite': 'shiite', 'ibadi': 'ibadi', 'hindu': 'hindu', 'confucian': 'confucian', 'shinto': 'shinto', 'hussite': 'hussite',
       'buddhist': 'buddhist', 'theravada': 'buddhist', 'mahayana': 'buddhist', 'vajrayana': 'buddhist', 'tengri': 'tengri', 'animist': 'animist',
       'nahuatl': 'nahuatl', 'inti': 'inti', 'jewish': 'jewish', 'zoroastrian': 'zoroastrian', 'mayan': 'mesoamerican'}
INST = {'feudalism': 'feudalism', 'renaissance': 'renaissance', 'colonialism': 'colonialism', 'printing press': 'printing_press',
        'global trade': 'global_trade', 'manufactories': 'manufactories', 'enlightenment': 'enlightenment', 'industrialization': 'industrialization'}
# modifier names to the engine's modifier keys; percentages become fractions
FX = {'trade efficiency': 'tradeEfficiency', 'morale of armies': 'morale', 'diplomatic reputation': 'diploRep', 'manpower recovery speed': 'manpowerRecovery',
      'yearly prestige': 'prestigeYearly', 'construction cost': 'buildCost', 'yearly army tradition': 'armyTraditionYearly', 'morale of navies': 'navalMorale',
      'construction time': 'buildTime', 'production efficiency': 'production', 'missionary strength': 'missionary', 'yearly inflation reduction': 'inflationReduction',
      'national unrest': 'unrest', 'global trade power': 'trade', 'land maintenance modifier': 'upkeep', 'diplomatic annexation cost': 'annexCost',
      'improve relations': 'improveRelations', 'development cost': 'devCost', 'aggressive expansion impact': 'ae', 'governing capacity': 'govCapFlat',
      'governing capacity modifier': 'govCap', 'core-creation cost': 'coreCost', 'stability cost modifier': 'stabCost', 'tax income': 'tax',
      'national tax modifier': 'tax', 'discipline': 'discipline', 'technology cost': 'techCost', 'advisor cost': 'advisorCost', 'diplomatic relation': 'diploRelations',
      'colonist': 'colonists', 'diplomat': 'diplomats', 'merchant': 'merchants', 'prestige decay': 'prestigeDecay', 'national manpower modifier': 'manpower',
      'movement speed': 'movement', 'cavalry combat ability': 'cavalry', 'infantry combat ability': 'infantry', 'colonial range': 'colonialRange',
      'land attrition': 'attrition', 'ship cost': 'shipCost', 'monthly war exhaustion': 'warExhaustionMonthly', 'income from vassals': 'vassalIncome',
      'goods produced modifier': 'production', 'land force limit': 'forceLimit', 'land force limit modifier': 'forceLimitPct', 'naval force limit': 'navalForceLimit',
      'naval force limit modifier': 'navalForceLimitPct', 'siege ability': 'siege', 'fort defense': 'fort', 'interest per annum': 'interest',
      'yearly papal influence': 'papalInfluence', 'reinforce speed': 'reinforce', 'recruitment cost': 'recruitCost', 'mercenary maintenance': 'mercUpkeep',
      'shock damage': 'damageDealt', 'fire damage': 'damageDealt', 'shock damage received': 'damageTaken', 'fire damage received': 'damageTaken',
      'fort maintenance': 'fortMaint', 'religious unity': 'religiousUnity', 'chance of new heir': 'heirChance', 'leader cost': 'leaderCost',
      'mercenary cost': 'mercCost', 'artillery combat ability': 'artillery', 'national supply limit modifier': 'supplyLimit', 'war exhaustion cost': 'warExhaustion'}
FLAT = {'diploRep', 'prestigeYearly', 'armyTraditionYearly', 'inflationReduction', 'unrest', 'govCapFlat', 'diploRelations', 'colonists', 'diplomats', 'merchants',
        'forceLimit', 'navalForceLimit', 'papalInfluence', 'warExhaustionMonthly', 'interest'}
INV = {'unrest', 'warExhaustionMonthly'}  # where a minus sign is the benefit, the sign is kept as written

stats = collections.Counter(); unparsed = collections.Counter()

def num(s): return float(s.replace(',', '').replace(' ', '').replace('\u2212', '-'))
_cnt = collections.Counter(e['name'] for e in E.values())
PNAME = {e['name']: e['id'] for e in E.values() if _cnt[e['name']] == 1}
def pid(s, bare=False):
    m = re.search(r'\((\d+)\)\s*:?\s*$', s)
    if m: return EU2MAP.get(int(m.group(1)))
    if bare:
        k = s.strip().rstrip(':,.').strip()
        if k in PNAME: return EU2MAP.get(PNAME[k])
    return None
SUBS = set(W['eu4geo']['subs'])

def tree(text):
    root = {'t': '', 'k': []}; stack = [(-1, root)]
    for raw in (text or '').split('\n'):
        if not raw.strip(): continue
        m = re.match(r'^(\**)\s*(.*)$', raw); d = len(m.group(1)); node = {'t': m.group(2).strip(), 'k': []}
        while stack[-1][0] >= d: stack.pop()
        stack[-1][1]['k'].append(node); stack.append((d, node))
    return root['k']

def names_in(nodes, pool):
    out = []
    for k in nodes:
        t = re.sub(r'\s*\(.*?\)\s*$', '', k['t']).strip().rstrip(',')
        for part in re.split(r',\s*|\s+and\s+|\s+or\s+', t):
            part = re.sub(r'^(the )', '', part.strip(), flags=re.I)
            part = re.sub(r' (area|region)$', '', part)
            if part in pool: out.append(part)
    return out

def owned_list(nodes):
    """children of an 'owns the following ...' header: provinces with ids, areas, 'All provinces in the X area'."""
    conds, provs = [], []
    for k in nodes:
        t = k['t']; p = pid(t)
        nm0 = t.strip().rstrip(',')
        if p is None and nm0 not in AREAS and nm0 not in REGIONS: p = pid(t, True)
        if p is not None: provs.append(p); continue
        m = re.match(r'All provinces in the (.+?) (area|region)s?$', t)
        if m:
            nm = m.group(1); pool = AREAS if m.group(2) == 'area' else REGIONS
            got = [x for x in re.split(r',\s*|\s+and\s+', nm) if x in pool]
            if got: conds.append(['ownAll', ('a:' if m.group(2) == 'area' else 'r:'), got])
            continue
        nm = t.strip().rstrip(',')
        if nm in AREAS: conds.append(['ownAll', 'a:', [nm]])
        elif nm in REGIONS: conds.append(['ownAll', 'r:', [nm]])
    if provs: conds.insert(0, ['own', provs, 0])
    return conds

def merge_all(cs):
    """an 'ownAll' per area becomes one condition"""
    out, acc = [], collections.defaultdict(list)
    for c in cs:
        if c[0] == 'ownAll': acc[c[1]] += c[2]
        else: out.append(c)
    return [['ownAll', k, v] for k, v in acc.items()] + out

US = ('the country', 'our country', 'country', 'the country or its non-tributary subjects', 'our country or non-tributary subjects',
      'the country or non-tributary subjects', 'our country or its non-tributary subjects', 'country gains', 'the country gains')

def country_line(t, kids, us_names):
    tl = t.lower()
    m = re.search(r'has at least ([\d ,]+) (?:total )?development$', tl) or re.search(r'country has at least [\d]+ ([\d ,]+) total development', tl)
    if m and 'province' not in tl: return ['dev', int(num(m.group(1)))]
    m = re.search(r'has (?:at least )?\+?(-?\d+) stability', tl)
    if m: return ['stab', int(m.group(1))]
    m = re.search(r'has at least \+?(\d+) prestige', tl)
    if m: return ['prestige', int(m.group(1))]
    m = re.search(r'has at least (?:\d+ )?([\d,]+) ducats', tl)
    if m: return ['treasury', int(num(m.group(1)))]
    m = re.search(r'(army|navy) of at least (\d+)% of its force limit', tl)
    if m: return ['fl' if m.group(1) == 'army' else 'nfl', int(m.group(2)) / 100]
    m = re.search(r'army of at least (\d+) regiments', tl) or re.search(r'owns at least (\d+) (?:infantry )?regiments', tl)
    if m: return ['army', int(m.group(1))]
    m = re.search(r'army (?:with|of) at least ([\d,]+) troops', tl)
    if m: return ['army', max(1, round(num(m.group(1)) / 1000))]
    m = re.search(r'owns at least (\d+) cavalry regiments', tl)
    if m: return ['cav', int(m.group(1))]
    m = re.search(r'owns at least (\d+) artillery regiments', tl)
    if m: return ['art', int(m.group(1))]
    m = re.search(r'has at least (\d+) (light|heavy|galley|transport)(?: ships)?', tl) or re.search(r'navy of at least (\d+)() ships', tl)
    if m: return ['ships', int(m.group(1)), m.group(2) or '']
    m = re.search(r'has at least (\d+) buildings', tl)
    if m: return ['buildings', int(m.group(1))]
    m = re.search(r'has at least (\d+) (?:non-tributary )?subjects', tl) or re.search(r'has at least (\d+) non-tributary subjects', tl)
    if m: return ['subjects', int(m.group(1))]
    m = re.search(r'has at least (?:\d+ )?(\d+) allies', tl)
    if m: return ['allies', int(m.group(1))]
    m = re.search(r'has at least (\d+) royal marriages', tl)
    if m: return ['marriages', int(m.group(1))]
    m = re.search(r'has at least (\d+) army tradition', tl)
    if m: return ['armyTradition', int(m.group(1))]
    m = re.search(r'has at least (\d+) (?:owned )?provinces$', tl) or re.search(r'owns at least (\d+) (?:non-colony )?provinces$', tl)
    if m: return ['provinces', int(m.group(1))]
    m = re.search(r'has at least (\d+) (administrative|diplomatic|military) technology', tl) or re.search(r'(administrative|diplomatic|military) technology (?:of )?at least (\d+)', tl)
    if m:
        g = m.groups(); n, k = (g[0], g[1]) if g[0].isdigit() else (g[1], g[0])
        return ['tech', k[:3] if k != 'military' else 'mil', int(n)]
    m = re.search(r'has embraced the (.+?) institution', tl)
    if m and m.group(1) in INST: return ['inst', INST[m.group(1)]]
    m = re.match(r'is (?:of the )?(\w+)(?: religion)?$', tl)
    if m and m.group(1) in REL: return ['rel', REL[m.group(1)]]
    if re.search(r'is not a subject|is independent|is not a subject nation', tl): return ['independent']
    if re.search(r'is the holy roman emperor|is emperor of the holy roman empire', tl): return ['emperor']
    if re.search(r'is not at war', tl): return ['peace']
    if re.search(r'is an empire', tl): return ['rank', 3]
    if re.search(r'is a kingdom|is at least a kingdom|rank (?:is )?(?:at least )?kingdom', tl): return ['rank', 2]
    if re.search(r'is (?:a )?great power', tl): return ['gp']
    if re.search(r'is not running a deficit|is not in debt|has no loans', tl): return ['noLoans']
    if re.search(r'is the defender of the faith', tl): return ['dof']
    m = re.search(r'owns? at least (\d+) provinces in (?:the )?(.+?)(?: \(| )(area|region|subcontinent|continent)\)?', t, re.I)
    if m:
        kind = m.group(3).lower(); pool, pre = {'area': (AREAS, 'a:'), 'region': (REGIONS, 'r:'), 'subcontinent': (SUBS, 's:'), 'continent': (None, 'c:')}[kind]
        nm = [x for x in re.split(r',\s*|\s+and\s+|\s+or\s+', m.group(2)) if pool is None or x in pool]
        if nm: return ['ownN', int(m.group(1)), pre, nm]
    m = re.search(r'owns? at least (\d+) (?:fully colonized |colonized )?provinces? in (?:the )?(?:colonial )?(.+?) colonial region', tl)
    if m:
        nm = {'caribbean': 'Caribbeans'}.get(m.group(2), m.group(2).title()); nm = 'La Plata' if nm == 'La Plata' else nm
        if nm in REGIONS: return ['ownN', int(m.group(1)), 'r:', [nm]]
        return ['ownN', int(m.group(1)), 'c:', ['North America' if any(k in tl for k in ('canada', 'america', 'cascadia', 'california', 'louisiana', 'mexico')) else 'South America']]
    m = re.search(r'the last (?:de)?centralization imperial reform', tl) or re.search(r'imperial reform .* (?:is enacted|has been passed)', tl)
    if m: return ['hreReforms', 7 if 'last' in tl else 1]
    m = re.search(r'has at least (\d+)% crown land', tl)
    if m: return ['crownland', int(m.group(1))]
    m = re.search(r'has at least (\d+) absolutism', tl)
    if m: return ['absolutism', int(m.group(1))]
    m = re.search(r'has at least (\d+)% army professionalism', tl)
    if m: return ['professionalism', int(m.group(1))]
    m = re.search(r'has at least (\d+) innovativeness', tl)
    if m: return ['innovativeness', int(m.group(1))]
    m = re.search(r'does not own any province with at least (\d+) unrest', tl)
    if m: return ['maxUnrest', int(m.group(1))]
    if re.search(r'does not have an ongoing disaster', tl): return ['noDisaster']
    if re.search(r'^is the papal controller', tl): return ['papal']
    m = re.search(r'^has at least (\d+) ships', tl)
    if m: return ['ships', int(m.group(1))]
    m = re.search(r'has at least (\d+) mercenary regiments', tl)
    if m: return ['mercs', int(m.group(1))]
    m = re.search(r'army size of at least (\d+)% of its force limit', tl) or re.search(r'has (\d+)% of the force limit total army size', tl)
    if m: return ['armyFL', int(m.group(1))]
    m = re.search(r'has at least (\d+) naval force limit', tl)
    if m: return ['navalFL', int(m.group(1))]
    m = re.search(r'owns at least (\d+) provinces? with an? university', tl)
    if m: return ['bldN', int(m.group(1)), 'university']
    m = re.search(r'owns at least (\d+) provinces with the same trade building', tl)
    if m: return ['bldN', int(m.group(1)), 'marketplace']
    m = re.search(r'is employing any (administrative|diplomatic|military) advisor$', tl)
    if m: return ['advisor', m.group(1)[:3], 1]
    m = re.search(r'is employing every type of advisor of at least level (\d+)', tl)
    if m: k = int(m.group(1)); return ['all', [['advisor', 'adm', k], ['advisor', 'dip', k], ['advisor', 'mil', k]]]
    m = re.search(r'has at least (\d+) (clergy|nobility|burghers|nobles|cossacks|dhimmi|brahmins|vaisyas|rajput|maratha|jains|eunuchs|tribes) loyalty', tl)
    if m: return ['estateLoyalty', {'nobles': 'nobility'}.get(m.group(2), m.group(2)), int(m.group(1))]
    m = re.search(r'it is currently the (.+)$', tl)
    if m:
        ages = [a for a, k in (('discovery', 'discovery'), ('reformation', 'reformation'), ('absolutism', 'absolutism'), ('revolutions', 'revolution')) if k in m.group(1)]
        if ages: return ['age', ages]
    m = re.search(r'has converted at least (\d+) provinces', tl)
    if m: return ['converted', int(m.group(1))]
    m = re.search(r'(?:has increased its starting monthly income|monthly income has increased) by (?:at least )?(\d+)%', tl)
    if m: return ['incomeGrowth', int(m.group(1))]
    if re.search(r'religion is not in pagan group', tl): return ['notPagan']
    m = re.search(r'owns at least (\d+) heathen or heretic provinces', tl)
    if m: return ['infidelProvs', int(m.group(1))]
    if re.search(r'^is not in a regency', tl): return ['adultRuler']
    m = re.search(r'has at least (\d+) allies', tl)
    if m: return ['allies', int(m.group(1))]
    m = re.search(r'has at least (\d+) vassals', tl)
    if m: return ['subjectsN', int(m.group(1))]
    m = re.search(r'gains at least (\d+) (administrative|diplomatic|military) power per month', tl)
    if m: return ['monthly', {'administrative': 'adm', 'diplomatic': 'dip', 'military': 'mil'}[m.group(2)], int(m.group(1))]
    m = re.search(r'has at least (\d+) navy tradition', tl)
    if m: return ['navyTradition', int(m.group(1))]
    if re.search(r'is not bankrupt', tl): return ['noLoans']
    if re.search(r'the holy roman empire does not exist', tl): return ['noHRE']
    if re.search(r'has no province controlled by rebels', tl): return ['noRebels']
    m = re.search(r'owns at least (\d+) provinces with any manufactory', tl) or re.search(r'has at least (\d+) manufactor', tl)
    if m: return ['bldN', int(m.group(1)), 'manufactory']
    m = re.search(r'owns at least (\d+) provinces with any (tax|production|trade|manpower) building', tl)
    if m: return ['bldN', int(m.group(1)), {'tax': 'temple', 'production': 'workshop', 'trade': 'marketplace', 'manpower': 'barracks'}[m.group(2)]]
    m = re.search(r'owns any province with (?:a )?cent(?:er|re) of trade of at least level (\d+)', tl)
    if m: return ['cot', int(m.group(1))]
    m = re.search(r'is employing any (administrative|diplomatic|military) advisor of at least level (\d+)', tl)
    if m: return ['advisor', m.group(1)[:3] if m.group(1) != 'military' else 'mil', int(m.group(2))]
    if re.search(r'is christian, but not catholic', tl): return ['any', [['rel', r] for r in ('protestant', 'reformed', 'orthodox', 'coptic', 'hussite')]]
    m = re.search(r'has won at least (\d+) battles', tl)
    if m: return ['battles', int(m.group(1))]
    m = re.search(r'has at least (\d+) government reforms', tl)
    if m: return ['reforms', int(m.group(1))]
    if re.search(r'all provinces in the region of its capital', tl): return ['homeRegion']
    m = re.search(r'controls? at least (\d+)% of the trade in the (?:(.+?) trade node|home trade node)', tl)
    if m: return ['tradeShare', int(m.group(1)) / 100, (m.group(2) or 'home')]
    m = re.match(r'^(.+?) (does not exist|is our subject|is our ally)', tl)
    if m and NAME2TAG.get(m.group(1)): return {'does not exist': ['gone'], 'is our subject': ['subject'], 'is our ally': ['ally']}[m.group(2)] + [NAME2TAG[m.group(1)]]
    m = re.search(r'owns? the (.+?) region$', t, re.I)
    if m and m.group(1) in REGIONS: return ['ownAll', 'r:', [m.group(1)]]
    if re.search(r"no province in our capital's region is owned by another", tl): return ['homeRegion']
    if re.search(r"no province in our capital's area is owned by another", tl): return ['homeArea']
    m = re.search(r'owns? (?:the following areas?: |the )(.+?)(?: area| areas)?$', t, re.I)
    if m:
        nm = [x for x in re.split(r',\s*|\s+and\s+', m.group(1)) if x in AREAS]
        if nm: return ['ownAll', 'a:', nm]
    m = re.search(r'all provinces in the (.+?) (area|region)s? (?:are|is) owned', t, re.I)
    if m:
        pool, pre = (AREAS, 'a:') if m.group(2).lower() == 'area' else (REGIONS, 'r:')
        nm = [x for x in re.split(r',\s*|\s+and\s+', m.group(1)) if x in pool]
        if nm: return ['ownAll', pre, nm]
    m = re.search(r'has at least (\d+)% religious unity', tl)
    if m: return ['unity', int(m.group(1)) / 100]
    m = re.search(r'has at least (\d+) legitimacy', tl)
    if m: return ['legit', int(m.group(1))]
    m = re.search(r'gains at least (\d+) ducats per month', tl) or re.search(r'monthly income of at least (\d+)', tl)
    if m: return ['income', int(m.group(1))]
    m = re.search(r'has either (\d+) heavy ships or (\d+) galleys', tl)
    if m: return ['any', [['ships', int(m.group(1)), 'heavy'], ['ships', int(m.group(2)), 'galley']]]
    if re.search(r'does not have a tribal government|government is neither tribal|government is not native tribe', tl): return ['notTribal']
    if re.search(r'has no loans?$', tl): return ['noLoans']
    m = re.search(r'has increased its total development by at least (\d+)|total development has grown by at least (\d+)', tl)
    if m: return ['devGrowth', int(m.group(1) or m.group(2))]
    m = re.search(r'has at least (\d+) provinces with a (temple|workshop|marketplace|barracks|shipyard|courthouse|university)', tl)
    if m: return ['bldN', int(m.group(1)), m.group(2)]
    m = re.search(r'owns at least (\d+) owned provinces with any (tax|production|trade|manpower|force limit) building', tl)
    if m: return ['bldN', int(m.group(1)), {'tax': 'temple', 'production': 'workshop', 'trade': 'marketplace', 'manpower': 'barracks', 'force limit': 'regiment_camp'}[m.group(2)]]
    m = re.search(r'has any (tax|production|trade|manpower) building', tl)
    if m: return ['bldN', 1, {'tax': 'temple', 'production': 'workshop', 'trade': 'marketplace', 'manpower': 'barracks'}[m.group(1)]]
    m = re.search(r'has at least (\d+) manufactories', tl)
    if m: return ['bldN', int(m.group(1)), 'manufactory']
    m = re.search(r'has been developed at least (\d+) times', tl)
    if m: return ['devGrowth', int(m.group(1))]
    m = re.search(r'has at least (\d+) general', tl)
    if m: return ['army', 1]
    m = re.match(r'(?:owns|controls) (core )?province (.+)$', t, re.I)
    if m and pid(t) is not None: return ['own', [pid(t)], 1 if m.group(1) else 0]
    m = re.match(r'owns or non-tributary subject owns province (.+)$', t, re.I)
    if m and pid(t) is not None: return ['own', [pid(t)], 0]
    return None

def other_country(tag, kids):
    out = []
    for k in kids:
        tl = k['t'].lower()
        if re.search(r'does not exist|no longer exists', tl): out.append(['gone', tag])
        elif re.search(r'is (?:our|a non-tributary) subject|is a subject of', tl): out.append(['subject', tag])
        elif re.search(r'is our ally|is allied', tl): out.append(['ally', tag])
        else:
            m = re.search(r'has at least \+?(\d+) opinion of', tl)
            if m: out.append(['opinion', tag, int(m.group(1))])
    return out

def province_scope(ids, kids):
    out = []
    for k in kids:
        tl = k['t'].lower()
        m = re.search(r'has at least (\d+) development', tl) or re.search(r'development is at least (\d+)', tl)
        if m: out.append(['provDev', ids, int(m.group(1))]); continue
        m = re.search(r'has at least (\d+) base (tax|production|manpower)', tl)
        if m: out.append(['provBase', ids, ['tax', 'production', 'manpower'].index(m.group(2)), int(m.group(1))]); continue
        if re.search(r'(?:is|are) owned by (?:our country|the country)', tl) or tl.startswith(('is owned by', 'are owned by')) or re.search(r'owner is (?:our country|the country)', tl): out.append(['own', ids, 0]); continue
        if re.search(r'is (?:a )?core of', tl): out.append(['own', ids, 1]); continue
        m = re.search(r'ha(?:s|ve) an? (temple|workshop|marketplace|barracks|shipyard|courthouse|university|manufactory|fort)', tl)
        if m: out.append(['provBld', ids, m.group(1)]); continue
    return out


# "owns at least N provinces which:" — the filters the game can test; others are left out (so the count is lenient)
def which_filters(kids):
    f = []
    for k in kids:
        tl = k['t'].lower().strip().rstrip('.')
        if re.search(r'(follows|has the same religion as|is of) (our|the country.s|its owner.s) religion|has our religion|same religion as', tl): f.append(['rel'])
        elif re.search(r'is (?:a )?core', tl): f.append(['core'])
        m = re.search(r'has (?:at least )?(\d+) (?:total )?development', tl)
        if m: f.append(['dev', int(m.group(1))])
        m = re.search(r'produces? ([a-z ]+?)(?: or ([a-z ]+))?$', tl)
        if m and 'any' not in tl:
            gs = [g.strip().replace(' ', '_') for g in (m.group(1), m.group(2)) if g]
            gs = [{'naval supplies': 'naval_supplies', 'tropical wood': 'tropical_wood'}.get(g, g) for g in gs]
            f.append(['goods', gs])
        m = re.search(r'has (?:a|an|any) (tax|production|trade|manpower|government|fort) building', tl)
        if m: f.append(['bld', {'tax': ['temple', 'cathedral'], 'production': ['workshop', 'counting_house'], 'trade': ['marketplace', 'trade_depot', 'stock_exchange'], 'manpower': ['barracks', 'training_fields'], 'government': ['courthouse', 'town_hall'], 'fort': ['fort']}[m.group(1)]])
        if re.search(r'manufactory', tl): f.append(['bld', ['manufactory']])
        if re.search(r'universit', tl): f.append(['bld', ['university']])
        m = re.search(r'is (?:located )?in (?:the )?(.+?) (region|area|continent|super-region)$', tl)
        if m:
            nm = m.group(1).strip().title(); pre = {'region': 'r:', 'area': 'a:', 'continent': 'c:', 'super-region': 's:'}[m.group(2)]
            f.append(['in', pre + nm])
        if re.search(r'is a port|is coastal|has a port', tl): f.append(['coast'])
    return f

def compile_req(nodes, us_names, scope='us'):
    out = []
    for n in nodes:
        t = n['t']; tl = t.lower().rstrip(':'); kids = n['k']
        if tl.startswith('if ') and t.endswith(':') or (tl.startswith('if ') and kids):
            out += compile_req(kids, us_names, scope); continue  # the usual case of a conditional requirement
        if tl.startswith(('else', 'none of', 'not ', 'hidden', 'only available', 'it is not', 'not:')): continue
        if t.endswith(':'):
            # a list of things to own
            m = re.search(r'owns? (?:at least )?(\d+) provinces (?:in )?(?:the )?following (area|region)s?', tl) or re.search(r'at least (\d+) provinces in the following (area|region)s?', tl)
            if m:
                pool = AREAS if m.group(2) == 'area' else REGIONS; nm = names_in(kids, pool)
                if nm: out.append(['ownN', int(m.group(1)), 'a:' if m.group(2) == 'area' else 'r:', nm]); stats['ok'] += 1
                for k in kids:
                    if re.match(r'All provinces in above', k['t']) and nm: out[-1] = ['ownAll', 'a:' if m.group(2) == 'area' else 'r:', nm]
                continue
            if re.search(r'owns? the following core provinces', tl):
                got = owned_list(kids); got = [['own', g[1], 1] if g[0] == 'own' else g for g in got]; out += got; stats['ok' if got else 'miss'] += 1; continue
            if re.search(r'(owns|own) the following (provinces|areas|regions)|following provinces are owned by', tl) and not other_scope(tl, us_names):
                got = owned_list(kids); out += got; stats['ok' if got else 'miss'] += 1; continue
            if re.search(r'(?:owns?|owned by)$', tl) or tl.endswith(' own') or tl.endswith(' owns'):
                provs = [p for p in (pid(k['t']) for k in kids if not k['k']) if p is not None]
                if provs: out.append(['own', provs, 0])
                out += compile_req([k for k in kids if k['k'] or pid(k['t']) is None], us_names, scope); continue
            m = re.match(r'^(?:owns? )?(?:core )?province (.+\(\d+\)) which$', tl, re.I) or re.match(r'^owns (?:core )?province (.+) which$', t.rstrip(':'), re.I)
            if m and pid(m.group(1)) is not None:
                out.append(['own', [pid(m.group(1))], 0]); out += province_scope([pid(m.group(1))], kids); continue
            m = re.search(r'owns? every province in (?:the )?(.+?) \(?(region|area)\)? which', tl, re.I)
            if m:
                pool, pre = (AREAS, 'a:') if m.group(2) == 'area' else (REGIONS, 'r:')
                nm = [x for x in REGIONS | AREAS if x.lower() == m.group(1)]
                if nm: out.append(['ownAll', pre, nm[:1]]); continue
            m = re.search(r'the following areas? (?:is|are) owned by', tl) or re.search(r'owns? the following area$', tl)
            if m: got = owned_list(kids); out += got; stats['ok' if got else 'miss'] += 1; continue
            m = re.search(r'owns? at least (\d+) provinces in$', tl)
            if m:
                ar = [x for x in (re.sub(r' area$', '', k['t'].strip()) for k in kids) if x in AREAS]
                pv = [p for p in (pid(k['t']) for k in kids) if p is not None]
                if ar or pv: out.append(['ownN', int(m.group(1)), 'a:', ar, pv]); continue
            if tl in ('at least one of', 'one of the following must be true', 'one of the following', 'either'):
                alts = [c for k in kids for c in compile_req([k], us_names, scope)]
                if alts: out.append(['any', alts])
                continue
            if tl in ('all of', 'all of the following must be true'):
                out += compile_req(kids, us_names, scope); continue
            if tl in US or tl.lower() in us_names:
                out += compile_req(kids, us_names, 'us'); continue
            m = re.match(r'^province (.+)$', t.rstrip(':'), re.I)
            if m and (pid(t.rstrip(':')) is not None or pid(m.group(1), True) is not None):
                out += province_scope([pid(t.rstrip(':')) or pid(m.group(1), True)], kids); continue
            tag = NAME2TAG.get(tl) or NAME2TAG.get(re.sub(r' or (?:its |their )?(?:non-tributary )?subjects$', '', tl))
            if tag:
                oc = other_country(tag, kids)
                out += oc if oc else compile_req(kids, us_names, 'us'); continue
            m = re.match(r'^(.+?) or (?:its |their )?(?:non-tributary )?subjects owns? the following (provinces|areas|regions)$', tl)
            if m: got = owned_list(kids); out += got; stats['ok' if got else 'miss'] += 1; continue
            m = re.match(r'^provinces? (.+?)(?: and (.+?))?$', t.rstrip(':'), re.I)
            if m:
                ids = [x for x in (pid(m.group(1), True), pid(m.group(2) or '', True)) if x is not None]
                if ids: out += province_scope(ids, kids); continue
            m = re.search(r'owns? (?:or (?:its )?non-tributary subjects own )?at least (\d+) (core )?provinces?(?: in (?:the )?(.+?) (region|area|continent|super-region))? which$', tl)
            if m:
                f = which_filters(kids)
                if m.group(2): f.append(['core'])
                if m.group(3): f.append(['in', {'region': 'r:', 'area': 'a:', 'continent': 'c:', 'super-region': 's:'}[m.group(4)] + m.group(3).strip().title()])
                out.append(['provsWhich', int(m.group(1)), f]); stats['ok'] += 1; continue
            # a header naming our own country some other way ("The Mughals:", "Country:", "The country or its subjects:")
            if not re.search(r'\d|any |every |all provinces|following|province|countr(y|ies) (in|that|which)|ally|subject which|estate|if |must|rival|neighbo', tl) and len(tl) < 45 and not kids_other(kids):
                out += compile_req(kids, us_names, 'us'); continue
            unparsed[re.sub(r'\d+', 'N', tl)[:60]] += 1; continue
        c = country_line(t, kids, us_names)
        if c: out.append(c); stats['ok'] += 1
        else:
            m = re.match(r'^(.+?) (?:or its non-tributary subjects )?owns? the following areas?: (.+)$', t)
            unparsed[re.sub(r'\d+', 'N', t)[:60]] += 1
    return merge_all(out)

def kids_other(kids): return False

def other_scope(tl, us_names):
    for nm in NAME2TAG:
        if tl.startswith(nm + ' ') and nm not in us_names and nm not in ('the country', 'our country'): return True
    return False

def fx_lines(kids):
    fx = {}
    for k in kids:
        m = re.match(r'^([+\u2212-])\s*([\d.]+)(%?)\s+(.+)$', k['t'])
        if not m: continue
        key = FX.get(m.group(4).strip().lower())
        if not key: continue
        v = float(m.group(2)) * (-1 if m.group(1) != '+' else 1)
        if m.group(3) == '%' and key not in FLAT: v /= 100
        fx[key] = round(fx.get(key, 0) + v, 4)
    return fx

def compile_rew(nodes, us_names, scope='us', ids=None):
    r = {}
    def add(k, v): r[k] = r.get(k, 0) + v
    for n in nodes:
        t = n['t']; tl = t.lower().rstrip(':'); kids = n['k']
        if tl.startswith(('else', 'hidden effect', 'otherwise')): continue
        if tl.startswith('if '):   # a conditional reward: the usual branch
            sub = compile_rew(kids, us_names, scope)
            for k, v in sub.items(): r[k] = r.get(k, 0) + v if isinstance(v, (int, float)) else (r.get(k, []) + v if isinstance(v, list) else v)
            m = re.search(r'gains? [\u201c"](.+?)[\u201d"] casus belli (?:on|against) (.+?) for (\d+) years', t, re.I)
            if not m: continue
        t = re.sub(r'^(?:the country|our country|country|[A-Z][\w\' -]+?) (gains|gets) ', r'Gains ', t) if re.match(r'^(?:the country|our country|country|[A-Z][\w\' -]+?) (?:gains|gets) [\u201c"]', t) else t
        tl = t.lower().rstrip(':')
        m = re.match(r'^(\d+) (administrative|diplomatic|military) power$', tl)
        if m: add({'administrative': 'adm', 'diplomatic': 'dip', 'military': 'mil'}[m.group(2)], int(m.group(1))); continue
        m = re.search(r'gains? (\d+) ruler (administrative|diplomatic|military) skill', tl)
        if m: r.setdefault('ruler', []).append([{'administrative': 0, 'diplomatic': 1, 'military': 2}[m.group(2)], int(m.group(1))]); continue
        m = re.search(r'gains? [\u201c"](.+?)[\u201d"] casus belli (?:on|against) (.+?) for (\d+) years', t, re.I)
        if m:
            tag = NAME2TAG.get(m.group(2).lower())
            if tag: r.setdefault('cb', []).append([tag, m.group(1), int(m.group(3))])
            continue
        m = re.search(r'permanent claims? on (?:the )?(.+?) \((area|region)\)', t, re.I)
        if m:
            pool, pre = (AREAS, 'a:') if m.group(2).lower() == 'area' else (REGIONS, 'r:')
            if m.group(1) in pool: r.setdefault('claims', []).append(pre + m.group(1))
            continue
        if t.endswith(':') and (tl in US or tl in us_names or tl in ('country gains', 'the country gains', 'our country gains') or NAME2TAG.get(tl)):
            sub = compile_rew(kids, us_names, 'us')
            for k, v in sub.items(): r[k] = r.get(k, 0) + v if isinstance(v, (int, float)) else (r.get(k, []) + v if isinstance(v, list) else v)
            continue
        m = re.match(r'^province (.+)$', t.rstrip(':'), re.I)
        if tl in ('the capital', 'our capital', 'capital'): m, cap = True, True
        else: cap = False
        if m and (cap or pid(t.rstrip(':')) is not None or pid(m.group(1), True) is not None):
            p = 'cap' if cap else (pid(t.rstrip(':')) or pid(m.group(1), True))
            for k in kids:
                mm = re.search(r'gains? (\d+) base (tax|production|manpower)', k['t'].lower())
                if mm: r.setdefault('provDev', []).append([p, ['tax', 'production', 'manpower'].index(mm.group(2)), int(mm.group(1))])
            continue
        m = re.search(r'gains? (\d+) (administrative|diplomatic|military) power', tl)
        if m: add({'administrative': 'adm', 'diplomatic': 'dip', 'military': 'mil'}[m.group(2)], int(m.group(1))); continue
        m = re.search(r'gains? (\d+) (?:convertible )?prestige', tl)
        if m: add('prestige', int(m.group(1))); continue
        m = re.search(r'gains? \+?(\d+) stability', tl)
        if m: add('stab', int(m.group(1))); continue
        m = re.search(r'gains? ([\d,]+) ducats', tl)
        if m: add('ducats', int(num(m.group(1)))); continue
        m = re.search(r'gains? (\d+)% mercantilism', tl)
        if m: add('merc', int(m.group(1))); continue
        m = re.search(r'gains? (\d+) (?:convertible )?nav(?:y|al) tradition', tl)
        if m: add('navyTradition', int(m.group(1))); continue
        m = re.search(r'gains? (\d+) power projection', tl)
        if m: add('prestige', int(m.group(1)) // 2); continue
        m = re.search(r'loses? (\d+) corruption', tl)
        if m: add('stabCorr', 1); continue
        m = re.search(r'gains? (\d+) (?:government )?reform progress', tl)
        if m: add('reformProgress', int(m.group(1))); continue
        m = re.search(r'gains? (\d+) (?:papal influence|devotion|horde unity|meritocracy|legitimacy|republican tradition)', tl)
        if m: add('legitimacy', int(m.group(1))); continue
        m = re.search(r'gets? (?:the )?(?:event )?[\u201c"](.+?)[\u201d"](?: event)?', t, re.I)
        if m and 'event' in tl: r.setdefault('events', []).append(m.group(1)); continue
        m = re.search(r'gains? (\d+) (?:convertible )?army tradition', tl)
        if m: add('armyTradition', int(m.group(1))); continue
        m = re.search(r'gains? (\d+) years of (?:monthly )?income', tl)
        if m: add('gold', 12 * int(m.group(1))); continue
        if re.search(r'permanent claims? on (?:the )?following (areas|regions|provinces)', tl):
            if 'province' in tl: r.setdefault('claimP', []).extend([p for p in (pid(k['t']) for k in kids) if p is not None])
            else:
                pool, pre = (AREAS, 'a:') if 'area' in tl else (REGIONS, 'r:')
                r.setdefault('claims', []).extend(pre + x for x in names_in(kids, pool))
                r['claimP'] = r.get('claimP', []) + [p for p in (pid(k['t']) for k in kids) if p is not None]
            continue
        m = re.search(r'permanent claims? on (?:the )?(.+?) (area|region)s?$', t, re.I)
        if m:
            pool, pre = (AREAS, 'a:') if m.group(2).lower() == 'area' else (REGIONS, 'r:')
            got = [x for x in re.split(r',\s*|\s+and\s+', m.group(1)) if x in pool]
            if got: r.setdefault('claims', []).extend(pre + x for x in got)
            continue
        if re.search(r'permanent claim on every neighbou?ring area', tl): r['nbrAreas'] = 1; continue
        if re.search(r'claim on every neighbou?ring province', tl): r['nbrProvs'] = 1; continue
        m = re.search(r'permanent claim on (?:province )?(.+\(\d+\))$', t, re.I)
        if m and pid(t) is not None: r.setdefault('claimP', []).append(pid(t)); continue
        m = re.match(r'^(?:the )?(?:country )?(?:gains?|gets?) (?:the )?[\u201c"](.+?)[\u201d"] (?:modifier )?for (?:the next )?(\d+) years(?:, giving.*)?:?$', t, re.I) or re.match(r'^(?:the )?(?:country )?(?:gains?|gets?) (?:the )?[\u201c"](.+?)[\u201d"] (?:modifier )?for (the rest of the game)(?:, giving.*)?:?$', t, re.I)
        if m:
            fx = fx_lines(kids)
            if fx: r['mod'] = {'name': m.group(1), 'years': 100 if not m.group(2).isdigit() else int(m.group(2)), 'fx': fx}
            continue
        m = re.match(r'^gains? [\u201c"](.+?)[\u201d"] casus belli against (.+?) for (\d+) years', t, re.I)
        if m:
            tag = NAME2TAG.get(m.group(2).lower())
            if tag: r.setdefault('cb', []).append([tag, m.group(1), int(m.group(3))])
            continue
    return r

def default_tree(tag, slots, cont):
    s = slots.lower()
    for k, v in [('northeast', 'Northeastern natives'), ('southeast', 'Southeastern natives'), ('northwest', 'Northwestern natives'),
                 ('southwest', 'Southwestern natives'), ('plains', 'Plains natives'), ('california', 'California natives')]:
        if k in s: return v
    return {'Europe': 'European', 'Asia': 'Asian', 'Africa': 'African', 'North America': 'American', 'South America': 'American', 'Oceania': 'Oceanian'}.get(cont, 'Generic')

slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')
TREES = {}; TEXT = {}
# the in-game layout of each tree (from the mission tree PDFs, tools/data/eu4/mission_layout.json): which missions
# the tree shows and where; variants the game hides (other DLC set-ups) are left out
LAYOUT = json.load(open(os.path.join(D, 'mission_layout.json')))
def clean_lines(text):
    out = []
    for raw in (text or '').split('\n'):
        if not raw.strip(): continue
        m = re.match(r'^(\**)\s*(.*)$', raw); out.append([len(m.group(1)), m.group(2).strip()])
    return out
for name, rows in M['trees'].items():
    lay = {t: (c, r) for t, c, r in LAYOUT.get(name, [])}
    if lay:
        rows = [dict(r, col=lay[r['title']][0], row=lay[r['title']][1]) for r in rows if r['title'] in lay]
    key = slug(name); ids = {r['title']: f'{key}:{i}' for i, r in enumerate(rows)}
    # the country names whose own scope counts as "us" in this tree
    us = {c['name'].lower() for c in C if M['byTag'].get(c['tag'], {}).get('tree') == name}
    us |= {'the ' + x for x in us}
    out = []
    for i, r in enumerate(rows):
        goal = compile_req(tree(r['req']), us)
        rew = compile_rew(tree(r['rew']), us)
        rew.pop('events', None); rew.pop('stabCorr', None)
        if not rew:   # rewards the game does not model: monarch power of the mission's kind and some prestige
            kinds = {c[0] for c in goal}
            pw = 'mil' if kinds & {'own', 'ownAll', 'ownN', 'gone', 'army', 'fl', 'cav', 'art', 'homeRegion', 'homeArea'} else 'dip' if kinds & {'allies', 'ally', 'subject', 'subjects', 'marriages', 'opinion', 'tradeShare', 'ships', 'nfl'} else 'adm'
            rew = {pw: 50, 'prestige': 10, 'simple': 1}; stats['rew_fallback'] += 1
        if not goal: stats['empty'] += 1; goal = [['devGrowth', 10 + 10 * (r['row'] or 1)], ['stab', 1]]
        TEXT[ids[r['title']]] = [clean_lines(r['req']), clean_lines(r['rew'])]
        out.append({'id': ids[r['title']], 'title': r['title'], 'col': max(0, (r['col'] or 1) - 1), 'row': r['row'] or 1,
                    'req': [ids[p] for p in r['pre'] if p in ids], 'cond': goal, 'rew': rew})
    TREES[key] = out

BYTAG = {}
cap_cont = {c['tag']: E.get(c['capital'], {}).get('cont') for c in C}
rows = list(csv.DictReader(open(os.path.join(SRC, 'EU4 1444 mission tree by country.csv'), encoding='utf-8-sig')))
listed = collections.Counter(x.strip() for row in rows for x in row['wiki_mission_tree'].split(';'))
def lcp(a, b):
    k = 0
    while k < min(len(a), len(b)) and a[k] == b[k]: k += 1
    return k
def pick(row):
    opts = [x.strip() for x in row['wiki_mission_tree'].split(';') if x.strip() in M['trees']]
    if len(opts) < 2: return opts[0] if opts else row['wiki_mission_tree']
    nm = row['country'].lower().replace('the ', '')
    best = max(opts, key=lambda o: (lcp(o.lower(), nm) >= 4, -listed[o], len(M['trees'][o])))
    return best
for row in rows:
    t = row['tag']; tr = pick(row)
    if tr not in M['trees']: tr = default_tree(t, row.get('mission_slots_1444 (game series keys)', ''), cap_cont.get(t))
    if tr in M['trees']: BYTAG[t] = slug(tr)

js = ('// EU4 mission trees for every 1444 country: titles, layout, and conditions/rewards parsed from the\n'
      '// mission list (tools/eu4/missions.py). Generated file, do not edit by hand.\n'
      'export const EU4_TREES = ' + json.dumps(TREES, ensure_ascii=False, separators=(',', ':')) + ';\n'
      'export const EU4_TREE_OF = ' + json.dumps(BYTAG, separators=(',', ':')) + ';\n')
open(os.path.join(ROOT, 'public/src/data/missions_1444.js'), 'w').write(js)
# the requirements and rewards as EU4 states them, shown in the mission window (loaded when it opens)
json.dump(TEXT, open(os.path.join(ROOT, 'public/data/mission_text.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
n = sum(len(v) for v in TREES.values())
print('reward fallback', stats['rew_fallback']); print('trees', len(TREES), 'missions', n, 'countries with a tree', len(BYTAG), '| conditions parsed', stats['ok'], 'missions with none', stats['empty'], '| size', len(js) // 1024, 'KB')
if os.environ.get('DEBUG'):
    for k, v in unparsed.most_common(60): print(v, k)
if os.environ.get('EMPTY'):
    import random; random.seed(int(os.environ['EMPTY']))
    allm = [(nm, r) for nm, rows in M['trees'].items() for r in rows]
    for nm, r in random.sample(allm, 400):
        us = {c['name'].lower() for c in C if M['byTag'].get(c['tag'], {}).get('tree') == nm}; us |= {'the ' + x for x in us}
        if not compile_req(tree(r['req']), us): print('==', nm, r['title']); print(r['req'][:400]); print()
