from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
url=sys.argv[1]
out=Path('local-recordings/t36')/sys.argv[2]
out.mkdir(exist_ok=True,parents=True)
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome")
 p=b.new_page(viewport=dict(width=1920,height=1080),service_workers='block')
 p.set_default_timeout(9500)
 def local(r):
    if r.request.url.startswith((url,'blob:','data:')):r.continue_()
    else:
        errors.append(r.request.url)
        r.abort()
 p.route('**/*',local)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
 p.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
 loc=p.locator
 key=p.keyboard.press
 wait=p.wait_for_timeout
 def shot(name):
    wait(700)
    p.screenshot(path=out/(name+'.jpg'),quality=92)
    print(name,errors,flush=True)
 def click(text):p.get_by_text(text,exact=True).first.click()
 p.goto(url)
 loc('.overture button').first.wait_for()
 loc('.overture button').first.click()
 loc('.guide').wait_for()
 p.mouse.move(170,165)
 wait(900)
 shot('sky')
 click('中国星官')
 loc('input[type=search]').fill('白虎')
 key('Enter')
 wait(1200)
 shot('tiger')
 key('Escape')
 loc('input[type=search]').fill('天关')
 key('Enter')
 loc('.details').wait_for()
 assert '26451' in loc('.details').inner_text()
 shot('star')
 key('Escape')
 loc('[aria-label=太阳系三维特写]').click()
 for x in ['土星','火星','水星','月球']:
    loc('.strip button:text-is("'+x+'")').click()
    loc('[aria-label=天体特写][data-status=ready]').wait_for()
    if x=='土星':shot('saturn')
 key('Escape')
 loc('.chapters > button').first.click()
 loc('.chapters .results button').first.click()
 wait(1000)
 shot('guest')
 key('Escape')
 loc('.chapters > button').last.click()
 loc('.chapters .results button').filter(has_text='行星逆行').click()
 wait(500)
 shot('lab')
 key('Escape')
 loc('.chapters > button').last.click()
 loc('.chapters .results button').filter(has_text='个人星空').click()
 with p.expect_download() as dl:loc('.archive .export').click()
 from PIL import Image
 assert Image.open(dl.value.path()).size==(1600,1600)
 print('Poster OK',errors)
 b.close()
 (out/'errors.json').write_text(json.dumps(errors))
 assert not errors
