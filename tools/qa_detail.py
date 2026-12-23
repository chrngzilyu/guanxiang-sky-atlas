"""Playwright on built files, instrument live WebGL resources during repeat visits."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4175/'
out=Path('local-recordings')
out.mkdir(exist_ok=True)
report={'runs':[],'errors':[]}
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 for w,h in [(1366,768),(1920,1080)]:
  a=b.new_page(service_workers='block',viewport=dict(width=w,height=h),reduced_motion='reduce' if w==1366 else 'no-preference')
  a.set_default_timeout(5500)
  a.on('pageerror',lambda e:report['errors'].append(str(e)))
  a.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text else None)
  def route(r):
   if r.request.url.startswith(url):r.continue_()
   else:report['errors'].append(r.request.url);r.abort()
  a.route('**/*',route)
  a.add_init_script("""window.live={};for(let t of ['Texture','Buffer','Program']){
    let p=WebGL2RenderingContext.prototype, c=p['create'+t],d=p['delete'+t]
    live[t]=0
    p['create'+t]=function(...args){live[t]++;return c.apply(this,args)}
    p['delete'+t]=function(...args){if(args[0])live[t]--;return d.apply(this,args)}
  }""")
  a.goto(url)
  loc=a.locator
  click=lambda q:loc(q).click()
  key=a.keyboard.press
  wait=a.wait_for_timeout
  def find(s):
   loc('input[type=search]').fill(s)
   key('Enter')
  loc('.guide').wait_for(state='attached')
  if loc('.overture button').is_visible(): loc('.overture button').click()
  loc('.guide').wait_for()
  find('太阳')
  click('text=找升起时刻')
  assert loc('text=向下查看').count()==0
  click('[aria-label=复位]')
  find('岁星')
  click('text=追踪')
  click('text=轨迹 ±2h')
  wait(120)
  def state():return [loc(s).inner_text() for s in ['.details','.location','.orientation']]
  orig=state()
  a.mouse.dblclick(w//2,h//2)
  loc('.orbit').wait_for()
  for k in ['木星','月球','土星','太阳','水星','金星','地球','火星','天王星','海王星']:
   click('.strip button:text("'+k+'")')
   loc('.orbit[data-status="ready"]').wait_for()
   assert loc('.orbit h1').inner_text()==k and not loc('.credit').count()
   assert loc('.orbit .solar-reader h3').count()==3
   assert loc('.orbit article').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
   wait(150)
   a.screenshot(path=out/f'{k}-{w}.jpg',quality=94)
  a.mouse.move(w*.6,h*.5);a.mouse.down();a.mouse.move(w*.7,h*.4,steps=4);a.mouse.up()
  a.mouse.wheel(0,-250);wait(150)
  assert '1.3' in loc('.spin').inner_text()
  key('Escape');loc('.details').wait_for()
  assert orig==state()
  a.reload();loc('.guide').wait_for()
  a.route('**/moon.jpg',lambda r:r.abort('failed'),times=1)
  click('.location .place button:has-text("地球")');click('.strip button:text("月球")')
  click('text=重试贴图')
  loc('.orbit[data-status="ready"]').wait_for()
  a.route('**/saturn.glb',lambda r:r.abort('failed'),times=1)
  click('.strip button:text("土星")')
  click('text=重试贴图')
  loc('.orbit[data-status="ready"]').wait_for()
  key('Escape')
  find('参宿四')
  click('.folio-tools .story')
  loc('.orbit h1:text("参宿四")').wait_for()
  key('ArrowRight');key('ArrowUp');key('=')
  assert '1.1' in loc('.spin').inner_text()
  click('.spin button:text("复位")');wait(180)
  assert '1.0' in loc('.spin').inner_text()
  a.screenshot(path=out/f'参宿四-{w}.jpg',quality=95)
  key('Escape')
  find('天关')
  wait(300)
  samples=[]
  for i in range(21 if w==1366 else 2):
   click('.guest');loc('.dawn input').fill('0.66');key('Escape')
   click('.location .place button:has-text("地球")')
   loc('.orbit[data-status="ready"]').wait_for()
   wait(65);key('Escape');loc('.details').wait_for();wait(65)
   samples.append(a.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(live))))'))
  assert samples[0]==samples[-1],samples
  report['runs'].append(dict(width=w,cycles=len(samples)-1,resources=samples,targets=10,star=True,modelRetry=True,textureRetry=True))
  a.close()
 b.close()
 print(report,flush=True)
 (out/'detail.json').write_text(json.dumps(report,indent=2))
 assert not report['errors']
