"""Render the actual catalogue through the application's masks on a local Vite server."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys, json

out=Path("local-recordings/t35")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":1600,"height":1840})
    page.goto((sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:5195/')+'data/stars.json')
    page.set_content('<style>body{margin:0;background:#080e1a}</style><canvas width="1600" height="1840"></canvas>')
    results=page.evaluate("""async ()=>{
      const {atlas}=await import('/src/astro/atlas.ts')
      const {figures,makeFigure,plates}=await import('/src/render/figures.ts')
      const d=await (await fetch('/data/stars.json')).json()
      const stars=new Map(d.stars.map(s=>[s.id,s]))
      const areas=atlas(d).filter(a=>figures[a.key])
      const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
      const tile=document.createElement('canvas')
      tile.width=400; tile.height=320
      const c=tile.getContext('2d')
      const report=[]
      window.paint=async chinese=>{
        ctx.clearRect(0,0,1600,1840)
        let count=0
        for(const a of areas.filter(a=>a.chinese===chinese)){
          let image
          if(!a.chinese){image=new Image(); image.src='/plates/'+plates[a.key]; await image.decode()}
          const {mask,plane}=makeFigure(a,stars,image,2)
          const data=mask.image.data, frame=c.createImageData(400,320)
          let total=0,clip=0
          for(let i=0;i<data.length;i+=2){
            const v=data[i]
            if(v>30)total++
            if(v>30 && ((i/2)%400===0 || (i/2)%400===399 || i<800 || i>=data.length-800))clip++
            frame.data[2*i]=v;frame.data[2*i+1]=v*.84;frame.data[2*i+2]=v*.65;frame.data[2*i+3]=255
          }
          c.putImageData(frame,0,0)
          const x=count%8*200,y=Math.floor(count/8)*167
          ctx.drawImage(tile,x,y,200,150)
          ctx.font='13px Microsoft YaHei';ctx.fillStyle='#f6ce96';ctx.fillText(a.name,x+8,y+163)
          report.push([a.key,total,clip])
          mask.dispose();plane.dispose();count++
        }
        return report
      }
      return await paint(true)
    }""")
    page.screenshot(path=out/'east.png',clip=dict(x=0,y=0,width=1600,height=1670))
    rows=page.evaluate('paint(false)')
    page.screenshot(path=out/'west.png')
    (out/'plates.json').write_text(json.dumps(rows,ensure_ascii=False),encoding='utf8')
    print(len(rows), [r for r in rows if r[1]<100 or r[2]])
    assert len(results)==80 and len(rows)==168 and all(r[1]>100 and not r[2] for r in rows)
    browser.close()
