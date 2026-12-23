import { expect, it } from 'vitest'
import { AngularMotion, PanMotion } from './pan'

function flick(m: AngularMotion, speed: number, limit: number, delay = 0) {
  m.begin(0)
  for (let t = 10; t <= 200; t += 10) m.sample(speed / 100, 0, t, limit)
  m.release(200 + delay)
  return m
}

it('天球按视野限制行程，慢拖可精确定位，松手一秒后仍有余速', () => {
  for (const fov of [5, 81, 180]) {
    const m = flick(new PanMotion(), 500, fov)
    const first = m.advance(1, false)![0]
    const second = m.advance(1, false)![0]
    expect(second).toBeGreaterThan(fov * 0.045)
    expect(first + second).toBeLessThan(0.53 * fov)
    expect(m.advance(1, false)).toBeUndefined()
  }
  expect(flick(new PanMotion(), 1, 81).advance(1, false)).toBeUndefined()
})

it('旋转按松手速度区分行程，重新按下、停手或禁用动画立即制动', () => {
  const model = (speed: number, delay = 0) => flick(new AngularMotion(0.72), speed, 4.2, delay)
  expect(model(4).advance(1, false)![0]).toBeCloseTo(model(1).advance(1, false)![0] * 4)
  expect(model(4, 160).advance(1, false)).toBeUndefined()
  const m = model(4)
  expect(m.advance(0.1, false)![0]).toBeGreaterThan(0)
  m.begin(300)
  expect(m.advance(0.1, false)).toBeUndefined()
  const blocked = model(4)
  expect(blocked.advance(0.1, true)).toBeUndefined()
  expect(blocked.advance(0.1, false)).toBeUndefined()
})

it('斜向拖动共用速度上限，低帧率和高帧率最终角度相同', () => {
  function run(fps: number) {
    const m = new AngularMotion(0.72)
    m.begin(0)
    m.sample(1, -1, 100, 4.2)
    m.release(100)
    let x = 0,
      y = 0
    for (let i = 0; i < fps * 4; i++) {
      const d = m.advance(1 / fps, false)
      if (!d) break
      x += d[0]
      y += d[1]
    }
    expect(x).toBe(-y)
    return Math.hypot(x, y)
  }
  expect(run(30)).toBeGreaterThan(2.6)
  expect(run(30)).toBeLessThan(4.2 * 0.72)
  expect(run(30)).toBeCloseTo(run(144), 8)
})
