import registration from './registration.json'
import sizes from './plateSizes.json'
import type { Star } from '../domain/types'
import { Matrix3, Vector3 } from 'three'
import { eq } from '../astro/sky'
import type { Area } from '../astro/atlas'

// Rotate the local paper to follow the drawing (degrees east on the paper).
// Mirroring lets e.g. the bear's tail follow the handle of the Dipper.
const orientation: Record<string, [number, number?, number?]> = {
  白虎: [-24],
  朱雀: [-28],
  青龙: [-23, -1],
  玄武: [35],
  北斗: [-22, -1],
  河鼓: [-60],
  CMa: [55],
  UMa: [0, -1],
  UMi: [90, -1],
  Leo: [-12, -1],
  Gem: [-44],
  Lep: [0, -1],
  Cyg: [-41],
  Aql: [-49],
  Cas: [14],
  Sco: [0, -1],
  Ari: [22],
  And: [-53],
  Vir: [-78],
  Aqr: [-14],
  Cap: [8, -1],
  Lyr: [30],
  天船: [-9],
  玉井: [0],
  参旗: [-4],
  紫微垣: [-18],
  五车: [-12],
}
export type Point = [number, number]
type Affine = [number, number, number, number, number, number]
// Anchor the original illustration in the same tangent plane as the stellar graph.
// Expand the paper before rasterization, retaining the registration even at the edges.
export function plateKey(key: string) {
  return key === 'Pup' || key === 'Vel' ? 'Car' : key === 'Ser' ? 'Oph' : key
}
function placePlate(key: string, stars: Map<string, Star>, matrix: Matrix3): Affine | undefined {
  const id = plateKey(key) as keyof typeof registration
  const size = sizes[id]
  if (!size) return
  const [a, b, c] = registration[id].map(([hip, x, y]) => {
    // HYG v4.1 rows 91306 and 17957. Registration only, outside the display catalogue.
    const star =
      stars.get('hip:' + hip) ??
      (hip === 91589
        ? { raDeg: 280.182855, decDeg: -47.027246 }
        : hip === 17999
          ? { raDeg: 57.71844, decDeg: 23.96147 }
          : undefined)
    if (!star) return
    const uv = new Vector3(...eq(star.raDeg, star.decDeg)).applyMatrix3(matrix)
    return { x, y, u: uv.x / uv.z, v: 1 - uv.y / uv.z }
  })
  if (!a || !b || !c) return
  const det = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  if (Math.abs(det) < 1e-7) return
  function coeff(
    k: 'u' | 'v',
    p: NonNullable<typeof a>,
    q: NonNullable<typeof a>,
    r: NonNullable<typeof a>,
  ) {
    const x = ((q[k] - p[k]) * (r.y - p.y) - (r[k] - p[k]) * (q.y - p.y)) / det
    const y = ((r[k] - p[k]) * (q.x - p.x) - (q[k] - p[k]) * (r.x - p.x)) / det
    return [x, y, p[k] - x * p.x - y * p.y]
  }
  const [xx, yx, tx] = coeff('u', a, b, c),
    [xy, yy, ty] = coeff('v', a, b, c)
  function range(x: number, y: number, t: number) {
    const inner = Math.min(0, t + size * (Math.min(0, x) + Math.min(0, y)))
    const outer = Math.max(1, t + size * (Math.max(0, x) + Math.max(0, y)))
    const pad = (outer - inner) * 0.044
    return [inner - pad, outer - inner + 2 * pad]
  }
  const [left, w] = range(xx, yx, tx),
    [top, h] = range(xy, yy, ty)
  if (!Number.isFinite(w + h) || w > 6 || h > 6) return
  matrix.premultiply(new Matrix3().set(1 / w, 0, -left / w, 0, 1 / h, 1 - (1 - top) / h, 0, 0, 1))
  return [
    (200 * xx) / w,
    (160 * xy) / h,
    (200 * yx) / w,
    (160 * yy) / h,
    (200 * (tx - left)) / w,
    (160 * (ty - top)) / h,
  ]
}
export function fitFigure(area: Area, stars?: Map<string, Star>) {
  const rays = area.list.map((s) => new Vector3(...eq(s.raDeg, s.decDeg)))
  // All fragments of a joint illustration must share a projection pole.
  const shared = plateKey(area.key)
  const basis =
    stars && (shared === 'Car' || shared === 'Oph')
      ? registration[shared]
          .map(([hip]) => stars.get('hip:' + hip))
          .flatMap((s) => (s ? [new Vector3(...eq(s.raDeg, s.decDeg))] : []))
      : rays
  const z = (basis.length ? basis : rays).reduce((sum, v) => sum.add(v), new Vector3()).normalize()
  const [deg, flip = 1, vertical = 1] = orientation[area.key] ?? [0]
  const x = z
    .clone()
    .cross(new Vector3(0, 0, 1))
    .normalize()
    .applyAxisAngle(z, (deg * Math.PI) / 180)
  const y = z.clone().cross(x).multiplyScalar(vertical)
  x.multiplyScalar(flip)
  const bounds = (axis: Vector3, pad: number) => {
    const p = rays.map((r) => axis.dot(r) / z.dot(r))
    const lo = Math.min(...p),
      hi = Math.max(...p)
    return { center: (lo + hi) / 2, span: (hi - lo) / (1 - 2 * pad) }
  }
  const a = bounds(x, 0.115),
    b = bounds(y, 0.14)
  // Thin patterns and single-star figures still need space for their silhouette.
  const w = Math.max(0.11, a.span, b.span * (area.key === '参旗' ? 0.68 : 0.49))
  const h = Math.max(0.1, b.span, w * 0.43)
  x.multiplyScalar(1 / w).addScaledVector(z, 0.5 - a.center / w)
  y.multiplyScalar(-1 / h).addScaledVector(z, 0.5 + b.center / h)
  const matrix = new Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z)
  const plate = stars && placePlate(area.key, stars, matrix)
  const points = new Map<string, Point>()
  rays.forEach((v, i) => {
    v.applyMatrix3(matrix)
    points.set(area.list[i].id, [(200 * v.x) / v.z, 160 * (1 - v.y / v.z)])
  })
  const chains = area.paths.map((path) => path.ids.map((id) => points.get(id)!))
  return { matrix, points, chains, plate }
}
