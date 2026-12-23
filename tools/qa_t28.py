"""Offline reader, foreground, magnification and planetary entry checks."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys, json, math, re
url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out=Path('local-recordings/t28')
out.mkdir(parents=True,exist_ok=True)
errors=[]
report={}
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',args=['--force_high_performance_gpu','--force-high-performance-gpu'])
 page=b.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce',service_workers='block')
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith((url,'blob:')) else r.abort())
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.set_default_timeout(12000)
 loc=page.locator
 key=page.keyboard.press
 def shot(name):
  page.wait_for_timeout(260)
  page.screenshot(path=out/(name+'.png'))
  assert not errors,errors
 def find(name):
  loc('[type=search]').fill(name)
  key('Enter')
  loc('.details h2').wait_for()
 def zoom(fov):
  old=float(loc('.orientation small').inner_text().split('视野 ')[-1].split('°')[0])
  loc('.sky').dispatch_event('wheel',dict(deltaY=math.log(fov/old)*1000))
 page.goto(url)
 loc('.guide').wait_for()
 if loc('.intro').count():loc('.intro button').click()
 page.wait_for_timeout(550)
 shot('home')
 page.mouse.move(760,380);page.mouse.down();page.mouse.move(760,215,steps=7);page.mouse.up()
 shot('meadow')
 loc('[aria-label=复位]').click()
 page.get_by_text('现代星座',exact=True).click()
 shot('modern')
 loc('[aria-label=复位]').click()
 find('天狼星')
 zoom(5)
 shot('sirius5')
 loc('[aria-label=复位]').click()
 find('大熊座')
 shot('bear')
 zoom(5)
 shot('bear5')
 loc('[aria-label=星尘虚影]').click()
 shot('sky5')
 key('Escape')
 loc('[aria-label=复位]').click()
 find('参宿四')
 for w,h in [(1024,600),(1280,720),(1366,768),(1536,864),(1920,1080),(2560,1440)]:
  page.set_viewport_size(dict(width=w,height=h))
  shot('reader-'+str(w))
  loc('.wiki-more summary').click()
  result=page.evaluate("""()=>{
   const rect=s=>document.querySelector(s).getBoundingClientRect()
   const d=rect('.details'), f=rect('footer'), l=rect('.location'), t=rect('.folio-tools'), r=rect('.folio-scroll')
   return {gap:f.top-d.bottom,location:l.top-d.bottom,body:r.height,tools:d.bottom-t.bottom,
    nav:rect('.actions').left-rect('nav').right,brand:rect('nav').left-rect('.brand svg').right,
    overflow:document.querySelector('.details').scrollWidth-document.querySelector('.details').clientWidth}
  }""")
  print(w,result,flush=True)
  report[w]=result
  loc('.wiki-more summary').click()
  assert result['gap']>=10 and result['location']>=10 and result['body']>100 and result['tools']>=0 and result['nav']>=-1 and result['overflow']<2
 page.set_viewport_size(dict(width=1366,height=768))
 loc('.wiki-more summary').click()
 loc('.folio-scroll').evaluate('e=>e.scrollTop=167')
 loc('.folio-tools .story').click()
 loc('.orbit').wait_for()
 key('Escape')
 assert loc('.wiki-more').evaluate('e=>e.open')
 assert loc('.folio-scroll').evaluate('e=>e.scrollTop')==167
 loc('.folio-tabs button').nth(1).click()
 shot('notes')
 loc('.folio-tabs button').last.click()
 assert '视星等' in loc('.observations').inner_text()
 shot('data')
 loc('.affiliation button').first.click()
 shot('hunter')
 key('Escape')
 loc('.solar-entry').click()
 assert loc('.strip button').count()==10
 assert loc('.orbit h1').inner_text()=='土星'
 for button in loc('.strip button').all():
  button.click()
  loc('.orbit[data-status=ready]').wait_for()
  assert loc('.orbit h1').inner_text()==button.inner_text()
  if button.inner_text()=='土星':shot('saturn')
 key('Escape')
 assert loc('.solar-entry').evaluate("e=>e===document.activeElement")
 assert not errors,errors
 b.close()
(out/'layout.json').write_text(json.dumps(report,indent=2))
