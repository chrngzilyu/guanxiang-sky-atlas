"""Inspect the actual WebGL figure draw calls, focus state and rendered motion."""
from pathlib import Path
import sys, json
from playwright.sync_api import sync_playwright

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
out=Path('local-recordings')
out.mkdir(exist_ok=True)
report={'errors':[], 'areas':[]}
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 a=b.new_page(viewport=dict(width=1366,height=768), reduced_motion='reduce',service_workers='block')
 a.set_default_timeout(5000)
 a.on('pageerror',lambda e:report['errors'].append(str(e)))
 a.on('console',lambda m:report['errors'].append(m.text) if m.type=='error' else None)
 a.add_init_script("""
 const proto=WebGL2RenderingContext.prototype, orig=proto.drawElements,clear=proto.clear
 window.strengths=[]
 proto.clear=function(...args){window.strengths=[];return clear.apply(this,args)}
 proto.drawElements=function(...args){
   const prog=this.getParameter(this.CURRENT_PROGRAM)
   const loc=this.getUniformLocation(prog,'strength')
   if(loc)window.strengths.push(this.getUniform(prog,loc))
   return orig.apply(this,args)
 }
 const ink=CanvasRenderingContext2D.prototype, fill=ink.fillText
 window.masks=[]
 // Every high-resolution plate now has an independent coverage plane.
 // Sample the actual catalogue edge interiors and star centres before packing.
 const probes=new WeakMap()
 for(const op of ['moveTo','lineTo','arc']){
   const orig=Path2D.prototype[op]
   Path2D.prototype[op]=function(x,y,...args){
     if(!probes.has(this))probes.set(this,[])
     const list=probes.get(this)
     if(op==='lineTo' && list.length){
       const [u,v]=list.at(-1)
       for(let i=1;i<50;i++)list.push([u+(x-u)*i/50,v+(y-v)*i/50])
     }
     if(op!=='moveTo'||!args.length)list.push([x,y])
     return orig.call(this,x,y,...args)
   }
 }
 const stroke=ink.stroke,fillPath=ink.fill,get=ink.getImageData
 ink.stroke=function(path){
   if(this.canvas.width===1600 && this.canvas.height===1280 && this.lineWidth===4 && probes.has(path))
     this.edges=probes.get(path)
   return stroke.apply(this,arguments)
 }
 ink.fill=function(path){
   if(this.edges && probes.has(path))this.joints=probes.get(path).filter((_,i)=>i%2===1)
   return fillPath.apply(this,arguments)
 }
 ink.getImageData=function(...args){
   const frame=get.apply(this,args)
   if(this.edges && this.joints){
     const points=this.edges.concat(this.joints)
     let min=255
     for(const [x,y] of points)min=Math.min(min,frame.data[(Math.round(x*8)+Math.round(y*8)*1600)*4+3])
     masks.push({min,probes:points.length})
     this.edges=this.joints=null
   }
   return frame
 }
 window.labels={}
 ink.fillText=function(...args){
   if(this.canvas.classList.contains('ink'))labels[args[0]]=args.slice(1)
   return fill.apply(this,args)
 }
 """)
 a.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
 a.goto(url)
 loc=a.locator
 loc('.guide').wait_for()
 def sample():
  return a.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(strengths))))")
 def snap(name):
  a.screenshot(path=out/(name+'.jpg'),quality=94)
 def mode(title):
  a.get_by_text(title,exact=True).click()
  a.mouse.move(710,613)
  sample()
 if loc('.intro').count():loc('.intro button').click()
 assert not sample()
 for title,count in [('现代星座',88),('中国星官',80)]:
  mode(title)
  a.wait_for_timeout(950)
  idle=sample()
  assert 0<len(idle)<=count and max(idle)<.6,idle
  snap(title)
  x,y=a.evaluate("labels['天狼星']")
  a.mouse.move(x-11,y-4)
  hover=sample()
  assert sum(v>1 for v in hover)==1,hover
  snap(title+'-悬停')
  a.mouse.click(x-11,y-4)
  loc('.details').wait_for()
  focus=sample()
  assert len(focus)==1 and focus[0]>max(hover) and '天狼星' in loc('.details').inner_text()
  snap(title+'-聚焦')
  a.mouse.move(850,618)
  assert a.evaluate("document.elementFromPoint(850,618).matches('canvas.sky:not(.pointing)')")
  a.mouse.click(850,618)
  sample()
  assert not loc('.details').count()
  assert 0<len(sample())<=count
  loc('[aria-label="星尘虚影"]').click()
  assert not sample()
  loc('[aria-label="星尘虚影"]').click()
  report[title]=dict(idle=len(idle),hoverPeak=max(hover),selected=focus)
 loc('[aria-label="星区目录"]').click()
 names=[v for v in loc('.atlas button').all_inner_texts() if '✧' in v]
 assert len(names)==168
 for i,name in enumerate(names):
  if i:loc('[aria-label="星区目录"]').click()
  loc('.atlas button').filter(has_text=name).first.click()
  loc('.details').wait_for()
  a.wait_for_function('strengths.length===1&&strengths[0]>1.6')
  values=sample()
  assert len(values)==1 and values[0]>1.6,(name,values)
  report['areas'].append(name)
  loc('[aria-label="关闭信息"]').click()
 loc('[aria-label="复位"]').click()
 a.mouse.move(100,90)
 a.wait_for_timeout(300)
 first=a.screenshot()
 a.wait_for_timeout(260)
 assert a.screenshot()==first
 a.emulate_media(reduced_motion='no-preference')
 a.wait_for_timeout(500)
 assert a.screenshot()!=first
 report['masks']=a.evaluate('masks')
 assert len(report['masks'])>=168
 assert all(m['min']>12 and m['probes'] for m in report['masks']),[m for m in report['masks'] if not m['probes'] or m['min']<=12][:5]
 report['motion']=True
 b.close()
 (out/'panorama.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
 print('Panorama:',len(report['areas']),'areas, motion:',report['motion'],'errors:',ascii(report['errors']))
 assert not report['errors']
