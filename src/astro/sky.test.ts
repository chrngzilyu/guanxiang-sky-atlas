import { describe, expect, it, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { Body } from 'astronomy-engine'
import {
  rotation,
  rotate,
  eq,
  solarAt,
  horizontal,
  starAt,
  searchStars,
  nextNight,
  rad,
} from './sky'
import { type Catalog, label, tianjin, startTime, tianguan } from '../domain/types'
import { useViewStore } from '../stores/view'
import reference from './fixtures/reference.json'

const catalog: Catalog = JSON.parse(readFileSync('public/data/stars.json', 'utf8'))
const map = new Map(catalog.stars.map((s) => [s.id, s]))
const target = map.get(tianguan)!
describe('星表与星官', () => {
  it('支持中文、别名及 HIP 检索', () => {
    for (const query of ['天关', 'Tianguan', 'HIP 26451', '金牛座ζ', '26451'])
      expect(searchStars(catalog.stars, query, label)[0].id).toBe(tianguan)
    expect(searchStars(catalog.stars, 'notfound', label)).toEqual([])
  })
  it('可查阅星表的中文星名、光谱与目录标识', () => {
    const sirius = map.get('hip:32349')!
    expect(label(sirius)).toBe('天狼星')
    expect(sirius.spect).toContain('A0')
    expect(sirius.hd).toBe('48915')
    expect(label(map.get('hip:91262')!)).toContain('织女')
  })
  it('保留暗星，不跨越缺星', () => {
    expect(catalog.stars.filter((s) => s.mag > 6.5)).toHaveLength(44)
    expect(catalog.paths.every((path) => path.ids.every((id) => map.has(id)))).toBe(true)
    expect(catalog.paths.some((l) => l.groupId.endsWith('Tau') && l.ids.includes(tianguan))).toBe(
      true,
    )
    expect(catalog.groups['CON chinese 222'].hips).toEqual([26451])
    const army = catalog.paths.filter((l) => l.groupId === 'CON chinese 290').map((l) => l.ids)
    expect(army).toContainEqual(['hip:115438', 'hip:115404'])
    expect(army).toContainEqual(['hip:115115', 'hip:115033', 'hip:114855'])
    expect(army.some((l) => l.includes('hip:115404') && l.includes('hip:115115'))).toBe(false)
  })
  it('位于地平线下时可以跳至夜间', () => {
    const h = starAt(target, startTime + 12 * 3600000, tianjin)
    expect(h.altDeg).toBeLessThan(0)
    const t = nextNight(target, startTime + 12 * 3600000, tianjin)
    expect(t).toBeTruthy()
    expect(starAt(target, t!, tianjin).altDeg).toBeGreaterThan(0)
  })
})
describe('独立 PyEphem 站心对照 · 天津 · 无折射', () => {
  for (const r of reference.results)
    it(r.id + ' ' + r.utc, () => {
      const ms = Date.parse(r.utc)
      const s = map.get(`hip:${Number(r.id)}`)
      const d = s ? eq(s.raDeg, s.decDeg) : solarAt(r.id as Body, ms, tianjin)
      const p = horizontal(rotate(rotation(ms, tianjin), d))
      const q = eq(p.azDeg, p.altDeg),
        ref = eq(r.az, r.alt)
      const diff = (2 * Math.asin(Math.hypot(...q.map((n, i) => n - ref[i])) / 2)) / rad
      console.log(r.utc, r.id, p.azDeg.toFixed(6), p.altDeg.toFixed(6), diff.toFixed(6))
      expect(diff).toBeLessThan(0.2)
    })
})
describe('观测状态', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })
  it('天津 23 时推进两小时后跨日，天关由东南转向西南', () => {
    const v = useViewStore()
    expect(new Date(v.utcMs).toISOString()).toBe('2026-12-21T15:00:00.000Z')
    expect(starAt(target, v.utcMs, v.site).azDeg).toBeLessThan(180)
    v.setTime(v.utcMs + 7200000)
    expect(starAt(target, v.utcMs, v.site).azDeg).toBeGreaterThan(180)
    expect(new Date(v.utcMs + 28800000).getUTCDate()).toBe(22)
  })
  it('切换图层保留选择，拖动取消跟踪，缩放限制并复位', () => {
    const v = useViewStore()
    v.selected = tianguan
    v.tracking = true
    v.science = true
    v.culture = 'chinese'
    v.pan(-1, 150)
    v.zoom(1)
    expect([v.selected, v.tracking, v.azDeg, v.altDeg, v.fovDeg]).toEqual([
      tianguan,
      false,
      359,
      89.9,
      5,
    ])
    v.$reset()
    expect(v.selected).toBeNull()
  })
  it('错误时刻不写入，超出测试范围停止播放', () => {
    const v = useViewStore()
    v.setTime(NaN)
    expect(v.utcMs).toEqual(startTime)
    v.speed = 600
    v.setTime(Date.UTC(2101, 0, 1))
    expect(v.speed).toBe(0)
  })
})
