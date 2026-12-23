"""Exercise the built app with external requests denied. Requires Python Playwright, Chrome."""
from pathlib import Path
import json,sys,math,time
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4175/'
out=Path('local-recordings')
out.mkdir(exist_ok=True)
report={'url':url,'external':[],'errors':[],'runs':[]}
def check(width,height):
    ctx=b.new_context(viewport=dict(width=width,height=height),service_workers='block')
    def local(route):
        if not route.request.url.startswith(url):
            report['external'].append(route.request.url)
            route.abort()
        else: route.continue_()
    ctx.route('**/*',local)
    page=ctx.new_page()
    page.set_default_timeout(4000)
    page.on('pageerror',lambda e:report['errors'].append(str(e)))
    page.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:report['errors'].append(r.url) if r.status>=400 else None)
    page.add_init_script("""let frames=new Set(),raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
    window.requestAnimationFrame=f=>{let n=raf(t=>{frames.delete(n);f(t)});frames.add(n);return n};
    window.cancelAnimationFrame=n=>{frames.delete(n);cancel(n)};
    window.frameCount=()=>frames.size""")
    now=time.perf_counter()
    page.goto(url)
    loc=page.locator
    click=lambda s:loc(s).click()
    key=page.keyboard.press
    mouse=page.mouse
    wait=page.wait_for_timeout
    def shot(name):
        wait(180)
        page.screenshot(path=out/f'{name}-{width}.jpg',quality=96)
    loc('.guide').wait_for()
    result={'width':width,'height':height,'load_ms':round((time.perf_counter()-now)*1000)}
    if loc('.intro').count():click('.intro button')
    shot('winter')
    assert page.evaluate('frameCount()')==1
    mouse.move(width*.45,height*.45)
    mouse.down();mouse.move(width*.55,height*.47,steps=8);mouse.up()
    assert loc('.details').count()==0 and '169.0' not in loc('.orientation').inner_text()
    mouse.wheel(0,120);wait(180)
    assert '81.0' not in loc('.orientation small').inner_text()
    click('[aria-label=复位]')
    inp=loc('[type=search]')
    inp.fill('hip 26451')
    key('Space');key('h');key('f')
    assert loc('.lens').count()==0 and loc('.hud').is_visible()
    inp.fill('天关');key('Enter')
    assert '26451' in loc('.details').inner_text()
    wait(120)
    key('Escape');mouse.click(width/2,height/2)
    assert '26451' in loc('.details').inner_text()
    for fov in [25,55,90]:
        field=loc('.orientation small').inner_text()
        actual=float(field.split('视野 ')[-1].split('°')[0])
        loc('canvas.sky').dispatch_event('wheel',dict(deltaY=math.log(fov/actual)*1000))
        wait(120)
        assert abs(float(loc('.orientation small').inner_text().split('视野 ')[-1].split('°')[0])-fov)<.2
        mouse.move(width/2,height/2)
        page.keyboard.down('Space')
        loc('.lens').wait_for()
        shot('lens'+str(fov))
        page.keyboard.up('Space')
        assert not loc('.lens').count()
        assert '26451' in loc('.details').inner_text()
    click('[title=前进两小时]')
    assert '01:00:00' in loc('.location').inner_text()
    click('text=追踪')
    click('text=中国星官')
    click('[aria-label=天镜]')
    assert loc('.lens').is_visible()
    key('Escape')
    click('[aria-label=播放]');wait(240);click('[aria-label=暂停]')
    click('[aria-label=倒放]');wait(200);click('[aria-label=暂停]')
    key('h');assert loc('.hud').count()==0;key('h')
    loc('[aria-label=观测地点]').select_option(label='开封');assert '114.31' in loc('.location').inner_text()
    click('[aria-label=复位]');click('.guide button')
    click('text=中国星官')
    shot('white-tiger')
    def status():
        return [loc(s).inner_text() for s in ['.location','.orientation','.details']]+[loc('nav [aria-pressed=true]').inner_text()]
    original=status()
    for n in range(3):
        click('.guest')
        loc('.dawn input').fill('0.55')
        if not n:
            shot('dawn')
            click('text=原文与研究依据')
            assert 'APOD' in loc('.history').inner_text()
        loc('.dawn input').fill('1')
        click('.modern')
        assert loc('.photo img').count()==2
        for image in loc('.photo img').all():image.evaluate('img=>img.decode()')
        if not n:shot('m1')
        key('Escape')
        loc('.details').wait_for()
        assert original==status()
    result['returns']=3
    inp.fill('天关');key('Enter')
    loc('[type=datetime-local]').fill('2026-12-22T11:00')
    loc('text=向下查看').wait_for()
    click('text=找夜间升起时刻')
    assert loc('text=向下查看').count()==0
    for n in range(2):
        page.reload()
        loc('.guide').wait_for()
        wait(150)
        assert page.evaluate('frameCount()')==1
    result['steps']='drag wheel input pick 25/55/90 lens time play reverse H location history image Esc jump reload'
    result['status']='PASS'
    report['runs'].append(result)
    print(result,flush=True)
    ctx.close()
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    report['chrome']=b.version
    try:
        for size in [(1366,768),(1920,1080)]:check(*size)
    finally:
        print(report,flush=True)
        (out/'qa.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
        b.close()
    assert not report['external'] and not report['errors']
