export const projection = `
uniform float curvature,aspect,slope,clipFloor;
vec4 projectRay(vec3 v){
 vec3 p=(modelViewMatrix*vec4(v,1.)).xyz;
 float radius=length(p);
 float d=(curvature*radius-p.z)*slope;
 // Clip the rear cap before rasterization. A triangle enclosing the antipode
 // would otherwise wrap around the entire viewport at stereographic zoom.
 return vec4(p.x/aspect,p.y,clipFloor*radius,d);
}
`
const land = `
uniform sampler2D ridge;
uniform float ground,clarity;
float longitude(vec3 p){return fract(atan(p.x,-p.z)/6.283185307+1.);}
float relief(float u){
 float i=u*16384.-.5;
 ivec2 a=ivec2(int(floor(i))+16384,int(floor(i))+16385);
 vec2 l=texelFetch(ridge,ivec2(a.x%8192,(a.x/8192)%2),0).rg;
 vec2 r=texelFetch(ridge,ivec2(a.y%8192,(a.y/8192)%2),0).rg;
 return dot(mix(l,r,fract(i)),vec2(256.,1.)/257.);
}
bool hidden(vec3 p) {return ground>0. && p.y<.25 && p.y<relief(longitude(p));}
`
// Rows of the equatorial-to-galactic transformation are the inverse's columns.
const galactic = `
const mat3 galToEq=mat3(-.05487556,-.87343709,-.48383502,
                         .49410943,-.44482963,.74698224,
                        -.86766615,-.19807637,.45598378);
`
export const backdropVertex = `
varying vec2 ndc;
void main(){
  ndc=position.xy;
  gl_Position=vec4(ndc,1.,1.);
}`
export const backdropFragment =
  land +
  galactic +
  `
varying vec2 ndc;
             uniform sampler2D skyMap,band,coreMap,detail,east,west;
uniform vec3 moonDir,sunDir;
uniform float loadedLand,time;
             uniform float galaxyMode,bandMix,coreMix;
uniform mat3 toWorld, eye;
uniform float curvature,aspect,slope,dawn,day,pollution,height;

vec3 wilderness(vec3 p, vec3 sky){

 float h=p.y,u=longitude(p),twilight=4.*day*(1.-day);
 float facing=max(0.,dot(sunDir,p));
 float moon=max(0.,moonDir.y)*(.5-.5*dot(moonDir,sunDir));
 float air=exp(-abs(h)*7.);
 sky+=air*(vec3(.096,.127,.171)+twilight*vec3(.45,.18,.045)*(.45+facing));
 sky+=moon*vec3(.105,.146,.213)*pow(max(0.,dot(p,moonDir)),5.);
 float span=max(.000001,length(dFdy(p)));
 if(h>.25)return sky;
 float top=relief(u);
 float y=asin(clamp(h,-1.,1.));
 float v=(1.57079633+y)*2607.5946/4992.;
 vec2 st=vec2(fract(u*2.),v);
 float lod=max(0.,log2(span*2608.));
 vec3 albedo=(u<.5?textureLod(east,st,lod):textureLod(west,st,lod)).rgb;
 float lum=dot(albedo,vec3(.22,.7,.08));
 float far=smoothstep(-.27,.095,h);
 float mooncast=moon*(.5+.5*dot(p,moonDir));
 vec3 night=(.66*albedo+.34*lum)*vec3(.145,.225,.324)*(.85+mooncast*.56);
 vec3 noon=albedo*vec3(.96,.95,.91)*(.85+.24*max(0.,sunDir.y));
 vec3 field=mix(night,noon,day);
 field=mix(vec3(.055,.096,.128),field,loadedLand);
 float fog=.52+.27*textureLod(detail,vec2(4.*u-time*.001,h*2.),lod).r;
 field+=far*fog*mix(vec3(.042,.061,.091),vec3(.14,.17,.20),day);
 field+=twilight*vec3(.15,.064,.022)*(.4+facing)*lum;
 return mix(field,sky,smoothstep(-span*.68,span*.68,h-top));
}
void main(){
 vec2 xy=ndc*vec2(aspect,1.)*slope;
 float r=dot(xy,xy);
 float d=(curvature+sqrt(1.+(1.-curvature*curvature)*r))/(1.+r);
 vec3 world=eye*vec3(xy*d,curvature-d);
  vec3 q=transpose(toWorld)*world;
  float h=world.y;
  vec3 gal=transpose(galToEq)*q;
  // NASA SVS plate carrée. Longitude increases to the left. TextureLoader flips Y.
  float lon=atan(gal.y,gal.x)/6.283185307;
  float lat=asin(clamp(gal.z,-1.,1.))/3.141592654;
  vec2 uv=vec2(.5-lon,.5+lat);
  // Differentiate the local tangent plane so a longitude wrap doesn't smear a column.
  vec3 eastward=vec3(-gal.y,gal.x,0.)/max(.00001,dot(gal.xy,gal.xy));
  vec3 northward=cross(gal,eastward);
  mat3x2 jac=transpose(mat2x3(-eastward/6.283185307,northward/3.141592654));
  vec2 dx=jac*dFdx(gal),dy=jac*dFdy(gal);
  vec3 rgb=vec3(.015,.024,.054);
  if(galaxyMode>1.5){
    vec3 stars=textureGrad(skyMap,uv,dx,dy).rgb;
    vec2 dims=vec2(textureSize(skyMap,0));
    float footprint=max(length(dx*dims),length(dy*dims));
    float weight=bandMix*(1.-smoothstep(.67,1.26,footprint))*(1.-smoothstep(.102,.124,abs(lat)));
    if(weight>0.){
      vec2 strip=vec2(uv.x,.5+lat*4.);
      vec2 scale=vec2(1.,4.);
      vec3 fine=textureGrad(band,strip,dx*scale,dy*scale).rgb;
                   stars=mix(stars,fine,weight);
      // The raw R8 crop starts at its northern edge (DataTexture has no Y flip).
      vec2 coreScale=vec2(4.,-16.);
      vec2 local=(uv-.5)*coreScale;
      float edge=max(abs(local.x),abs(local.y));
      float blend=coreMix*(1.-smoothstep(.13,.50,footprint))*(1.-smoothstep(.43,.5,edge));
      if(blend>0.){
        float residual=textureGrad(coreMap,local+.5,dx*coreScale,dy*coreScale).r-128./255.;
        stars=max(vec3(0.),stars+blend*residual);
      }
    }
    rgb+=stars*vec3(.93,.91,.96);
  }else if(galaxyMode>.5){
    vec2 dustUV=vec2(.5+lon,clamp(.5+lat*1.948,0.,1.));
    rgb=mix(rgb,textureLod(skyMap,dustUV,max(0.,log2(length(dy)*1304.))).rgb,
            1.-smoothstep(.19,.25,abs(lat)));
  }
  rgb+=vec3(.045,.083,.125)*exp(-abs(h)*5.);
  rgb=mix(rgb,vec3(.37,.32,.3),pollution*(.47+.52*exp(-abs(h)*3.)));
  rgb=mix(rgb,vec3(.24,.48,.74)+vec3(.52,.36,.21)*exp(-abs(h)*4.),day);
  if(dawn>=0.){
    float v=gl_FragCoord.y/height;
    vec3 bottom=mix(vec3(.14,.16,.27),vec3(1.,.72,.46),smoothstep(0.,.68,dawn));
    vec3 top=mix(vec3(.018,.032,.09),vec3(.27,.53,.76),dawn*dawn);
    rgb=mix(rgb,mix(bottom,top,pow(v,.72)),.18+.82*dawn);
  }
  rgb=mix(rgb,vec3(.07,.205,.388)+vec3(.19,.22,.23)*exp(-abs(h)*3.),clarity);
  if(ground>0.)rgb=mix(rgb,wilderness(world,rgb),ground);
  if(dawn<0. && ground<1.)rgb+=vec3(.13,.21,.25)*(1.-ground)*(1.-smoothstep(0.,max(.00055,1.4*fwidth(h)),abs(h)));
  gl_FragColor=vec4(rgb,1.);
}`
// The original 64K pixel coordinates are projected directly. The colour and
// intensity bytes describe map peaks only, never selectable catalogue objects.
export const faintVertex =
  projection +
  land +
  galactic +
  `
uniform mat3 toWorld;
uniform float ratio, faintCount, pollution, day;
varying vec3 flux;
void main(){
  vec2 a=(vec2(32768.,16384.)-position.xy-.5)*(6.283185307/65536.);
  vec3 dir=galToEq*vec3(cos(a.y)*cos(a.x),cos(a.y)*sin(a.x),sin(a.y));
  gl_Position=projectRay(dir);
  float brightness=mod(position.z,256.)/255.;
  float zoom=1.-smoothstep(.08,.32,slope);
  gl_PointSize=(2.6+.58*zoom*brightness)*ratio;
  if(gl_Position.w<=0. || any(greaterThan(abs(gl_Position.xy),vec2(gl_Position.w*1.01)))) return;
  float warmth=floor(position.z/256.)/255.;
  float fade=1.-smoothstep(.55,1.,float(gl_VertexID)/faintCount);
  float show=(hidden(toWorld*dir)?1.-ground:1.)*(1.-day)*(1.-pollution);
  flux=mix(vec3(.72,.84,1.),vec3(1.,.86,.73),warmth)
       *(.073+.19*brightness*brightness)*fade*show*mix(.50,1.74,zoom);
}`
export const faintFragment = `
varying vec3 flux;
void main(){
  vec2 p=gl_PointCoord-.5;
  gl_FragColor=vec4(flux*exp(-dot(p,p)*24.),1.);
}`
export const starVertex =
  projection +
  land +
  `
attribute float size;
attribute vec3 tint;
uniform float ratio,gain,time;
uniform mat3 toWorld;
varying vec3 color;
varying float intensity,glare;
void main(){
  vec3 world=toWorld*position;
  float visibility=hidden(world)?1.-ground:1.;
  gl_Position=projectRay(position);
  float phase=dot(position,vec3(103.5,277.,157.4));
  float rate=2.3+fract(phase)*3.;
  float pulse=.64*sin(time*rate+phase)+.36*sin(time*rate*1.73+phase*11.);
  float twinkle=1.+(.18+.24*pow(1.-abs(world.y),3.))*pulse;
  glare=smoothstep(14.,52.,size);
  gl_PointSize=size*ratio*(1.+.085*pulse);
  color=tint;
  intensity=visibility*gain*twinkle*clamp((size-2.)*.133,.32,1.);
}`
export const starFragment = `
varying vec3 color;
varying float intensity,glare;
void main(){
  vec2 v=gl_PointCoord-.5;
  float d=length(v);
  float core=1.34*exp(-d*d*(540.+glare*1280.));
  float halo=.44*exp(-d*13.)+(.12+.15*glare)*exp(-d*5.);
  halo+=.24*glare*exp(-min(abs(v.x),abs(v.y))*142.-d*6.);
  gl_FragColor=vec4((mix(color,vec3(1.),.35)*core+color*halo)*intensity*(1.-smoothstep(.36,.5,d)),1.);
}`
export const figureVertex =
  projection +
  `
varying vec2 coords;
varying vec3 dir;
void main(){
  coords=uv;
  dir=position;
  gl_Position=projectRay(position);
}`
export const figureFragment =
  land +
  `
varying vec2 coords;
varying vec3 dir;
uniform sampler2D mask;
uniform vec3 pigment;
uniform mat3 toWorld;
uniform vec3 lens;
uniform float height,layer,culture,strength,time,day,phase,density;
// The grid is only a spatial index. Each centre stays inside its cell,
// and the radial falloff vanishes before reaching any cell boundary.
vec3 seedAt(vec2 cell){
  vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.xxy+p.yzz)*p.zyx);
}
float sparks(vec2 point,float scale,float pixel,float clock){
  vec2 pos=point*scale;
  vec3 random=seedAt(floor(pos));
  vec2 offset=fract(pos)-.5-(random.xy-.5)*.58;
  float px=clamp(pixel*scale,.025,.22);
  float radius=px*(.4+.48*random.z);
  float d2=dot(offset,offset);
  float core=exp(-d2/(radius*radius));
  float bloom=.24*exp(-d2/(radius*radius*4.));
  float pulse=.78+.22*sin(clock*(1.2+random.x*1.7)+6.28*random.y);
  return (core+bloom)*(1.-smoothstep(.022,.044,d2))*pulse*random.z*random.z;
}
void main(){
  vec2 plane=coords*vec2(1.,.8);
  float pixel=max(.0000005,sqrt(abs(determinant(mat2(dFdx(plane),dFdy(plane))))));
  float stepLevel=log2(1./(pixel*9.5));
  float scale=exp2(floor(stepLevel));
  float blend=smoothstep(.0,1.,fract(stepLevel));
  float lod=max(0.,log2(pixel*float(textureSize(mask,0).x)));
  bool inside=lens.z>0. && distance(vec2(gl_FragCoord.x,height-gl_FragCoord.y),lens.xy)<lens.z;
  float mode=inside?(layer==1.?0.:1.):layer;
  if(mode!=culture)discard;
  float visibility=hidden(toWorld*normalize(dir))?1.-ground:1.;
  if(visibility<=0.)discard;
  vec2 inkMask=textureLod(mask,coords,lod).rg;
  float cover=inkMask.g;
  if(cover<.004)discard;
  float a=inkMask.r;
  vec2 edge=min(coords,1.-coords);
  float fade=smoothstep(.0,.046,min(edge.x,edge.y));
  float wave=sin(coords.x*19.+time*.73+phase)*cos(coords.y*16.-time*.6);
  vec2 texel=1./vec2(textureSize(mask,0));
  float reliefLight=textureLod(mask,coords-texel*8.,lod).r-textureLod(mask,coords+texel*8.,lod).r;
  vec2 uv=plane+vec2(phase*.011,phase*.023);
  float motes=mix(sparks(uv,scale,pixel,time),sparks(uv,scale*2.,pixel,time),blend);
  float fine=mix(sparks(uv.yx,scale*2.,pixel,time),sparks(uv.yx,scale*4.,pixel,time),blend);
  float mass=textureLod(mask,coords,max(lod,4.)).r;
  float rim=max(0.,a-mass);
  float current=pow(.5+.5*sin(9.*coords.x+4.*coords.y+phase+time*.64+wave*.6),6.);
  float swirl=.93+.16*wave+.07*sin(time*1.62+phase)+.32*reliefLight+current*.28;
  // Thin illuminated cuts remain sharp at close range, broad tones stay quiet.
  float sharp=clamp(a+.38*(a-textureLod(mask,coords,lod+1.).r),0.,1.);
  float focus=smoothstep(.48,1.33,strength);
  float solid=smoothstep(1.36,1.68,strength);
  vec3 ivory=mix(vec3(.86,.94,1.),vec3(1.,.94,.79),culture);
  vec3 ink=mix(pigment,ivory,smoothstep(.44,.97,sharp)*.85);
  float weight=mix(strength*.32,.53,focus)+.39*solid;
  float tone=.095*cover+sharp*.88+rim*.22;
  float opacity=(.24*focus+.63*solid)*cover;
  vec3 light=ink*weight*tone*mix(swirl,1.+.045*current,.88*focus);
  light+=ivory*(.93*motes+.36*fine)*strength*(a+.45*rim+.13*cover)*(1.-.68*solid);
  float ambient=clamp(1.-day+clarity*1.18,0.,1.12);
  gl_FragColor=vec4(light*density*ambient,opacity*sqrt(density)*min(ambient,1.))*fade*visibility;
}`
