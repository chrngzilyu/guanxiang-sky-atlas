from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import subprocess as sp,sys,tempfile,shutil,hashlib,os
r=Path.cwd()
work=r/'local-recordings/t36'
stage=Path((work/'latest.txt').read_text('utf8'))
full=stage/'full/Guanxiang'
demo=stage/'demo/Guanxiang'
def web(root,port,script,name):
 with sp.Popen(['node','tools/serve.mjs',str(port)],cwd=root,stdout=sp.PIPE) as proc:
    try:
        line=proc.stdout.readline()
        assert str(port).encode() in line,line
        sp.run([sys.executable,'-X','utf8','tools/'+script+'.py',f'http://127.0.0.1:{port}/',name],check=True,timeout=110)
    finally:proc.terminate()
def dev():
 with tempfile.TemporaryDirectory(prefix='guanxiang-check-') as folder:
    dst=Path(folder)/'Guanxiang'
    shutil.copytree(full,dst,ignore=shutil.ignore_patterns('dist','*.blend','local-data'))
    for options in (['ci','--no-audit','--no-fund','--prefer-offline'],['run','typecheck'],['test'],['run','build']):
        res=sp.run([shutil.which('npm.cmd'),*options],cwd=dst,capture_output=True,timeout=100)
        (work/(options[-1]+'.log')).write_bytes(res.stdout+res.stderr)
        if res.returncode:print((res.stdout+res.stderr).decode('utf8','replace')[-1300:])
        res.check_returncode()
        print('OK',options,flush=True)
    def sums(root):
        return {p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).digest() for p in root.rglob('*') if p.is_file()}
    assert sums(dst/'dist')==sums(demo/'dist')==sums(full/'dist')
    print('identical rebuild',flush=True)
    sp.run([sys.executable,'-B','tools/test_prepare_stars.py'],cwd=dst,check=True)
def browser():
 web(demo,4283,'qa_delivery','demo-qa')
 web(full,4284,'qa_clip','fixed-full')
with ThreadPoolExecutor(2) as pool:
 jobs=[pool.submit(f) for f in [dev,browser]]
 for job in jobs:job.result()
print('PASS',flush=True)
