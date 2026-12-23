"""Time WebGL frames with a synchronous read after the point-cloud pass while moving the actual sky, after warm-up."""
import json,sys,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
w=int(sys.argv[1])
rtx='rtx' in sys.argv
out=Path("local-recordings") / next((t for t in ("t34","t31") if t in sys.argv), "t28")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(channel="chrome",args=['--force_high_performance_gpu','--force-high-performance-gpu'] if rtx else [])
 page=b.new_page(viewport=dict(width=w,height=w*9//16))
 page.add_init_script("window.catalogueSize="+str(len(json.loads(Path("public/data/stars.json").read_text(encoding="utf8"))["stars"])))
 page.add_init_script("""window.times=[]
 window.pixel=new Uint8Array(4)
 const gl=WebGL2RenderingContext.prototype,draw=gl.drawArrays
 gl.drawArrays=function(type,start,n){
   const result=draw.apply(this,arguments)
   if(type===this.POINTS&&n===window.catalogueSize){
     this.readPixels(1,1,1,1,this.RGBA,this.UNSIGNED_BYTE,pixel)
     times.push(performance.now())
   }
   return result
 }""")
 page.goto("http://127.0.0.1:4173/")
 loc=page.locator
 loc('.guide').wait_for(state='attached')
 if loc('.overture button').is_visible(): loc('.overture button').click()
 loc('.guide').wait_for()
 result=page.evaluate("""()=>{
 const c=document.querySelector('.sky'),g=c.getContext('webgl2')
 return {gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),size:[c.width,c.height]}
 }""")
 result['chrome']=b.version
 print(result,flush=True)
 def run(name):
  page.mouse.move(w*.54,w*.28)
  page.mouse.down()
  data=page.evaluate("""async()=>{
    const c=document.querySelector('.sky')
    let start=performance.now()
    times.length=0
    return new Promise(resolve=>{
      function frame(){
       const s=(performance.now()-start)/1000
       if(s>=8){resolve(times.filter(t=>t>start+2000));return}
       if(document.querySelector('.details'))c.dispatchEvent(new WheelEvent('wheel',{deltaY:8*Math.sin(s*2)}))
       c.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,clientX:innerWidth*(.54+.12*Math.sin(s*1.3)),clientY:innerHeight*(.5+.095*Math.cos(s*1.7))}))
       requestAnimationFrame(frame)
      }
      frame()
    })
  }""")
  page.mouse.up()
  dt=[y-x for x,y in zip(data,data[1:])]
  result[name]=dict(frames=len(data),fps=round(1000/statistics.mean(dt),1),p95_ms=round(statistics.quantiles(dt,n=100)[94],2),max_ms=round(max(dt),2),over33ms=sum(t>1000/30 for t in dt))
  print(name,result[name],flush=True)
 run('nature')
 if 't34' in sys.argv:
  loc('[aria-label=复位]').click()
  loc('[type=datetime-local]').fill('2026-07-15T22:00')
  loc('.sky').dispatch_event('wheel',dict(deltaY=-5000))
  page.wait_for_timeout(1500)
  run('coreZoom')
 loc('[aria-label=复位]').click()
 page.get_by_text("现代星座",exact=True).click()
 run('modern')
 loc('[aria-label=复位]').click()
 page.get_by_text("中国星官",exact=True).click()
 run('chinese')
 loc('[aria-label=复位]').click()
 loc('[type=search]').fill("大熊座")
 page.keyboard.press("Enter")
 page.wait_for_timeout(1000)
 loc('.sky').dispatch_event('wheel',dict(deltaY=-5000))
 page.wait_for_timeout(400)
 assert '5.0°' in loc('.orientation small').inner_text()
 run('bearZoom')
 b.close()
 (out/('readback-'+str(w)+('-rtx' if rtx else '')+'.json')).write_text(json.dumps(result,indent=2))
