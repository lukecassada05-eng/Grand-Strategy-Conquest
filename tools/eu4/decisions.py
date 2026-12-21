#!/usr/bin/env python3
"""Formable-nation decisions from the EU4 list (tools/data/eu4/decisions.json) that the game does not have yet.

Each one is reduced to: who may take it (named countries, primary cultures, the region of the capital),
the provinces to own (and core), and the effect (rename, prestige, rank, permanent claims). Only names and
these rules are written: none of the list's own text is copied into the game.

Writes public/src/data/decisions_1444.js. Run after tools/eu4/apply_map.py.
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = json.load(open(os.path.join(ROOT, 'tools/data/eu4/decisions.json')))
E = {e['id']: e for e in json.load(open(os.path.join(ROOT, 'tools/data/eu4/provinces.json')))}
C = json.load(open(os.path.join(ROOT, 'tools/data/eu4/countries.json')))
W = json.load(open(os.path.join(ROOT, 'public/data/world.json')))
EU2MAP = {int(k): v for k, v in W['eu4map'].items()}
REGIONS = set(W['eu4geo']['regions']); AREAS = set(W['eu4geo']['areas'])
NAME2TAG = {c['name'].lower(): c['tag'] for c in C}
CULTURES = {c['culture'] for c in C if c['culture']} | {e['cul'] for e in E.values() if e['cul']}
existing = open(os.path.join(ROOT, 'public/src/data/decisions.js')).read()
have = set(re.findall(r"form\('[a-z_]+', '([^']+)'", existing))

def who_of(d):
    who = d.get('who') or ''; tags = []
    for line in who.split('\n'):
        mm = re.search(r'\bis (?:either )?([A-Z][^.]+?)\.?$', line.strip('* '))
        if mm and not re.search(r'not|never|part of|in the', line):
            for nm in re.split(r',\s*|\s+or\s+', mm.group(1)):
                t = NAME2TAG.get(nm.strip().lower())
                if t: tags.append(t)
    cults = sorted({c for c in CULTURES if re.search(r'\b' + re.escape(c) + r'\b', who) and 'primary culture' in who})
    capreg = [r for r in REGIONS if f'capital in the {r} region' in who or f'capital in {r}' in who]
    return sorted(set(tags)), cults, capreg
out, extend = [], []
for d in D:
    fx = d.get('fx') or ''
    m = re.search(r'becomes ([^.\n]+?)\.', fx)
    if not m: continue
    new = m.group(1).strip().replace('the ', '', 1) if m.group(1).startswith('the ') else m.group(1).strip()
    if new in have:
        # who may take a decision the game already has, by the EU4 list (tags, cultures, capital region)
        tg, cu, cr = who_of(d)
        if tg or cu or cr: extend.append({'becomes': new, 'tags': tg, 'cultures': cu, 'capRegion': cr})
        continue
    if any(new == x['becomes'] for x in out): continue
    if not new[:1].isupper() or re.search(r'culture|Catholic|kingdom|\(', new): continue
    req, who = d.get('req') or '', d.get('who') or ''
    ids = [EU2MAP.get(int(x)) for x in re.findall(r'\((\d+)\)', req)]
    ids = [x for x in dict.fromkeys(ids) if x is not None]
    if not ids: continue
    core = bool(re.search(r'owns? (?:its )?core provinces|is a core', req, re.I))
    tags = []
    for line in who.split('\n'):
        mm = re.search(r'\bis (?:either )?([A-Z][^.]+?)\.?$', line.strip('* '))
        if mm and not re.search(r'not|never|part of|in the', line):
            for nm in re.split(r',\s*|\s+or\s+', mm.group(1)):
                t = NAME2TAG.get(nm.strip().lower())
                if t: tags.append(t)
    cults = sorted({c for c in CULTURES if re.search(r'\b' + re.escape(c) + r'\b', who) and 'primary culture' in who})
    capreg = [r for r in REGIONS if f'capital in the {r} region' in who or f'capital in {r}' in who]
    if not (tags or cults or capreg):
        regs = [E[int(x)]['region'] for x in re.findall(r'\((\d+)\)', req) if int(x) in E]
        capreg = [max(set(regs), key=regs.count)] if regs else []
    prestige = int(re.search(r'gains (\d+) prestige', fx).group(1)) if re.search(r'gains (\d+) prestige', fx) else 25
    rank = 3 if re.search(r'rank to empire', fx) else 2 if re.search(r'rank to kingdom', fx) else 0
    claims = [f'r:{r}' for r in REGIONS if re.search(r'\b' + re.escape(r) + r'\b', fx) and 'claim' in fx]
    claims += [f'a:{a}' for a in AREAS if re.search(r'\b' + re.escape(a) + r' area', fx) and 'claim' in fx]
    adm = int(re.search(r'administrative technology (?:of at least |is at least )?(\d+)', req, re.I).group(1)) if re.search(r'administrative technology (?:of at least |is at least )?(\d+)', req, re.I) else 0
    out.append({'id': re.sub(r'[^a-z0-9_]', '', d['id'].split(' ')[0]), 'name': d['name'], 'becomes': new, 'tags': sorted(set(tags)), 'cultures': cults,
                'capRegion': capreg, 'own': ids, 'core': core, 'prestige': prestige, 'rank': rank, 'claims': sorted(set(claims))[:6], 'adm': adm,
                'peace': 'not at war' in req, 'independent': 'not a subject' in (req + who)})

js = ('// Formable nations from the EU4 decision list that the hand-written decisions do not cover (tools/eu4/decisions.py).\n'
      '// Generated file, do not edit by hand.\n'
      'export const EU4_FORMABLES = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
      'export const EU4_FORM_WHO = ' + json.dumps(extend, ensure_ascii=False, separators=(',', ':')) + ';\n')
open(os.path.join(ROOT, 'public/src/data/decisions_1444.js'), 'w').write(js)
print('formables added', len(out), '| already in the game', len(have), '| who widened for', len(extend))
if os.environ.get('DEBUG'):
  for x in out[:80]: print(' ', x['id'], '->', x['becomes'], '| tags', x['tags'], 'cult', x['cultures'][:3], 'reg', x['capRegion'], '| own', len(x['own']))
