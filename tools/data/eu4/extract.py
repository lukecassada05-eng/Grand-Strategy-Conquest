#!/usr/bin/env python3
"""Turn the EU4 1444 reference CSVs (the 'eu4 info' folder) into compact JSON data the build uses.
Only facts are kept (names, numbers, owners, goods, trade nodes, relations, mission structure); no
descriptive game text. Usage: python3 tools/eu4/extract.py ["/path/to/eu4 info"]
(missions.json and decisions.json keep the requirement text for the parsers and are not committed)
"""
import csv, json, os, sys
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'eu4 info')
out = os.path.join(os.path.dirname(__file__), '..', 'data', 'eu4')
os.makedirs(out, exist_ok=True)
rd = lambda f: list(csv.DictReader(open(os.path.join(src, f), encoding='utf-8-sig')))
def num(s, d=0):
    try: return float(s)
    except (TypeError, ValueError): return d

prov = []
for r in rd('EU4 1444 provinces.csv'):
    prov.append({'id': int(r['province_id']), 'name': r['province_name'], 'area': r['state_area'], 'region': r['region'], 'sub': r['subcontinent'], 'cont': r['continent'],
      'own': r['owner_tag'] or None, 'ctrl': r['controller_tag'] or None, 'cores': [c for c in r['cores'].split(';') if c] if ';' in r['cores'] else [c.strip() for c in r['cores'].replace(',', ' ').split() if c.strip()],
      'claims': [c.strip() for c in r['claims'].replace(';', ' ').replace(',', ' ').split() if c.strip()],
      'd': [int(num(r['base_tax_ADM'])), int(num(r['base_production_DIP'])), int(num(r['base_manpower_MIL']))], 'rel': r['religion'], 'cul': r['culture'], 'g': r['trade_good'], 'node': r['trade_node'],
      'cot': int(num(r['center_of_trade_level'])), 'coast': r['coastal'] == 'Yes', 'hre': r['in_HRE'] == 'Yes', 'aut': num(r['local_autonomy']), 'city': r['colonized_city'] == 'Yes', 'natives': int(num(r['native_size']))})
json.dump(prov, open(os.path.join(out, 'provinces.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

cty = []
for r in rd('EU4 1444 countries.csv'):
    cty.append({'tag': r['tag'], 'name': r['country'], 'gov': r['government'], 'reforms': [x.strip() for x in r['government_reforms'].split('|') if x.strip()], 'rank': r['rank'],
      'capital': int(num(r['capital_id'], -1)), 'capitalName': r['capital'], 'culture': r['primary_culture'], 'rel': r['religion'], 'tech': r['technology_group'], 'ruler': r['ruler'],
      'stats': [int(num(r['ruler_ADM'])), int(num(r['ruler_DIP'])), int(num(r['ruler_MIL']))], 'dev': int(num(r['total_development'])), 'regs': int(num(r['starting_regiments'])), 'ships': int(num(r['starting_ships'])),
      'treasury': num(r['treasury']), 'prestige': num(r['prestige']), 'legitimacy': num(r['legitimacy']), 'stab': int(num(r['stability'])), 'gp': r['great_power'] == 'Yes',
      'overlord': r['overlord'] or None, 'subject': r['subject_type'] or None, 'hre': r['HRE_status'] or None, 'freeCity': r['free_city'] == 'Yes', 'eoc': r['emperor_of_china'] == 'Yes'})
json.dump(cty, open(os.path.join(out, 'countries.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

dip = [{'rel': r['relation'], 'type': r['subtype'], 'a': r['first_tag'], 'b': r['second_tag']} for r in rd('EU4 1444 diplomacy.csv')]
tru = [[r['country_a_tag'], r['country_b_tag']] for r in rd('EU4 1444 starting truces.csv')]
json.dump({'relations': dip, 'truces': tru}, open(os.path.join(out, 'diplomacy.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

# mission trees: structure, requirement and reward lines (mechanics), no descriptions
trees = {}
for r in rd('EU4 all missions.csv'):
    t = trees.setdefault(r['mission_tree'], [])
    t.append({'branch': r['branch'], 'title': r['mission'], 'col': int(num(r['column'], 1)), 'row': int(num(r['row'], 1)), 'pre': [p.strip() for p in r['prerequisites'].split('|') if p.strip()],
      'req': r['requirements'], 'rew': r['rewards'], 'avail': r['branch_available_if']})
bytag = {r['tag']: {'tree': r['wiki_mission_tree'], 'unique': r['unique_tree'] == 'Yes'} for r in rd('EU4 1444 mission tree by country.csv')}
json.dump({'trees': trees, 'byTag': bytag}, open(os.path.join(out, 'missions.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

dec = [{'region': r['region'], 'name': r['decision'], 'id': r['decision_id'], 'who': r['who_can_see_it (potential)'], 'req': r['requirements (allow)'], 'fx': r['effects']} for r in rd('EU4 formable nation decisions.csv')]
json.dump(dec, open(os.path.join(out, 'decisions.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(prov), 'provinces,', len(cty), 'countries,', len(dip), 'relations,', len(tru), 'truces,', sum(len(v) for v in trees.values()), 'missions in', len(trees), 'trees,', len(dec), 'decisions')
