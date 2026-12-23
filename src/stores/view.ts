import { earliest, latest } from '../astro/day'
import { defineStore } from 'pinia'
import { startTime, tianjin, clamp, wrap, type ViewState } from '../domain/types'

export const useViewStore = defineStore('view', {
  state: (): ViewState => ({
    site: { ...tianjin },
    utcMs: startTime,
    speed: 0,
    fovDeg: 81,
    azDeg: 169,
    altDeg: 29,
    selected: null,
    tracking: false,
    culture: 'none',
    eco: false,
    science: false,
    mist: true,
    trail: false,
    sphere: false,
  }),
  actions: {
    pan(az: number, alt: number) {
      this.tracking = false
      this.azDeg = wrap(az)
      this.altDeg = clamp(alt, -89.9, 89.9)
    },
    zoom(fov: number) {
      this.fovDeg = clamp(fov, 5, 180)
    },
    setTime(ms: number) {
      if (!Number.isFinite(ms)) return
      this.utcMs = clamp(ms, earliest, latest)
      if (ms !== this.utcMs) this.speed = 0
    },
    clear() {
      this.selected = null
      this.tracking = false
      this.trail = false
      this.sphere = false
    },
  },
})
