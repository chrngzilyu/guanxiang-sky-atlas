"""Exercise actual built sky, day transitions, cross-date input and nested reading offline."""
import sys,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out=Path('local-recordings')
report={'errors':[],'runs':[]}
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w,h in [(1366,768),(1920,1080)]:
  page=b.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce',service_workers='block')
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
  page.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text else None)
  page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.set_default_timeout(5000)
  page.goto(url)
  loc=page.locator
  key=page.keyboard.press
  mouse=page.mouse
  wait=page.wait_for_timeout
  loc('.guide').wait_for()
  def shot(s):
   wait(220)
   page.screenshot(path=out/f'{s}-{w}.jpg',quality=93)
  def find(s):
   loc('[type=search]').fill(s)
   key('Enter')
   loc('.details h2').wait_for()
  def title():return loc('.details h2').inner_text()
  def el(t):return page.get_by_text(t,exact=True)
  def date():return loc('[type=datetime-local]').input_value()
  def setdate(d):loc('[type=datetime-local]').fill(d)
  def altitude():return float(re.search(r'高度 ([-.0-9]+)',loc('.orientation').inner_text())[1])
  def settings(mode,bright):
   loc('[aria-label=自定义观测条件]').click()
   loc('.site select').first.select_option(index=bright)
   loc('.site select').last.select_option(value=mode)
   key('Escape')
  out.mkdir(exist_ok=True)
  ticks=loc('.ticks span').all_inner_texts()
  assert ticks==[str(i).zfill(2) for i in range(0,25,2)],ticks
  axis=loc('.scale input')
  box=axis.bounding_box()
  x,y,dx=box['x'],box['y']+18,box['width']
  mouse.click(x+dx/2,y)
  assert abs(int(date()[-5:-3])*60+int(date()[-2:])-720)<3,date()
  for d,n in [('2024-02-29','2024-03-01'),('2026-12-31','2027-01-01')]:
   setdate(d+'T23:59')
   axis.focus()
   key('ArrowRight')
   assert date()==n+'T00:00',date()
   key('ArrowLeft')
   assert date()==d+'T23:59'
   mouse.move(x+dx*.98,y);mouse.down();mouse.move(x+dx*1.03,y)
   wait(80)
   assert date().startswith(n),date()
   mouse.move(x+dx*.75,y);mouse.up()
   assert date().startswith(d),date()
  for bound,direction in [('1900-01-01T00:00','ArrowLeft'),('2100-12-31T23:59','ArrowRight')]:
   setdate(bound)
   axis.focus()
   key(direction)
   assert date()==bound,(bound,date())
  setdate('2026-12-22T12:00')
  el('现代星座').click()
  mouse.move(70,95)
  shot('noon')
  for mode in ['solid','hidden','auto']:
   for dim in [1,0]:
    settings(mode,dim)
    assert date()=='2026-12-22T12:00'
  find('参宿四')
  el('向下查看').click()
  assert altitude()<-12,altitude()
  shot('under')
  old=date()
  key('Escape')
  mouse.click(w/2,h/2)
  assert '参宿四' in title(),title()
  loc('.read-links button').first.click()
  el('成员索引').click()
  assert '猎户座' in title() and 'M 42' in loc('.details').inner_text()
  shot('constellation')
  btn=loc('.index-links button').filter(has_text='参宿七').first
  btn.scroll_into_view_if_needed()
  top=loc('.folio-scroll').evaluate('e=>e.scrollTop')
  btn.click()
  assert '参宿七' in title()
  key('Escape')
  assert '猎户座' in title()
  assert abs(top-loc('.folio-scroll').evaluate('e=>e.scrollTop'))<3
  key('Escape')
  assert '参宿四' in title() and old==date()
  settings('solid',0)
  assert altitude()>=0
  el('查看天球位置').click()
  assert altitude()<0
  key('Escape')
  assert altitude()>=0
  settings('auto',0)
  loc('[aria-label=复位]').click()
  find('天船增二')
  loc('.folio-tabs button').nth(1).click()
  assert '300 公里' in loc('.details').inner_text() and '139 公里' in loc('.details').inner_text()
  shot('persei')
  loc('.folio-tabs button').first.click()
  loc('.read-links button').last.click()
  assert '天船' in title()
  el('星图导览').click()
  assert '后汉书' in loc('.details').inner_text()
  shot('boat')
  el('成员索引').click()
  loc('.star-facts:not(.sources) summary').click()
  extra=loc('.star-facts:not(.sources) button').filter(has_text='天船增三').first
  extra.click()
  assert '天船增三' in title()
  key('Escape')
  assert loc('.star-facts:not(.sources)').evaluate('el=>el.open')
  assert extra.evaluate('el=>el===document.activeElement')
  loc('.reader-back').click()
  assert '天船增二' in title()
  for n in ['积水 (胃宿)','积水 (井宿)','五诸侯 (太微垣)','五诸侯 (井宿)']:
   find(n)
   assert n in title()
   assert '宋史' in loc('.sources').text_content()
   key('Escape')
  find('天船增三')
  loc('.folio-tabs button').nth(1).click()
  assert '0.723' in loc('.details').inner_text()
  loc('.route-links button').first.click()
  loc('.route-links button').last.click()
  assert '天船增三' in title()
  key('Escape')
  for name in ['北斗','猎户座','参宿','天船','英仙座','白虎','紫微垣','织女']:
   find(name)
   assert name in title() and loc('.show-group').count()==1,(name,title())
   assert loc('.details').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
   key('Escape')
  loc('[aria-label=复位]').click()
  mouse.move(w*.5,h*.797);mouse.down();mouse.move(w*.5,h*.15,steps=12);mouse.up()
  assert altitude()<-12
  mouse.down();mouse.move(w*.5,h*.797,steps=12);mouse.up()
  assert altitude()>8
  loc('[aria-label=自定义观测条件]').click()
  loc('.site input[type=number]').last.fill('5.5')
  loc('.site button[type=submit]').click()
  assert date().endswith('20:30'),date()
  def failed(r):r.abort()
  page.route('**/observations.json',failed)
  page.reload()
  loc('.guide').wait_for()
  find('天船增一')
  el('重新载入观测档案').wait_for()
  page.unroute('**/observations.json',failed)
  el('重新载入观测档案').click()
  loc('.star-summary').filter(has_text='标准星').wait_for()
  report['runs'].append({'width':w,'checks':'timeline, leap day, year, noon, settings, underground hit, stack, atlas, time zone, retry'})
  page.close()
 b.close()
print(report)
(out/'daybook.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
assert not report['errors']
