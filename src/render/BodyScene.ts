import * as T from 'three'
import { Body } from 'astronomy-engine'
import type { SolarTarget } from '../astro/bodies'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { type Star } from '../domain/types'

type DetailTarget = SolarTarget | Star
const isStar = (target: DetailTarget): target is Star => 'hip' in target

export interface Detail {
  target: DetailTarget
  yaw: number
  pitch: number
  zoom: number
  clean?: boolean
  status: 'loading' | 'ready' | 'fallback'
}

const vertexShader = `
 varying vec2 tex;
 varying vec3 point,normalV,tangentV;
 void main(){
   point=position;
   normalV=normalize(normalMatrix*normal);
   tangentV=normalMatrix*vec3(position.z,0.,-position.x);
   tex=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`
const fragmentShader = `
 varying vec2 tex;
 varying vec3 point,normalV,tangentV;
 uniform sampler2D photo;
 uniform sampler2D rings;
 uniform vec3 sunLocal;
 uniform sampler2D heightMap;
 uniform sampler2D cloudMap;
 uniform sampler2D nightMap;
 uniform bool hasClouds;
 uniform bool hasNight;
 uniform bool loaded,ring;
 uniform bool hasHeight;
 uniform int style;
 uniform vec3 tint;
 uniform float seed,seconds;
 float vein(float r,float freq){
   return sin(r*freq)*(1.-smoothstep(1.2,3.14,fwidth(r)*freq));
 }
 float hash(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 p){
   vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
   vec3 d=vec3(1,0,0);
   return mix(mix(mix(hash(i),hash(i+d),f.x),mix(hash(i+d.yxz),hash(i+d+d.yxz),f.x),f.y),
              mix(mix(hash(i+d.yzx),hash(i+d+d.yzx),f.x),mix(hash(i+d.yxz+d.yzx),hash(i+1.),f.x),f.y),f.z);
 }
 void main(){
   vec3 n=normalize(normalV), L=normalize(vec3(-.85,.55,.68));
   if(style==10)L=normalize(vec3(-.61,.41,.87));
   if(style==3)L=normalize(vec3(-.58,.33,.96));
   if(style==9)L=normalize(vec3(-.88,.33,.51));
   if(style==8)L=normalize(vec3(-.77,.33,.83));
   float edge=pow(max(0.,1.-abs(n.z)),3.);
   if(ring){
     float r=length(point);
     vec4 ice=loaded ? texture2D(rings,vec2((r-1.2323)/1.0986,.5)) : vec4(tint,.56);
     // Test a ray to the sun in unit-sphere space, compensating for polar flattening.
     vec3 ellipsoid=vec3(1.,1./.902038,1.);
     vec3 light=normalize(sunLocal*ellipsoid);
     vec3 p=point*ellipsoid;
     float dist=length(p-light*min(dot(p,light),0.));
     float sun=smoothstep(.99,1.01,dist);
     float elevation=abs(sunLocal.y);
     float front=smoothstep(-.04,.04,sunLocal.y*normalV.z);
     float scatter=mix(.29,.93,front)*(.46+.54*sqrt(elevation));
     float band=pow(ice.a,1.38);
     vec3 color=ice.rgb*(.034+sun*scatter)*(.32+.68*band);
     gl_FragColor=vec4(color,band);
   }else{
     float h=point.y, a=noise(point*6.), b=noise(point*18.), c=noise(point*79.);
     vec3 base=tint;
     vec2 surfaceUv=tex;
     // Hubble's map covers approximately 160 degrees of latitude. Blend into
     // the mean of the last observed parallels where the poles are missing.
     if(style==1) surfaceUv.y=(tex.y-.5)*3600./3196.+.5;
     if(loaded)base=texture2D(photo,surfaceUv).rgb;
     else if(style==1 || style==5 || style==6 || style==7){
       float y=h+.014*a+.006*b+.001*c;
       float belts=vein(y,21.)+.42*vein(y,124.)+.34*vein(y,90.)+.16*vein(y,310.);
       float swirl=noise(point*24.+a*4.+b*1.3)+.4*noise(point*87.+b*3.);
       if(style==5){
         float clouds=noise(point*5.+swirl*.65+2.*a);
         base*=.55+.27*swirl+.55*clouds;
         base=mix(base,vec3(1.,.83,.5),smoothstep(.59,.91,clouds)*.44);
       }else if(style==6){
         base*=.84+.021*belts+.05*swirl+.12*smoothstep(.17,1.,h);
       }else if(style==7){
         float storm=length((point-vec3(-.96,-.27,.08))*vec3(1.,1.9,.86));
         base*=.69+.076*belts+.18*swirl-.41*(1.-smoothstep(.07,.21,storm));
         base+=vec3(.26,.31,.37)*smoothstep(.92,1.13,swirl)*smoothstep(.27,.82,abs(h));
       }else{
         base*=.82+.13*belts+.1*swirl;
         base=mix(base,vec3(.23,.37,.34),smoothstep(.7,1.,abs(h))*.62);
       }
     }
     float diffuse=pow(max(0.,dot(n,L)),.68);
     vec3 lit=base*(.016+1.24*diffuse)+vec3(.08,.13,.24)*edge*(.09+diffuse);
     if(style==3 || style==8){
       float mu=max(0.,n.z), incidence=max(0.,dot(n,L));
       float phase=2.*incidence/max(.02,incidence+mu);
       if(loaded){
         vec3 low=texture2D(photo,tex,1.65).rgb;
         base=max(vec3(0.),base+.45*(base-low));
       }
       if(style==8){
         base=pow(base,vec3(1.15))*vec3(1.12,1.055,.98);
         lit=base*(.001+mix(incidence,phase,.52)*1.22);
       }else{
         float dust=dot(base,vec3(.32,.56,.12));
         base=mix(base,vec3(dust),.28)*vec3(1.06,1.19,1.16);
         float air=pow(1.-mu,3.)*smoothstep(-.07,.31,dot(n,L));
         lit=base*(.003+mix(incidence,phase,.27)*1.29)+air*vec3(.22,.141,.09);
       }
     }
     if(style==10){
       // Intersect the ray with the equatorial plane and sample the same optical profile.
       float t=-point.y/(abs(sunLocal.y)<.0001?.0001:sunLocal.y);
       float r=length(point.xz+t*sunLocal.xz);
       float u=(r-1.2323)/1.0986;
       float depth=texture2D(rings,vec2(clamp(u,.0,1.),.5)).a;
       float occlusion=loaded && t>0. && u>0. && u<1. ? pow(depth,1.18) : 0.;
       float mu=max(0.,dot(n,L));
       float angle=dot(n,L);
       float twilight=.5*(angle+sqrt(angle*angle+.002))*smoothstep(-.14,.02,angle);
       float light=pow(twilight,.82)*(.59+.41*sqrt(max(n.z,0.)));
       vec3 clouds=base*vec3(1.,.99,1.015);
       if(loaded)clouds=max(vec3(.055),clouds+(base-texture2D(photo,tex,2.8).rgb)*.85);
       float polar=smoothstep(.56,.9,abs(point.y));
       clouds*=mix(vec3(1.),vec3(.78,.85,.92),polar);
       lit=clouds*(.001+light*(1.13-.99*occlusion)+.004*abs(point.y));
       lit+=vec3(.055,.074,.098)*edge*sqrt(mu);
     }
     if(style==2 || style==4){
       vec3 p=point+vec3(seed,seed*.5,-seed)*.013;
       vec3 drift=vec3(sin(seconds*.13+a*4.),cos(seconds*.17+b*3.),sin(seconds*.21+c))* .16;
       float flow=noise(p*9.+drift)+.51*noise(p*27.+a*2.+drift*1.8);
       float grain=noise(p*87.+flow*2.)*.65+noise(p*236.+b)*.30+.17*noise(p*515.);
       float facula=smoothstep(.54,.83,grain+.13*(flow-.75));
       float spots=1.-smoothstep(.12,.3,flow+.12*grain);
       float limb=.21+.79*pow(abs(n.z),.64);
       lit=tint*limb*(.29+.44*flow+.79*grain+.52*facula)*(1.-.8*spots);
       lit+=vec3(.18,.13,.075)*facula*limb;
       if(style==2 && loaded){
         // The green channel of the 304 Å colour composite retains detail where red clips.
         float signal=sqrt(base.g);
         float diffuseSun=sqrt(texture2D(photo,tex,2.4).g);
         float plasma=clamp(signal+.42*(signal-diffuseSun)+.11*(grain-.56),0.,1.);
         float activity=smoothstep(.43,.82,plasma);
         vec3 solar=mix(vec3(.61,.060,.004),vec3(1.24,.45,.034),smoothstep(.08,.55,plasma));
         solar=mix(solar,vec3(1.45,.92,.44),activity);
         lit=solar*(.79+.31*grain)*limb;
       }
     }
     if(style==9){
       float mu=dot(n,L);
       float day=smoothstep(-.065,.14,mu);
       float ocean=smoothstep(.012,.085,base.b-base.r);
       float clouds=hasClouds ? texture2D(cloudMap,tex).r : 0.;
       float shade=hasClouds ? texture2D(cloudMap,tex+vec2(-.00032,.00047)).r : 0.;
       vec3 land=loaded ? max(vec3(0.),base+.38*(base-texture2D(photo,tex,1.85).rgb)) : base;
       vec3 surface=land*(1.-.48*shade)*mix(vec3(1.),vec3(.58,.82,.98),ocean);
       float cover=pow(clouds,1.4);
       vec3 daylight=mix(surface,vec3(.92,.965,1.),cover)*diffuse*1.19;
       // Suppress the source's blue ocean pedestal and attenuate lights below clouds.
       vec3 lights=hasNight ? texture2D(nightMap,tex).rgb : vec3(0.);
       float city=max(0.,dot(lights,vec3(.72,.28,0.))-.003);
       vec3 night=vec3(.001,.002,.006)+vec3(1.,.58,.21)*city*1.75*(1.-.80*cover);
       lit=mix(night,daylight,day);
       float glint=pow(max(0.,dot(n,normalize(L+vec3(0.,0.,1.)))),145.);
       lit+=vec3(.69,.79,.91)*glint*ocean*(1.-cover)*day;
       float rim=pow(1.-clamp(n.z,0.,1.),3.6);
       lit+=vec3(.045,.24,.79)*day*(.018+.75*rim);
       lit+=vec3(.23,.083,.027)*exp(-abs(mu)*28.)*rim;
     }
     if(loaded && (style==1 || style==5 || style==6 || style==7)){
       vec3 atmosphere=style==5 ? vec3(1.,.78,.52) : style==1 ? vec3(.8,.7,.62) : vec3(.34,.72,1.);
       vec3 detail=base-texture2D(photo,surfaceUv,2.15).rgb;
       float limb=pow(max(0.,n.z),.32);
       vec3 albedo=max(vec3(.001),base+detail*(style==5?.78:.48));
       if(style==1){
         float polar=smoothstep(.465,.555,abs(surfaceUv.y-.5));
         albedo=mix(albedo,textureLod(photo,surfaceUv,8.).rgb,polar);
         albedo*=vec3(.96,.985,1.04);
       }else if(style==5){
         albedo*=vec3(1.,.985,.94);
       }else{
         // Preserve the observed smooth ice-giant limbs. Increase the contrast of
         // existing belts and storms, without painting procedural stripes over them.
         vec3 broad=texture2D(photo,tex,5.5).rgb;
         albedo=max(vec3(.01),albedo+(base-broad)*(style==7?.65:.36));
         albedo*=style==7?vec3(.72,.89,1.02):vec3(.88,1.02,1.04);
       }
       // A short twilight falloff keeps the cloud deck from ending at a hard cut.
       float mu=dot(n,L);
       float width=style==5 ? .085 : .047;
       float sunlight=.5*(mu+sqrt(mu*mu+width*width))*smoothstep(-.19,.04,mu);
       float scatter=pow(max(0.,sunlight),.82);
       lit=albedo*(.0004+1.32*scatter*(.55+.45*limb));
       lit+=atmosphere*edge*scatter*.16;
     }
     if(style==0){
       // The sphere occludes sunlight. Local crater slopes can only redistribute
       // light on the day side, even when the relief texture is still loading.
       float horizon=dot(n,L);
       vec3 slope=n;
       if(hasHeight){
         vec2 px=1./vec2(textureSize(heightMap,0));
         float west=texture2D(heightMap,tex-vec2(px.x,0.)).r;
         float east=texture2D(heightMap,tex+vec2(px.x,0.)).r;
         float south=texture2D(heightMap,tex-vec2(0.,px.y)).r;
         float north=texture2D(heightMap,tex+vec2(0.,px.y)).r;
         vec3 tangent=length(tangentV)>.00001 ? normalize(tangentV) : vec3(1.,0.,0.);
         vec3 bitangent=normalize(cross(n,tangent));
         slope=normalize(n+3.2*((west-east)*tangent+(south-north)*bitangent));
       }
       float incidence=max(0.,dot(slope,L));
       float lunar=2.*incidence/max(.06,incidence+max(0.,n.z));
       if(loaded)base=max(vec3(0.),base+.35*(base-texture2D(photo,tex,1.7).rgb));
       lit=base*mix(incidence,lunar,.48)*1.17*smoothstep(0.,.075,horizon);
     }
     gl_FragColor=vec4(lit,1.);
   }
   #include <colorspace_fragment>
 }
`
export class BodyScene {
  readonly animated: boolean
  private seconds = { value: 0 }
  private sunLocal = { value: new T.Vector3() }
  private ringProfile = { value: null as T.Texture | null }
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
  private group = new T.Group()
  private meshes: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  private textures: T.Texture[] = []
  private disposed = false
  constructor(
    readonly state: Detail,
    invalidate: () => void,
  ) {
    const b = state.target
    const star = isStar(b)
    this.animated = star || b.key === Body.Sun
    const style = star
      ? 4
      : ((
          {
            Moon: 0,
            Sun: 2,
            Jupiter: 1,
            Saturn: 10,
            Mars: 3,
            Venus: 5,
            Uranus: 6,
            Neptune: 7,
            Mercury: 8,
            Earth: 9,
          } as Record<string, number>
        )[b.key] ?? 0)
    const tint = star
      ? new T.Color('#abceff')
          .lerp(new T.Color('#fff3db'), T.MathUtils.smoothstep(b.ci ?? 0.6, -0.23, 0.64))
          .lerp(new T.Color('#ff853e'), T.MathUtils.smoothstep(b.ci ?? 0.6, 0.64, 1.65))
      : new T.Color(b.color)
    this.camera.position.z = 10
    this.scene.add(this.group)
    const make = (geometry: T.BufferGeometry, ring = false) => {
      const mat = new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          photo: { value: null },
          rings: this.ringProfile,
          sunLocal: this.sunLocal,
          loaded: { value: false },
          tint: { value: ring ? new T.Color('#d5bd94') : tint },
          seed: { value: star ? (b.hip ?? b.raDeg) % 773 : 0 },
          seconds: this.seconds,
          style: { value: style },
          ring: { value: ring },
          heightMap: { value: null },
          cloudMap: { value: null },
          nightMap: { value: null },
          hasClouds: { value: false },
          hasNight: { value: false },
          hasHeight: { value: false },
        },
        side: ring ? T.DoubleSide : T.FrontSide,
        transparent: ring,
        depthWrite: !ring,
      })
      const mesh = new T.Mesh(geometry, mat)
      this.group.add(mesh)
      this.meshes.push(mesh)
      return mesh
    }
    const sphere = make(new T.SphereGeometry(1, 256, 160))
    if (!star && b.key === Body.Earth) {
      // A thin shell seen edge-on, drawn behind the opaque globe.
      const haze = new T.Mesh(
        new T.PlaneGeometry(2.18, 2.18),
        new T.ShaderMaterial({
          vertexShader: `varying vec2 v;
          void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `varying vec2 v;
          void main(){
            float altitude=max(0.,length(v)-1.);
            float light=smoothstep(-.19,.66,dot(v,vec2(-.88,.33)));
            vec3 ray=vec3(.14,.44,1.)*exp(-altitude*145.);
            ray+=vec3(.38,.63,.9)*exp(-altitude*650.);
            gl_FragColor=vec4(light*ray,1.);
          }`,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      )
      haze.position.z = -1.05
      this.scene.add(haze)
      this.meshes.push(haze)
    }
    if (star || b.key === Body.Sun) {
      const curtain = new T.PlaneGeometry(3, 3)
      const material = new T.ShaderMaterial({
        vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float seconds;
          void main(){ float r=length(v)-1.;
            float a=atan(v.x,v.y);
            float stream=.8+.12*sin(a*51.+r*9.-seconds*.36)+.08*sin(99.*a+r*14.+seconds*.52);
            float glow=.48*exp(-43.*abs(r))+.15*exp(-9.*abs(r))*stream;
            gl_FragColor=vec4(tint*glow,1.);
          }`,
        uniforms: { tint: { value: tint }, seconds: this.seconds },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
      const halo = new T.Mesh(curtain, material)
      halo.position.z = -1.05
      this.scene.add(halo)
      this.meshes.push(halo)
    }
    sphere.scale.y =
      !star && b.key === Body.Saturn ? 0.9 : !star && b.key === Body.Jupiter ? 0.935 : 1
    if (!star && b.key === Body.Saturn)
      make(new T.RingGeometry(1.18, 2.3, 384), true).rotation.x = -Math.PI / 2
    const map = star ? '' : b.map
    const rocky = !star && (b.key === Body.Mercury || b.key === Body.Mars)
    const model = !star && (rocky || b.key === Body.Saturn)
    const extra = star
      ? ''
      : b.key === Body.Moon
        ? 'relief.png'
        : b.key === Body.Earth
          ? 'clouds.jpg'
          : ''
    const night = !star && b.key === Body.Earth ? 'earth_nightmap.jpg' : ''
    let waiting = Number(!!map) + Number(!!extra) + Number(!!night) + Number(model)
    const finish = (ok: boolean) => {
      if (this.disposed) return
      waiting--
      if (!ok) state.status = 'fallback'
      else if (!waiting && state.status !== 'fallback') state.status = 'ready'
      invalidate()
    }
    if (waiting) state.status = 'loading'
    const load = (name: string, mapKey: string, flag: string, color: boolean) => {
      const tex = new T.TextureLoader().load(
        import.meta.env.BASE_URL + 'media/' + name,
        () => {
          if (this.disposed) return
          sphere.material.uniforms[mapKey].value = tex
          sphere.material.uniforms[flag].value = true
          finish(true)
        },
        undefined,
        () => finish(false),
      )
      if (color) tex.colorSpace = T.SRGBColorSpace
      tex.wrapS = T.RepeatWrapping
      tex.anisotropy = 8
      this.textures.push(tex)
    }
    if (map) load(map, 'photo', 'loaded', true)
    if (extra === 'clouds.jpg') load(extra, 'cloudMap', 'hasClouds', false)
    else if (extra) load(extra, 'heightMap', 'hasHeight', false)
    if (night) load(night, 'nightMap', 'hasNight', true)
    if (model) {
      new GLTFLoader().load(
        import.meta.env.BASE_URL + 'models/' + b.key.toLowerCase() + '.glb',
        (gltf) => {
          const meshes = gltf.scene.children.filter((o): o is T.Mesh => o instanceof T.Mesh)
          const surfaces = meshes.map((mesh) => {
            const material = mesh.material as T.MeshStandardMaterial
            return { mesh, image: material.map, ring: mesh.name.includes('Ring') }
          })
          const valid =
            surfaces.every(({ image, mesh }) => image && mesh.geometry.hasAttribute('uv')) &&
            meshes.some((m) => m.name.includes('Globe')) &&
            (rocky || surfaces.some((s) => s.ring))
          for (const mesh of meshes) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
            for (const material of mats) material.dispose()
            if (this.disposed || !valid) mesh.geometry.dispose()
          }
          if (this.disposed || !valid) {
            for (const { image } of surfaces) if (image) this.releaseMap(image)
            finish(false)
            return
          }
          for (const mesh of this.meshes) {
            this.group.remove(mesh)
            mesh.geometry.dispose()
            mesh.material.dispose()
          }
          this.meshes = []
          for (const { mesh, image, ring } of surfaces) {
            const texture = image!
            this.textures.push(texture)
            texture.colorSpace = T.SRGBColorSpace
            texture.minFilter = T.LinearMipmapLinearFilter
            texture.magFilter = T.LinearFilter
            texture.anisotropy = 16
            texture.generateMipmaps = true
            texture.wrapS = rocky ? T.RepeatWrapping : T.ClampToEdgeWrapping
            texture.needsUpdate = true
            const uniforms = make(mesh.geometry, ring).material.uniforms
            if (ring) this.ringProfile.value = texture
            else uniforms.photo.value = texture
            uniforms.loaded.value = true
          }
          finish(true)
        },
        undefined,
        () => finish(false),
      )
    }
  }
  draw(renderer: T.WebGLRenderer, w: number, h: number, seconds: number) {
    this.seconds.value = seconds
    const s = this.state,
      sat = !isStar(s.target) && s.target.key === Body.Saturn
    const radius = Math.min(w * (sat ? 0.139 : 0.258), h * (sat ? 0.25 : 0.345)) * s.zoom
    const x = (s.clean ? 0.5 : 0.635) * w
    const y = (s.clean ? 0.5 : 0.49) * h
    Object.assign(this.camera, {
      left: -x / radius,
      right: (w - x) / radius,
      top: y / radius,
      bottom: (y - h) / radius,
    })
    this.camera.updateProjectionMatrix()
    this.group.rotation.set(s.pitch, s.yaw, sat ? -0.29 : -0.12, 'ZXY')
    if (sat) {
      this.sunLocal.value
        .set(-0.61, 0.41, 0.87)
        .normalize()
        .applyQuaternion(this.group.quaternion.clone().invert())
    }
    renderer.render(this.scene, this.camera)
  }
  private releaseMap(texture: T.Texture) {
    texture.dispose()
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap)
      texture.image.close()
  }
  dispose() {
    this.disposed = true
    for (const texture of this.textures) this.releaseMap(texture)
    for (const mesh of this.meshes) {
      mesh.material.dispose()
      mesh.geometry.dispose()
    }
    this.scene.clear()
  }
}
