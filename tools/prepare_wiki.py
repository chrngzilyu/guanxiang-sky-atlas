"""Collect simplified plain text using MediaWiki TextExtracts. Run from project root."""
import hashlib
import json
from pathlib import Path
import re
import time
import sys
from collections import Counter
import requests

cache = Path('local-data/zhwiki')
cache.mkdir(parents=True, exist_ok=True)
session = requests.Session()
session.headers.update({'User-Agent':'GuanxiangStudentSky/1.0 (school astronomy project; Wikipedia offline reference)'})
data = json.loads(Path('public/data/stars.json').read_text('utf8'))
stars = sorted((s for s in data['stars'] if s.get('cn')), key=lambda s:s['mag'])
codes, names = re.findall(r"'([^']+)'\.split", Path('src/domain/constellations.ts').read_text('utf8'))[:2]
western = dict(zip(codes.split(), (n+'座' for n in names.split()), strict=True))
bodies = dict(zip('Sun Moon Mercury Venus Earth Mars Jupiter Saturn Uranus Neptune'.split(),
                  '太阳 月球 水星 金星 地球 火星 木星 土星 天王星 海王星'.split(), strict=True))
east = {k:v['name'] for k,v in data['groups'].items() if 'chinese' in k and v['hips']}
alternates = {'天狼':'天狼星','老人':'老人星','大角':'大角星','织女一':'织女星','河鼓二':'牛郎星','勾陈一':'北极星'}
titles = list(dict.fromkeys([*bodies.values(), *western.values(), *alternates.values(),
                             *(s['cn'] for s in stars), *east.values(), *(x+' (星官)' for x in east.values())]))

def fetch(batch, full=False):
    key = hashlib.sha256(('|'.join(batch)+str(full)).encode()).hexdigest()
    file = cache/(key+'.json')
    if file.exists():
        return json.loads(file.read_text('utf8'))
    if "--cached" in sys.argv:
        return {}
    params = dict(action='query',format='json',formatversion=2,prop='extracts|info|pageprops',
                  explaintext=1,exlimit=len(batch),variant='zh-cn',converttitles=1,redirects=1,
                  titles='|'.join(batch),maxlag=5)
    if not full:
        params['exintro']=1
    for attempt in range(4):
        time.sleep(6.5)
        try:
            r = session.get('https://zh.wikipedia.org/w/api.php',params=params,timeout=22)
            if r.status_code==429:
                time.sleep(max(15,int(r.headers.get('Retry-After','30'))))
                continue
            r.raise_for_status()
            doc=r.json()
            if 'error' in doc:
                raise ValueError(doc['error'])
            q=doc['query']
            redirects={i['from']:i['to'] for k in ['normalized','converted','redirects'] for i in q.get(k,[])}
            pages={p['title']:p for p in q['pages']}
            result={}
            for name in batch:
                target=name
                for _ in range(6):
                    target=redirects.get(target,target)
                p=pages.get(target,{})
                if p.get('ns')==0 and p.get('extract') and 'disambiguation' not in p.get('pageprops',{}):
                    result[name]=[target,p['lastrevid'],p['extract']]
            file.write_text(json.dumps(result,ensure_ascii=False),'utf8')
            return result
        except (requests.RequestException,ValueError) as exc:
            print('retry',str(exc)[:100],flush=True)
            time.sleep(5*2**attempt)
    raise RuntimeError(batch)

def collect():
    results={}
    for i in range(0,len(titles),20):
        results.update(fetch(titles[i:i+20]))
        if i%200==0:
            print(i,len(results),flush=True)
    return results

# Keep the original subject for the current Pole Star, not the generic term.
aliases={'天狼':'天狼星','老人':'老人星','大角':'大角星','天堂鸟座':'天燕座'}
more=['参宿四','猎户座','天狼星','织女一','河鼓二','月球','勾陈一','天琴座','金牛座',
      '天蝎座','天鹅座','参宿七','木星','太阳','狮子座','金星','火星']
extra=['天燕座','天堂鸟座','北极星','勾陈一','天船增二','天船增一','天狼','天关','河鼓二','织女星','牛郎星','参宿','北斗 (星官)']
areas=['青龙','白虎','朱雀','玄武','紫微垣','太微垣','天市垣']
area_titles=['青龙 (神兽)','白虎 (神兽)','朱雀','玄武','紫微垣','太微垣','天市垣']
avoid=re.compile(r'图中|右图|左图|下图|如图|下表|如下|上图|上述|编辑本段|来源请求|需要引用|来源不足|请求来源|需要补充|维基百科|维基共享|\[|\]|\{|}|https?://|<[^>]*>|displaystyle|�|^\W*\d+年\s*[-—]|[=|]|^[:：]|[：:]$')
skip_heading=re.compile('参考|外部|链接|注释|出处|相关|另见|参见|书目|延伸|列表|图片|图集|文献|注解|脚注|资料|引文|来源|书籍|阅读|注脚|备注|附录|引用|图库|影视|流行文化|文学作品|歌曲|电影|漫画|年表|游戏|参阅')
def paragraphs(raw):
    for line in raw.splitlines():
        line=line.replace('（天文符号：）','').replace('。，','。').replace('，，','，')
        line=re.sub(r'（\s*）|\(\s*\)|\u200b|\u00ad','',line.strip())
        line=re.sub(r'[ \t]+',' ',line).replace(',，','，')
        if re.match(r'^[，。；\-、）:：]|^中，|^\s*\d+\s*\.',line) or '：）' in line:
            continue
        if len(line)<12 or avoid.search(line) or not re.search('[。！？][」”）]?$',line):
            continue
        # Keep sentence boundaries, avoiding splits inside long parenthetical notes.
        part=''
        for sentence in re.split(r'(?<=[。！？])(?=[^”」』）])',line):
            if part and len(part)+len(sentence)>178 and part.count('（')==part.count('）'):
                yield part
                part=''
            part+=sentence
        if part: yield part

def entry(article):
    title,revision,text=article
    item=dict(title=title,revision=revision)
    chunks=re.split(r'^={2,6} (.+?) ={2,6}\s*$',text,flags=re.M)
    lead=list(paragraphs(chunks[0]))
    if not lead or not re.search('星|座|天体|夜空|太阳|月球|银河|太空|天区|地球|三垣|占星|神兽',lead[0]) or 'B1900' in text or '位于银经' in text or len(lead[0])>400:
        return item
    item['lead']=lead[0]
    sections=[]
    if lead[1:]:
        sections.append(dict(heading='',paragraphs=lead[1:]))
    topics=[]
    for head,raw in zip(chunks[1::2],chunks[2::2]):
        if skip_heading.search(head) or len(head)>24 or avoid.search(head):
            continue
        lines=[p for p in paragraphs(raw) if 22<=len(p)<=380]
        if lines:
            topics.append(dict(heading=head, paragraphs=lines))
    topics.sort(key=lambda t:0 if re.search('历史|神话|文化|命名|发现|词源|由来|名称|中国|古代|人类|探测',t['heading']) else 1)
    sections.extend(topics[:10])
    if sections: item['sections']=sections
    return item

def compile_book(pages):
    out={}
    for name,cn in bodies.items():
        if cn in pages: out['body:'+name]=entry(pages[cn])
    for code,cn in western.items():
        record=pages.get(aliases.get(cn,cn))
        if record and re.search('星座|天区|黄道',record[2]):
            out['CON western '+code]=entry(record)
    names=Counter(east.values())
    for key,name in {**east,**dict(zip(areas,area_titles))}.items():
        if names[name]>1:continue
        for candidate in [name+' (星官)',name]:
            if candidate not in pages:continue
            record=pages[candidate]
            if re.search('星官|二十八[星]?宿|二十八个星宿|三垣|星区|二十八个星官',record[2][:185]):
                article=entry(record)
                if article.get('lead'):
                    out[key]=article
                    break
    western_by_code={**western,'TrA':'南三角座','Aps':'天燕座'}
    counts=Counter(s['cn'] for s in stars)
    for star in stars:
        name=star['cn']
        record=pages.get(aliases.get(name,name))
        if not record:continue
        text=record[2].split('==')[0]
        hd=re.search(r'\bHD\s*(\d+)',text,re.I)
        hip=re.search(r'\bHIP\s*(\d+)',text,re.I)
        if hd and hd[1]!=star.get('hd'): continue
        if hip and hip[1]!=str(star['hip']): continue
        if re.search('是中国古代星官名|是中国星官|中国古代星官之一|中国古代星座之一',text[:90]):continue
        if not (hd or hip):
            if counts[name]!=1: continue
            con=western_by_code.get(star.get('con'))
            if not con or con not in text[:235] or '星' not in text:continue
            if re.search('星官之一|二十八宿之一|星座列表',text):continue
        article=entry(record)
        if 'lead' in article and len(text)<56 and not re.search('变星|伴星|双星|巨星|联星|食变|历史|文化|神话|名称|最亮',text):
            article=dict(title=record[0],revision=record[1])
        out[star['id']]=article
    # A shared article about several separately selectable components is a reference only.
    freq=Counter(v['revision'] for k,v in out.items() if k.startswith('hip:'))
    for k,v in out.items():
        if k.startswith('hip:') and freq[v['revision']]>1:
            out[k]=dict(title=v['title'],revision=v['revision'])
    return out

def main():
    if '--cached' in sys.argv:
        pages={k:v for file in cache.glob('*.json') for k,v in json.loads(file.read_text('utf8')).items()}
    else:
        pages=collect()
    pages.update(fetch(extra))
    pages.update(fetch(area_titles))
    for topic in more:
        full=fetch([topic],True)
        if topic in full and entry(full[topic]).get('lead'):
            pages.update(full)
    out=compile_book(pages)
    for prefix in ['hip:', 'CON western', 'body:', 'east']:
        articles=[v for k,v in out.items() if (k.startswith(prefix) if prefix!='east' else k.startswith('CON chinese') or k in areas)]
        print(prefix, len(articles), sum('lead' in v for v in articles),sum('sections' in v for v in articles))
    assert all('lead' in out.get('body:'+k,{}) for k in bodies)
    assert all('lead' in out.get('CON western '+k,{}) for k in western)
    target=Path('public/data/wiki.json')
    if target.exists() and '--cached' in sys.argv:
        previous=json.loads(target.read_text('utf8'))
        out={**previous, **out}
    target.write_text(json.dumps(out,ensure_ascii=False,indent=1)+'\n','utf8')

if __name__=='__main__':
    main()

