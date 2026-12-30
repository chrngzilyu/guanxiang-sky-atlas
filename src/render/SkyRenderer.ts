import { ease } from './armillaryDial'
import { tickStage } from './stageClock'
import { terrain } from '../astro/day'
import * as T from 'three'
import { byId, skyBodies, type SolarTarget } from '../astro/bodies'
import type { BodyScene, Detail } from './BodyScene'
import {
  eq,
  horizontal,
  rad,
  rotate,
  rotation,
  solarAt,
  starAt,
  type Direction,
} from '../astro/sky'
import { WeightedDrag, skyFeel } from './weightedDrag'
import { Constellation } from 'astronomy-engine'
import type { Group, Membership } from '../astro/membership'
import { label, names, tianguan, type Catalog, type Star, type ViewState } from '../domain/types'
import { sn1054 } from '../content/sn1054'
import { boundaries, beasts, type Area } from '../astro/atlas'
import { makeFigure, figures, plates } from './figures'
import { meadow } from './meadow'
import { ridgeTexture, obscured, curvature, focal, projectRay, unproject } from './horizon'
import {
  figureVertex,
  figureFragment,
  backdropVertex,
  backdropFragment,
  faintVertex,
  faintFragment,
  starVertex,
  starFragment,
} from './shaders'

export interface Overlay {
  detail: Detail | null
  paused: boolean
  area: Area | null
  ground: 'auto' | 'hidden' | 'solid'
  enhanced: boolean
  pollution: number
  lens: boolean
  x: number
  y: number
  radius: number
  clean: boolean
  dawn: number
  hover: string
  overArt: string
  group: string
}
type Spot = { x: number; y: number }
const identity = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

export class SkyRenderer {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(59, 1, 0.01, 10)
  private sky = new T.Group()
  private ctx: CanvasRenderingContext2D
  private size: ResizeObserver
  private width = 1
  private height = 1
  private ratio = 1
  private low = false
  private inDetail = false
  private loadBand?: () => void
  private faint?: T.Points
  private faintRequest?: AbortController
  private coreRequest?: AbortController
  private stars = new Map<string, Star>()
  private vectors = new Map<string, Direction>()
  private hits = new Map<string, Spot>()
  private bodies: Record<string, Direction> = {}
  private areaKey = ''
  private outline: Direction[][] = []
  private figures = new Map<
    string,
    { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; hit: (q: T.Vector3) => boolean }
  >()
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private hitFrame = ''
  private artAreas: Area[] = []
  readonly motion = new WeightedDrag(skyFeel)
  private named: Star[] = []
  private bright: string[] = []
  private fade = new Map<string, number>()
  private active: (Group | undefined)[] = []
  private occupied: { x: number; y: number; w: number; h: number }[] = []
  private segments: { group: Group; from: Spot; to: Spot; thin: boolean }[] = []
  private pointerMode = -2
  private lastLabelTime = 0
  private pointer?: Spot
  private updateArea = () => {}
  private detail?: BodyScene
  private detailLoading = false
  private detailFailed: Detail | null = null
  private matrix = identity
  private last = ''
  private day = 0
  private materials: T.ShaderMaterial[] = []
  private geometries: T.BufferGeometry[] = []
  private textures: T.Texture[] = []
  private uniforms = {
    toWorld: { value: new T.Matrix3() },
    ratio: { value: 1 },
    gain: { value: 1 },
    ground: { value: 1 },
    lens: { value: new T.Vector3() },
    height: { value: 1 },
    layer: { value: 0 },
    aspect: { value: 1 },
    curvature: { value: 0 },
    clipFloor: { value: 0 },
    slope: { value: 1 },
    eye: { value: new T.Matrix3() },
    ridge: { value: ridgeTexture() },
    dawn: { value: -1 },
    day: { value: 0 },
    clarity: { value: 0 },
    pollution: { value: 0 },
    moonDir: { value: new T.Vector3() },
    sunDir: { value: new T.Vector3() },
    loadedLand: { value: 0 },
    galaxyMode: { value: 0 },
    bandMix: { value: 0 },
    faintCount: { value: 0 },
    coreMap: { value: null as T.DataTexture | null },
    coreMix: { value: 0 },
    time: { value: 0 },
  }
  private dirty = true
  private frame = 0
  private previous = 0
  private lastSpark = 0
  private stopped = false
  private lost = false
  private projection = new T.Matrix4()
  private tmp = new T.Vector3()

  constructor(
    private canvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    private catalog: Catalog,
    private index: Membership,
    private view: ViewState,
    private ui: Overlay,
    private tick: (seconds: number) => void,
    private report: (text: string) => void,
  ) {
    this.ctx = overlay.getContext('2d')!
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      alpha: false,
      antialias: true,
    })
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.scene.add(this.sky)
    for (const s of catalog.stars) {
      this.stars.set(s.id, s)
      this.vectors.set(s.id, eq(s.raDeg, s.decDeg))
    }
    this.named = catalog.stars
      .filter((s) => s.cn || names[s.hip ?? 0])
      .sort((a, b) => a.mag - (names[a.hip ?? 0] ? 1 : 0) - (b.mag - (names[b.hip ?? 0] ? 1 : 0)))
    this.bright = this.named.filter((s) => s.mag < 2.25).map((s) => s.id)
    this.build()
    this.size = new ResizeObserver(() => this.resize())
    this.size.observe(canvas)
    canvas.addEventListener('webglcontextlost', this.pause)
    canvas.addEventListener('webglcontextrestored', this.resume)
    this.resize()
    this.frame = requestAnimationFrame(this.loop)
  }
  private pause = (e: Event) => {
    e.preventDefault()
    this.lost = true
    this.report('显卡上下文已丢失，可重新加载星空')
  }
  private resume = () => {
    this.lost = false
    this.report('')
    this.invalidate()
  }
  private opening: number | null = null
  private readonly entrances = new Map([
    ['军市', 0],
    ['参旗', 0.28],
    ['天苑', 0.55],
  ])
  setOpening(seconds: number | null) {
    this.opening = seconds
    this.invalidate()
  }
  invalidate() {
    this.dirty = true
  }
  pick(x: number, y: number) {
    let closest: Star | SolarTarget | undefined,
      score = 16
    for (const [id, p] of this.hits) {
      const s = this.stars.get(id) ?? byId.get(id)
      if (!s) continue
      const d = Math.hypot(p.x - x, p.y - y) + ('mag' in s ? Math.max(0, s.mag) * 0.75 : -3)
      if (d < score) {
        closest = s
        score = d
      }
    }
    return closest
  }
  private async loadCore() {
    this.coreRequest = new AbortController()
    try {
      const file = await fetch(import.meta.env.BASE_URL + 'media/galaxy-core.bin', {
        signal: this.coreRequest.signal,
      })
      if (!file.ok || !file.body) return
      const stream = file.body.pipeThrough(new DecompressionStream('gzip'))
      const pixels = new Uint8Array(await new Response(stream).arrayBuffer())
      if (this.stopped || pixels.length !== 16384 * 4096) return
      const map = new T.DataTexture(pixels, 16384, 4096, T.RedFormat)
      map.magFilter = T.LinearFilter
      map.minFilter = T.LinearMipmapLinearFilter
      map.generateMipmaps = true
      map.needsUpdate = true
      this.textures.push(map)
      this.uniforms.coreMap.value = map
      this.uniforms.coreMix.value = 1
      this.invalidate()
    } catch {
      // Missing or unsupported gzip decoding leaves the two diffuse levels intact.
    }
  }
  private async loadFaint() {
    this.faintRequest = new AbortController()
    try {
      const file = await fetch(import.meta.env.BASE_URL + 'media/galaxy-64k.bin', {
        signal: this.faintRequest.signal,
      })
      if (!file.ok) return
      const buffer = await file.arrayBuffer()
      if (this.stopped || !buffer.byteLength || buffer.byteLength % 6) return
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(new Uint16Array(buffer), 3))
      const material = new T.ShaderMaterial({
        vertexShader: faintVertex,
        fragmentShader: faintFragment,
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
      this.faint = new T.Points(geo, material)
      this.faint.frustumCulled = false
      this.faint.renderOrder = 0
      this.geometries.push(geo)
      this.materials.push(material)
      this.sky.add(this.faint)
      this.invalidate()
    } catch {
      // The diffuse map and interactive catalogue both work without this layer.
    }
  }
  private build() {
    const pos: number[] = [],
      colors: number[] = [],
      sizes: number[] = []
    for (const s of this.catalog.stars) {
      pos.push(...this.vectors.get(s.id)!)
      const b = s.ci ?? 0.4
      colors.push(
        ...(b > 1.3
          ? [1, 0.68, 0.43]
          : b > 0.72
            ? [1, 0.86, 0.69]
            : b > 0.28
              ? [1, 0.97, 0.9]
              : [0.73, 0.86, 1]),
      )
      sizes.push(7 + 54 * Math.exp(-0.5 * (s.mag + 0.4)) + (s.cn ? (s.mag < 4 ? 2.6 : 1.25) : 0))
    }
    const geo = new T.BufferGeometry()
    for (const [key, values, n] of [
      ['position', pos, 3],
      ['size', sizes, 1],
      ['tint', colors, 3],
    ] as const)
      geo.setAttribute(key, new T.Float32BufferAttribute(values, n))
    const points = new T.ShaderMaterial({
      vertexShader: starVertex,
      fragmentShader: starFragment,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    this.artAreas = this.index.areas.filter(
      (area) => figures[area.key] || ['Ori', '白虎'].includes(area.key),
    )
    for (const a of this.artAreas) {
      const rays = a.list.map((s) => new T.Vector3(...eq(s.raDeg, s.decDeg)))
      const center = rays.reduce((sum, x) => sum.add(x), new T.Vector3()).normalize()
      this.extent.set(a.key, {
        center,
        radius: Math.max(0.06, ...rays.map((r) => r.angleTo(center))),
      })
    }
    const loader = new T.TextureLoader()
    const skyMap = { value: null as T.Texture | null }
    const band = { value: null as T.Texture | null }
    const loadSky = (name: string, slot: typeof skyMap, ready: () => void, fail: () => void) => {
      const texture = loader.load(
        import.meta.env.BASE_URL + 'media/' + name,
        () => {
          if (this.stopped) return
          slot.value = texture
          ready()
          this.invalidate()
        },
        undefined,
        () => {
          if (!this.stopped) fail()
        },
      )
      // The sky fragment writes display values directly. Both tiers use the same transfer curve.
      texture.wrapS = T.RepeatWrapping
      texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy())
      this.textures.push(texture)
    }
    loadSky(
      'galaxy-sky.webp',
      skyMap,
      () => {
        this.uniforms.galaxyMode.value = 2
        if (this.renderer.capabilities.maxTextureSize >= 16384) {
          this.loadBand = () => {
            this.loadBand = undefined
            loadSky(
              'galaxy-band.webp',
              band,
              () => {
                this.uniforms.bandMix.value = 1
              },
              () => this.report('银道细节未加载，继续使用全天星图'),
            )
          }
        }
      },
      () => {
        loadSky(
          'dust.webp',
          skyMap,
          () => {
            this.uniforms.galaxyMode.value = 1
          },
          () => this.report('银河背景未加载，已保留真实星点'),
        )
      },
    )
    const detail = loader.load(import.meta.env.BASE_URL + 'media/filaments.png', () => {
      if (!this.stopped) this.invalidate()
    })
    detail.wrapS = detail.wrapT = T.RepeatWrapping
    const [east, west] = [0, 1].map((i) =>
      new T.TextureLoader().load(
        import.meta.env.BASE_URL + 'media/summit' + i + '.jpg',
        () => {
          if (this.stopped) return
          this.uniforms.loadedLand.value += 0.5
          this.invalidate()
        },
        undefined,
        () => this.report('山地影像加载失败，已保留山脊轮廓'),
      ),
    )
    const grass = meadow(this.uniforms)
    this.geometries.push(grass.geometry)
    this.materials.push(grass.material)
    this.scene.add(grass)
    const globe = new T.PlaneGeometry(2, 2)
    const background = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      uniforms: {
        ...this.uniforms,
        skyMap,
        band,
        detail: { value: detail },
        east: { value: east },
        west: { value: west },
      },
    })
    this.geometries.push(globe, geo)
    this.materials.push(points, background)
    this.textures.push(detail, east, west, this.uniforms.ridge.value)
    this.updateArea = () => {
      const area = this.ui.area
      if ((area?.key ?? '') === this.areaKey) return
      this.areaKey = area?.key ?? ''
      this.outline = area && !area.chinese ? boundaries(this.catalog.edges, area.key) : []
    }
    const skyPlane = new T.Mesh(globe, background)
    skyPlane.frustumCulled = false
    this.scene.add(skyPlane)
    const stars = new T.Points(geo, points)
    stars.frustumCulled = false
    stars.renderOrder = 1
    this.sky.add(stars)
  }
  private extent = new Map<string, { center: T.Vector3; radius: number }>()
  private loading = new Map<string, HTMLImageElement>()
  private broken = new Set<string>()
  private releaseArt(key: string) {
    const item = this.figures.get(key)
    if (!item) return
    const { mesh } = item
    this.sky.remove(mesh)
    mesh.geometry.dispose()
    mesh.material.uniforms.mask.value.dispose()
    mesh.material.dispose()
    this.figures.delete(key)
  }
  private install(area: Area, high: boolean) {
    const src = plates[area.key]
    let image = this.loading.get(area.key)
    if (src && !image && !this.broken.has(area.key)) {
      image = new Image()
      this.loading.set(area.key, image)
      image.onload = () => this.invalidate()
      image.onerror = () => {
        this.broken.add(area.key)
        this.invalidate()
      }
      image.src = import.meta.env.BASE_URL + 'plates/' + src
      return
    }
    if (this.broken.has(area.key)) image = undefined
    else if (src && (!image?.complete || !image.naturalWidth)) return
    const { mask, plane, hit } = makeFigure(area, this.stars, image, high ? 8 : 2)
    const pigments: Record<string, number[]> = {
      青龙: [0.28, 0.86, 0.82],
      白虎: [0.8, 0.88, 1],
      朱雀: [1, 0.39, 0.17],
      玄武: [0.44, 0.68, 0.99],
      织女: [0.81, 0.69, 1],
      紫微垣: [0.93, 0.64, 0.94],
    }
    const tint = pigments[area.key] ?? (area.chinese ? [1, 0.68, 0.31] : [0.4, 0.7, 1])
    const material = new T.ShaderMaterial({
      uniforms: {
        ...this.uniforms,
        pigment: { value: new T.Vector3(...tint) },
        mask: { value: mask },
        strength: { value: 0 },
        density: { value: 1 },
        phase: { value: this.artAreas.indexOf(area) * 1.9 },
        culture: { value: Number(area.chinese) },
      },
      vertexShader: figureVertex,
      fragmentShader: figureFragment,
      side: T.DoubleSide,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      forceSinglePass: true,
    })
    const mesh = new T.Mesh(plane, material)
    mesh.frustumCulled = false
    this.sky.add(mesh)
    this.figures.set(area.key, { mesh, hit })
  }
  private resolve(mode: number) {
    const { area, hover, overArt } = this.ui
    const cn = mode === 1
    if (area?.chinese === cn) return this.index.groups.get(area.key)
    const star = this.stars.get(this.view.selected || hover)
    const chosen = this.index.groups.get(this.ui.group)
    if (this.view.selected && chosen?.chinese === cn) return chosen
    if (this.view.selected) return star && this.index.forStar(star, cn)
    if (this.pointerMode !== mode || (!hover && !overArt)) return
    return this.index.groups.get(overArt) ?? (star && this.index.forStar(star, cn))
  }
  hoverFigure(x: number, y: number, id: string) {
    const u = this.uniforms
    this.pointer = { x, y }
    const inside = this.ui.lens && Math.hypot(x - this.ui.x, y - this.ui.y) < this.ui.radius
    const mode = inside ? (u.layer.value === 1 ? 0 : 1) : u.layer.value
    this.pointerMode = mode
    if (this.view.selected || this.ui.clean || byId.has(id)) return ''
    if (mode < 0) {
      this.pointerMode = 0
      return this.index.modern.get(id)?.id ?? ''
    }
    const cn = mode === 1
    const star = this.stars.get(id)
    const exact = star && this.index.forStar(star, cn)
    if (exact) return exact.id
    if (cn && star) return ''
    let closest = '',
      best = 10
    for (const { group, from, to } of this.segments) {
      if (group.chinese !== cn) continue
      const dx = to.x - from.x,
        dy = to.y - from.y
      const t = T.MathUtils.clamp(
        ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1),
        0,
        1,
      )
      const dist = Math.hypot(x - from.x - dx * t, y - from.y - dy * t)
      if (dist < best) {
        best = dist
        closest = group.id
      }
    }
    if (closest) return closest
    const dx = ((x * 2) / this.width - 1) * this.camera.aspect,
      dy = 1 - (y * 2) / this.height
    const ray = unproject(dx, dy, u.slope.value, u.curvature.value).applyQuaternion(
      this.camera.quaternion,
    )
    if (u.ground.value > 0.8 && obscured(ray.x, ray.y, ray.z)) return ''
    ray.applyQuaternion(this.sky.quaternion.clone().invert())
    if (!this.view.science && this.view.mist) {
      const found = this.artAreas.find(
        (a) =>
          a.chinese === cn &&
          this.figures.get(a.key)?.mesh.visible &&
          this.figures.get(a.key)?.hit(ray),
      )
      if (found) return found.key
    }
    if (cn) return ''
    return Constellation(
      ((Math.atan2(ray.y, ray.x) / rad + 360) % 360) / 15,
      Math.asin(ray.z) / rad,
    ).symbol.replace('TrA', 'Tra')
  }
  private resize() {
    this.width = this.canvas.clientWidth || 1
    this.height = this.canvas.clientHeight || 1
    this.inDetail = !!this.ui.detail
    this.low = this.view.eco && !this.inDetail
    const deviceRatio = Math.min(devicePixelRatio, 2)
    // Detail views get a larger render target so the 8K source maps retain crisp edges.
    // The normal sky also gets a modest supersample because the galaxy is the primary artwork.
    const detailRatio = Math.min(2, Math.max(1.45, deviceRatio * 1.3))
    const skyRatio = Math.min(2.1, Math.max(1.2, deviceRatio * 1.15))
    this.ratio = this.low
      ? Math.min(0.75, 1280 / this.width)
      : Math.min(this.ui.detail ? detailRatio : skyRatio, Math.max(1, 4608 / this.width))
    const textRatio = this.ratio
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(this.width, this.height, false)
    this.ctx.canvas.width = this.width * textRatio
    this.ctx.canvas.height = this.height * textRatio
    this.ctx.setTransform(textRatio, 0, 0, textRatio, 0, 0)
    this.camera.aspect = this.width / this.height
    this.invalidate()
  }
  private loop = (now: number) => {
    if (this.stopped) return
    tickStage(now)
    const dt = this.previous ? Math.min(0.2, (now - this.previous) / 1000) : 0
    this.previous = now

    if (
      document.hidden ||
      this.ui.paused ||
      this.lost ||
      this.ui.detail ||
      this.ui.dawn >= 0 ||
      this.view.tracking
    )
      this.motion.stop()
    const drag = this.motion.frame(now, this.reduced.matches)
    if (drag) {
      const v = this.view
      const bottom = v.sphere || this.ui.ground !== 'solid' ? -89.9 : 0
      v.azDeg = (v.azDeg + (drag[0] % 360) + 360) % 360
      v.altDeg = T.MathUtils.clamp(v.altDeg + drag[1], bottom, 89.9)
      this.dirty = true
    }
    if (!this.lost) {
      if (this.inDetail !== !!this.ui.detail || this.low !== (this.view.eco && !this.ui.detail))
        this.resize()
      if (
        this.view.speed &&
        !this.ui.paused &&
        !this.ui.detail &&
        this.ui.dawn < 0 &&
        !document.hidden
      ) {
        this.tick(dt)
        this.invalidate()
      }
      if (
        this.opening !== -1 &&
        (!this.ui.detail || this.detail?.animated) &&
        !this.ui.paused &&
        !document.hidden &&
        !this.reduced.matches &&
        !this.view.science &&
        this.ui.dawn < 0 &&
        now - this.lastSpark > (this.low ? 64 : 32)
      ) {
        this.lastSpark = now
        this.dirty = true
      }
      if (this.dirty) {
        this.dirty = false
        this.draw()
      }
    }
    this.frame = requestAnimationFrame(this.loop)
  }
  private loadDetail(target: Detail) {
    if (this.detailLoading || this.detailFailed === target) return
    this.detailLoading = true
    void import('./BodyScene')
      .then(({ BodyScene }) => {
        this.detailLoading = false
        // 下载期间用户可能已经关闭特写或切换到另一个天体，此时丢弃过期结果。
        if (this.stopped || this.ui.detail !== target) return
        this.detail = new BodyScene(target, () => this.invalidate())
        this.invalidate()
      })
      .catch(() => {
        this.detailLoading = false
        if (this.stopped || this.ui.detail !== target) return
        this.detailFailed = target
        this.report('三维特写素材未能加载，请返回星空后重试')
      })
  }
  private draw() {
    if (this.detail && this.detail.state !== this.ui.detail) {
      this.detail.dispose()
      this.detail = undefined
    }
    if (this.ui.detail) {
      this.hitFrame = ''
      this.ctx.clearRect(0, 0, this.width, this.height)
      if (!this.detail) {
        // BodyScene 和 GLTFLoader 体积较大，只在第一次打开天体特写时下载。
        // 加载期间保持画布为空，避免把尚未初始化完成的 Three.js 场景画到屏幕上。
        if (this.detailFailed !== this.ui.detail) this.loadDetail(this.ui.detail)
        return
      }
      const seconds = this.reduced.matches || this.view.science ? 0 : this.previous / 1000
      this.detail.draw(this.renderer, this.width, this.height, seconds)
      return
    }
    // 返回星空后清除失败标记，下次仍可重新尝试载入特写模块。
    this.detailFailed = null
    if (this.ui.paused) return
    const v = this.view,
      u = this.uniforms,
      ui = this.ui,
      replay = ui.dawn >= 0
    if (!this.low && u.galaxyMode.value === 2) {
      if (!this.faintRequest) void this.loadFaint()
      if (this.canvas.height / v.fovDeg > 21) this.loadBand?.()
    }
    if (this.faint) {
      // The file is sorted by decreasing intensity. Reveal fainter points
      // gradually as the view narrows, without redrawing the full sky at 81°.
      const geo = this.faint.geometry
      const total = geo.getAttribute('position').count
      u.faintCount.value = total * Math.min(1.65, (12 / v.fovDeg) ** 1.6)
      geo.setDrawRange(0, Math.min(total, Math.ceil(u.faintCount.value)))
      this.faint.visible = !this.low && !replay
    }
    const key = replay
      ? 'replay'
      : [v.utcMs, v.site.latDeg, v.site.lonDegEast, v.site.elevationM].join()
    if (key !== this.last) {
      this.matrix = replay
        ? [
            [0, 0, -1],
            [-1, 0, 0],
            [0, 1, 0],
          ]
        : rotation(v.utcMs, v.site)
      this.last = key
      this.bodies = replay
        ? {}
        : Object.fromEntries(skyBodies.map((b) => [b.id, solarAt(b.key, v.utcMs, v.site)]))
      this.day = replay
        ? 0
        : T.MathUtils.smoothstep(rotate(this.matrix, this.bodies['body:Sun'])[1], -0.21, 0.065)
      u.toWorld.value.fromArray(this.matrix.flat())
      this.sky.quaternion.setFromRotationMatrix(new T.Matrix4().setFromMatrix3(u.toWorld.value))
    }
    let az = v.azDeg,
      alt = v.altDeg
    if (replay) {
      // Orthogonal equatorial view. Both historical points share one projection.
      az = -84
      alt = 21.6
    } else if (v.tracking && v.selected) {
      const h = horizontal(
        rotate(this.matrix, this.bodies[v.selected] ?? this.vectors.get(v.selected)!),
      )
      az = v.azDeg = h.azDeg
      alt = v.altDeg = h.altDeg
      if (!v.sphere && ui.ground === 'solid' && alt < 0) {
        alt = v.altDeg = 0
        v.tracking = false
      }
    }
    this.camera.fov = replay ? 6 : Math.min(v.fovDeg, 179.999)
    this.camera.rotation.set(alt * rad, -az * rad, 0, 'YXZ')
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    u.ratio.value = this.ratio * Math.max(0.84, Math.min(1.4, this.height / 860))
    u.aspect.value = this.camera.aspect
    u.curvature.value = replay ? 0 : curvature(v.fovDeg, this.camera.aspect, v.science)
    u.eye.value.setFromMatrix4(this.camera.matrixWorld)
    u.slope.value = focal(this.camera.fov, u.curvature.value)
    if (!replay) {
      u.sunDir.value.set(...this.bodies['body:Sun']).applyMatrix3(u.toWorld.value)
      u.moonDir.value.set(...this.bodies['body:Moon']).applyMatrix3(u.toWorld.value)
    }
    u.day.value = this.day
    u.dawn.value = ui.dawn
    u.ground.value = replay || v.sphere ? 0 : terrain(ui.ground, alt)
    u.clarity.value = ui.enhanced ? this.day : 0
    u.pollution.value = replay ? 0 : ui.pollution
    u.gain.value = replay
      ? 1 - ui.dawn
      : (1 - 0.97 * this.day + 1.06 * u.clarity.value) * (1 - ui.pollution * 0.8)
    const intro = this.opening
    u.layer.value =
      intro !== null ? 1 : v.culture === 'chinese' ? 1 : v.culture === 'modern' ? 0 : -1
    this.updateArea()
    const still = this.reduced.matches || v.science || replay
    u.time.value = still ? 0 : (performance.now() / 1000) % 3600
    const art = !replay && !v.science && v.mist
    this.active = [this.resolve(0), this.resolve(1)]
    const seen = new Set<string>()
    const axis = new T.Vector3(0, 0, -1)
      .applyQuaternion(this.camera.quaternion)
      .applyQuaternion(this.sky.quaternion.clone().invert())
    const corner = unproject(this.camera.aspect, 1, u.slope.value, u.curvature.value)
    // The corner has the smallest projected w per unit ray on screen.
    // Half that value leaves room for mesh interpolation, even on ultrawide displays.
    u.clipFloor.value = 0.5 * (u.curvature.value - corner.z) * u.slope.value
    const extent = Math.acos(-corner.z)
    // The native-resolution crop spans ±45° longitude and ±11.25° latitude.
    // Its bounding cone keeps it off the critical path for the winter sky.
    if (
      !this.low &&
      !replay &&
      !this.coreRequest &&
      u.bandMix.value > 0 &&
      this.canvas.height / v.fovDeg > 43 &&
      v.fovDeg < 40 &&
      -0.05487556 * axis.x - 0.87343709 * axis.y - 0.48383502 * axis.z >
        Math.cos(Math.min(Math.PI, 47 * rad + extent))
    )
      void this.loadCore()
    u.coreMix.value = u.coreMap.value && !this.low && !replay ? 1 : 0
    let jobs = 0
    for (const area of this.artAreas) {
      const saved = this.figures.get(area.key)
      if (saved) saved.mesh.visible = false
      const mode = Number(area.chinese)
      const focus = this.active[mode]?.art
      const delay = this.entrances.get(area.key)
      const visible =
        intro !== null
          ? delay !== undefined
          : art && (ui.lens || mode === u.layer.value) && (!v.selected || area.key === focus)
      if (!visible) {
        if (saved) saved.mesh.material.uniforms.strength.value = 0
        continue
      }
      const { center, radius } = this.extent.get(area.key)!
      if (center.angleTo(axis) > extent + radius * 1.95) continue
      const focused = focus === area.key
      const weight = radius / (v.fovDeg * rad)
      if (!focused && weight < 0.048) continue
      const high = focused || weight > 0.65
      seen.add(area.key)
      if (!saved || (high && saved.mesh.material.uniforms.mask.value.image.width < 1600)) {
        if (!focused && jobs >= 2) {
          this.invalidate()
          continue
        }
        const strength = saved?.mesh.material.uniforms.strength.value ?? 0
        if (saved) this.releaseArt(area.key)
        this.install(area, high)
        const installed = this.figures.get(area.key)
        if (installed) installed.mesh.material.uniforms.strength.value = strength
        if (this.figures.has(area.key)) jobs++
      }
      const item = this.figures.get(area.key)
      if (!item) continue
      const { mesh } = item
      const target = v.selected ? 1.68 : focused ? 1.33 : focus ? 0.22 : 0.49
      const wide = !!beasts[area.key]
      mesh.material.uniforms.density.value =
        wide && !focused
          ? T.MathUtils.clamp(v.fovDeg / 125, 0.24, 0.7)
          : focused
            ? 0.94
            : T.MathUtils.smoothstep(weight, 0.038, 0.132) * 0.81
      const value = mesh.material.uniforms.strength
      if (intro !== null && delay !== undefined) {
        mesh.material.uniforms.density.value = 0.92
        value.value = 1.18 * ease(intro - delay, 0.56, 1.22) * (1 - ease(intro, 1.96, 2.68))
      } else {
        value.value = still
          ? target
          : T.MathUtils.lerp(value.value, target, v.selected ? 0.17 : 0.25)
        if (Math.abs(value.value - target) > 0.004) this.invalidate()
      }
      mesh.visible = visible
    }
    let large = 0
    for (const [key, { mesh }] of this.figures) {
      if (!seen.has(key) && mesh.material.uniforms.mask.value.image.width > 400 && ++large > 6) {
        this.releaseArt(key)
        continue
      }
      if (!seen.has(key) && this.figures.size > 56) this.releaseArt(key)
    }
    u.lens.value.set(
      ui.x * this.ratio,
      ui.y * this.ratio,
      ui.lens && !replay ? ui.radius * this.ratio : 0,
    )
    u.height.value = this.canvas.height
    this.renderer.render(this.scene, this.camera)
    this.projection.copy(this.camera.matrixWorldInverse).multiply(this.sky.matrixWorld)
    this.ctx.clearRect(0, 0, this.width, this.height)
    const frame = [
      key,
      az,
      alt,
      this.camera.fov,
      this.width,
      this.height,
      u.ground.value,
      u.curvature.value,
      intro !== null || v.culture !== 'none' || !!this.active[0] || ui.lens,
    ].join()
    if (frame !== this.hitFrame) {
      this.hitFrame = frame
      this.hits.clear()
      for (const [id, p] of this.vectors) {
        const xy = this.project(p)
        if (xy) this.hits.set(id, xy)
      }
      this.traceLines()
      if (
        this.pointer &&
        !v.selected &&
        !replay &&
        !byId.has(ui.hover) &&
        (ui.hover || ui.overArt)
      ) {
        const { x, y } = this.pointer
        const current = this.pick(x, y)?.id ?? ''
        ui.hover = current
        ui.overArt = this.hoverFigure(x, y, current)
      }
    }
    if (replay) {
      this.replay()
      return
    }
    this.occupied = []
    if (intro !== null) this.revealGroups(intro)
    else if (!ui.clean) {
      if (v.culture !== 'none' || this.active[0])
        this.lines(v.culture === 'chinese', ui.lens ? 'outside' : 'all')
      if (ui.lens) this.lines(v.culture !== 'chinese', 'inside')
    }
    for (const [id, p] of Object.entries(this.bodies)) {
      const spot = this.project(p)
      if (spot) {
        const b = byId.get(id)!
        this.hits.set(id, spot)
        const faint = ['Uranus', 'Neptune'].includes(b.key)
        this.glow(spot, b.name === '太阳' ? 13 : b.name === '月球' ? 8 : faint ? 1.2 : 2.6, b.color)
      }
    }
    if (!ui.clean && (intro === null || intro >= 2.08)) {
      this.ctx.save()
      if (intro !== null) this.ctx.globalAlpha = ease(intro, 2.08, 2.87)
      this.labels()
      this.ctx.restore()
    }
  }
  private project(p: Direction): Spot | undefined {
    this.tmp.set(...p)
    if (this.uniforms.ground.value > 0.8) {
      this.tmp.applyMatrix3(this.uniforms.toWorld.value)
      if (obscured(this.tmp.x, this.tmp.y, this.tmp.z)) return
    }
    this.tmp.set(...p).applyMatrix4(this.projection)
    this.warp()
    if (this.tmp.z > 1 || this.tmp.z < -1 || Math.abs(this.tmp.x) > 1 || Math.abs(this.tmp.y) > 1)
      return
    return { x: ((this.tmp.x + 1) * this.width) / 2, y: ((1 - this.tmp.y) * this.height) / 2 }
  }
  private warp() {
    projectRay(
      this.tmp,
      this.uniforms.slope.value,
      this.uniforms.curvature.value,
      this.camera.aspect,
    )
  }
  // Subdivide on the sphere before applying wide-angle distortion. The same
  // rays map to the straight strokes on the figure's tangent plane.
  private traceLines() {
    this.segments = []
    if (this.opening === null && this.view.culture === 'none' && !this.active[0] && !this.ui.lens)
      return
    const ray: Direction = [0, 0, 0]
    for (const path of this.catalog.paths) {
      const group = this.index.groups.get(path.groupId)!
      for (let i = 1; i < path.ids.length; i++) {
        const a = path.ids[i - 1],
          b = path.ids[i],
          start = this.vectors.get(a),
          end = this.vectors.get(b)
        if (!start || !end) continue
        let prev = this.hits.get(a)
        const len = Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2])
        const n = Math.max(1, Math.ceil(len / (this.camera.fov * rad * 0.034)))
        if (!prev && !this.hits.has(b)) {
          this.tmp
            .set(...start)
            .add(this.tmp2.set(...end))
            .normalize()
            .applyMatrix4(this.projection)
          this.warp()
          if (
            (this.tmp.z > 1 || Math.max(Math.abs(this.tmp.x), Math.abs(this.tmp.y)) > 1.45) &&
            len < this.camera.fov * rad * 0.32
          )
            continue
        }
        for (let k = 1; k <= n; k++) {
          let p = this.hits.get(b)
          if (k !== n) {
            this.tmp
              .set(...start)
              .lerp(this.tmp2.set(...end), k / n)
              .normalize()
              .toArray(ray)
            p = this.project(ray)
          }
          if (p && prev) {
            const d = Math.hypot(p.x - prev.x, p.y - prev.y)
            if (d > 0) {
              const trim = Math.min(1.5, d * 0.25)
              const dx = ((p.x - prev.x) * trim) / d,
                dy = ((p.y - prev.y) * trim) / d
              this.segments.push({
                group,
                thin: path.thin,
                from: k === 1 ? { x: prev.x + dx, y: prev.y + dy } : prev,
                to: k === n ? { x: p.x - dx, y: p.y - dy } : p,
              })
            }
          }
          prev = p
        }
      }
    }
  }
  private tmp2 = new T.Vector3()
  private reserve(x: number, y: number, w: number, h: number, priority = false) {
    if (
      !priority &&
      this.occupied.some(
        (q) => Math.abs(x - q.x) < (w + q.w) / 2 && Math.abs(y - q.y) < (h + q.h) / 2,
      )
    )
      return false
    this.occupied.push({ x, y, w, h })
    return true
  }
  private groupName(g: Group) {
    const parent = beasts[g.art] && g.art !== g.title ? g.art + ' · ' : ''
    return parent + g.title
  }
  // Stroke the projected subsegments in catalog order, never linking separate paths.
  private revealGroups(seconds: number) {
    if (seconds < 0) return
    const c = this.ctx
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.strokeStyle = '#ffda98'
    c.lineWidth = 1.15
    c.lineCap = 'round'
    for (const [name, delay] of this.entrances) {
      const local = seconds - delay
      if (local <= 0) continue
      const lines = this.segments.filter(({ group }) => group.chinese && group.title === name)
      if (!lines.length) continue
      const opacity = 1 - ease(seconds, 2.06, 2.82)
      const length = ease(local, 0.16, 0.94) * lines.length
      c.globalAlpha = 0.84 * opacity
      c.beginPath()
      for (let i = 0; i < length; i++) {
        const { from, to } = lines[i]
        const f = Math.min(1, length - i)
        c.moveTo(from.x, from.y)
        c.lineTo(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f)
      }
      c.stroke()
      c.globalAlpha = opacity * ease(local, 0, 0.23)
      const radius = 12 + 8 * Math.sin(Math.PI * ease(local, 0, 0.8))
      for (const id of lines[0].group.anchors) {
        const point = this.hits.get(id)
        if (!point) continue
        const { x, y } = point
        const bloom = c.createRadialGradient(x, y, 0, x, y, radius)
        bloom.addColorStop(0, '#fff5d7')
        bloom.addColorStop(0.14, '#ffca7388')
        bloom.addColorStop(0.4, '#ffb25128')
        bloom.addColorStop(1, '#ffb25100')
        c.fillStyle = bloom
        c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
      }
    }
    c.restore()
  }
  private lines(chinese: boolean, clip: 'outside' | 'inside' | 'all') {
    const c = this.ctx,
      ui = this.ui
    c.save()
    if (clip !== 'all') {
      c.beginPath()
      if (clip === 'outside') c.rect(0, 0, this.width, this.height)
      c.moveTo(ui.x + ui.radius, ui.y)
      c.arc(ui.x, ui.y, ui.radius, 0, Math.PI * 2)
      c.clip('evenodd')
    }
    if (!chinese && this.outline.length) {
      c.save()
      c.strokeStyle = '#99d1eca6'
      c.setLineDash([3, 6])
      c.beginPath()
      for (const line of this.outline) {
        let pen = false
        for (const v of line) {
          const p = this.project(v)
          if (p) {
            if (pen) c.lineTo(p.x, p.y)
            else c.moveTo(p.x, p.y)
          }
          pen = !!p
        }
      }
      c.stroke()
      c.restore()
    }
    const focus = this.active[Number(chinese)]
    const natural = this.view.culture === 'none' && clip !== 'inside'
    const ink = chinese ? '#ffcb80' : '#91cdff'
    const pulse = Math.sin(this.uniforms.time.value * 2.7)
    const lit = new Path2D(),
      faint = new Path2D(),
      other = new Path2D()
    let previous: Spot | undefined
    for (const { group, from, to, thin } of this.segments) {
      if (group.chinese !== chinese) continue
      const active = focus && (focus === group || focus.id === group.art)
      if (natural && !active) continue
      if (!active && this.view.selected) continue
      const minor = !this.extent.has(group.art) || group.anchors.size < 5
      if (!active && !this.view.science && minor && this.view.fovDeg > 108) continue
      const path = active ? lit : thin || minor ? faint : other
      if (previous !== from) path.moveTo(from.x, from.y)
      path.lineTo(to.x, to.y)
      previous = to
    }
    c.lineCap = 'round'
    c.strokeStyle = ink
    c.globalAlpha = focus ? 0.14 : (chinese ? 0.39 : 0.34) + this.uniforms.clarity.value * 0.27
    c.lineWidth = 0.84
    c.stroke(other)
    c.lineWidth = 0.52
    if (!this.view.science) c.globalAlpha *= 0.48
    c.stroke(faint)
    if (focus) {
      c.save()
      c.strokeStyle = '#031022'
      c.globalAlpha = 0.66
      c.lineWidth = 3.6
      c.stroke(lit)
      c.strokeStyle = ink
      c.globalAlpha = 0.25 + 0.05 * pulse
      c.lineWidth = 4.5
      c.stroke(lit)
      c.lineWidth = 1.3
      c.globalAlpha = 0.88 + 0.09 * pulse
      c.strokeStyle = chinese ? '#ffdc98' : '#b9e9ff'
      c.stroke(lit)
      if (this.uniforms.time.value) {
        c.setLineDash([7, 68])
        c.lineDashOffset = -this.uniforms.time.value * 20
        c.globalAlpha = 0.72
        c.strokeStyle = '#fffcf0'
        c.stroke(lit)
        c.setLineDash([])
      }
      c.globalCompositeOperation = 'lighter'
      for (const id of focus.members) {
        const point = this.hits.get(id)
        if (!point) continue
        const { x, y } = point
        const anchor = focus.anchors.has(id)
        const r = anchor ? 10 + pulse : 3.2
        const halo = c.createRadialGradient(x, y, 0, x, y, r)
        halo.addColorStop(0, ink)
        halo.addColorStop(0.34, ink + '75')
        halo.addColorStop(1, ink + '00')
        c.globalAlpha = anchor ? 0.78 : 0.36
        c.fillStyle = halo
        c.fillRect(x - r, y - r, 2 * r, 2 * r)
        if (anchor) {
          c.beginPath()
          c.arc(x, y, 4.6 + 0.45 * pulse, 0, 2 * Math.PI)
          c.lineWidth = 0.75
          c.globalAlpha = 0.65
          c.stroke()
          c.beginPath()
          c.arc(x, y, 1.65, 0, Math.PI * 2)
          c.fillStyle = '#fff'
          c.fill()
        }
      }
      c.restore()
    }
    const priorityStars = [...this.bright, this.view.selected, ui.hover]
      .map((id) => (id ? this.hits.get(id) : undefined))
      .filter((p): p is Spot => !!p)
    const groups = focus
      ? [focus]
      : this.index.areas
          .filter(
            (a) =>
              a.chinese === chinese &&
              (!chinese || /^.[宿]$|垣$/.test(a.name) || this.view.fovDeg < 65),
          )
          .map((a) => this.index.groups.get(a.key)!)
    for (const g of groups) {
      const points = [...g.anchors].map((id) => this.hits.get(id)).filter((p): p is Spot => !!p)
      if (g.anchors.size === 1 && (this.view.selected || this.ui.hover)) continue
      if (!points.length || (!focus && points.length < 0.56 * g.anchors.size)) continue
      const title = this.groupName(g)
      const x = T.MathUtils.clamp(
        points.reduce((sum, p) => sum + p.x, 0) / points.length,
        65,
        this.width - 75,
      )
      const top = Math.min(...points.map((p) => p.y)),
        bottom = Math.max(...points.map((p) => p.y))
      const candidates = [top - 26, bottom + 32, top - 50, bottom + 56, (top + bottom) / 2 - 26]
      const y = candidates.find(
        (yy, i) =>
          (focus || i < 2) &&
          yy > 99 &&
          yy < this.height - 160 &&
          !(x < 334 && yy < 165) &&
          !priorityStars.some(
            (p) => yy > p.y - 27 && yy < p.y + 47 && Math.abs(x - p.x - 32) < 85,
          ) &&
          (clip === 'all' || Math.hypot(x - ui.x, yy - ui.y) < ui.radius === (clip === 'inside')) &&
          this.reserve(x, yy, 20 * title.length + 35, 34),
      )
      if (!y) continue
      c.font = (focus ? 'bold 17' : '15') + 'px SimSun,serif'
      c.textAlign = 'center'
      c.fillStyle = focus ? (chinese ? '#ffde9b' : '#c0edff') : ink
      c.shadowColor = '#030918'
      c.shadowBlur = 7
      c.globalAlpha = focus ? 1 : 0.84
      c.fillText(title, x, y)
      c.shadowBlur = 0
    }
    c.restore()
  }
  private labels() {
    const v = this.view,
      c = this.ctx
    if (v.selected && v.trail) {
      const star = this.stars.get(v.selected),
        body = byId.get(v.selected)
      c.save()
      c.setLineDash([4, 6])
      c.strokeStyle = '#86dbd4'
      c.beginPath()
      let pen = false
      for (let n = -24; n <= 24; n++) {
        const t = v.utcMs + n * 300000
        const h = body
          ? horizontal(rotate(rotation(t, v.site), solarAt(body.key, t, v.site)))
          : starAt(star!, t, v.site)
        const a = h.azDeg * rad,
          b = h.altDeg * rad
        this.tmp.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b))
        const hidden =
          this.uniforms.ground.value > 0.8 && obscured(this.tmp.x, this.tmp.y, this.tmp.z)
        this.tmp.applyMatrix4(this.camera.matrixWorldInverse)
        this.warp()
        if (this.tmp.z > 1 || hidden) {
          pen = false
          continue
        }
        const x = ((this.tmp.x + 1) * this.width) / 2,
          y = ((1 - this.tmp.y) * this.height) / 2
        if (pen) c.lineTo(x, y)
        else c.moveTo(x, y)
        pen = true
      }
      c.stroke()
      c.restore()
    }
    const ui = this.ui
    const mode = v.culture === 'chinese' ? 1 : 0
    const group = this.active[mode]
    const candidate = new Set([v.selected, ui.hover, ...Object.keys(this.bodies)])
    if (group) {
      const anchors = [...group.anchors]
        .map((id) => this.stars.get(id))
        .filter((s): s is Star => !!s?.cn)
      for (const s of anchors.sort((a, b) => a.mag - b.mag)) candidate.add(s.id)
    }
    const limit = Math.round(T.MathUtils.clamp((this.width * this.height) / 63000, 14, 36))
    const threshold = T.MathUtils.clamp(2.85 + Math.max(0, 85 - v.fovDeg) * 0.052, 3.05, 7)
    for (const s of this.named) {
      if (s.mag > threshold && !names[s.hip ?? 0]) continue
      if (this.hits.has(s.id)) candidate.add(s.id)
    }
    const next = new Map<string, number>()
    const elapsed = this.lastLabelTime ? Math.min(100, this.previous - this.lastLabelTime) : 16
    this.lastLabelTime = this.previous
    const still = this.reduced.matches || v.science
    for (const id of candidate) {
      if (!id) continue
      const p = this.hits.get(id)
      if (!p) continue
      const selected = id === v.selected,
        focus = selected || id === ui.hover
      if (!selected && focus && v.selected) {
        const locked = this.hits.get(v.selected)
        if (locked && Math.hypot(locked.x - p.x, locked.y - p.y) < 75) continue
      }
      const star = this.stars.get(id)
      const text = byId.get(id)?.name ?? label(star!)
      const main = !!star && group?.anchors.has(id)
      const key = !!star && (!!names[star.hip ?? 0] || star.mag < 2.4)
      const w = text.length * (focus ? 16 : 13) + 12
      let left = p.x > this.width - (focus ? 208 : w + 35)
      const cx = p.x + (left ? -1 : 1) * ((focus ? 23 : 11) + w / 2)
      if (
        !focus &&
        (p.y < 100 ||
          (cx < 335 && p.y < 166) ||
          p.y > this.height - 146 ||
          (cx > this.width - 104 && p.y > this.height * 0.22 && p.y < this.height * 0.7) ||
          (v.selected &&
            p.x < Math.max(318, Math.min(396, this.width * 0.26)) + this.width * 0.037 + 12 &&
            p.y > 146) ||
          (!ui.enhanced && this.day > 0.65 && id !== 'body:Sun' && id !== 'body:Moon') ||
          (!main && next.size >= limit))
      )
        continue
      if (!this.reserve(cx, p.y, Math.max(w + 16, main ? 62 : 88), main ? 24 : 34, focus)) {
        if (!main || left || p.x < w + 20 || !this.reserve(p.x - 11 - w / 2, p.y, w + 14, 24))
          continue
        left = true
      }
      const t = still || focus ? 1 : Math.min(1, (this.fade.get(id) ?? 0) + elapsed / 720)
      next.set(id, t)
      const alpha = t * t * (3 - 2 * t)
      if (focus) {
        c.save()
        c.strokeStyle = selected ? '#ffdb95' : '#f2d7aaae'
        c.lineWidth = 1
        for (let i = 0; i < 4; i++) {
          c.beginPath()
          c.arc(
            p.x,
            p.y,
            selected ? 16 : 11,
            (i * Math.PI) / 2 + 0.18,
            ((i + 1) * Math.PI) / 2 - 0.18,
          )
          c.stroke()
        }
        c.restore()
      }
      c.save()
      c.globalAlpha = alpha * (focus || main || !group ? 1 : 0.56)
      this.caption(
        { x: p.x, y: p.y + 5 * (1 - alpha) },
        text,
        focus,
        main ? (mode ? '#ffe1ab' : '#c2edff') : key ? '#fff2d5' : star ? '#cadbed' : '#ffe3ac',
        left,
      )
      c.restore()
      if (focus && star) {
        const own = this.index.modern.get(id)?.title
        const cn = this.index.chinese
          .get(id)
          ?.map((g) => g.title)
          .join('、')
        const subtitle = [own, cn].filter(Boolean).join(' · ')
        c.save()
        c.font = '12px "Microsoft YaHei",sans-serif'
        c.fillStyle = '#d0e4fc'
        c.shadowColor = '#030716'
        c.shadowBlur = 5
        c.textAlign = left ? 'right' : 'left'
        c.fillText(subtitle, p.x + (left ? -23 : 23), p.y + 24)
        this.reserve(
          p.x + (left ? -1 : 1) * (23 + subtitle.length * 6),
          p.y + 20,
          subtitle.length * 12 + 24,
          23,
          true,
        )
        c.restore()
      }
    }
    this.fade = next
  }
  private caption(
    p: Spot,
    name: string,
    focus = false,
    color = '#e1ebfbd4',
    left = p.x > this.width - 130,
  ) {
    const c = this.ctx
    c.save()
    c.font = (focus ? '16' : '13') + 'px "Microsoft YaHei",sans-serif'
    c.fillStyle = focus ? '#ffe1a6' : color
    c.shadowColor = '#020710'
    c.shadowBlur = 6
    c.textAlign = left ? 'right' : 'left'
    const x = p.x + (left ? -1 : 1) * (focus ? 23 : 11)
    c.strokeStyle = this.uniforms.clarity.value > 0.4 ? '#031024df' : '#030917a6'
    c.lineWidth = 2.5
    c.lineJoin = 'round'
    c.strokeText(name, x, p.y + 4)
    c.fillText(name, x, p.y + 4)
    c.restore()
  }
  private glow(p: Spot, r: number, color: string) {
    const c = this.ctx
    c.save()
    c.fillStyle = color
    c.shadowColor = color
    c.shadowBlur = 16
    c.beginPath()
    c.arc(p.x, p.y, r, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  private replay() {
    const ref = this.hits.get(tianguan),
      guest = this.project(eq(...sn1054.center))
    if (ref) {
      this.ctx.globalAlpha = 1 - 0.88 * this.ui.dawn
      this.glow(ref, 2, '#d3ecff')
      this.ctx.globalAlpha = 1
      this.caption(ref, '天关 · 参照星')
    }
    if (guest && this.ui.dawn > 0.04) {
      this.glow(guest, 5.5, '#fff4ce')
      this.caption(guest, '客星', true)
    }
  }
  dispose() {
    this.stopped = true
    this.faintRequest?.abort()
    this.coreRequest?.abort()
    this.detail?.dispose()
    cancelAnimationFrame(this.frame)
    this.size.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.pause)
    this.canvas.removeEventListener('webglcontextrestored', this.resume)
    for (const item of [...this.geometries, ...this.materials, ...this.textures]) item.dispose()
    for (const key of this.figures.keys()) this.releaseArt(key)
    for (const image of this.loading.values()) image.onload = image.onerror = null
    this.loading.clear()
    this.renderer.dispose()
  }
}
