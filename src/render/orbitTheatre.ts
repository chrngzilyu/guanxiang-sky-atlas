import * as T from 'three'
import { bodies } from '../astro/bodies'
import { rad } from '../astro/sky'
import { orbitDrag } from './orbitDrag'
import { onStage } from './stageClock'

export type SceneState = {
  id: string
  p: number
  variant?: boolean
  angle?: number
  inclination?: number
  pair?: number[]
  ratios?: number[]
  orbit?: number[][]
  guides?: boolean
  near?: boolean
  distance?: number
}
const TAU = Math.PI * 2,
  V = T.Vector3
export function theatre(
  canvas: HTMLCanvasElement,
  get: () => SceneState,
  change: (p: number) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene(),
    world = new T.Group(),
    camera = new T.PerspectiveCamera(36, 1, 0.01, 150)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  scene.add(world)
  const textures = new Map<string, T.Texture>()
  const dirty = () => {
    needs = true
  }
  let needs = true,
    alive = true,
    clock = 0,
    last = 0
  const texture = (file: string) => {
    if (!textures.has(file)) {
      const t = new T.TextureLoader().load(
        import.meta.env.BASE_URL + 'media/' + file,
        dirty,
        undefined,
        dirty,
      )
      t.colorSpace = T.SRGBColorSpace
      textures.set(file, t)
    }
    return textures.get(file)!
  }
  let seed = 17
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function particles(
    n: number,
    size: number,
    color: number,
    build: (i: number) => T.Vector3,
    opacity = 0.84,
  ) {
    const geometry = new T.BufferGeometry().setFromPoints(
      Array.from({ length: n }, (_, i) => build(i)),
    )
    const points = new T.Points(
      geometry,
      new T.PointsMaterial({
        size,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    world.add(points)
    return points
  }
  const stars = particles(
    get().id === 'muye' ? 1 : 3100,
    0.046,
    0xc1dbff,
    () => new V((random() - 0.5) * 50, (random() - 0.5) * 34, -11 - random() * 19),
    0.52,
  )
  scene.attach(stars)
  const wash = document.createElement('canvas')
  wash.width = wash.height = 256
  const ctx = wash.getContext('2d')!,
    gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [t, a] of [
    [0, 1],
    [0.08, 0.95],
    [0.19, 0.63],
    [0.33, 0.25],
    [0.55, 0.075],
    [1, 0],
  ])
    gradient.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const bloom = new T.CanvasTexture(wash)
  function glow(parent: T.Object3D, r: number, color: number, intensity = 0.8) {
    const object = new T.Sprite(
      new T.SpriteMaterial({
        map: bloom,
        color,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: intensity,
        depthWrite: false,
      }),
    )
    object.scale.setScalar(r)
    parent.add(object)
    return object
  }
  function line(points: T.Vector3[], color = 0x8bbdda, opacity = 0.56, parent: T.Object3D = world) {
    const obj = new T.Line(
      new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({ color, transparent: true, opacity }),
    )
    parent.add(obj)
    return obj
  }
  const orbit = (r: number, color = 0x83b3d2) =>
    line(
      Array.from(
        { length: 181 },
        (_, i) => new V(r * Math.cos((i * TAU) / 180), 0, -r * Math.sin((i * TAU) / 180)),
      ),
      color,
    )
  function ball(index: number, r: number) {
    const data = bodies[index],
      key = data.key.toLowerCase()
    const file = ['earth', 'moon', 'mars', 'mercury', 'saturn'].includes(key)
      ? 'lab/' + key + '.jpg'
      : data.map
    const obj = new T.Mesh(
      new T.SphereGeometry(r, 112, 72),
      new T.MeshStandardMaterial({
        map: file ? texture(file) : null,
        color: file ? 0xffffff : data.color,
        roughness: 1,
        emissive: index ? 0 : 0xffb146,
        emissiveIntensity: index ? 0 : 1.4,
      }),
    )
    world.add(obj)
    if (!index) glow(obj, r * 7, 0xffad4e)
    if (index === 3) {
      obj.add(
        new T.Mesh(
          new T.SphereGeometry(r * 1.012, 96, 56),
          new T.MeshLambertMaterial({
            alphaMap: texture('lab/clouds.jpg'),
            opacity: 0.8,
            transparent: true,
            depthWrite: false,
          }),
        ),
      )
      const halo = new T.Mesh(
        new T.SphereGeometry(r * 1.04, 96, 56),
        new T.ShaderMaterial({
          vertexShader:
            'varying vec3 n;void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec3 n;void main(){gl_FragColor=vec4(.15,.55,1.,.58*pow(1.-abs(normalize(n).z),4.));}',
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      )
      obj.add(halo)
    }
    if (index === 7)
      for (let j = 0; j < 38; j++) {
        const inner = r * (1.25 + j * 0.027)
        const ring = new T.Mesh(
          new T.RingGeometry(inner, inner + 0.026 * r, 120),
          new T.MeshBasicMaterial({
            color: 0xe9cfaf,
            side: T.DoubleSide,
            transparent: true,
            opacity: j === 25 ? 0.07 : 0.22 + random() * 0.59,
          }),
        )
        ring.rotation.x = Math.PI / 2
        obj.add(ring)
      }
    return obj
  }
  const sun = new T.DirectionalLight(0xfff2df, 3.2)
  sun.position.set(-6, 2, 4)
  scene.add(new T.AmbientLight(0xafcdff, 0.14))
  world.add(sun, sun.target)
  const id = get().id
  let update: (s: SceneState, t: number) => void = () => {}
  let moon: T.Object3D | undefined, plane: T.Object3D | undefined
  const guide = new T.Group()
  world.add(guide)
  let pitch = 0.18,
    yaw = 0,
    zoom = 1
  if (id === 'phase' || id === 'eclipse') {
    pitch = id === 'phase' ? 0.59 : 0.32
    zoom = 0.85
    const earth = ball(3, 1.05),
      luna = ball(4, 0.43)
    moon = luna
    const circle = orbit(3.58)
    guide.add(circle)
    plane = circle
    const ref = orbit(3.58, 0x977848)
    guide.add(ref)
    const beam = line([new V(), new V()], 0xeac58a, 0.72, guide)
    for (let i = -2; i <= 2; i++)
      line(
        [new V(-7, i * 0.48, 0), new V(-4.32, i * 0.48, 0), new V(-4.5, i * 0.48 + 0.07, 0)],
        0xffbd60,
        0.5,
        guide,
      )
    const shadows = [1.05, 0.43].map((r) => {
      const cone = new T.Mesh(
        new T.ConeGeometry(r, r * 8, 64, 1, true),
        new T.MeshBasicMaterial({
          color: 0x7196d5,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.19,
          depthWrite: false,
        }),
      )
      cone.rotation.z = -Math.PI / 2
      guide.add(cone)
      return cone
    })
    sun.position.set(-8, 0, 0)
    update = (s, t) => {
      const angle =
        id === 'phase' ? s.angle! + Math.PI : (s.variant ? 0 : Math.PI) + (s.p - 0.5) * 0.99
      const tilt = (s.inclination ?? 5.14) * rad
      circle.rotation.z = tilt
      const distance = (3.58 * (s.distance ?? 384400)) / 384400
      circle.scale.setScalar(distance / 3.58)
      luna.position
        .set(distance * Math.cos(angle), 0, -distance * Math.sin(angle))
        .applyAxisAngle(new V(0, 0, 1), tilt)
      luna.rotation.order = 'ZYX'
      luna.rotation.z = tilt
      luna.rotation.y = angle
      earth.rotation.y = t * 0.13 + s.p * TAU
      earth.rotation.z = 0.41
      beam.geometry.setFromPoints([earth.position, luna.position])
      beam.frustumCulled = false
      shadows[0].position.set(4.2, 0, 0)
      const shadowLength = (3.58 * ((3475 * 149597871) / (1391400 - 3475))) / 384400
      shadows[1].scale.y = shadowLength / 3.44
      shadows[1].position.copy(luna.position).x += shadowLength * 0.5
      shadows[0].visible = id === 'phase' ? Math.cos(angle) > 0 : !!s.variant
      shadows[1].visible = !shadows[0].visible
    }
  } else if (id === 'mars') {
    sun.visible = false
    world.add(new T.PointLight(0xfff2df, 3.2, 0, 0))
    pitch = 0.72
    zoom = 0.84
    ball(0, 0.41)
    const earth = ball(3, 0.28),
      mars = ball(5, 0.21)
    guide.add(orbit(2.4), orbit(3.66, 0xe3a778))
    const sight = line([new V(), new V()], 0xffdaa1, 0.94, guide)
    sight.frustumCulled = false
    update = (s, t) => {
      for (const [i, obj] of [earth, mars].entries()) {
        const [x, y] = s.orbit![i]
        obj.position.set((x - 300) * 0.024, 0, (y - 195) * 0.024)
        guide.children[i].scale.setScalar(obj.position.length() / (i ? 3.66 : 2.4))
        obj.rotation.y = t * 0.33
      }
      sight.geometry.setFromPoints([earth.position, mars.position.clone().lerp(earth.position, -4)])
    }
  } else if (id === 'pole') {
    pitch = 0.25
    zoom = 0.95
    const earth = ball(3, 1.57),
      axis = new T.Group()
    world.add(axis)
    axis.add(earth)
    line([new V(0, -2.47, 0), new V(0, 2.47, 0)], 0xfdd090, 1, axis)
    const mark = glow(axis, 0.45, 0xffcc8a)
    mark.position.y = 2.47
    const o = orbit(2.47 * Math.sin(0.409))
    o.position.y = 2.47 * Math.cos(0.409)
    guide.add(o)
    line([new V(0, -2.3, 0), new V(0, 2.69, 0)], 0x91b7ff, 0.54, guide)
    update = (s, t) => {
      axis.rotation.order = 'YXZ'
      axis.rotation.x = 0.409
      axis.rotation.y = 1.4 - (TAU * (3000 * s.p - 1000)) / 25772
      earth.rotation.y = t * 0.21
    }
  } else if (id === 'scale') {
    let pair = '',
      balls: ReturnType<typeof ball>[] = []
    update = (s, t) => {
      if (pair !== String(s.pair)) {
        for (const obj of balls) {
          world.remove(obj)
          disposeObjects(obj)
        }
        balls = s.pair!.map((i) => ball(i, 1))
        pair = String(s.pair)
      }
      balls.forEach((obj, i) => {
        const r = s.ratios![i]
        obj.position.x = s.variant ? -3.7 + r * 7.4 : (i ? 1 : -1) * 2.05
        obj.position.y = s.variant ? (i ? -0.95 : 0.95) : -0.28
        obj.scale.setScalar(s.variant ? 0.67 : 1.5 * r)
        obj.rotation.set(0.14, t * 0.14, 0.33)
      })
    }
  } else if (id === 'halley') {
    const path = (q: number) => new V(1.6 - 3.2 * Math.cos(q), 0, -2.05 * Math.sin(q))
    const star = ball(0, 0.32)
    star.position.x = -0.86
    line(
      Array.from({ length: 181 }, (_, i) => path((TAU * i) / 180)),
      0x929dac,
      0.65,
      guide,
    )
    pitch = 0.73
    zoom = 0.8
    const nucleus = new T.Mesh(
      new T.IcosahedronGeometry(0.16, 3),
      new T.MeshStandardMaterial({ map: texture('lab/mercury.jpg'), flatShading: true }),
    )
    const points = nucleus.geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      const v = new V().fromBufferAttribute(points, i)
      v.multiplyScalar(1 + 0.17 * Math.sin(35 * v.x) * Math.sin(31 * v.y))
      points.setXYZ(i, 1.64 * v.x, v.y, v.z)
    }
    const comet = new T.Group()
    world.add(comet)
    comet.add(nucleus)
    glow(comet, 1.6, 0x75edff)
    const tails = [0, 1].map((j) => {
      const stream = particles(
        7000,
        0.019,
        j ? 0xffd5ad : 0x56baff,
        () => {
          const f = random() ** 2
          return new V(
            f * (j ? 2.3 : 3.35),
            (random() - 0.5) * (0.12 + f * 0.22),
            (random() - 0.5) * (0.09 + f * (j ? 0.62 : 0.16)) + j * f * f * 0.93,
          )
        },
        0.28,
      )
      comet.add(stream)
      return stream
    })
    update = (s, t) => {
      const q = (s.p - 0.5) * 3.0
      comet.position.copy(path(q))
      const d = comet.position.clone().sub(star.position)
      comet.rotation.y = Math.atan2(-d.z, d.x)
      nucleus.rotation.x = t * 0.32
      tails.forEach((o, j) => {
        o.scale.x = 1.33 - d.length() * 0.19 + 0.025 * Math.sin(t * 3 + j)
        o.rotation.x = 0.12 * Math.sin(t)
      })
      sun.position.copy(d.negate())
    }
  } else if (id === 'muye') {
    // Layer several frequencies of mottled copper rather than a uniform metal finish.
    const skin = document.createElement('canvas')
    skin.width = skin.height = 512
    const brush = skin.getContext('2d')!
    brush.fillStyle = '#776849'
    brush.fillRect(0, 0, 512, 512)
    for (const radius of [48, 15, 5, 2, 1]) {
      for (let i = 0; i < 150000 / radius ** 1.52; i++) {
        brush.fillStyle = ['#26423f55', '#ad935e58', '#38635847', '#39281953'][
          Math.floor(random() * 4)
        ]
        brush.beginPath()
        brush.arc(random() * 512, random() * 512, random() * radius, 0, TAU)
        brush.fill()
      }
    }
    const patina = new T.CanvasTexture(skin)
    patina.colorSpace = T.SRGBColorSpace
    patina.wrapS = patina.wrapT = T.RepeatWrapping
    patina.repeat.set(2, 1)
    textures.set('patina', patina)
    const bronze = new T.MeshStandardMaterial({
      map: patina,
      roughness: 0.68,
      metalness: 0.35,
      bumpMap: patina,
      bumpScale: 0.027,
      side: T.DoubleSide,
    })
    const pot = new T.Mesh(
      new T.LatheGeometry(
        [
          [0, 0.08],
          [0.91, 0.08],
          [1.03, 0.13],
          [0.87, 0.26],
          [0.86, 0.53],
          [1.1, 0.64],
          [1.45, 0.87],
          [1.58, 1.28],
          [1.52, 1.56],
          [1.66, 1.79],
          [1.54, 1.79],
          [1.43, 1.58],
          [1.4, 1.27],
          [1.2, 0.98],
          [0.83, 0.76],
          [0, 0.74],
        ].map((a) => new T.Vector2(...a)),
        128,
      ),
      bronze,
    )
    world.add(pot)
    pot.position.y = -0.53
    const foot = new T.Mesh(new T.BoxGeometry(2.52, 0.87, 2.52), bronze)
    world.add(foot)
    foot.position.y = -0.87
    const inlay = new T.MeshStandardMaterial({
      map: patina,
      color: 0xffedcc,
      metalness: 0.3,
      roughness: 0.6,
    })
    for (const side of [-1, 1]) {
      const ear = new T.Mesh(new T.TorusGeometry(0.43, 0.108, 16, 64), bronze)
      ear.position.set(1.68 * side, 0.68, 0)
      ear.scale.y = 1.12
      const pendant = new T.Mesh(new T.BoxGeometry(0.21, 0.54, 0.26), bronze)
      pendant.position.set(side * 2.035, 0.26, 0)
      world.add(pendant)
      const head = new T.Mesh(new T.IcosahedronGeometry(0.29, 1), bronze)
      head.position.set(side * 1.85, 1.12, 0)
      head.scale.set(1.18, 0.87, 1)
      world.add(head)
      for (const face of [-1, 1]) {
        const eye = new T.Mesh(new T.TorusGeometry(0.075, 0.031, 10, 30), inlay)
        eye.position.set(side * 1.91, 1.13, face * 0.257)
        world.add(eye)
      }
      world.add(ear)
    }
    for (const [r, y] of [
      [1.65, 1.25],
      [1.56, 0.94],
      [1.55, 0.68],
      [1.25, 0.22],
      [0.91, -0.13],
    ]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.034, 12, 96), inlay)
      ring.rotation.x = Math.PI / 2
      ring.position.y = y
      world.add(ring)
    }
    for (let i = 0; i < 44; i++) {
      const a = (i * TAU) / 44
      const mark = new T.Mesh(new T.TorusGeometry(0.092, 0.029, 6, 4), inlay)
      mark.position.set(1.565 * Math.sin(a), 0.81, 1.565 * Math.cos(a))
      mark.rotation.y = a
      world.add(mark)
    }
    for (const i of [-1, 0, 1]) {
      const mark = new T.Mesh(new T.TorusGeometry(0.31, 0.046, 8, 4), inlay)
      mark.position.set(i * 0.76, -0.89, 1.26)
      world.add(mark)
    }
    const rim = new T.DirectionalLight(0xb6eeff, 3.4)
    rim.position.set(4, 2, -5)
    scene.add(rim)
    sun.intensity = 5.6
    pitch = 0.29
    zoom = 1.44
    update = (s, t) => {
      pot.rotation.y = t * 0.024
      world.rotation.y = yaw + 0.23 * Math.sin(t * 0.34) + s.p * 0.72
    }
  } else if (id === 'nova') {
    const clouds = Array.from({ length: 4 }, (_, j) =>
      particles(
        5800,
        0.023,
        [0xe88852, 0x50ccff, 0xfbd199, 0xd44635][j],
        () => {
          const a = random() * TAU,
            b = Math.acos(1 - 2 * random())
          const r =
            0.76 +
            random() * 0.12 +
            0.1 * Math.sin(13 * b + Math.cos(8 * a)) +
            0.12 * Math.sin(9 * a + 3 * b)
          return new V().setFromSphericalCoords(r, b, a)
        },
        0.5,
      ),
    )
    const core = ball(0, 0.35),
      flash = glow(world, 2, 0xffefc6)
    const jets = particles(
      1700,
      0.018,
      0x90dfff,
      () => {
        const y = (random() - 0.5) * 5
        return new V((random() - 0.5) * 0.23 * y, y, (random() - 0.5) * 0.23 * y)
      },
      0.36,
    )
    update = (s, t) => {
      const expansion = Math.max(0, s.p - 0.31) / 0.69
      clouds.forEach((o, j) => {
        o.rotation.y = t * 0.031 + j
        o.scale.setScalar(
          (1.42 - 0.2 * j) *
            (1 + expansion * 1.34 - Math.exp(-(((s.p - 0.27) / 0.075) ** 2)) * 0.7),
        )
      })
      core.scale.setScalar(s.p < 0.31 ? 1.5 - s.p * 4 : 0.22)
      flash.scale.setScalar(
        1 + Math.exp(-(((s.p - 0.34) / 0.044) ** 2)) * 12 + 0.12 * Math.sin(t * 4),
      )
      jets.visible = s.p > 0.53
      jets.rotation.z = 0.36
      jets.rotation.y = t * 0.78
    }
  } else if (id === 'altair-vega') {
    const earth = ball(3, 0.32)
    earth.position.set(-2.7, -1.4, 0)
    const ends = [glow(world, 1.23, 0xffdfa3), glow(world, 1.55, 0x89c8ff)]
    const path = line([new V(), new V(), new V(), new V()], 0xd1edff, 0.7, guide)
    path.frustumCulled = false
    update = (s, t) => {
      earth.rotation.y = t * 0.13
      ends.forEach((obj, i) => {
        const a = 0.24 + (1 - i) * s.angle!
        const d = 4.6 + (s.ratios![i] * 5.6 - 4.6) * s.p
        obj.position.set(d * Math.cos(a) - 2.7, d * Math.sin(a) - 1.4, 0)
      })
      path.geometry.setFromPoints([
        earth.position,
        ends[0].position,
        ends[1].position,
        earth.position,
      ])
    }
  }
  function disposeObjects(parent: T.Object3D) {
    parent.traverse((o) => {
      if (
        o instanceof T.Mesh ||
        o instanceof T.Line ||
        o instanceof T.Points ||
        o instanceof T.Sprite
      ) {
        if (!(o instanceof T.Sprite)) o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
  const size = new ResizeObserver(dirty)
  size.observe(canvas)
  function frame(now: number) {
    if (!alive || (!needs && (reduced.matches || now - last < 30))) return
    if (!reduced.matches) clock += Math.min(0.08, (now - last) / 1000)
    last = now
    needs = false
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const resolution = Math.min(2, devicePixelRatio * 1.25)
    if (
      canvas.width !== Math.floor(w * resolution) ||
      canvas.height !== Math.floor(h * resolution)
    ) {
      renderer.setPixelRatio(resolution)
      renderer.setSize(w, h, false)
    }
    camera.aspect = w / h
    camera.position.set(0, 0, Math.max(9.35, 14.6 / camera.aspect) / zoom)
    camera.updateProjectionMatrix()
    world.rotation.set(pitch, yaw, 0, 'XYZ')
    guide.visible = get().guides !== false
    update(get(), clock)
    renderer.render(scene, camera)
  }
  const pointer = new T.Vector2(),
    ray = new T.Raycaster()
  function locate(e: PointerEvent) {
    const b = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - (2 * (e.clientY - b.top)) / b.height)
    ray.setFromCamera(pointer, camera)
  }
  const drag = orbitDrag(canvas, {
    radiansPerPixel: 0.0082,
    zoom: () => zoom,
    rotate(dx, dy) {
      pitch = T.MathUtils.clamp(pitch + dy, -1.56, 1.56)
      yaw += dx
      dirty()
    },
    pick(e) {
      if (id !== 'phase' || !moon || !plane) return
      locate(e)
      if (!ray.intersectObject(moon).length) return
      const orbitPlane = plane
      return (event) => {
        locate(event)
        const local = ray.ray.clone().applyMatrix4(orbitPlane.matrixWorld.clone().invert())
        const hit = local.intersectPlane(new T.Plane(new V(0, 1, 0)), new V())
        if (hit) change((Math.atan2(-hit.z, hit.x) / TAU + 1.5) % 1)
        dirty()
      }
    },
  })
  const off = onStage(frame)
  canvas.onwheel = (e) => {
    drag.stop()
    e.preventDefault()
    zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.62, 2)
    dirty()
  }
  const initial = [pitch, zoom]
  return {
    dirty,
    reset() {
      drag.stop()
      pitch = initial[0]
      zoom = initial[1]
      yaw = 0
      dirty()
    },
    dispose() {
      alive = false
      off()
      size.disconnect()
      drag.dispose()
      canvas.onwheel = null
      disposeObjects(scene)
      for (const tex of textures.values()) tex.dispose()
      bloom.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
