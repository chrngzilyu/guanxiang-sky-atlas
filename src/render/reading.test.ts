import registration from './registration.json'
import sizes from './plateSizes.json'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { atlas } from '../astro/atlas'
import { membership } from '../astro/membership'
import { regionBook } from '../astro/regionBook'
import { caseStudies } from '../content/chapters'
import { describeStar } from '../astro/profile'
import { portraits } from '../content/portraits'
import { skyNotes } from '../content/constellationNotes'
import { eq } from '../astro/sky'
import { label, type Catalog, type ViewState } from '../domain/types'
import { figures, plates } from './figures'
import { fitFigure, plateKey } from './fitFigure'
import { PanMotion } from './pan'
const data: Catalog = JSON.parse(readFileSync('public/data/stars.json', 'utf8'))
const records = JSON.parse(readFileSync('public/data/observations.json', 'utf8'))
const areas = atlas(data)
const skyStars = new Map(data.stars.map((s) => [s.id, s]))
it('85 幅星座插画全图入框，HIP 锚星与图上坐标一致', () => {
  expect(Object.keys(plates)).toHaveLength(88)
  expect(Object.keys(registration)).toHaveLength(85)
  for (const [id, file] of Object.entries(plates)) {
    const area = areas.find((a) => a.key === id)!
    const key = plateKey(id) as keyof typeof registration
    const data = readFileSync('public/plates/' + file)
    expect(data.readUInt32BE(16)).toBe(sizes[key])
    expect(data.readUInt32BE(20)).toBe(sizes[key])
    const { plate, matrix } = fitFigure(area, skyStars)
    expect(plate, key).toBeDefined()
    const [xx, xy, yx, yy, tx, ty] = plate!
    for (const x of [0, sizes[key]])
      for (const y of [0, sizes[key]]) {
        const u = (xx * x + yx * y + tx) / 200,
          v = (xy * x + yy * y + ty) / 160
        expect(Math.min(u, v, 1 - u, 1 - v), key).toBeGreaterThan(0.039)
      }
    for (const [hip, x, y] of registration[key]) {
      const star =
        skyStars.get(`hip:${hip}`) ??
        (hip === 91589
          ? { raDeg: 280.182855, decDeg: -47.027246 }
          : hip === 17999
            ? { raDeg: 57.71844, decDeg: 23.96147 }
            : undefined)
      if (!star) throw new Error(id + ' anchor ' + hip)
      const r = new Vector3(...eq(star.raDeg, star.decDeg)).applyMatrix3(matrix)
      expect(xx * x + yx * y + tx).toBeCloseTo((200 * r.x) / r.z, 7)
      expect(xy * x + yy * y + ty).toBeCloseTo(160 * (1 - r.y / r.z), 7)
    }
  }
})
const index = membership(data, areas)
it('每一段连线均落在虚影画幅内，并与星点使用同一投影', () => {
  const art = areas.filter((a) => figures[a.key] || a.key === '白虎')
  let segments = 0,
    points = 0
  expect(art.length).toBe(168)
  for (const area of art) {
    const { matrix, chains } = fitFigure(area, skyStars)
    const rays = new Map(area.list.map((s) => [s.id, new Vector3(...eq(s.raDeg, s.decDeg))]))
    const inverse = matrix.clone().invert()
    points += rays.size
    chains.forEach((chain, n) => {
      const ids = area.paths[n].ids
      for (let i = 1; i < chain.length; i++) {
        segments++
        const [a, b] = chain[i - 1],
          [c, d] = chain[i]
        const v = rays.get(ids[i - 1])!,
          w = rays.get(ids[i])!
        for (let k = 0; k <= 10; k++) {
          const p = v
            .clone()
            .lerp(w, k / 10)
            .normalize()
          const uv = p.clone().applyMatrix3(matrix)
          const x = uv.x / uv.z,
            y = uv.y / uv.z
          if (uv.z <= 0 || Math.min(x, y, 1 - x, 1 - y) < 0.05) throw Error(area.key)
          expect(Math.abs((x * 200 - a) * (d - b) - ((1 - y) * 160 - b) * (c - a))).toBeLessThan(
            1e-6,
          )
          expect(new Vector3(x, y, 1).applyMatrix3(inverse).normalize().distanceTo(p)).toBeLessThan(
            1e-8,
          )
        }
      }
    })
  }
  console.log({ segments, points })
})
it('现代天区、中文星名、独立条目、星区内容可完整读取', () => {
  const named = data.stars.filter((s) => s.cn)
  const all = named.map((s) => describeStar(s, index, undefined, records))
  const missing = named.filter(
    (s, i) => !all[i].east?.members.has(s.id) || !all[i].legend || !all[i].heritage,
  )
  console.log({
    named: named.length,
    missing: missing.length,
    portraits: Object.keys(portraits).length,
    examples: [...new Set(missing.map((s) => s.cn?.replace(/增?[一二三四五六七八九十]+$/, '')))],
  })
  expect(index.modern.size).toBe(data.stars.length)
  expect(areas.filter((a) => !a.chinese && !skyNotes[a.key])).toEqual([])
  expect(all.every((p) => p.intro && p.sections.length >= 2)).toBe(true)
  expect(missing.length).toBe(0)
  expect(Object.keys(portraits).length).toBeGreaterThanOrEqual(100)
  expect(named.filter((s) => s.mag < 2.5 && !portraits[s.hip ?? 0])).toEqual([])
  expect(Object.keys(portraits).every((hip) => index.catalog.has('hip:' + hip))).toBe(true)
  expect(describeStar(index.catalog.get('hip:65477')!, index).heritage).toBe('紫微垣 · 辅')
  expect(index.catalog.get('hip:85696')?.cn).toBe('尾宿九')
  expect(index.chinese.get('hip:24674')?.map((g) => g.title)).toEqual(['参宿', '玉井'])
  expect(index.chinese.get('hip:39429')?.[0].title).toBe('弧矢')
  expect(index.modern.get('hip:25428')?.title).toBe('金牛座')
  expect(index.chinese.get('hip:25428')?.[0].title).toBe('五车')
  expect(index.chinese.get('hip:26451')?.[0].title).toBe('天关')
  expect(label(index.areas.find((a) => a.key === '北斗')!.anchor)).toBe('玉衡')
})
it('惯性在不同刷新率下行程相同，按住停手或打断时不漂移', () => {
  function run(fps: number, hold = 0, blocked = false) {
    const m = new PanMotion()
    const view = { azDeg: 0, altDeg: 88, tracking: false } as ViewState
    m.sample(2, 2, 80, 70)
    m.sample(2, 2, 100, 70)
    m.release(102 + hold)
    for (let i = 0; i < fps; i++) m.step(1 / fps, view, 0, blocked)
    return view
  }
  expect(run(30).azDeg).toBeCloseTo(run(144).azDeg, 6)
  expect(run(60).altDeg).toBe(89.9)
  expect(run(60, 160).azDeg).toBe(0)
  expect(run(60, 0, true).azDeg).toBe(0)
})

it('按对象检查观测出处、历史同一性与相邻样稿', () => {
  const stars = data.stars.filter((s) => s.cn)
  const entries = stars.map((s) => describeStar(s, index, undefined, records))
  const missing = stars.filter(
    (s, i) =>
      !entries[i].sources.length ||
      !entries[i].intro ||
      !entries[i].neighbor ||
      entries[i].sections.length < 2,
  )
  expect(missing.map((s) => s.cn)).toEqual([])
  expect(
    entries.every(
      (p) => !JSON.stringify([p.intro, p.sections, p.sources]).match(/undefined|NaN|抵达地球前/),
    ),
  ).toBe(true)
  expect(records[15404].spin).toEqual([139, 3])
  expect(records[15444].spin).toEqual([300, 3])
  expect(records[16244].wds.slice(3, 5)).toEqual([1890, 2016])
  expect(records[27989].old.K).toBe(842)
  expect(records[11767].old.P).toBe(1)
  expect(Object.values(caseStudies).every((v) => index.catalog.has('hip:' + v[3]))).toBe(true)
  console.log({
    named: entries.length,
    distinct: new Set(entries.map((p) => p.intro)).size,
    history: entries.filter((p) => p.history.length).length,
    studies: Object.keys(caseStudies).length,
  })
})
it('中西星区有成员、正文与出处，88 个天区均有深空路标', () => {
  const groups = [...new Set(index.groups.values())]
  const books = groups.map((g) => regionBook(g, index, records))
  expect(
    books
      .filter(
        (a) =>
          !a.anchors.length ||
          !a.sources.length ||
          !a.intro ||
          JSON.stringify([a.sections, a.objects, a.sources]).match(/undefined|NaN/),
      )
      .map((a) => a.title),
  ).toEqual([])
  expect(books.filter((a) => a.objects.length)).toHaveLength(88)
  console.log('星区', books.length)
})

it('同名星官按天区区分，逐篇检查导语、分类交叉引用和双星有效值', () => {
  const groups = [...new Set(index.groups.values())]
  const books = groups.map((g) => regionBook(g, index, records))
  expect(
    books.filter((b) => b.intro.endsWith('组成了' + b.title + '。')).map((b) => b.title),
  ).toEqual([])
  expect(new Set(books.map((b) => b.title)).size).toBe(books.length)
  expect(new Set(books.map((b) => b.intro)).size).toBe(books.length)
  for (const name of ['五诸侯', '积水', '积尸', '三公', '柱', '从官', '天田', '杵']) {
    const pair = books.filter((b) => b.title.startsWith(name + ' ('))
    expect(pair, name).toHaveLength(2)
    expect(pair[0].district).not.toEqual(pair[1].district)
    expect(pair.every((b) => b.sources.some((t) => t.includes('宋史')))).toBe(true)
  }
  expect(records[16244].pair[0]).toBe(0.723)
  for (const n of [4714, 81354]) expect(records[n].cannon).toBe('B9')
  expect(
    Object.values(records).some((d: any) => d.wds?.slice(6, 8).some((v: number) => v >= 999.9)),
  ).toBe(false)
  console.log('宋史关联', books.filter((b) => b.sources.some((t) => t.includes('宋史'))).length)
})
