"""Fetch original FAL plates. Registration is calculated from our local star rays."""
import requests,json,time,concurrent.futures
from pathlib import Path
root='https://raw.githubusercontent.com/Stellarium/stellarium/9acc26e711d7740890181d564314e10c2b2e6ff5/skycultures/modern/'
dest=Path('public/plates')
dest.mkdir(exist_ok=True)
data=requests.get(root+'index.json',timeout=30).json()['constellations']
keep=[a['id'][-3:].replace('TrA','Tra') for a in data if 'image' in a]
out={}
def fetch(a):
 key=a['id'][-3:].replace('TrA','Tra')
 if key not in keep or 'image' not in a:return
 src=a['image']['file']
 path=dest/Path(src).name
 for i in range(4):
  try:
   if not path.exists():
    r=requests.get(root+src,timeout=30);r.raise_for_status()
    assert r.content.startswith(b'\x89PNG')
    path.write_bytes(r.content)
   out[key]=path.name
   return
  except Exception as e:print(e);time.sleep(1+i)
with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(fetch,data))
print(len(out),set(keep)-out.keys())
assert len(out)==85
anchors={a['id'][-3:].replace('TrA','Tra'):[[v['hip'],*v['pos']] for v in a['image']['anchors']] for a in data if a['id'][-3:].replace('TrA','Tra') in out}
Path('src/render/registration.json').write_text(json.dumps(anchors,indent=1))
Path('src/render/plates.json').write_text(json.dumps(out,sort_keys=True,indent=2))
sizes={key:int.from_bytes((dest/name).read_bytes()[16:20],'big') for key,name in out.items()}
Path('src/render/plateSizes.json').write_text(json.dumps(sizes,sort_keys=True,indent=2))
