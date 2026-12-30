import { Body, MoonPhase } from 'astronomy-engine'
import { label, names, type Catalog } from '../domain/types'
import { snapshot, type Draft } from '../astro/archive'
import { eq, rotate, rotation, horizontal, rad, solarAt, type Direction } from '../astro/sky'
import { skyBodies, moonPercent } from '../astro/bodies'
export const editions = ['现代星图', '中国星官', '写实星空']
type Point = [number, number]
export function poster(canvas: HTMLCanvasElement, d: Draft, style: number, catalog: Catalog) {
  const config = snapshot(d)
  if (!config) return
  const { site, ms } = config,
    m = rotation(ms, site)
  canvas.width = 1600
  canvas.height = 1600
  const c = canvas.getContext('2d')!,
    warm = style === 1,
    pure = style === 2
  const accent = warm ? '#edc388' : '#b5e1ef'
  const sun = horizontal(rotate(m, solarAt(Body.Sun, ms, site)))
  const daylight = sun.altDeg >= 0,
    twilight = !daylight && sun.altDeg > -12
  const project = (vec: Direction): Point | undefined => {
    const h = horizontal(rotate(m, vec))
    if (h.altDeg < 0) return
    const r = ((90 - h.altDeg) / 90) * 561
    return [800 - r * Math.sin(h.azDeg * rad), 738 - r * Math.cos(h.azDeg * rad)]
  }
  const circle = (x: number, y: number, r: number, color: string | CanvasGradient, fill = true) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    if (fill) {
      c.fillStyle = color
      c.fill()
    } else {
      c.strokeStyle = color
      c.stroke()
    }
  }
  const text = (s: string, x: number, y: number, size = 22, color = '#d5e1f1') => {
    c.font = size + 'px "Microsoft YaHei"'
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(s, x, y)
  }
  c.fillStyle = warm ? '#131719' : '#060e1b'
  c.fillRect(0, 0, 1600, 1600)
  const g = c.createRadialGradient(800, 738, 0, 800, 738, 563)
  g.addColorStop(0, daylight ? '#24507b' : warm ? '#111826' : '#0a152b')
  g.addColorStop(1, daylight ? '#78b9de' : twilight ? '#936453' : warm ? '#323033' : '#1a324b')
  circle(800, 738, 563, g)
  circle(800, 738, 576, accent, false)
  if (!pure) for (let i = 1; i < 4; i++) circle(800, 738, 140 * i, '#b5c9dc26', false)
  for (let i = 0; i < 360; i++) {
    const a = i * rad
    circle(800 + 569 * Math.sin(a), 738 + 569 * Math.cos(a), i % 15 === 0 ? 3 : 1, accent)
  }
  text('北', 800, 147)
  text('南', 800, 1352)
  text('东', 187, 749)
  text('西', 1413, 749)
  const points = new Map<string, Point>()
  for (const s of catalog.stars) {
    const p = project(eq(s.raDeg, s.decDeg))
    if (p) points.set(s.id, p)
  }
  if (!pure) {
    c.strokeStyle = warm ? '#e3b97799' : '#a8d3fb78'
    c.lineWidth = 1.4
    for (const l of catalog.paths) {
      if (l.groupId.includes('chinese') !== warm) continue
      c.beginPath()
      let draw = false
      for (const id of l.ids) {
        const pt = points.get(id)
        if (pt) {
          if (draw) c.lineTo(...pt)
          else c.moveTo(...pt)
        }
        draw = !!pt
      }
      c.stroke()
    }
  }
  const placed: Point[] = []
  const caption = (pt: Point, name: string, color: string) => {
    if (pure || placed.some(([x, y]) => Math.abs(pt[0] - x) < 110 && Math.abs(pt[1] - y) < 46))
      return
    placed.push(pt)
    text(name, pt[0], pt[1] - 17, 20, color)
  }
  for (const s of catalog.stars) {
    const pt = points.get(s.id)
    if (!pt || (pure && (daylight || (twilight && s.mag > 2)))) continue
    const size = 0.65 + 5.6 * Math.exp(-0.42 * (s.mag + 1))
    if (s.mag < 2) {
      c.shadowBlur = 18
      c.shadowColor = '#d1e9ff'
    }
    circle(...pt, size, (s.ci ?? 0) > 1 ? '#ffdfbb' : '#f0f7ff')
    c.shadowBlur = 0
  }
  const planets: string[] = []
  for (const b of skyBodies) {
    const pt = project(solarAt(b.key, ms, site))
    if (!pt) continue
    if (b.key !== Body.Sun && b.key !== Body.Moon) planets.push(b.name)
    if (pure && daylight && b.key !== Body.Sun) continue
    circle(...pt, b.key === Body.Sun ? 12 : b.key === Body.Moon ? 8 : 4, b.color)
    caption(pt, b.name, '#ffe6af')
  }
  const mansions = Object.values(catalog.groups).filter(
    (g) => /^.[宿]$/.test(g.name) && g.hips.some((hip) => points.has('hip:' + hip)),
  )
  if (warm)
    for (const group of mansions) {
      const pt = group.hips.map((hip) => points.get('hip:' + hip)).find((p) => !!p)
      if (pt) caption(pt, group.name, accent)
    }
  if (!pure)
    for (const s of catalog.stars) {
      const pt = points.get(s.id)
      if (pt && s.hip && names[s.hip]) caption(pt, label(s), '#e6f1ff')
    }
  const phase = ['新月', '娥眉月', '上弦', '盈凸月', '满月', '亏凸月', '下弦', '残月'][
    Math.round(MoonPhase(new Date(ms)) / 45) % 8
  ]
  text('观 象　 /　 ' + editions[style], 800, 76, 31, accent)
  text(d.date.replaceAll('-', ' . ') + '　 ' + d.clock + '　' + site.zone, 800, 1421, 41, '#fff4de')
  text(
    (d.hide ? '' : site.name + '　·　') +
      (daylight ? '白昼' : twilight ? '曙暮光' : '夜空') +
      '　 /　' +
      phase +
      '　亮面 ' +
      moonPercent(ms) +
      '%',
    800,
    1484,
    26,
  )
  text('天顶居中　·　HYG 4.1 / Stellarium　·　CC BY-SA 4.0', 800, 1551, 18, '#a2b4c5')
  return {
    planets: planets.join('、') || '无',
    mansions:
      mansions
        .map((g) => g.name)
        .slice(0, 6)
        .join('、') || '无',
    daylight,
    phase,
  }
}
