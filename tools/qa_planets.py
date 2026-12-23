"""Record actual WebGL renders and check model composition, motion, memory and offline loading."""
import json, struct, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out = root / 'local-recordings'
out.mkdir(exist_ok=True)
log = {'errors':[], 'models':{}, 'url':url}
targets = {'Mercury':'水星', 'Mars':'火星', 'Saturn':'土星'}
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':2240,'height':1260},service_workers='block')
    page.set_default_timeout(12000)
    page.on('pageerror',lambda e:log['errors'].append(str(e)))
    page.on('console',lambda m:log['errors'].append(m.text) if m.type=='error' else None)
    page.route('**/*',lambda r: r.continue_() if r.request.url.startswith(url) or r.request.url.startswith('blob:') else (log['errors'].append(r.request.url),r.abort()))
    page.add_init_script("""window.live={};for(let type of ['Texture','Buffer','Program']){
      let proto=WebGL2RenderingContext.prototype, c=proto['create'+type],d=proto['delete'+type]
      live[type]=0
      proto['create'+type]=function(...args){live[type]++;return c.apply(this,args)}
      proto['delete'+type]=function(...args){if(args[0])live[type]--;return d.apply(this,args)}
    }""")
    page.goto(url)
    loc=page.locator
    loc('.guide').wait_for(state='attached')
    if loc('.overture button').is_visible(): loc('.overture button').click()
    loc('.guide').wait_for()
    def sample():
        page.wait_for_timeout(250)
        return page.evaluate('live')
    start=sample()
    loc('.location .place button:has-text("地球")').click()
    for key,name in targets.items():
        with page.expect_response('**/'+key.lower()+'.glb') as response:
            loc('.strip button:text("'+name+'")').click()
        assert response.value.ok
        data=page.request.get(response.value.url).body()
        assert data[:4]==b'glTF'
        g=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
        assert len(g['nodes'])==len(g['images'])==(2 if key=='Saturn' else 1)
        assert all('TEXCOORD_0' in m['primitives'][0]['attributes'] for m in g['meshes'])
        if key != 'Saturn':
            primitive = g['meshes'][0]['primitives'][0]
            pos = g['accessors'][primitive['attributes']['POSITION']]
            assert pos['count'] > 130000
            assert max(abs(abs(t)-1) for t in pos['max']+pos['min']) > .0001
            view = g['bufferViews'][g['images'][0]['bufferView']]
            start_image = 28+struct.unpack_from('<I',data,12)[0]+view.get('byteOffset',0)
            jpg = data[start_image:start_image+view['byteLength']]
            assert jpg.startswith(b'\xff\xd8')
            assert any(m in jpg for m in (b'\xff\xc0\x00\x11\x08\x10\x00\x20\x00', b'\xff\xc2\x00\x11\x08\x10\x00\x20\x00'))
        loc('.orbit[data-status="ready"]').wait_for()
        stats=sample()
        assert stats['Texture']>=start['Texture']+len(g['images']),stats
        if key == 'Mercury':
            loc('.spin button:text("纯净视图")').click()
        else:
            page.keyboard.press('h')
        loc('.orbit.clean').wait_for()
        page.wait_for_timeout(160)
        clip=dict(x=640,y=150,width=960,height=960) if key!='Saturn' else dict(x=343,y=208,width=1554,height=844)
        def snap(suffix):
            return page.screenshot(path=out/(key+suffix+'.jpg'),clip=clip,quality=97)
        first=snap('-full')
        page.mouse.move(1120,630)
        page.mouse.wheel(0,-450)
        page.wait_for_timeout(220)
        assert first!=snap('-zoom')
        page.mouse.wheel(0,450)
        page.mouse.down()
        page.mouse.move(1558,720,steps=12)
        page.mouse.up()
        page.wait_for_timeout(240)
        assert first!=snap('-rotated')
        page.keyboard.press('h')
        loc('.strip').wait_for()
        log['models'][key]=dict(bytes=len(data),resources=stats)
    page.keyboard.press('Escape')
    loc('.guide').wait_for()
    log.update(before=start,after=sample())
    assert log['before']==log['after'],log
    assert not log['errors'],log
    (out/'planets.json').write_text(json.dumps(log,indent=2))
    print(log)
    browser.close()
