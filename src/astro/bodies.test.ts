import { describe, it, expect } from 'vitest'
import { bodies, byId, apparent, skyBodies, searchBodies, nextAbove, moonPercent } from './bodies'
import { tianjin, startTime } from '../domain/types'
import { existsSync } from 'node:fs'
describe('太阳系', () => {
  it('地球仅有特写，九个天空标记各有站心距离', () => {
    expect(byId.size).toBe(10)
    expect(skyBodies).toHaveLength(9)
    expect(apparent(byId.get('body:Earth')!, startTime, tianjin)).toBeNull()
    for (const b of skyBodies) {
      const pos = apparent(b, startTime, tianjin)!
      expect(pos.km).toBeGreaterThan(300000)
      expect(Math.abs(pos.altDeg)).toBeLessThanOrEqual(90)
    }
  })
  it('别名与 ID 可检索，贴图已入包', () => {
    for (const b of bodies) {
      expect(searchBodies(b.id)[0]).toBe(b)
      if (b.map) expect(existsSync('public/media/' + b.map)).toBe(true)
    }
    expect(searchBodies('岁星')[0].key).toBe('Jupiter')
    expect(searchBodies('月亮')[0].key).toBe('Moon')
  })
  it('三颗行星模型、地球云层和月面高程均随包发布', () => {
    for (const path of [
      'models/mercury.glb',
      'models/mars.glb',
      'models/saturn.glb',
      'media/clouds.jpg',
      'media/relief.png',
    ])
      expect(existsSync('public/' + path), path).toBe(true)
  })
  it('太阳可跳转至次日升起后', () => {
    const sun = byId.get('body:Sun')!
    expect(apparent(sun, startTime, tianjin)!.altDeg).toBeLessThan(0)
    expect(apparent(sun, nextAbove(sun, startTime, tianjin)!, tianjin)!.altDeg).toBeGreaterThan(0)
    expect(Number(moonPercent(startTime))).toBeGreaterThan(90)
  })
})
