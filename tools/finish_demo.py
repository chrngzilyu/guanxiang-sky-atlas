"""Fit a four-minute take to 232 s and add eight seconds of credits."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,subprocess
out=Path('local-recordings')
exe=sys.argv[1] if len(sys.argv)>1 else 'ffmpeg'
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 a=b.new_page(viewport={'width':1920,'height':1080})
 a.set_content("""<meta charset=utf-8><style>
 body{background:radial-gradient(ellipse at 50% 20%,#162941,#040912 76%);color:#cfdae9;text-align:center;font:24px/1.7 'Microsoft YaHei';margin:0}
 main{height:100vh;display:grid;align-content:center;gap:26px}
 h1{font:68px SimSun;color:#ecd1a0;margin:0 0 28px}p{margin:0}small{color:#abc1d5;font-size:21px}
 </style><main><h1>观　象</h1>
 <p>星表　David Nash / Astronexus · HYG 4.1 · CC BY-SA 4.0<br>
 星图　Stellarium team, Karrie Berglund, Sun Shuwei · CC BY-SA 4.0<br>
 星历　Donald Cross · Astronomy Engine</p>
 <p>蟹状星云　NASA, ESA and Allison Loll/Jeff Hester (Arizona State University)<br>
 Acknowledgement: Davide De Martin (ESA/Hubble) · heic0515a</p>
 <p>木星　NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)<br>
 ESA/Hubble · heic1914b　　两幅哈勃影像均使用 CC BY 4.0</p>
 <small>历史地景、星尘意象、天光与轨道演示为示意　 ·　 完整出处和许可见随包 CREDITS.txt</small>
 </main>""")
 a.screenshot(path=out/'credits.png')
 b.close()
def run(*args):subprocess.run([exe,'-loglevel','error','-y',*args],check=True)
run('-i',out/'Guanxiang.webm','-loop','1','-t','8','-i',out/'credits.png','-filter_complex',
 '[0:v]setpts=(PTS-STARTPTS)*232/240,fps=25,tpad=stop_mode=clone:stop_duration=5,trim=end_frame=5800,setsar=1,format=yuv420p[v];[1:v]fps=25,setsar=1,format=yuv420p[end];[v][end]concat=n=2:v=1:a=0[film]',
 '-map','[film]','-c:v','libx264','-preset','veryfast','-crf','18','-movflags','+faststart',out/'Guanxiang-demo.mp4')
check=subprocess.check_output([exe,'-v','error','-xerror','-i',out/'Guanxiang-demo.mp4',
 '-progress','pipe:1','-nostats','-f','null','-'],text=True)
assert 'frame=6000\n' in check and 'out_time_us=240000000\n' in check,check[-400:]
run('-i',out/'Guanxiang-demo.mp4','-vf','fps=1/8,scale=320:-2,tile=5x6','-frames:v','1','-q:v','3',out/'final-film.jpg')
print('Video decoded successfully')
