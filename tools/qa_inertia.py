"""Measure the actual sky bearing and the rotation matrices sent to WebGL."""
import json, math, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173/'
out = Path('local-recordings/t31')
out.mkdir(exist_ok=True, parents=True)
errors = []
report = {'url': url, 'errors': errors}

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1520, 'height': 900}, reduced_motion='no-preference')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    def route(r):
        if r.request.url.startswith(url):
            r.continue_()
        else:
            errors.append(r.request.url)
            r.abort()
    page.route('**/*', route)
    page.set_default_timeout(9000)
    page.add_init_script("""{
      const p=WebGL2RenderingContext.prototype, old=p.getUniformLocation,
        matrix=p.uniformMatrix4fv, draw=p.drawArrays, views=new WeakSet()
      p.getUniformLocation=function(program,key){
        const u=old.apply(this,arguments)
        if(u && key==='modelViewMatrix')views.add(u)
        return u
      }
      p.uniformMatrix4fv=function(u,tr,m){
        if(views.has(u)){
          this.lastView=Array.from(m)
          if(this.canvas.matches('.sky') && Math.abs(m[14]+10)<.001)window.bodyView=this.lastView
        }
        return matrix.apply(this,arguments)
      }
      p.drawArrays=function(mode,first,n){
        if(this.canvas.matches('.theatre canvas') && mode===this.LINE_STRIP && n===181)
          window.orbitView=this.lastView
        return draw.apply(this,arguments)
      }
    }""")
    page.goto(url)
    loc, wait, mouse = page.locator, page.wait_for_timeout, page.mouse
    loc('.guide').wait_for(state='attached')
    if loc('.overture button').is_visible(): loc('.overture button').click()
    loc('.guide').wait_for()
    wait(650)
    def read(kind):
        if kind == 'sky':
            return float(re.search(r'方位 ([.0-9]+)',loc('.orientation').inner_text())[1])
        m = page.evaluate('window.' + kind + 'View')
        assert m, kind
        # ZXY body rotation, XYZ reference orbit. Use a horizontal flick only.
        return math.degrees(math.atan2(-m[2],m[10]) if kind == 'body' else math.atan2(m[8],m[0]))
    def flick(x,y,hold=0):
        mouse.move(x,y)
        mouse.down()
        mouse.move(x+180,y,steps=12)
        if hold:
            wait(hold)
        mouse.up()
    def trace(kind,name,x,y):
        flick(x,y)
        start = page.evaluate('performance.now()')
        samples = []
        for ms in [0,200,500,1000,2000,2500,2800,3800,4100]:
            wait(max(0,ms-(page.evaluate('performance.now()')-start)))
            angle = read(kind)
            if not samples:
                initial = angle
            samples.append(round((angle-initial+180)%360-180,3))
        report[name] = samples
        print(name, samples, flush=True)
        assert abs(samples[3])>abs(samples[2])>abs(samples[1])>1
        assert abs(samples[-1]-samples[-2])<0.01
        assert abs(samples[-1]-samples[3])>0.3
    def stopped(kind,name):
        wait(100)
        a = read(kind)
        wait(350)
        b = read(kind)
        report[name] = abs(b-a)
        assert abs(b-a)<0.01, (name,a,b)

    report['ms'] = [0,200,500,1000,2000,2500,2800,3800,4100]
    trace('sky','方位角',700,430)
    flick(690,430)
    wait(160)
    mouse.down()
    stopped('sky','按住星空')
    mouse.up()
    loc('.solar-entry').click()
    loc('.strip button:text("地球")').click()
    loc('.orbit[data-status="ready"]').wait_for()
    wait(250)
    trace('body','地球',840,450)
    flick(840,450)
    wait(150)
    mouse.down()
    stopped('body','按住模型')
    mouse.up()
    flick(840,450,200)
    stopped('body','停稳再松手')
    flick(840,450)
    loc('.strip button:text("月球")').click()
    loc('.orbit[data-status="ready"]').wait_for()
    stopped('body','换星')
    page.emulate_media(reduced_motion='reduce')
    flick(840,450)
    stopped('body','减弱动画')
    page.emulate_media(reduced_motion='no-preference')
    page.keyboard.press('Escape')
    loc('input[type=search]').fill('参宿四')
    page.keyboard.press('Enter')
    loc('.folio-tools .story').first.click()
    loc('.orbit h1:text("参宿四")').wait_for()
    trace('body','参宿四',840,450)
    page.keyboard.press('Escape')
    page.keyboard.press('Escape')
    loc('.chapters>button').nth(1).click()
    loc('.chapters section button').nth(3).click()
    canvas = loc('.theatre canvas')
    rect = canvas.bounding_box()
    wait(500)
    x, y = rect['x']+.08*rect['width'], rect['y']+.42*rect['height']
    trace('orbit','月相演示视角',x,y)
    flick(x,y)
    wait(160)
    loc('.theatre .reset').click()
    stopped('orbit','实验复位')
    assert abs(read('orbit'))<.01
    assert '自定相位' not in loc('.signal').inner_text()
    mouse.move(rect['x']+.736*rect['width'],rect['y']+.62*rect['height'])
    mouse.down()
    mouse.move(rect['x']+.5*rect['width'],rect['y']+.73*rect['height'],steps=14)
    mouse.up()
    assert '自定相位' in loc('.signal').inner_text()
    phase = loc('.playback input').input_value()
    assert abs(float(phase)-25)<5
    stopped('orbit','拖月球时视角')
    assert loc('.playback input').input_value()==phase
    browser.close()

(out/'inertia.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
print(report)
assert not errors
