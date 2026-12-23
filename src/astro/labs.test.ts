import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { type Catalog, tianjin, startTime } from '../domain/types'
import { atlas, boundaries, modernNames, region } from './atlas'
import { figures } from '../render/figures'
import { snapshot, nearest } from './archive'
import {
  lightYears,
  phase,
  marsSeries,
  dusk,
  separation,
  eclipse,
  eclipseFrame,
  lunarChord,
  localStamp,
  angle,
  pole,
} from './labs'
import { topics, labs } from '../content/labs'
import { muye, returns } from '../content/history'
const catalog: Catalog = JSON.parse(readFileSync('public/data/stars.json', 'utf8'))
const find = (i: number) => catalog.stars.find((s) => s.hip === i)!
describe('目录与星图', () => {
  it('88 星座、二十八宿、四象与三垣有锚星，边界均存在', () => {
    const areas = atlas(catalog)
    expect(areas.length).toBe(196)
    expect(new Set(Object.values(modernNames)).size).toBe(88)
    expect(areas.filter((a) => figures[a.key] || ['Ori', '白虎'].includes(a.key))).toHaveLength(168)
    for (const a of areas) {
      expect(a.anchor).toBeTruthy()
      if (!a.chinese) {
        const edges = boundaries(catalog.edges, a.key)
        expect(edges.length).toBeGreaterThan(0)
        expect(edges.flat(2).every(Number.isFinite)).toBe(true)
        expect(catalog.paths.some((l) => l.groupId === 'CON western ' + a.key)).toBe(true)
      }
    }
    expect(modernNames[region(find(26451))]).toBe('金牛座')
  })
  it('三个候选年和非等间隔的回归', () => {
    expect(muye.cases.map((x) => x.year)).toEqual([1046, 1044, 1027])
    expect(returns.map((x) => x.year)).toEqual([837, 1066, 1986])
    expect(topics).toHaveLength(6)
    expect(labs).toHaveLength(5)
  })
})
describe('时空', () => {
  it('无效距离不匹配，最近者带差值', () => {
    const s = find(26451)
    for (const distPc of [0, null, 100000, -1, NaN]) expect(lightYears({ ...s, distPc })).toBeNull()
    const a = { ...s, distPc: 10 }
    expect(lightYears(a)).toBeCloseTo(32.616, 2)
    expect(nearest([s, a], 2026, 20, -1, 100)[0].delta).toBeCloseTo(12.616, 2)
    expect(separation(find(97649), find(91262))).toBeCloseTo(14.5, 0)
  })
  it('UTC 偏移、闰日与空字段', () => {
    const d = {
      date: '2026-12-21',
      clock: '23:00',
      offset: 8,
      name: '天津',
      lat: 39,
      lon: 117,
      hide: true,
    }
    expect(snapshot(d)?.ms).toBe(startTime)
    expect(snapshot({ ...d, offset: 5.5 })?.ms).toBe(startTime + 9000000)
    expect(snapshot({ ...d, date: '2026-02-29' })).toBeNull()
    expect(snapshot({ ...d, lat: 91 })).toBeNull()
    expect(snapshot({ ...d, clock: '' })).toBeNull()
  })
  it('食程两端与食甚、月相', () => {
    for (const lunar of [false, true]) {
      const e = eclipse(lunar, tianjin)
      expect(e.start).toBeLessThan(e.peak)
      expect(e.end).toBeGreaterThan(e.peak)
      expect(localStamp(e.peak)).toBe(lunar ? '2025-09-08 02:11' : '2020-06-21 15:52')
      expect(eclipseFrame(lunar, e, -1, tianjin).t).toBeCloseTo(e.start, 1)
      expect(eclipseFrame(lunar, e, 0, tianjin).alt).toBeGreaterThan(0)
      expect(eclipseFrame(lunar, e, 1, tianjin).t).toBeCloseTo(e.end, 1)
      expect(phase(e.peak).fraction).toBeCloseTo(Number(lunar), 2)
    }
  })
  it('火星两处转向、岁差与暮光西移', () => {
    const { stops } = marsSeries()
    expect(stops).toHaveLength(2)
    expect(stops[0].x).toBeGreaterThan(stops[1].x)
    expect(angle(pole(1000), pole(2000))).toBeGreaterThan(5)
    expect(dusk(find(80763), 10, tianjin)!.azDeg).toBeGreaterThan(
      dusk(find(80763), 7, tianjin)!.azDeg,
    )
  })
})

it('月食弦线在初亏与复圆外切，在全食两端内切', () => {
  for (const d of [0.1, 0.3946103345264433, 0.5, 0.77]) {
    for (const t of [-1, -d, 0, d, 1]) {
      const { x, y, shadow } = lunarChord(d, t)
      expect(Number.isFinite(x + y + shadow)).toBe(true)
      if (t !== 0) expect(Math.hypot(x, y)).toBeCloseTo(shadow + (Math.abs(t) === 1 ? 80 : -80), 6)
    }
  }
})
