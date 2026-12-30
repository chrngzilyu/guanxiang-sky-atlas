import { emblems } from './emblems'
import originals from './plates.json'
export const plates: Record<string, string> = {
  ...originals,
  Pup: originals.Car,
  Vel: originals.Car,
  Ser: originals.Oph,
}
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  RGFormat,
  Vector3,
} from 'three'
import type { Area } from '../astro/atlas'
import { drawEastern } from './eastern'
import { fitFigure } from './fitFigure'
import { eq } from '../astro/sky'
import type { Star } from '../domain/types'

// Clip in source pixels, before the shared spherical projection, so seams
// stay coincident when the view rotates. The outlines follow the source art.
const sail = 'M0 0H282L268 193L239 246L217 292L174 332L123 364L0 392Z'
const stern = 'M282 0H512V512H317L339 377L309 324L286 262L260 244L268 193Z'
// The serpent passes behind the hands. Trace the overlapping section
// separately to finish the hidden contour when Serpens is viewed alone.
const serpent =
  'M0 159L153 174L159 225L145 267L162 315L218 335Q218 310 234 305C263 336 304 303 348 265L388 242L394 196L399 111L382 0H512V259L421 286L399 269L356 303Q291 383 221 359L194 343L155 348L120 286L0 289Z'
function serpentBridge(c: CanvasRenderingContext2D) {
  const curve = new Path2D('M135 265C123 311 160 327 210 332C303 385 349 249 418 247')
  // Remove the two fingers and the fold of cloth from the shared silhouette.
  c.save()
  c.clip(
    new Path2D('M120 260L167 275L203 307L256 300L303 289L373 236L412 235L411 281L310 372L147 372Z'),
  )
  c.clearRect(100, 210, 350, 180)
  for (const [size, color] of [
    [46, '#151515'],
    [39, '#303030'],
    [28, '#414141'],
    [14, '#494949'],
  ] as const) {
    c.lineWidth = size
    c.strokeStyle = color
    c.stroke(curve)
  }
  c.restore()
}
function clipPlate(c: CanvasRenderingContext2D, key: string) {
  const cut =
    key === 'Car'
      ? sail + stern
      : key === 'Pup'
        ? stern
        : key === 'Vel'
          ? sail
          : key === 'Ser' || key === 'Oph'
            ? serpent
            : ''
  if (!cut) return
  const clip = new Path2D(cut)
  if (key === 'Car' || key === 'Oph') clip.rect(0, 0, 512, 512)
  c.clip(clip, 'evenodd')
}
export const figures: Record<string, string> = {
  ...emblems,
  ...plates,
  ...Object.fromEntries(
    '青龙 白虎 朱雀 玄武 紫微垣 太微垣 天市垣 北斗 参旗 天狼 弧矢 天船 五车 河鼓 玉井'
      .split(' ')
      .map((k) => [k, k]),
  ),
}

// Dust is painted around the real graph in its own tangent plane. A star and
// every point on a great-circle segment belong to the luminous mask.
export function makeFigure(
  area: Area,
  stars: Map<string, Star>,
  image?: HTMLImageElement,
  scale = 8,
) {
  const { matrix, points, chains, plate } = fitFigure(area, stars)
  const canvas = document.createElement('canvas')
  canvas.width = 200 * scale
  canvas.height = 160 * scale
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  c.lineCap = c.lineJoin = 'round'
  c.fillStyle = c.strokeStyle = 'white'
  if (area.key === '白虎') {
    const gate = stars.get('hip:26451')
    if (gate) {
      const uv = new Vector3(...eq(gate.raDeg, gate.decDeg)).applyMatrix3(matrix)
      points.set(gate.id, [(200 * uv.x) / uv.z, 160 * (1 - uv.y / uv.z)])
    }
  }
  c.save()
  if (area.chinese) drawEastern(c, area.key, [...points.values()], chains)
  else if (image && plate) {
    c.transform(...plate)
    c.save()
    clipPlate(c, area.key)
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, 0, 0)
    c.restore()
    if (area.key === 'Ser') serpentBridge(c)
  }
  c.restore()
  // Preserve both ink luminance and silhouette coverage. A separate wash of
  // stardust follows the catalogue paths, including stars outside the ink.
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data
  c.clearRect(0, 0, 200, 160)
  const bones = new Path2D()
  for (const chain of chains) {
    chain.forEach(([x, y], i) => (i ? bones.lineTo(x, y) : bones.moveTo(x, y)))
  }
  const joints = new Path2D()
  for (const [x, y] of points.values()) {
    joints.moveTo(x + 4, y)
    joints.arc(x, y, 4, 0, Math.PI * 2)
  }
  c.globalAlpha = 0.12
  c.lineWidth = 4
  c.stroke(bones)
  c.globalAlpha = 0.08
  c.fill(joints)
  const glow = c.getImageData(0, 0, canvas.width, canvas.height).data
  const values = new Uint8Array(canvas.width * canvas.height * 2)
  const exposure = area.chinese ? 1 : 1.55
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 2) {
    // Modern source plates have opaque black paper. Remove the paper
    // from both light and hit testing before compositing the sky.
    const alpha = pixels[i + 3] * (area.chinese ? 1 : Math.min(1, pixels[i] / 16))
    values[j] = (Math.min(255, pixels[i] * exposure + 12) * alpha) / 255
    values[j + 1] = Math.max(alpha, glow[i + 3])
  }
  const mask = new DataTexture(values, canvas.width, canvas.height, RGFormat)
  mask.flipY = mask.generateMipmaps = true
  mask.magFilter = LinearFilter
  mask.minFilter = LinearMipmapLinearFilter
  mask.needsUpdate = true
  const plane = new PlaneGeometry(1, 1, 64, 52)
  const { position, uv } = plane.attributes
  const inverse = matrix.clone().invert()
  const ray = new Vector3()
  for (let i = 0; i < position.count; i++) {
    ray.set(uv.getX(i), uv.getY(i), 1).applyMatrix3(inverse)
    position.setXYZ(i, ray.x, ray.y, ray.z)
  }
  // Small CPU hit map uses the same coverage channel as the artwork.
  const alpha = new Uint8Array(160 * 128)
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 160; x++) {
      const i =
        Math.floor(((y + 0.5) * canvas.height) / 128) * canvas.width +
        Math.floor(((x + 0.5) * canvas.width) / 160)
      alpha[y * 160 + x] = values[2 * i + 1]
    }
  canvas.width = 1
  function hit(q: Vector3) {
    ray.copy(q).applyMatrix3(matrix)
    if (ray.z <= 0) return false
    const x = Math.floor((ray.x / ray.z) * 160),
      y = Math.floor((1 - ray.y / ray.z) * 128)
    return x >= 0 && x < 160 && y >= 0 && y < 128 && alpha[y * 160 + x] > 24
  }
  return { plane, mask, hit }
}
