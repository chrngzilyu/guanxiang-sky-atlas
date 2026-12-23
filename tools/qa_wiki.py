"""Local article snapshot and UI checks. Run from the project root after build."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,re
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
book=json.loads(Path('public/data/wiki.json').read_text('utf8'))
assert json.loads(Path('dist/data/wiki.json').read_text('utf8'))==book
assert sum(k.startswith('CON western') and 'lead' in v for k,v in book.items())==88
assert sum(k.startswith('body:') and 'lead' in v for k,v in book.items())==10
assert book['hip:11767']['title'] in ('勾陈一','勾陳一')
assert 'lead' not in book.get('hip:15404',{})
seen=set()
for key,v in book.items():
    assert v['title'] and isinstance(v['revision'],int) and v['revision']>0
    if not v.get('lead'):continue
    if key.startswith('hip:'):
        assert v['revision'] not in seen
        seen.add(v['revision'])
    for line in [v['lead']]+[p for item in v.get('sections',[]) for p in item['paragraphs']]:
        assert not re.search(r'http|\{\{|\[|B1900|displaystyle|<>|�|^[-。，：]|：）|（）',line),(key,line[:30])
print('Local entries',len(book),'offline excerpts',sum('lead' in v for v in book.values()),flush=True)
out=Path('local-recordings')
out.mkdir(exist_ok=True)
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    for w,h in [(1366,768),(1920,1080)]:
        page=b.new_page(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce')
        page.set_default_timeout(6500)
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        def route(r):
            if r.request.url.startswith(url):r.continue_()
            else:errors.append(r.request.url);r.abort()
        page.route('**/*',route)
        page.goto(url)
        loc=page.locator
        key=page.keyboard.press
        loc('.guide').wait_for()
        if loc('.intro').count():loc('.intro button').click()
        def find(name):
            loc('[type=search]').fill(name)
            key('Enter')
            loc('.details h2').wait_for()
        def check(subject,selector='.details'):
            panel=loc(selector)
            article=panel.locator('.wiki-excerpt')
            article.wait_for()
            v=book[subject]
            assert article.locator('.star-summary').text_content()==v['lead']
            assert str(v['revision']) in article.locator('.wiki-credit a').first.get_attribute('href')
            assert 'by-sa/4.0' in article.locator('.wiki-credit a').last.get_attribute('href')
            assert article.locator('.wiki-credit').evaluate('''e=>{
                const a=e.getBoundingClientRect(), b=e.parentElement.getBoundingClientRect()
                return getComputedStyle(e).position==='static' && a.top>=b.top && a.bottom<=b.bottom+1
            }''')
            assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+2')
        find('参宿四')
        check('hip:27989')
        loc('.details').screenshot(path=out/f'wiki-star-{w}.png')
        loc('.wiki-more summary').click()
        assert '观测历史' in loc('.details').inner_text()
        loc('.read-links button').first.click()
        check('CON western Ori')
        loc('.wiki-more summary').click()
        assert '历史与神话' in loc('.details').inner_text()
        loc('.wiki-more h3').first.evaluate("e=>e.scrollIntoView({block:'start'})")
        loc('.details').screenshot(path=out/f'wiki-region-{w}.png')
        key('Escape')
        check('hip:27989')
        assert loc('.details .wiki-more').evaluate('el=>el.open')
        key('Escape')
        for name,subject in [('织女星','hip:91262'),('天狼星','hip:32349'),('月球','body:Moon')]:
            find(name)
            check(subject)
            key('Escape')
        find('天船增一')
        loc('.star-summary').filter(has_text='标准星').wait_for()
        assert not loc('.wiki-excerpt').count()
        key('Escape')
        loc('.location .place button:has-text("地球")').click()
        check('body:Earth','.orbit article')
        key('Escape')
        page.route('**/wiki.json',lambda r:r.fulfill(status=503,body=''))
        page.reload()
        loc('.guide').wait_for()
        find('参宿四')
        loc('.star-summary').wait_for()
        assert not loc('.wiki-excerpt').count()
        page.close()
        print(w,'OK',flush=True)
    b.close()
assert not errors,errors
