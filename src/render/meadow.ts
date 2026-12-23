import * as T from 'three'
import { projection } from './shaders'
export function meadow(uniforms: Record<string, T.IUniform>) {
  let seed = 67
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p: number[] = [],
    color: number[] = [],
    bend: number[] = []
  const vertex = (x: number, y: number, z: number, h: number, b: number) => {
    p.push(x, y, z)
    color.push(b)
    bend.push(h)
  }
  for (let n = 0; n < 210; n++) {
    const theta = random() * Math.PI * 2,
      r = 3.5 + random() * 6
    const X = Math.sin(theta) * r,
      Z = Math.cos(theta) * r,
      Y = -1.9 + 0.15 * Math.sin(theta * 8)
    const size = 0.11 + random() * 0.28
    for (let i = 0; i < 24; i++) {
      const a = random() * 6.28,
        x = X + 0.22 * Math.sin(a),
        z = Z + 0.22 * Math.cos(a)
      const h = size * (0.43 + 0.57 * random()),
        dx = Math.sin(a) * h * 0.84,
        dz = Math.cos(a) * h * 0.84
      const w = 0.006 + random() * 0.009,
        f = 0.36 + 0.58 * random()
      const base = (s: number) =>
        vertex(x + s * w * Math.cos(a), Y, z - s * w * Math.sin(a), 0, 0.48)
      const mid = (s: number) =>
        vertex(
          x + s * w * 0.52 * Math.cos(a) + dx * 0.28,
          Y + h * 0.62,
          z + dz * 0.28 - s * w * 0.52 * Math.sin(a),
          0.25,
          f * 0.65,
        )
      base(1)
      base(-1)
      mid(1)
      mid(1)
      base(-1)
      mid(-1)
      mid(1)
      mid(-1)
      vertex(x + dx, Y + h, z + dz, 1, f)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('lum', new T.Float32BufferAttribute(color, 1))
  geo.setAttribute('bend', new T.Float32BufferAttribute(bend, 1))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      vertexShader:
        projection +
        `
 attribute float lum,bend;
 varying float shade;
 uniform float time,ground;
 void main(){
 vec3 q=position;
 q.x+=bend*.048*(sin(time*1.8+q.x+q.z)+.45*cos(time*2.3+q.z*2.));
 shade=lum;
 gl_Position=ground<.12?vec4(2.,2.,2.,1.):projectRay(q);
 }`,
      fragmentShader: `
 varying float shade;
 uniform float ground,day;
 void main(){gl_FragColor=vec4(mix(vec3(.125,.16,.189),vec3(.6,.54,.31),day)*shade,.38*ground*smoothstep(.0,.4,shade));}
 `,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return mesh
}
