import { it, expect } from 'vitest'
import { midnight, day, terrain } from './day'
it('整日刻度按站点零点换日，支持闰日、跨年和分数时区', () => {
  for (const zone of [-12, 5.5, 5.75, 8, 14]) {
    const z = zone * 3600000
    for (const date of ['2024-02-29', '2026-12-31', '1900-01-02', '2000-02-29']) {
      const first = Date.parse(date + 'T00:00Z') - z
      expect(midnight(first - 1, z)).toBe(first - day)
      expect(midnight(first + day - 1, z)).toBe(first)
      expect(midnight(first + day, z)).toBe(first + day)
    }
  }
})
it('仰视遮挡，低头渐透，手动地景优先', () => {
  expect(terrain('auto', 8)).toBe(1)
  expect(terrain('auto', -12)).toBe(0.075)
  for (let i = -89; i < 90; i++) {
    expect(terrain('auto', i)).toBeLessThanOrEqual(terrain('auto', i + 1))
    expect(terrain('auto', i + 1) - terrain('auto', i)).toBeLessThan(0.07)
    expect(terrain('solid', i)).toBe(1)
    expect(terrain('hidden', i)).toBe(0)
  }
})
