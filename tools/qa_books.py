"""Offline interaction smoke tests for the history, labs and personal atlas."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
from PIL import Image
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4175/'
out=Path('local-recordings')
out.mkdir(exist_ok=True)
report={'errors':[],'runs':[]}
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 for w,h in [(1366,768),(1920,1080)]:
  a=b.new_page(service_workers='block',viewport=dict(width=w,height=h))
  def intercept(r):
   if r.request.url.startswith(url):r.continue_()
   else:report['errors'].append(r.request.url);r.abort()
  a.route('**/*',intercept)
  a.on('pageerror',lambda e:report['errors'].append(str(e)))
  a.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' else None)
  a.set_default_timeout(4000)
  loc=a.locator
  key=a.keyboard.press
  click=lambda s:loc(s).click()
  wait=a.wait_for_timeout
  a.goto(url)
  loc('.guide').wait_for()
  if loc('.intro').count():click('.intro button')
  def openitem(i,n):
   loc('.chapters>button').nth(i).click()
   loc('.chapters section button').nth(n).click()
  def shot(name):
   wait(520)
   a.screenshot(path=out/f'{name}-{w}.jpg',quality=90)
  def state():return [loc(s).inner_text() for s in ['.location','.orientation']]
  orig=state()
  result=dict(width=w,history=[],labs=[])
  for i,n in [(0,i) for i in range(9)]+[(1,i) for i in range(2,7)]:
   openitem(i,n)
   title=loc('dialog[open] h1').first.inner_text()
   result['labs' if i else 'history'].append(title)
   if n==0:
    loc('.dawn input').fill('0.9')
    click('.modern')
    assert loc('.photo img').count()==2
    for image in loc('.photo img').all():image.evaluate('i=>i.decode()')
   elif n==1:
    for j in range(3):
     loc('.book .switch button').nth(j).click()
     loc('td button').nth(j).click()
     click('.primary')
     loc('.plain input').fill('77')
     click('.plain button')
     assert loc('td button').nth(j).get_attribute('aria-pressed')=='true'
   elif not i and n==2:
    for j in range(3):
     loc('.book .switch button').nth(j).click()
     loc('.chron input').fill(str(j*85-85))
   else:
    for btn in loc('.lab .switch button').all():btn.click()
    if loc('.playback input').count():
     for x in ['0','100','50']:loc('.playback input').fill(x)
    if loc('.lab select').count():loc('.lab select').first.select_option('0')
    assert len(loc('.signal').inner_text())>5
    for button in loc('.reading-room>button').all():
     button.click()
     assert len(loc('.essay').inner_text())>90
    for button in loc('.stage-nav button').all()[:2]:button.click()
    if loc('.playback button').count():
     click('.playback button:first-child')
     wait(150)
     click('.playback button:first-child')
    import re
    assert 'NaN' not in loc('.lab').inner_html(),(title,re.findall('.{0,55}NaN.{0,45}',loc('.lab').inner_html())[:3])
    assert loc('.book').evaluate('e=>e.scrollWidth<=e.clientWidth+2')
   key('Escape')
   wait(50)
   assert state()==orig
  openitem(1,0)
  assert a.evaluate('localStorage.length')==0
  a.evaluate('''()=>{
    const canvas=document.querySelector('.archive canvas')
    const ctx=canvas.getContext('2d'), fill=ctx.fillText
    window.posterCaptions=[]
    ctx.fillText=function(t,...rest){posterCaptions.push(t);return fill.call(this,t,...rest)}
  }''')
  loc('.grid input[type=time]').fill('12:00')
  a.wait_for_function("posterCaptions.some(t=>t.includes('白昼'))")
  result['noonPreview']=True
  click('text=保存到本机')
  a.reload()
  loc('.guide').wait_for()
  openitem(1,0)
  assert loc('.grid input[type=time]').input_value()=='23:00'
  click('text=读取记录')
  assert loc('.grid input[type=time]').input_value()=='12:00'
  click('text=清除记录')
  loc('.grid input[type=time]').fill('23:00')
  assert loc('.hide input').is_checked()
  assert a.evaluate('localStorage.length')==0
  shot('archive')
  result['savedAfterReload']=True
  result['png']=[]
  assert loc('.hide input').is_checked()
  a.evaluate('localStorage.setItem("probe", "local-only")')
  loc('.hide input').uncheck()
  a.wait_for_timeout(150)
  loc('.hide input').check()
  a.wait_for_timeout(150)
  assert a.evaluate('localStorage.getItem("probe")')=='local-only'
  a.evaluate('localStorage.removeItem("probe")')
  assert a.evaluate('localStorage.length')==0
  for j in range(3):
   loc('.archive .switch button').nth(j).click()
   with a.expect_download() as download:click('.export')
   name=download.value.suggested_filename
   download.value.save_as(out/name)
   with Image.open(out/name) as im:
    assert im.size==(1600,1600) and im.format=='PNG' and im.convert('L').getextrema()[1]>200
   result['png'].append(name)
  key('Escape')
  openitem(1,1)
  loc('.archive input').first.fill('0')
  loc('.archive input').first.fill('')
  assert loc('.match').count()==0
  loc('.archive select').select_option('1')
  click('.match:first-of-type')
  loc('.details').wait_for()
  report['runs'].append(result)
  print(result,flush=True)
  a.close()
 b.close()
 (out/'books.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
 assert not report['errors'],report['errors']
