"""Independent, geometric Alt/Az reference. Optional QA dependency: ephem 4.2.1."""
import csv, math, json
from pathlib import Path
import ephem
root=Path(__file__).resolve().parents[1]
with (root/'local-data/hyg_v41.csv').open(encoding='utf-8-sig') as f:
    rows={row['hip']:row for row in csv.DictReader(f) if row['hip'] in ['26451','27989']}
o=ephem.Observer()
o.lon='117.20'
o.lat='39.13'
o.elevation=0
o.pressure=0
results=[]
for utc in ['2026-12-21T15:00:00Z','2026-12-21T17:00:00Z']:
    o.date=utc[:-1].replace('T',' ').replace('-','/')
    for key in ['26451','27989','Moon','Jupiter']:
        if key in rows:
            star=ephem.FixedBody()
            star._epoch=ephem.J2000
            star._ra=ephem.hours(rows[key]['ra'])
            star._dec=ephem.degrees(rows[key]['dec'])
        else:
            star=getattr(ephem,key)()
        star.compute(o)
        results.append(dict(utc=utc,id=key,az=round(math.degrees(star.az),6),alt=round(math.degrees(star.alt),6)))
print(results)
(root/'src/astro/fixtures/reference.json').write_text(json.dumps(dict(ephem=ephem.__version__,results=results),indent=2),encoding='utf8')
