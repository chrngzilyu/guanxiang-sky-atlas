"""Production WebGL checks for diffuse maps, 64K details and fallbacks."""
from pathlib import Path
import json, sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out = Path('local-recordings/t34') / (sys.argv[2] if len(sys.argv)>2 else 'final')
out.mkdir(parents=True, exist_ok=True)
errors = []
stats = {'url':url}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    a = b.new_page(viewport={'width':1920,'height':1080}, reduced_motion='reduce', service_workers='block')
    a.set_default_timeout(12000)
    a.on('pageerror', lambda e:errors.append(str(e)))
    a.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text else None)
    a.route('**/*', lambda r:r.continue_() if r.request.url.startswith((url,'blob:')) else (errors.append(r.request.url),r.abort()))
    a.add_init_script("""{
      window.uploaded = {}
      let proto=WebGL2RenderingContext.prototype
      const draw=proto.drawArrays
      proto.drawArrays=function(mode,start,n){
        if(mode===this.POINTS && n>30000) uploaded.peaks=n
        return draw.apply(this,arguments)
      }
      for (const op of ['texImage2D','texSubImage2D']){
        const orig=proto[op]
        proto[op]=function(...args){
          const image=args.at(-1)
          if(image instanceof Uint8Array && image.length===16384*4096)
            uploaded.core=[args[4],args[5]]
          if(image instanceof HTMLImageElement)
            uploaded[image.src.split('/').pop()]=[image.width,image.height]
          return orig.apply(this,args)
        }
      }
    }""")
    loc = a.locator
    def size():
        return loc('.sky').evaluate("e=>[e.width,e.height]")
    def shot(name):
        a.wait_for_timeout(350)
        a.screenshot(path=out/(name+'.png'))
    def loaded(file):
        a.wait_for_function('f=>!!uploaded[f]',arg=file)
    a.goto(url)
    loc('.guide').wait_for()
    loaded('galaxy-sky.webp')
    loaded('peaks')
    stats['sky']=size()
    assert a.evaluate("uploaded['galaxy-sky.webp']")==[8192,4096]
    assert not a.evaluate("!!uploaded['galaxy-band.webp']")
    shot('default')
    a.mouse.move(960,540)
    a.mouse.down()
    a.mouse.move(1202,373,steps=8)
    a.mouse.up()
    a.mouse.move(1800,950)
    loc('.sky').dispatch_event('wheel', dict(deltaY=-855))
    limit=loc('.sky').evaluate("e=>{const g=e.getContext('webgl2');return g.getParameter(g.MAX_TEXTURE_SIZE)}")
    if limit>=16384:
        loaded('galaxy-band.webp')
    a.wait_for_timeout(450)
    assert not a.evaluate("!!uploaded.core")
    a.screenshot(path=out/'sirius.png',clip=dict(x=560,y=30,width=800,height=1010))
    loc('[aria-label=复位]').click()
    loc('[type=datetime-local]').fill('2026-07-15T22:00')
    loc('[aria-label="隐藏界面"]').click()
    loc('.hud').wait_for(state='hidden')
    shot('summer')
    loc('.sky').dispatch_event('wheel', dict(deltaY=-1020))
    stats['maxTexture']=limit
    if limit>=16384:
        loaded('galaxy-band.webp')
        assert a.evaluate("uploaded['galaxy-band.webp']")==[16380,2048]
    shot('centre')
    loc('.sky').dispatch_event('wheel', dict(deltaY=-2800))
    if limit>=16384:
        loaded('core')
        assert a.evaluate("uploaded.core")==[16384,4096]
    a.wait_for_function('uploaded.peaks>1000000')
    shot('close')
    a.keyboard.press('h')
    loc('.solar-entry').click()
    loc('.orbit[data-status="ready"]').wait_for()
    stats['detail']=size()
    assert stats['detail'][0]>stats['sky'][0]
    for name in ['地球','太阳','金星','木星']:
        loc('.strip button:text("'+name+'")').click()
        loc('.orbit[data-status="ready"]').wait_for()
        shot(name)
    stats['uploads']=a.evaluate('uploaded')
    for file,w in [('earth_nightmap.jpg',8192),('sun-304.jpg',4096),('venus-4k.jpg',4096),('jupiter-hubble.jpg',7200)]:
        assert stats['uploads'][file][0]==w
    a.keyboard.press('Escape')
    loc('.guide').wait_for()
    a.wait_for_timeout(200)
    assert size()==stats['sky']
    a.route('**/galaxy-64k.bin',lambda r:r.abort('failed'),times=1)
    a.route('**/galaxy-core.bin',lambda r:r.abort('failed'),times=1)
    a.reload()
    loaded('galaxy-sky.webp')
    loc('[type=datetime-local]').fill('2026-07-15T22:00')
    loc('.sky').dispatch_event('wheel',dict(deltaY=-5000))
    if limit>=16384:
        loaded('galaxy-band.webp')
    shot('no-extra')
    assert not a.evaluate('uploaded.peaks || uploaded.core')
    stats['detailFallback']=True
    a.route('**/galaxy-sky.webp',lambda r:r.abort('failed'),times=1)
    a.reload()
    loaded('dust.webp')
    assert not a.evaluate("!!uploaded['galaxy-band.webp']")
    stats['fallback']=True
    b.close()
stats['errors']=errors
(out/'galaxy.json').write_text(json.dumps(stats,indent=2))
print(stats)
assert not errors

