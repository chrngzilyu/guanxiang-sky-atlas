from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
out=Path('local-recordings/t29')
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
 openitem(0,0)
 shot('guest')
 click('.leaves button:nth-child(2)');shot('source')
 click('.leaves button:nth-child(3)');shot('nova')
 start=float(loc('.burst input').input_value())
 click('.burst > button')
 wait(460)
 click('.burst > button')
 end=float(loc('.burst input').input_value())
 wait(180)
 assert end>start and float(loc('.burst input').input_value())==end
 for i in range(4):
  loc('.burst .words button').nth(i).click()
  assert len(loc('.folio p').first.inner_text())>20
 click('.leaves button:nth-child(4)');shot('m1')
 for i in range(1,7):
  loc('.bands button').nth(i).click()
  loc('.photo img').evaluate('img=>img.decode()')
  assert loc('.photo img').evaluate('img=>img.naturalWidth')>600
 shot('spectrum')
 key('Escape')
 for n,title in enumerate(['eclipse','phase','mars','pole','scale']):
  openitem(1,n+2);shot(title,880)
  click('.reading-room > button')
  click('.essay button')
  assert loc('.reading-room > button').nth(1).get_attribute('aria-expanded')=='true'
  if n==0:
   click('.copy .switch button:nth-child(2)')
   for x,y in [('356000','全食'),('407000','环食')]:
    loc('.options input').fill(x)
    assert y in loc('.options').inner_text()
   shot('annular')
  if n==1:
   rect=loc('.theatre canvas').bounding_box()
   mouse=a.mouse
   mouse.move(rect['x']+.736*rect['width'],rect['y']+.62*rect['height'])
   mouse.down()
   mouse.move(rect['x']+.5*rect['width'],rect['y']+.73*rect['height'],steps=14)
   mouse.up()
   assert '自定相位' in loc('.signal').inner_text(),loc('.signal').inner_text()
   assert abs(float(loc('.playback input').input_value())-25)<5
   a.get_by_text('共面新月',exact=True).click()
   assert '0.0%' in loc('.signal').inner_text()
   assert '月影接近地球' in loc('.options').inner_text()
   for value,label in [('25','上弦'),('50','满月'),('75','下弦')]:
    loc('.playback input').fill(value)
    assert label in loc('.signal').inner_text()
   a.get_by_text('倾斜新月',exact=True).click()
   assert '影轴错开' in loc('.options').inner_text()
   assert loc('.options input').input_value()=='5.14'
   shot('lab')
  key('Escape')
 for n,title in enumerate(['bronze','halley','fire','stars','red','north','dawn','pair']):
  openitem(0,n+1);shot(title,600)
  if n==0:
   for j,title in [(1,'museum'),(2,'seal')]:
    loc('.objects button').nth(j).click()
    loc('.chron img').evaluate('img=>img.decode()')
    shot(title)
   loc('.rubbing button').last.click()
   shot('reward')
   click('.primary');shot('field')
  if n==1:
   for j,name in enumerate(['tang','thread','probe']):
    loc('.chron .switch button').nth(j).click()
    loc('.diagram input').fill('0')
    if j==1:loc('.diagram img').evaluate('img=>img.decode()')
    shot(name)
    assert len(loc('.diagram .archive p').inner_text())>18
   click('.diagram .ends button')
   loc('.diagram canvas').wait_for()
  key('Escape')
 assert not errors,errors
 print('Passed',url)
 b.close()