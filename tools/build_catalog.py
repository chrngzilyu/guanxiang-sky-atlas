"""Rebuild the offline HYG subset, culture paths, and reproducible QA report."""
from pathlib import Path
import csv, re
import json
from prepare_stars import convert

base = Path(__file__).resolve().parents[1]
local = base / 'local-data'
out = base / 'public/data'
out.mkdir(exist_ok=True, parents=True)
hyg = local / 'hyg_v41.csv'
cultures = [local / (key+'.json') for key in ['chinese','western']]
data = convert(hyg, cultures)
groups = {}
anchors = set()
for filename in cultures:
    for group in json.loads(filename.read_text('utf8'))['constellations']:
        hips = list(dict.fromkeys(i for line in group.get('lines',[]) for i in line if type(i) is int))
        anchors.update(hips)
        name = group['common_name']
        groups[group['id']] = dict(name=name.get('native') or name['english'], hips=hips)
groups['CON chinese 027']['name']='星宿'
data['groups'] = groups
data['edges']=json.loads(cultures[1].read_text('utf8'))['edges']
stars = {s['hip']:s for s in data['stars'] if s['hip']}
# Use the explicit HIP names in the Chinese index. Never infer numbers from drawing order.
chinese = json.loads(cultures[0].read_text('utf8'))
translations = {g['common_name']['english']:g['common_name']['native']
                for g in chinese['constellations'] if g['common_name'].get('native')}
translations['Star']='星宿'
digits='零一二三四五六七八九'
def ordinal(roman):
    values = dict(I=1,V=5,X=10,L=50,C=100)
    total = prev = 0
    for c in reversed(roman):
        v=values[c]
        total += v if v>=prev else -v
        prev=v
    if total < 10: return digits[total]
    return (digits[total//10] if total >= 20 else '')+'十'+(digits[total%10] if total%10 else '')
for key, entries in chinese['common_names'].items():
    if not key.startswith('HIP '): continue
    star = stars.get(int(key[4:]))
    if not star: continue
    for entry in entries:
        m=re.fullmatch(r'(.+?)( Added)?(?: ([IVXLC]+))?', entry.get('english',''))
        if m and m[1] in translations:
            star['cn']=translations[m[1]]+('增' if m[2] else '')+(ordinal(m[3]) if m[3] else '')
            break
print('Chinese names',sum('cn' in s for s in stars.values()))
samples = {}
with hyg.open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        hip = int(row['hip'] or 0)
        if hip in [26451,21421,27989,24436,11767,91262,97649,80763,17702,32349]:
            star = stars[hip]
            assert star['id']=='hip:'+str(hip)
            assert star['raDeg']==float(row['ra'])*15 and star['decDeg']==float(row['dec'])
            assert star['mag']==float(row['mag']) and star['distPc']==float(row['dist'])
            samples[hip]=star['name']
assert len(samples)==10
report = dict(data['report'], matched=len(anchors.intersection(stars)), requested=len(anchors),
              samples=samples, retainedDim=sum(s['mag']>6.5 for s in data['stars']),
              truncated=[k for k,g in groups.items() if set(g['hips'])-stars.keys()])
(base/'local-data/catalog-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
(out/'stars.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(data['stars']),len(data['paths']),report['matched'],report['requested'],report['truncated'])
