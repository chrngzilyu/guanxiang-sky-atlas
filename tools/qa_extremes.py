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
   window.capture={};window.over=0;window.probe=false;
   const g=WebGL2RenderingContext.prototype,old=g.drawElements,clean=g.clear;
   g.clear=function(){window.capture={};return clean.apply(this,arguments)}
   g.drawElements=function(...args){
     const program=this.getParameter(this.CURRENT_PROGRAM)
     if(!window.probe || !this.getUniformLocation(program,'strength'))return old.apply(this,args)
     const get=k=>this.getUniform(program,this.getUniformLocation(program,k))
     const mat=get('modelViewMatrix')
     const mesh=this.getBufferParameter(this.ARRAY_BUFFER,this.BUFFER_SIZE)
     const sb=this.getVertexAttrib(this.getAttribLocation(program,'position'),this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)
     const prev=this.getParameter(this.ARRAY_BUFFER_BINDING)
     this.bindBuffer(this.ARRAY_BUFFER,sb)
     let data=new Float32Array(this.getBufferParameter(this.ARRAY_BUFFER,this.BUFFER_SIZE)/4)
     this.getBufferSubData(this.ARRAY_BUFFER,0,data)
     this.bindBuffer(this.ARRAY_BUFFER,prev)
     let near=1,amax=0
     for(let i=0;i<data.length;i+=3){
       const x=data[i],y=data[i+1],z=data[i+2]
       const d=(mat[2]*x+mat[6]*y+mat[10]*z)/Math.hypot(x,y,z)
       near=Math.min(near,1-d)
     }
     if(near<.002)window.capture[get('phase')]=near
     return old.apply(this,args)
   }
 }""")
 p.goto(url)
 p.locator('.guide').wait_for(state='attached')
 def wheel(amount):p.locator('.sky').dispatch_event('wheel',dict(deltaY=amount))
 def shot(name):p.screenshot(path=out/(name+'.jpg'),quality=94)
 def pan(dx,dy=0):
    p.mouse.move(550,320)
    p.mouse.down()
    p.mouse.move(550+dx,320+dy,steps=2)
    p.mouse.up()
    p.wait_for_timeout(85)
 p.locator('[type=datetime-local]').fill('2026-07-15T22:00')
 p.locator('[aria-label=隐藏界面]').click()
 wheel(-5500)
 p.wait_for_timeout(1400)
 shot('zoom')
 for i in range(3):
    pan(425,125)
    shot('zoom'+str(i))
 p.keyboard.press('h')
 p.locator('[aria-label=复位]').click()
 wheel(5500)
 p.wait_for_timeout(480)
 shot('wide')
 report=[]
 for j,layer in enumerate(['中国星官','现代星座']):
    p.get_by_text(layer,exact=True).first.click()
    p.wait_for_timeout(1200)
    p.evaluate('window.probe=true')
    for i in range(14):
       pan(93)
       c=p.evaluate('window.capture')
       report.append([j,i,c])
       if i in (0,4,9) or c:shot(str(j)+'-'+str(i))
    p.evaluate('window.probe=false')
 print('singular',[(j,i,round(min(c.values()),6)) for j,i,c in report if c])
 (out/'report.json').write_text(json.dumps(report))
 b.close()
