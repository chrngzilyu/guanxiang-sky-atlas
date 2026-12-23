"""Check visible star cores against two actual line endpoints in Chrome screenshots."""
from playwright.sync_api import sync_playwright
from PIL import Image
from pathlib import Path
from io import BytesIO
import math,json,sys
out=Path('local-recordings')
out.mkdir(exist_ok=True)
rows=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    page=b.new_page(viewport=dict(width=1920,height=1080))
    page.set_default_timeout(4000)
    page.add_init_script("""let proto=CanvasRenderingContext2D.prototype;
    window.ends=[];window.labels={};
    for(const op of ['clearRect','moveTo','lineTo','fillText']){
      const orig=proto[op]
      proto[op]=function(...args){
        if(this.canvas.classList.contains('ink')){
          if(op==='clearRect'){window.ends=[];window.labels={}}
          else if(op==='fillText'){window.labels[args[0]]=args.slice(1)}
          else if(!this.getLineDash().length)window.ends.push(args)
        }
        return orig.apply(this,args)
      }
    }
    const ops=new WeakMap()
    for (const key of ['moveTo','lineTo']){
      const original=Path2D.prototype[key]
      Path2D.prototype[key]=function(...xy){
        if(!ops.has(this))ops.set(this,[])
        ops.get(this).push(xy)
        return original.apply(this,xy)
      }
    }
    const stroke=proto.stroke
    proto.stroke=function(path){
      if(this.canvas.classList.contains('ink')&&ops.has(path)&&!this.getLineDash().length)window.ends.push(...ops.get(path))
      return stroke.apply(this,arguments)
    }""")
    page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4175/')
    page.locator('.guide').wait_for(state='attached')
    if page.locator('.overture button').is_visible(): page.locator('.overture button').click()
    page.locator('.guide').wait_for()
    page.get_by_text('现代星座',exact=True).click()
    page.locator('.guide button').click()
    page.mouse.move(100,90)
    for target,offset in [('天关',23),('参宿四',23)]:
        page.locator('input[type=search]').fill(target)
        page.keyboard.press('Enter')
        for fov in [25,55,90,135,179]:
            text=page.locator('.orientation small').inner_text()
            old=float(text.split('视野 ')[-1].split('°')[0])
            page.locator('.sky').dispatch_event('wheel',dict(deltaY=math.log(fov/old)*1000))
            page.wait_for_timeout(180)
            for dx in [0,60]:
                if dx:
                    page.mouse.move(890,560);page.mouse.down();page.mouse.move(950,600,steps=5);page.mouse.up()
                    page.mouse.move(100,90);page.wait_for_timeout(2150)
                point,ends=page.evaluate('t=>[labels[t],ends]',target)
                sx,sy=point[0]-offset,point[1]-4
                endpoint=min(ends,key=lambda p:math.dist((sx,sy),p))
                im=Image.open(BytesIO(page.screenshot())).convert('RGB')
                near=[(x,y) for x in range(round(sx)-3,round(sx)+4) for y in range(round(sy)-3,round(sy)+4)]
                # A saturated core spans several equally bright pixels. Use its centroid.
                peak=max(sum(im.getpixel(p)) for p in near)
                core=[p for p in near if sum(im.getpixel(p))==peak]
                pixel=[sum(p[axis] for p in core)/len(core) for axis in range(2)]
                distance=math.dist((sx,sy),endpoint)
                center_error=math.dist((sx,sy),(pixel[0]+.5,pixel[1]+.5))
                rows.append(dict(star=target,field=fov,drag=dx,endpoint=round(distance,3),core=round(center_error,3)))
                if dx: page.locator('text=居中').click()
    b.close()
print(rows)
(out/'alignment.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
assert all(r['core']<=2 and r['endpoint']<=2 for r in rows)
