"""Animate the packed observatory. All spatial axes use the model's Y-up convention."""
from pathlib import Path
import bpy as b,sys,math
from math import sin,cos,radians,exp,log
from mathutils import Matrix,Vector,Euler
assert b.app.background
folder=Path(__file__).resolve().parent
mode=sys.argv[-1]
preview=mode=='plan'
s=b.context.scene
cam=s.camera
motors=[s.objects[n] for n in ('赤道环','黄道环','子午环','四游仪','窥管 · 通孔')]
lights=[s.objects[n] for n in ('西照','月色','天光','台面反光','字口')]
for o in [cam,*motors,*lights]:
    o.animation_data_clear()
    if o.data:o.data.animation_data_clear()
b.data.orphans_purge(do_recursive=True)
prefs=b.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'
prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU'
s.render.resolution_x,s.render.resolution_y=3840,2160
s.render.resolution_percentage=20 if preview else 100
s.render.fps=30
s.render.use_motion_blur=not preview
s.render.motion_blur_shutter=.27
s.render.image_settings.compression=8
s.render.use_persistent_data=True
s.render.use_overwrite=preview
s.cycles.samples=5 if preview else 14
s.cycles.adaptive_threshold=.032
s.cycles.max_bounces=3
s.frame_start,s.frame_end=1,360
s.timeline_markers.clear()
for t,n in [(0,'井宿'),(2,'循环'),(4,'轮转'),(6.4,'仰观'),(8,'入轴'),(10.8,'穿筒'),(11.9,'天河')]:
    s.timeline_markers.new(n,frame=round(t*30)+1)
def ease(t,a,b):
    u=min(1,max(0,(t-a)/(b-a)))
    return u*u*(3-2*u)
def mix(x,y,u):return x+(y-x)*u
# Time, subject coordinates, distance, azimuth, elevation, lens. Monotone cubic interpolation.
path=[
(0,-.304,2.733,.104,.798,.314,-.711,64),
(.5,-.3,2.731,.104,.815,.324,-.706,64),
(1.8,.087,2.685,.088,1.14,.45,-.635,61),
(2.85,.667,2.38,.044,1.96,.616,-.46,55),
(4,1.038,1.37,.0,4.16,.699,-.382,49),
(5.25,.398,.26,0,9.57,.568,-.29,43),
(6.62,0,-.395,0,14.9,.322,-.209,40),
(7.2,0,-.34,0,14.71,.23,-.205,40),
(8.3,0,0,0,10.6,.081,-.304,40),
(9.6,0,0,0,4.12,0,-.38,42),
(10.54,0,0,0,1.54,0,-.38,44),
(11.86,0,0,0,-1.36,0,-.38,44),
(12,0,0,0,-1.41,0,-.38,44)]
def spline(t):
    i=next(k for k in range(len(path)-1) if t<=path[k+1][0])
    a,c=path[i:i+2]
    span=c[0]-a[0]
    u=(t-a[0])/span
    def slope(k,j):
        if k==0 or k==len(path)-1:return 0
        prev,now,nxt=path[k-1:k+2]
        x=(now[j]-prev[j])/(now[0]-prev[0])
        y=(nxt[j]-now[j])/(nxt[0]-now[0])
        return 2*x*y/(x+y) if x*y>0 else 0
    return [mix(a[j],c[j],u*u*(3-2*u))+span*u*(1-u)*((1-u)*slope(i,j)-u*slope(i+1,j)) for j in range(1,len(a))]
def key(o,*names):
    for n in names:o.keyframe_insert(n)
cam.rotation_mode='QUATERNION'
cam.data.dof.use_dof=True
prev=None
for f in range(1,361):
    s.frame_set(f)
    t=(f-1)/30
    rot=Matrix.Identity(3)
    for j,(m,start,end) in enumerate(zip(motors,(42,-31,-69,14,13),(69,-57,-56,31,19))):
        angle=radians(mix(start,end,ease(t,.75+.36*j,10.9+.16*j)))
        m.rotation_euler[j%2]=angle
        rot=rot@m.rotation_euler.to_matrix()
        key(m,'rotation_euler')
    axis=rot.col[2].copy()
    x,y,z,dist,yaw,pitch,lens=spline(t)
    follow=ease(t,7.62,9.84)
    sight=Vector((sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))).lerp(axis,follow).normalized()
    if 6.1<t<9.5:
        # Smoothly ease the camera above the front terrace while circling below the pivot.
        floor=-3.38
        gap=y+sight.y*dist-floor
        new_y=floor+.5*(gap+math.sqrt(gap*gap+.11))
        lift=(new_y-y)/dist
        sight.y=mix(sight.y,lift,ease(t,6.1,6.75)*(1-ease(t,8.9,9.5)))
        sight.normalize()
    cam.location=Vector((x,y,z))+sight*dist
    right=Vector((0,1,0)).cross(sight).normalized()
    q=Matrix((right,sight.cross(right),sight)).transposed().to_quaternion()
    if prev and prev.dot(q)<0:q.negate()
    prev=q
    cam.rotation_quaternion=q
    cam.data.lens=lens
    cam.data.dof.focus_distance=max(.62,dist-.45*ease(t,4,10))
    cam.data.dof.aperture_fstop=9.5+24*ease(t,1.4,4.9)
    key(cam,'location','rotation_quaternion')
    key(cam.data,'lens')
    key(cam.data.dof,'focus_distance','aperture_fstop')
    glint=lights[-1]
    u=ease(t,0,2.4)
    glint.location=(-1.22+1.26*u,3.34+.13*u,.416+.27*u)
    glint.rotation_euler=(Vector((x,2.72,.105))-glint.location).to_track_quat('-Z','Y').to_euler()
    key(glint,'location','rotation_euler')
    for l,start,end in zip(lights,(180,560,68,145,18),(1220,1060,505,310,0)):
        l.data.energy=mix(start,end,ease(t,1.1,4.6)) if l!=glint else (18-11*u)*(1-ease(t,1.2,3.15))
        if l==lights[1]:
            l.data.energy*=1-.82*ease(t,8.95,10.42)
        key(l.data,'energy')
    if f%15==1: print(f,'camera',tuple(round(k,2) for k in cam.location),'tube elevation',round(math.degrees(math.asin(-axis.y)),2),flush=True)
    if t>=9.85:assert (cam.location-axis*dist).length<.0001
frames=folder/'frames'
frames.mkdir(exist_ok=True)
s.frame_set(201)
if mode in ('plan','bench'):
    for f in ([1,44,78,95,120,145,170,200,225,251,273,291,309,321,331,340,349,360] if preview else [1,200,325]):
        s.frame_set(f)
        s.render.filepath=str(folder/f'{mode}{f}.png')
        b.ops.render.render(write_still=True)
else:
    assert mode=='master'
    s.render.filepath='//frames/'
    b.ops.wm.save_as_mainfile(filepath=str(folder/'ascent.blend'),compress=True,relative_remap=False)
    s.render.filepath=str(frames)+'/'
    b.ops.render.render(animation=True)
