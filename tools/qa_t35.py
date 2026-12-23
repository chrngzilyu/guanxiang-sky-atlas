"""Inspect artwork and sample actual WebGL draws on a local production build."""
import json, sys, math
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('local-recordings/t35')
out.mkdir(parents=True,exist_ok=True)
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
errors=[]
report={'errors':errors}
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':1600,'height':900})
    def local(r):
        if r.request.url.startswith(url): r.continue_()
        else:
            errors.append(r.request.url)
            r.abort()
    page.route('**/*',local)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:500]) if m.type=='error' else None)
    page.on('response',lambda r: errors.append(r.url) if r.status>=400 else None)
    page.add_init_script("""{
      const p=WebGL2RenderingContext.prototype,draw=p.drawArrays
      window.frames35=[]
      p.drawArrays=function(){
        if(this.canvas.matches('.sky') && arguments[0]===this.POINTS && arguments[2]>3000){
          const t=performance.now()
          if(!frames35.length || t-frames35.at(-1)>4)frames35.push(t)
        }
        return draw.apply(this,arguments)
      }
    }""")
    page.goto(url)
    loc=page.locator
    loc('.guide').wait_for(state='attached')
    if loc('.overture button').is_visible(): loc('.overture button').click()
    loc('.guide').wait_for()
    page.mouse.move(113,95)
    wait=page.wait_for_timeout
    def shot(name):
        wait(1250)
        page.screenshot(path=out/(name+'.jpg'),quality=94)
        print(name,loc('.orientation').inner_text()[:90],errors[:1],flush=True)
    def sample(name):
        page.evaluate('frames35=[]')
        wait(2500)
        f=page.evaluate('frames35')
        if len(f)>1:report[name]=round(1000*(len(f)-1)/(f[-1]-f[0]),2)
    page.get_by_text('中国星官',exact=True).first.click()
    shot('sky')
    sample('star chart')
    for name in ['北斗','青龙','白虎','织女','朱雀','紫微垣','猎户座','船帆座','巨蛇座']:
        loc('input[type=search]').fill(name)
        page.keyboard.press('Enter')
        shot(name)
        if name=='织女':sample('selected')
        page.keyboard.press('Escape')
    page.set_viewport_size({'width':2560, 'height':1440})
    page.get_by_text('中国星官',exact=True).first.click()
    loc('[aria-label="复位"]').click()
    page.get_by_text('中国星官',exact=True).first.click()
    wait(1300)
    sample('2560 chart')
    page.mouse.move(1140,660)
    page.mouse.down()
    page.evaluate('frames35=[]')
    page.mouse.move(1760,720,steps=110)
    page.mouse.up()
    f=page.evaluate('frames35')
    if len(f)>1: report['2560 drag']=round(1000*(len(f)-1)/(f[-1]-f[0]),2)
    loc('input[type=search]').fill('白虎')
    page.keyboard.press('Enter')
    wait(1100)
    sample('2560 selected')
    browser.close()
(out/'checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
assert not errors
