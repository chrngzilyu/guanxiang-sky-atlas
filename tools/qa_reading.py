"""Check the interaction between selection, the atlas, and the offline reader."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,re
out=Path('local-recordings')
out.mkdir(exist_ok=True)
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
errors=[]
report={}
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    page=b.new_page(viewport=dict(width=1520,height=900))
    page.set_default_timeout(6000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    page.add_init_script("""const p=CanvasRenderingContext2D.prototype, fill=p.fillText
    window.texts=[]
    const clear=p.clearRect,arc=p.arc,stroke=p.stroke
    p.clearRect=function(){
      if(this.canvas.classList.contains('ink'))window.groupDraw={rings:0,lit:'',flow:false}
      return clear.apply(this,arguments)
    }
    p.arc=function(x,y,r){
      if(this.canvas.classList.contains('ink')&&r>4.1&&r<5.1&&this.globalCompositeOperation==='lighter')groupDraw.rings++
      return arc.apply(this,arguments)
    }
    p.stroke=function(path){
      if(this.canvas.classList.contains('ink')&&path instanceof Path2D&&Math.abs(this.lineWidth-1.3)<.001){
        if(this.getLineDash().length)groupDraw.flow=true
        else groupDraw.lit=this.strokeStyle
      }
      return stroke.apply(this,arguments)
    }
    p.fillText=function(t,x,y){
      if(this.canvas.classList.contains('ink'))texts.push([t,x,y,this.globalAlpha,performance.now()])
      return fill.apply(this,arguments)
    }""")
    page.goto(url)
    loc=page.locator
    key=page.keyboard.press
    wait=page.wait_for_timeout
    loc('.guide').wait_for()
    if loc('.intro').count():loc('.intro button').click()
    def snap(title):
        wait(1050)
        page.screenshot(path=out/(title+'.png'))
    def check_group(name,count,ink):
        item=page.evaluate('groupDraw')
        report[name]=item
        assert item==dict(rings=count,lit=ink,flow=True),item
    def find(star):
        loc('input[type=search]').fill(star)
        key('Enter')
        loc('.details h2').wait_for()
        wait(130)
    def az():return float(re.search(r'方位 ([.0-9]+)',loc('.orientation').inner_text())[1])
    snap('names')
    alphas=page.evaluate("texts.filter(t=>t[0]==='参宿四').map(t=>t[3])")
    report['fade']=[min(alphas),max(alphas)]
    assert min(alphas)<.6 and max(alphas)>.95
    page.mouse.move(760,470)
    page.mouse.down()
    page.mouse.move(950,503,steps=9)
    page.mouse.up()
    a=az()
    wait(170)
    mid=az()
    wait(1950)
    stop=az()
    wait(150)
    report['pan']=[a,mid,stop,az()]
    assert a>mid>stop and abs(az()-stop)<.2
    loc('[aria-label=复位]').click()
    page.get_by_text('现代星座',exact=True).click()
    wait(850)
    x,y=page.evaluate("texts.filter(t=>t[0]==='参宿四').at(-1).slice(1,3)")
    page.mouse.move(x-11,y-4)
    wait(250)
    check_group('hover',19,'#b9e9ff')
    page.mouse.click(x-11,y-4)
    loc('.details h2').wait_for()
    wait(200)
    check_group('click',19,'#b9e9ff')
    key('Escape')
    find('参宿四')
    assert '猎户座' in loc('.affiliation').inner_text() and '参宿' in loc('.affiliation').inner_text()
    snap('orion-reader')
    check_group('orion',19,'#b9e9ff')
    loc('.affiliation button').last.click()
    snap('shen-reader')
    check_group('shen',7,'#ffdc98')
    loc('.folio-tabs button').last.click()
    assert '视星等' in loc('.observations').inner_text()
    key('Escape')
    for star in ['北河二','弧矢增二十二','玉衡','天津四','天关','参旗六','三角形三','井宿四','五诸侯增七','天船三']:
        find(star)
        text=loc('.details').inner_text()
        if loc('.folio-tabs button').count()==3:
            loc('.folio-tabs button').nth(1).click()
            text+=loc('.folio-scroll').inner_text()
        assert len(text)>145 and not re.search('示意|未计|不代表|NaN|undefined',text),text
        assert loc('.details').evaluate('el=>el.scrollWidth<=el.clientWidth+2')
        report[star]=[len(text),loc('.affiliation').inner_text()]
        if star=='北河二':
            loc('.folio-scroll').evaluate('e=>e.scrollTop=235')
            snap('castor-reading')
        if star=='弧矢增二十二':snap('naos-reader')
        key('Escape')
    find('北斗')
    snap('dipper-reader')
    check_group('dipper',7,'#ffdc98')
    loc('[aria-label=复位]').click()
    page.emulate_media(reduced_motion='reduce')
    page.mouse.move(760,470)
    page.mouse.down()
    page.mouse.move(880,492,steps=6)
    page.mouse.up()
    wait(60)
    a=az()
    wait(300)
    assert a==az()
    report['errors']=errors
    b.close()
(out/'reading.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
print(report)
assert not errors
