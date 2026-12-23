"""Build the original Guanxiang instrument from scratch in a background Blender process.
blender -b --factory-startup -P tools/blender/opening/armillary.py -- proofs|sequence
"""
import bpy as b, sys, os
from pathlib import Path
from math import pi, tau, sin, cos, radians, exp
from mathutils import Vector
assert b.app.background, 'Run with -b --factory-startup'
b.ops.wm.read_factory_settings(use_empty=True)
root=Path(__file__).resolve().parents[3]
out=root/'local-recordings/t32-opening'
(out/'frames').mkdir(exist_ok=True,parents=True)
scene=b.context.scene
scene.render.engine='CYCLES'
scene.render.film_transparent=True
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.fps=60
scene.frame_start=1
scene.frame_end=265
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.compression=15
scene.render.use_persistent_data=True
scene.cycles.samples=18
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.cycles.sample_clamp_indirect=2
try:
    p=b.context.preferences.addons['cycles'].preferences
    p.compute_device_type='OPTIX'
    p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    if any(d.use for d in p.devices):
        scene.cycles.device='GPU'
        scene.cycles.denoiser='OPTIX'
except Exception as e: print(e)
scene.world=b.data.worlds.new('夜色')
scene.world.color=(.14,.17,.22)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
def obj(name,data=None,parent=None,pos=(0,0,0)):
    o=b.data.objects.new(name,data)
    scene.collection.objects.link(o)
    o.parent=parent
    o.location=pos
    return o
def metal(name,rgb,rough,brushed=False):
    mat=b.data.materials.new(name)
    mat.diffuse_color=(*rgb,1)
    mat.use_nodes=True
    n=mat.node_tree.nodes
    link=mat.node_tree.links.new
    bs=n.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Metallic'].default_value=.9
    bs.inputs['Roughness'].default_value=rough
    if brushed:
        uv=n.new('ShaderNodeTexCoord')
        stretch=n.new('ShaderNodeVectorMath')
        stretch.operation='MULTIPLY'
        stretch.inputs[1].default_value=(.12,1,1)
        link(uv.outputs['Object'],stretch.inputs[0])
        noise=n.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=240
        noise.inputs['Detail'].default_value=2
        link(stretch.outputs[0],noise.inputs[0])
        bump=n.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.28
        bump.inputs['Distance'].default_value=.0026
        link(noise.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],bs.inputs['Normal'])
        for node,xy in zip([uv,stretch,noise,bump],[(-1210,80),(-990,80),(-760,80),(-490,80)]):node.location=xy
    return mat
steel=metal('玄铁 · 细拉丝',(.054,.073,.096),.32,True)
gold=metal('错金 · 暖',(.82,.475,.158),.26,True)
brass=metal('古铜',(.235,.115,.048),.31,True)
ink=metal('凹槽',(.012,.018,.025),.41)
light=metal('刻度 · 浅金',(.91,.682,.354),.28)
def mesh(name,pts,faces,mat,parent,bevel=0):
    m=b.data.meshes.new(name)
    m.from_pydata(pts,[],faces)
    m.materials.append(mat)
    m.update()
    o=obj(name,m,parent)
    if bevel:
        mod=o.modifiers.new('倒角','BEVEL')
        mod.width=bevel
        mod.segments=3
        mod.limit_method='ANGLE'
        mod.harden_normals=True
        o.modifiers.new('面法线','WEIGHTED_NORMAL')
    return o
def ring(p,r,w,h,z,mat,bevel=.005,name='环',steps=192):
    # Annular section, open bore along local Z.
    pts=[];faces=[]
    for j in range(steps):
        a=j*tau/steps
        for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            pts.append(((r+x*w/2)*cos(a),(r+x*w/2)*sin(a),z+y*h/2))
        for k in range(4):
            u=j*4+k;v=j*4+(k+1)%4
            faces.append((u,(u+4)%(steps*4),(v+4)%(steps*4),v))
    o=mesh(name,pts,faces,mat,p,min(bevel,h*.42,w*.42))
    for poly in o.data.polygons:poly.use_smooth=poly.index%2==1
    return o
def marks(p,r,z,count,width,length,mat,major=5):
    pts=[];faces=[]
    for j in range(count):
        a=j*tau/count
        l=length*(1 if j%major==0 else .56 if j%2==0 else .31)
        w=width*(1.65 if j%major==0 else 1)
        i=len(pts)
        for d in (0,.0025):
            for x,y in [(-w,-l),(w,-l),(w,0),(-w,0)]:
                pts.append((x*cos(a)-(r+y)*sin(a),x*sin(a)+(r+y)*cos(a),z+d))
        faces.extend([tuple(i+k for k in f) for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]])
    return mesh('分度 · '+str(count),pts,faces,mat,p)
base=obj('天机 · 总成')
fixed=obj('六合仪 · 宿度盘',None,base)
ring(fixed,2.72,.38,.21,0,steel,.025,'二十八宿')
for r,w,z,h,m in [(2.89,.025,.103,.024,gold),(2.55,.024,.103,.024,gold),(2.65,.008,.105,.005,light),(2.837,.007,.105,.005,brass),(2.91,.009,0,.053,brass),(2.527,.014,0,.046,gold)]:
    ring(fixed,r,w,h,z,m)
marks(fixed,2.637,.105,560,.0021,.065,light)
marks(fixed,2.874,.105,280,.002,.029,gold)
marks(fixed,2.826,.105,28,.004,.165,brass)
font=b.data.fonts.load(os.getenv('GUANXIANG_FONT','C:/Windows/Fonts/simkai.ttf'))
for j,ch in enumerate('角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'):
    a=(j-20.5)*tau/28
    c=b.data.curves.new('宿 · '+ch,'FONT')
    c.body=ch;c.font=font;c.align_x='CENTER';c.align_y='CENTER'
    c.size=.183;c.extrude=.001;c.bevel_depth=.00065;c.bevel_resolution=1
    c.resolution_u=5
    o=obj(ch,c,fixed,(-sin(a)*2.743,cos(a)*2.743,.1055))
    o.rotation_euler.z=a
    c.materials.append(light)
    b.context.view_layer.objects.active=o
    o.select_set(True)
    b.ops.object.convert(target='MESH')
    o.select_set(False)
def band(name,r,w,mat):
    p=obj(name,None,base)
    ring(p,r,w,.16,0,mat,.015)
    for sign in (-1,1):
        ring(p,r+sign*(w/2-.018),.013,.168,0,gold,.004)
        ring(p,r+sign*w/2,.008,.009,.051,light,.002)
        ring(p,r+sign*w/2,.008,.009,-.051,light,.002)
    marks(p,r+w/2-.035,.08,360,.003,w-.061,light,10)
    marks(p,r+w/2-.035,-.0825,360,.003,w-.061,gold,10)
    return p
equator=band('赤道环',2.37,.186,brass)
ecliptic=band('黄道环',2.11,.16,steel)
meridian=band('子午环',1.91,.14,brass)
gimbal=band('四游仪',1.71,.17,steel)
def axle(p,x,y,z,rx,ry,diam,deep):
    a=obj('轴承',None,p,(x,y,z))
    a.rotation_euler=(rx,ry,0)
    for k,scale,t,m in [(0,.74,1,brass),(.39,1,.18,steel),(.49,.82,.07,gold),(.54,.54,.1,brass),(.6,.26,.05,light),(-.38,.93,.1,gold)]:
        ring(a,diam*scale*.501,diam*scale,deep*t,deep*k,m,.008,steps=64)
    return a
for s in [-1,1]:
    axle(base,2.88*s,0,0,0,s*pi/2,.24,.93)
    axle(base,2.73*s,0,.102,0,0,.135,.13)
    col=obj('承柱',None,base,(s*3.13,-1.69,0))
    col.rotation_euler.x=-pi/2
    for z,r,h,m in [(0,.102,3.11,steel),(-1.32,.17,.5,brass),(-1.05,.195,.055,gold),(-.97,.139,.12,steel),(.95,.117,.12,brass),(1.08,.14,.04,gold),(1.28,.16,.34,steel),(1.47,.21,.05,gold),(1.53,.22,.079,brass)]:
        ring(col,r*.501,r,h,z,m,.009,steps=72)
    for j in range(8):
        a=j*tau/8
        rib=obj('金线',None,col,(.1*sin(a),.1*cos(a),0))
        ring(rib,.005,.01,1.88,0,gold,.001,steps=12)
    axle(gimbal,s*1.61,0,0,0,s*pi/2,.155,.42)
    # Openwork cloud brackets at the foot of the meridian circle.
    for j,(cx,cy,r) in enumerate([(2.764,-2.58,.34),(2.34,-2.88,.18),(2.96,-2.02,.097)]):
        curve=b.data.curves.new('卷云','CURVE')
        curve.dimensions='3D'
        curve.bevel_depth=.039 if j==0 else .023
        curve.bevel_resolution=4
        line=curve.splines.new('POLY')
        line.points.add(96)
        for k,q in enumerate(line.points):
            a=k/96*tau*1.45
            radius=r*(1-k/101)
            q.co=((cx+radius*cos(a))*s,cy+radius*sin(a),.02,1)
        curve.materials.append(gold)
        obj('云纹',curve,base)
    for i,(x,y,angle,h) in enumerate([(2.64,-3.06,-.16,1.03),(2.99,-2.27,-1.05,.67),(2.32,-2.42,.76,2.04)]):
        rib=obj('云托',None,base,(s*x,y,0))
        rib.rotation_euler=(0,pi/2,angle*s)
        ring(rib,.022,.044,h,0,brass,.005,steps=24)
    for p,rad in [(equator,2.37),(meridian,1.91),(ecliptic,2.11)]:
        axle(p,rad*s,0,.073,0,0,.086,.084)
pedestal=obj('台座',None,base,(0,-3.25,0))
pedestal.rotation_euler.x=-pi/2
pedestal.scale.y=.42
for z,r,h,m in [(0,3.58,.22,steel),(.108,3.53,.028,gold),(-.11,3.68,.061,brass),(-.16,3.75,.05,gold),(-.214,3.76,.07,steel),(.18,.44,.16,brass),(.27,.28,.11,gold)]:
    ring(pedestal,r*.501,r,h,z,m,.012)
ring(pedestal,3.38,.015,.009,.111,gold,.002)
ring(pedestal,3.04,.015,.009,.111,gold,.002)
marks(pedestal,3.35,.111,360,.007,.282,gold,10)
for j in range(2):
    ring(pedestal,3.581,.005,.01,.058-j*.116,gold,.002)
tube=obj('窥管 · 通孔',None,gimbal)
for s in (-1,1):
    axle(tube,s*1.02,0,0,0,s*pi/2,.092,1.21)
    axle(tube,s*.498,0,0,0,s*pi/2,.22,.19)
    axle(tube,s*.498,0,.068,0,0,.135,.24)
    for z,r,w,h,m in [(.99,.46,.15,.18,brass),(1.09,.468,.187,.046,gold),(1.14,.44,.16,.062,steel),(1.173,.488,.015,.015,light),(1.173,.369,.014,.015,gold),(.82,.452,.094,.076,gold),(.73,.441,.083,.038,brass),(.45,.436,.058,.038,light),(.051,.463,.07,.076,brass)]:
        ring(tube,r,w,h,z*s,m,.008)
    for j in range(10):
        ring(tube,.37,.046,.028,(.068+j*.107)*s,brass if j%3==0 else ink,.006)
ring(tube,.412,.07,2.19,0,steel,.013,'通光筒')
marks(tube,.474,1.172,120,.0025,.083,light,10)
def softbox(name,pos,aim,power,size,height,color):
    l=b.data.lights.new(name,'AREA');l.shape='RECTANGLE';l.size=size;l.size_y=height;l.energy=power;l.color=color
    o=obj(name,l,None,pos)
    o.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return o
key=softbox('暖光',(-4,4,4),(0,1,0),550,4.4,1.2,(1,.8,.56))
softbox('月色',(4,2,-2),(0,0,0),780,5,2,(.47,.68,1))
softbox('描边',(-3,-2,-3),(0,0,0),460,3,1,(1,.57,.31))
softbox('天光',(1,6,1),(0,0,0),475,4,.6,(.75,.86,1))
softbox('正面',(1,-2,6),(0,0,0),185,3,4,(.76,.85,1))
cam=scene.camera=obj('穿孔镜头',b.data.cameras.new('定焦'))
cam.data.lens=44
cam.data.clip_start=.008
def ease(t,a,z):
    f=min(1,max(0,(t-a)/(z-a)))
    return f*f*(3-2*f)
def rot(o,x,y,z):
    o.rotation_euler=tuple(map(radians,(x,y,z)))
    o.keyframe_insert('rotation_euler')
for f in range(1,266):
    scene.frame_set(f)
    t=(f-1)/60
    pull=ease(t,.18,2.16)
    aim=ease(t,1.15,2.93)
    rot(base,-4*(1-aim),-25*ease(t,0,1.5)*(1-aim),-9*(1-aim))
    rot(fixed,0,0,-5+5*ease(t,0,2.6))
    rot(equator,23+41*ease(t,.1,2.49),0,-35+35*ease(t,.12,2.5))
    rot(ecliptic,-53+25*ease(t,.6,2.68),-15-26*ease(t,.35,2.65),16)
    rot(meridian,5+19*ease(t,.44,2.82),65-22*ease(t,.7,2.82),-33)
    rot(gimbal,48*(1-ease(t,.55,2.95)),0,37*(1-ease(t,.4,2.93)))
    rot(tube,39*(1-ease(t,1.29,3.04)),0,0)
    # Slow in the eyepiece. The back lip leaves the frustum before the last frame.
    zoom=ease(t,2.94,4.4)
    cam.location=(.42*(1-pull),2.65-2.98*pull+.33*ease(t,2.62,3.39),1.33*exp(2.614*pull)*(1-zoom)**2-1.19*zoom**3)
    cam.keyframe_insert('location')
    key.location.x=-4+6*ease(t,-.2,2)
    key.keyframe_insert('location')
scene.frame_set(131)
for screen in b.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False
scene.render.filepath='//frames/'
mode=sys.argv[-1]
if mode=='sequence':
    scene.render.use_motion_blur=True
    scene.render.motion_blur_shutter=.38
    b.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name('armillary.blend')))
    scene.render.filepath=str(out/'frames')+os.sep
    scene.render.use_overwrite=True
    scene.frame_end=int(os.getenv('GUANXIANG_END_FRAME','265'))
    b.ops.render.render(animation=True)
else:
    scene.render.resolution_percentage=50
    scene.cycles.samples=5
    for f in [1,27,53,67,91,111,117,123,126]:
        scene.frame_set(2*f-1)
        scene.render.filepath=str(out/f'proof{f}.png')
        b.ops.render.render(write_still=True)

