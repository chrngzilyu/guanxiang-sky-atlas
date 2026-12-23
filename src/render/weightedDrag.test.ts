import { describe, it, expect } from 'vitest'
import { WeightedDrag, skyFeel, bodyFeel, dragVector } from './weightedDrag'

for (const feel of [skyFeel, bodyFeel])
  describe(feel === skyFeel ? '星图' : '特写', () => {
    it('点击容差内不转动，越过阈值不跳变，慢移保留亚像素', () => {
      expect(dragVector(2, 1, feel.threshold)).toEqual([0, 0])
      expect(dragVector(feel.threshold + 0.1, 0, feel.threshold)[0]).toBeCloseTo(0.1)
      const drag = new WeightedDrag(feel)
      drag.begin(0)
      drag.push(0.1, 0, 20, 100)
      expect(drag.frame(20)).toBeUndefined()
      const early = drag.frame(40)![0]
      expect(early).toBeGreaterThan(0)
      expect(early).toBeLessThan(0.03)
      drag.release(50)
      expect(early + drag.frame(600)![0]).toBeCloseTo(0.1, 8)
    })
    it('同一时间线在不同帧率下转过相同角度，制动不漂移', () => {
      function flick(fps: number) {
        const m = new WeightedDrag(feel)
        m.begin(0)
        let x = 0
        for (let i = 1; i <= 480; i++) {
          const t = (i * 1000) / 240
          if (i <= 48 && i % 2 === 0) m.push(1, 0, t, 100)
          if (i === 48) m.release(t)
          if (i % (240 / fps) === 0) x += m.frame(t)?.[0] ?? 0
        }
        m.begin(2001)
        expect(m.frame(2010)).toBeUndefined()
        return x
      }
      expect(flick(30)).toBeGreaterThan(24)
      expect(flick(30)).toBeCloseTo(flick(60), 8)
      expect(flick(30)).toBeCloseTo(flick(120), 8)
    })
    it('反向先刹车，减弱动画时不丢失直接拖动', () => {
      const m = new WeightedDrag(feel)
      m.begin(0)
      m.push(10, 0, 10, 100)
      m.frame(45)
      m.push(-12, 0, 45, 100)
      expect(m.frame(46)![0]).toBeGreaterThan(0)
      m.release(46)
      expect(m.frame(600)![0]).toBeLessThan(0)
      m.begin(700)
      m.push(1, -1, 702, 10, true)
      m.release(703, true)
      expect(m.frame(710, true)).toEqual([1, -1])
      expect(m.frame(800, true)).toBeUndefined()
    })
  })
