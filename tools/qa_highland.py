from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
out=Path('local-recordings/t28')
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out.mkdir(exist_ok=True,parents=True)
errors=[]
def block_external(r):
 if r.request.url.startswith(url):r.continue_()
 else:errors.append(r.request.url);r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 a=b.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce')
 a.set_default_timeout(8000)
 a.on('pageerror',lambda e:errors.append(str(e)))
 a.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 a.route('**/*',block_external)
 a.goto(url)
 loc=a.locator
 wait=a.wait_for_timeout
 click=lambda s:loc(s).first.click()
 key=a.keyboard.press
 loc('.guide').wait_for()
 if loc('.intro').count():click('.intro button')
 def shot(n,d=660):
  wait(d);a.screenshot(path=out/(n+'.png'))
 def openitem(i,n):
  loc('.chapters>button').nth(i).click()
  loc('.chapters section button').nth(n).click()
 def search(name):
  loc('.search input').fill(name)
  key('Enter')
 shot('home',1500)
 a.mouse.move(1111,450);a.mouse.down();a.mouse.move(1111,292,steps=8);a.mouse.up()
 shot('ground')
 a.mouse.wheel(0,1300)
 shot('wide')
 assert '180.0°' in loc('.orientation small').inner_text()
 click('[aria-label=复位]')
 a.emulate_media(reduced_motion='no-preference')
 search('朱雀')
 wait(115)
 a.mouse.move(835,380);a.mouse.down();a.mouse.move(864,380,steps=2)
 wait(90)
 field=loc('.orientation small').inner_text().split('视野')[-1]
 wait(700)
 assert loc('.orientation small').inner_text().split('视野')[-1]==field,field
 a.mouse.up();key('Escape')
 click('[aria-label=复位]')
 a.emulate_media(reduced_motion='reduce')
 for name in ['朱雀','白虎','波江座','羽林军','武仙座','天津','鲸鱼座','飞马座','长蛇座','螣蛇']:
  search(name);shot(name,900);key('Escape')
 assert not errors,errors
 print('Passed',url)
 b.close()