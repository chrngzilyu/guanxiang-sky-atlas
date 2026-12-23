"""Repeated 60s interactive headless Chrome frame interval sample. Launch the offline server first."""
import json,statistics,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
width=int(sys.argv[1]) if len(sys.argv)>1 else 1920
height=int(width*9/16)
runs=int(sys.argv[2]) if len(sys.argv)>2 else 3
eco='eco' in sys.argv
rtx='rtx' in sys.argv
record='record' in sys.argv
suffix=('-candidate' if 'candidate' in sys.argv else '')+('-rtx' if rtx else '')+('-record' if record else '')
out=Path('local-recordings')
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--force_high_performance_gpu','--force-high-performance-gpu'] if rtx else [])
    page=b.new_page(viewport=dict(width=width,height=height),record_video_dir=str(out/'bench') if record else None,record_video_size=dict(width=width,height=height) if record else None)
    def open_sky():
        page.goto('http://127.0.0.1:4173/' if 'candidate' in sys.argv else 'http://127.0.0.1:4175/')
        page.locator('.guide').wait_for()
        if page.locator('.intro').count():page.locator('.intro button').click()
        quality=page.locator('[aria-label="画质"]')
        if ('流畅' in quality.inner_text()) != eco:
            quality.click()
            page.wait_for_timeout(250)
    open_sky()
    result=dict(chrome=b.version,eco=eco,recording=record,mode='headless Chrome / rAF, 10s warm-up, 60s scripted interaction',**page.evaluate("""()=>{
      const c=document.querySelector('.sky'),gl=c.getContext('webgl2');
      return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      css:[innerWidth,innerHeight],pixels:[c.width,c.height]}
    }"""),runs=[])
    for n in range(runs):
        if n:open_sky()
        page.locator('[aria-label="复位"]').click()
        page.get_by_text('现代星座',exact=True).click()
        page.locator('.guide button').click()
        values=page.evaluate("""async()=>{
          const c=document.querySelector('.sky'),slider=document.querySelector('.scale input')
          const pointer=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:1,clientX:x,clientY:y}))
          const wheel=n=>c.dispatchEvent(new WheelEvent('wheel',{deltaY:n}))
          const key=(type)=>window.dispatchEvent(new KeyboardEvent(type,{code:'Space',key:' '}))
          const click=sel=>document.querySelector(sel).click()
          const time=Number(slider.value)
          function scrub(s,v){s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))}
          let start,prev,stage=-1,frames=[]
          return new Promise(resolve=>{
            function draw(t){
              if(!start)start=t
              const elapsed=(t-start)/1000-10
              if(elapsed>=0)frames.push([Math.round(elapsed*1000),t-prev])
              prev=t
              const next=elapsed<0?0:elapsed<15?1:elapsed<25?2:elapsed<35?3:elapsed<50?4:5
              if(next!==stage){
                if(next===1)pointer('pointerdown',600,500)
                if(next===2)pointer('pointerup',600,500)
                if(next===3)key('keydown')
                if(next===4){key('keyup');click('.guest')}
                if(next===5)click('.exit')
                stage=next
              }
              if(stage===0||stage===5)scrub(slider,time+Math.round(100*Math.sin(elapsed))*60000)
              if(stage===1)pointer('pointermove',600+200*Math.sin(elapsed),500+80*Math.cos(elapsed))
              if(stage===2)wheel(8*Math.sin(elapsed*1.73))
              if(stage===3)pointer('pointermove',innerWidth/2+280*Math.sin(elapsed),innerHeight/2)
              if(stage===4){let s=document.querySelector('.dawn input');if(s)scrub(s,.5+.5*Math.sin(elapsed))}
              if(elapsed<60)requestAnimationFrame(draw)
              else resolve(frames)
            }
            requestAnimationFrame(draw)
          })
        }""")
        dt=[d for _,d in values]
        rec=dict(fps=round(1000/statistics.mean(dt),2),median=round(statistics.median(dt),2),p95=round(statistics.quantiles(dt,n=100)[94],2),above33=sum(d>33 for d in dt),max_ms=round(max(dt),2),worst_at_ms=max(values,key=lambda pair:pair[1])[0])
        result['runs'].append(rec)
        print(result,flush=True)
        (out/('perf-'+str(width)+('-eco' if eco else '-standard')+suffix+'.json')).write_text(json.dumps(result,indent=2),encoding='utf8')
    page.context.close()
    b.close()
