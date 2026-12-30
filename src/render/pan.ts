import { clamp, wrap, type ViewState } from '../domain/types'

// Integrate angular velocity analytically. Both axes share the speed budget,
// so a diagonal flick cannot move farther than a horizontal one.
export class AngularMotion {
  private vx = 0
  private vy = 0
  private last?: number
  private remaining = 0
  private limit = 0

  constructor(
    private readonly tau: number,
    private readonly duration = tau * 5,
  ) {}

  stop() {
    this.vx = this.vy = this.remaining = 0
    this.last = undefined
  }
  begin(now: number) {
    this.stop()
    this.last = now
  }
  sample(dx: number, dy: number, now: number, limit: number) {
    const dt = clamp((now - (this.last ?? now - 40)) / 1000, 0.004, 0.1)
    const scale = 1 / Math.max(dt, Math.hypot(dx, dy) / limit)
    const mix = 1 - Math.exp(-dt / 0.04)
    this.vx += (dx * scale - this.vx) * mix
    this.vy += (dy * scale - this.vy) * mix
    this.limit = limit
    this.last = now
  }
  release(now: number) {
    if (this.last === undefined) return
    // Allow for one slow frame between the last move and pointerup.
    const scale = clamp(1 - (now - this.last - 36) / 114, 0, 1)
    this.vx *= scale
    this.vy *= scale
    this.last = undefined
    if (Math.hypot(this.vx, this.vy) < this.limit * 0.02 || !this.limit) return this.stop()
    this.remaining = this.duration
  }
  advance(dt: number, blocked: boolean) {
    if (!this.remaining) return
    if (blocked) return this.stop()
    const time = Math.min(this.remaining, Math.max(0, dt))
    const decay = Math.exp(-time / this.tau)
    const integral = this.tau * (1 - decay)
    const delta = [this.vx * integral, this.vy * integral] as const
    this.vx *= decay
    this.vy *= decay
    this.remaining -= time
    return delta
  }
}

export class PanMotion extends AngularMotion {
  constructor() {
    // Keep the sky's travel envelope bounded. The heavier follow-through is
    // applied to the dedicated 3D detail canvases in orbitDrag.ts.
    super(0.5, 2)
  }
  sample(azDelta: number, altDelta: number, now: number, fov: number) {
    super.sample(azDelta, altDelta, now, Math.min(149, fov * 1.06))
  }
  step(dt: number, view: ViewState, minAlt: number, blocked: boolean) {
    const delta = this.advance(dt, blocked || view.tracking)
    if (!delta) return false
    view.azDeg = wrap(view.azDeg + delta[0])
    view.altDeg = clamp(view.altDeg + delta[1], minAlt, 89.9)
    return true
  }
}
