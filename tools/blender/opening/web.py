"""Consume completed Blender frames, feed both transparent VP9 encoders, validate alpha."""
import subprocess as sp,time,sys
from pathlib import Path
from PIL import Image
import numpy as np
here=Path(__file__).resolve().parent
ff='ffmpeg'
profiles=[('armillary-4k',3840,25),('armillary',2560,26)]
def encode():
    cmd=[ff,'-loglevel','error','-y','-threads','4','-f','image2pipe','-framerate','30','-c:v','png','-i','-']
    for name,w,q in profiles:
        cmd+=['-map','0:v','-vf',f'scale={w}:-2:flags=lanczos','-an','-pix_fmt','yuva420p','-c:v','libvpx-vp9','-auto-alt-ref','0','-crf',str(q),'-b:v','0','-row-mt','1','-tile-columns','2','-threads','8','-speed','4','-g','30',here/(name+'.webm')]
    with sp.Popen(cmd,stdin=sp.PIPE) as pipe:
        for f in range(1,361):
            path=here/'frames'/f'{f:04d}.png'
            for attempt in range(600):
                if path.exists() and path.stat().st_size>512:
                    with path.open('rb') as h:
                        h.seek(-8,2)
                        if h.read(4)==b'IEND':break
                time.sleep(.5)
            else:raise RuntimeError(f'Frame {f} incomplete')
            with Image.open(path) as im:
                assert im.mode=='RGBA' and im.size==(3840,2160)
                im.verify()
            pipe.stdin.write(path.read_bytes())
            if f%15==0:print(f,flush=True)
        pipe.stdin.close()
        assert pipe.wait()==0
def verify():
    for name,w,q in profiles:
        path=here/(name+'.webm')
        stats=sp.check_output([ff,'-v','error','-c:v','libvpx-vp9','-i',path,'-vf','alphaextract,scale=160:90:flags=area','-pix_fmt','gray','-f','rawvideo','-'])
        a=np.frombuffer(stats,np.uint8).reshape(360,90,160)
        assert a[0].mean()>200 and a[199].min()<6 and a[199].max()>249
        assert a[300:,44:46,79:81].max()<6 and a[-1].max()<6
        print(name,path.stat().st_size,'first clear',1+next(i for i in range(360) if a[i].max()<6),
              'coverage',[(i,round(float(a[i-1].mean()/255),3)) for i in (1,120,200,300,319,333,340,350,360)],flush=True)
if __name__=='__main__':
    if sys.argv[-1]!='verify':encode()
    verify()
