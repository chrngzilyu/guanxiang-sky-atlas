import { describe, it, expect } from 'vitest'
import { curvature, projectRay, focal, unproject, obscured } from './horizon'
import { membership } from '../astro/membership'
import { atlas } from '../astro/atlas'
import { describeStar } from '../astro/profile'
import { label, type Catalog } from '../domain/types'
import { readFileSync } from 'node:fs'

describe('荒野全景', () => {
  it('屏幕边缘、角落和极端视宽均可反投影', () => {
    for (const aspect of [1, 16 / 9, 21 / 9, 3.5])
      for (const fov of [5, 25, 55, 81, 90, 100, 120, 160, 180]) {
        const k = curvature(fov, aspect)
        for (const x of [-1, -0.5, 0, 0.77, 1])
          for (const y of [-1, -0.4, 0, 1]) {
            const s = focal(fov, k)
            const v = projectRay(unproject(x * aspect, y, s, k), s, k, aspect)
            expect(v.x).toBeCloseTo(x, 9)
            expect(v.y).toBeCloseTo(y, 9)
          }
      }
  })
  it('北向接缝连续，地平下与高空的遮挡一致', () => {
    for (let i = 0; i < 200; i++) {
      expect(obscured(1e-9, i * 0.001, -1)).toBe(obscured(-1e-9, i * 0.001, -1))
      expect(obscured(Math.sin(i), -0.1, Math.cos(i))).toBe(true)
      expect(obscured(Math.sin(i), 0.3, Math.cos(i))).toBe(false)
    }
  })
  it('星表均可显示，区分中文名、星座编号和缺失距离', () => {
    const catalog: Catalog = JSON.parse(readFileSync('public/data/stars.json', 'utf8'))
    expect(catalog.stars.filter((s) => s.cn).length).toBeGreaterThan(2600)
    const index = membership(catalog, atlas(catalog))
    const missing = catalog.stars.filter((s) => !s.distPc)
    expect(
      missing.every(
        (s) => !describeStar(s, index).sections.some((t) => t.text.includes('抵达地球')),
      ),
    ).toBe(true)
    expect(
      catalog.stars.every(
        (s) =>
          label(s) &&
          !/undefined|NaN/.test(label(s) + JSON.stringify(describeStar(s, index).sections)),
      ),
    ).toBe(true)
  })
})
