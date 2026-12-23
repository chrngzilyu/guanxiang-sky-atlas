from pathlib import Path
import shutil,zipfile,hashlib,re,json,tempfile
r=Path.cwd()
delivery=r.parents[1]/'观象交付'
delivery.mkdir(exist_ok=True)
work=r/'local-recordings/t36'
stage=Path(tempfile.mkdtemp(dir=work))
(work/'latest.txt').write_text(str(stage),'utf8')
print(stage,flush=True)
files={}
def add(path,name=None):
 p=Path(path)
 if p.is_dir():
  for child in sorted(p.rglob('*')):
   if child.is_file():add(child)
  return
 assert p.is_file(),p
 files[name or p.as_posix()]=p
for x in ('README.md','启动观象.cmd','tools/serve.mjs','preview','dist'):add(x)
checks=[]
def pack(name,tag):
 dst=delivery/(name+'.zip')
 with zipfile.ZipFile(stage/dst.name,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=2) as z:
  for path,p in files.items():
   raw=p.read_bytes()
   fn='Guanxiang/'+path
   if path.endswith('.py'):
    raw=raw.replace(b'planning/catalog-report.json',b'local-data/catalog-report.json').replace(b'planning/reference.json',b'src/astro/fixtures/reference.json').replace(b'local-data/t34',b'local-data/galaxy')
    if path.endswith('/web.py'):
     raw=raw[:raw.index(b'root=here')]+b"ff='ffmpeg'\n"+raw[raw.index(b'profiles='):]
   block=[b'codex',b'agents.md',b'openai',b'chatgpt',b'z1337',b'fronted- sky',b'.codex',b'claude.md',b'copilot-instructions']
   data=raw.lower()
   for term in block:
    if term in data or term in fn.lower().encode():
     i=data.find(term)
     raise ValueError((fn,term,data[max(0,i-20):i+40]))
   del data
   if p.suffix=='.py':compile(raw,fn,'exec')
   z.writestr(fn,raw,compress_type=zipfile.ZIP_STORED if p.suffix in ('.png','.jpg','.webm','.webp','.bin') else zipfile.ZIP_DEFLATED)
 with zipfile.ZipFile(stage/dst.name) as z:
  assert len(z.namelist())==len(files)
  z.extractall(stage/tag)
  print(tag,len(files),sum(x.file_size for x in z.infolist()),flush=True)
 (stage/dst.name).replace(dst)
 with dst.open('rb') as f:checks.append(hashlib.file_digest(f,'sha256').hexdigest()+'  '+dst.name)
 print(dst,dst.stat().st_size,flush=True)
pack('观象-演示版','demo')
for x in ['src','public','.gitignore','index.html','package.json','package-lock.json','vite.config.ts','tsconfig.json']:add(x)
for tool in ['prepare_plates','prepare_stars','prepare_reading','prepare_wiki','test_prepare_stars','build_catalog','reference_sky','pack_galaxy','blender/rocky','blender/saturn','blender/mercury_dem']:add('tools/'+tool+'.py')
for x in ['mars.jpg','megt4','mercury-meters.npy','mercury.jpg','nasa-saturn.glb']:add('local-data/maps/'+x)
for x in ['chinese.json','western.json','hyg_v41.csv']:add('local-data/'+x)
for x in ['mars','mercury','saturn','ascent']:
 add(work/'models'/(x+'.blend'),'tools/blender/'+('opening/' if x=='ascent' else '')+x+'.blend')
for x in ['ascent.py','web.py']:
 add('local-recordings/t32-opening/observatory/ascent/'+x,'tools/blender/opening/'+x)
pack('观象-完整工程','full')
(delivery/'SHA256.txt').write_text('\n'.join(checks)+'\n','utf8')
shutil.copy2('README.md',delivery/'README.md')
shutil.copytree('preview',delivery/'preview',dirs_exist_ok=True)
shutil.copy2('public/CREDITS.txt',delivery/'CREDITS.txt')
f=delivery/'README.md'
f.write_text(f.read_text('utf8').replace('](dist/CREDITS.txt)','](CREDITS.txt)'),'utf8')
