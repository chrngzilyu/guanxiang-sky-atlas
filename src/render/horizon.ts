import { DataTexture, LinearFilter, RepeatWrapping, Vector3, Euler } from 'three'
import ridge from './ridgeline.json'
import { horizontal, rad } from '../astro/sky'
const width = ridge.length
const profile = new Uint8Array(width * 4)
ridge.forEach((y, i) => {
  const value = Math.round(Math.sin(((4096 - y) * Math.PI) / 8192) * 65535)
  profile[i * 4] = value >> 8
  profile[i * 4 + 1] = value & 255
})
export function ridgeTexture() {
  // Two rows let the panorama work on devices with 8k texture limits.
  const t = new DataTexture(profile, width / 2, 2)
  t.wrapS = RepeatWrapping
  t.magFilter = t.minFilter = LinearFilter
  t.needsUpdate = true
  return t
}
export function obscured(x: number, y: number, z: number) {
  if (y <= 0) return true
  if (y > 0.25) return false
  const p = (Math.atan2(x, -z) / (2 * Math.PI) + 1) * width - 0.5
  const i = Math.floor(p),
    f = p - i
  const sample = (k: number) => profile[(k % width) * 4] * 256 + profile[(k % width) * 4 + 1]
  return y * 65535 < sample(i) * (1 - f) + sample(i + 1) * f
}
// Unified spherical lens. At k=1 this becomes stereographic.
export function curvature(fov: number, _aspect: number, science = false) {
  const x = Math.min(1, Math.max(0, (fov - 63) / 80))
  const base = science ? 0 : 0.24 * Math.min(1, (fov / 75) ** 2)
  return base + (1 - base) * x * x * (3 - 2 * x)
}
export function focal(fov: number, k: number) {
  const a = (fov * rad) / 2
  return Math.sin(a) / (Math.cos(a) + k)
}
export function unproject(x: number, y: number, s: number, k: number) {
  const r = (x * x + y * y) * s * s
  const d = (k + Math.sqrt(1 + (1 - k * k) * r)) / (1 + r)
  return new Vector3(x * s * d, y * s * d, k - d)
}
export function projectRay(v: Vector3, s: number, k: number, aspect: number) {
  const w = (k * v.length() - v.z) * s
  if (w < 1e-7) return v.set(10, 10, 2)
  return v.set(v.x / w / aspect, v.y / w, 0)
}
// Fit the projected drawing to the clear part of the viewport, including at the poles.
export function frameRays(
  rays: Vector3[],
  width: number,
  height: number,
  left: number,
  science: boolean,
) {
  const aspect = width / height
  const centre = rays.reduce((a, b) => a.add(b), new Vector3()).normalize()
  const seed = horizontal([centre.x, centre.y, centre.z])
  const x0 = (2 * left) / width - 1,
    x1 = 1 - 146 / width,
    y0 = -1 + 254 / height,
    y1 = 1 - 162 / height
  const cam = new Euler(0, 0, 0, 'ZXY'),
    v = new Vector3()
  let best = Infinity,
    answer = { ...seed, fov: 180 }
  for (let fov = 20; fov <= 180; fov += 2) {
    const k = curvature(fov, aspect, science),
      s = focal(fov, k)
    let az = seed.azDeg,
      alt = seed.altDeg
    for (let n = 0; n < 9; n++) {
      cam.set(-alt * rad, az * rad, 0, 'ZXY')
      let l = 10,
        r = -10,
        b = 10,
        t = -10
      for (const ray of rays) {
        projectRay(v.copy(ray).applyEuler(cam), s, k, aspect)
        l = Math.min(l, v.x)
        r = Math.max(r, v.x)
        t = Math.max(t, v.y)
        b = Math.min(b, v.y)
      }
      const dx = (l + r - x0 - x1) * 0.5,
        dy = (b + t - y0 - y1) * 0.5
      const cost =
        Math.max(0, x0 - l, r - x1, y0 - b, t - y1) * 1000 +
        Math.abs(dx) +
        Math.abs(dy) +
        fov * 0.002
      if (cost < best) {
        answer = { azDeg: az, altDeg: alt, fov }
        best = cost
      }
      if (cost < 0.5) return answer
      az += Math.max(
        -35,
        Math.min(
          35,
          (dx * aspect * s * (1 + k) * 0.72) / rad / Math.max(0.24, Math.cos(alt * rad)),
        ),
      )
      alt = Math.min(
        89.9,
        Math.max(-89.9, alt + Math.max(-28, Math.min(28, (dy * s * (1 + k) * 0.7) / rad))),
      )
    }
  }
  return answer
}
