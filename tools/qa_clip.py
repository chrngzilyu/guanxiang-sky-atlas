"""Look for false projections by isolating the chart layer over a full azimuth sweep."""
import sys,json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out=Path('local-recordings/t36')/sys.argv[2]
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce')
 p.set_default_timeout(12000)
 p.on('pageerror',lambda e:print('error',e,flush=True))
 p.on('console',lambda m:print(m.text[:300]) if m.type=='error' else None)
 p.add_init_script("""{
   const g=WebGL2RenderingContext.prototype,old=g.shaderSource;
   g.shaderSource=function(shader,source){
     if(source.includes("float sparks(")){
       source=""+source.replace("uniform mat3 toWorld;","uniform mat3 toWorld,eye;")
       .replace("gl_FragColor=vec4(light","if((transpose(eye)*toWorld*normalize(dir)).z>.88){gl_FragColor=vec4(1.,0.,1.,1.);return;} gl_FragColor=vec4(light");
       window.tagged=true
     }
     old.call(this,shader,source)
   }
 }""")
 p.goto(url)
 p.locator('.guide').wait_for(state='attached')
 p.get_by_title("地点、时区",exact=False).first.click()
 p.locator('[aria-label="地面"]').select_option("hidden")
 p.keyboard.press("Escape")
 p.locator('.sky').dispatch_event('wheel',dict(deltaY=5500))
 p.wait_for_timeout(500)
 import numpy as np,io
 from PIL import Image
 report=[]
 for layer in ['中国星官','现代星座']:
    p.get_by_text(layer,exact=True).first.click()
    p.wait_for_timeout(1100)
    for i in range(18):
       p.mouse.move(550,320)
       p.mouse.down()
       p.mouse.move(643,316,steps=2)
       p.mouse.up()
       p.wait_for_timeout(105)
       buf=p.screenshot()
       img=np.array(Image.open(io.BytesIO(buf)))
       n=int(((img[:,:,0]>220)&(img[:,:,1]<105)&(img[:,:,2]>210)).sum())
       if n>100000 or i==1:(out/f"{len(report)}.png").write_bytes(buf)
       report.append(n)
    assert p.evaluate("window.tagged")
    print(layer,report[-18:],flush=True)
 (out/'pixels.json').write_text(json.dumps(report))
 b.close()
 if sys.argv[2].startswith('fixed'):assert not any(report)
