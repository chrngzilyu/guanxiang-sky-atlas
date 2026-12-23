// Exact critically damped step response. Input events and frames advance the
// same clock, so coalescing frames does not change the position at release.
export const skyFeel = { threshold: 5, gain: 0.76, lag: 0.07, tau: 0.55, coast: 2.2 }
export const bodyFeel = { threshold: 4, gain: 0.62, lag: 0.1, tau: 0.78, coast: 3.1 }
type Pair = [number, number]
class Axis {
  goal = 0
  position = 0
  velocity = 0
  delivered = 0
  integrate(dt: number, k: number) {
    const d = this.position - this.goal
    const u = this.velocity + k * d
    const decay = Math.exp(-k * dt)
    this.position = this.goal + (d + u * dt) * decay
    this.velocity = (this.velocity - k * u * dt) * decay
  }
  read(mix: number) {
    const next = this.position + (this.goal - this.position) * mix
    const d = next - this.delivered
    this.delivered = next
    return d
  }
}

export class WeightedDrag {
  private x = new Axis()
  private y = new Axis()
  private clock = 0
  private lastInput = 0
  private limit = 0
  private state: 'idle' | 'held' | 'coast' | 'settle' = 'idle'
  private remaining = 0
  private lastDX = 0
  private lastDY = 0
  constructor(readonly feel: typeof skyFeel) {}
  stop() {
    this.state = 'idle'
  }
  begin(time: number) {
    this.x = new Axis()
    this.y = new Axis()
    this.lastInput = this.clock = time
    this.state = 'held'
    this.limit = this.lastDX = this.lastDY = 0
  }
  private integrate(time: number) {
    const dt = Math.max(0, time - this.clock) / 1000
    this.clock = Math.max(time, this.clock)
    if (this.state === 'coast') {
      const t = Math.min(dt, this.remaining)
      const decay = Math.exp(-t / this.feel.tau)
      for (const a of [this.x, this.y]) {
        a.position += a.velocity * this.feel.tau * (1 - decay)
        a.velocity *= decay
      }
      this.remaining -= t
      if (!this.remaining) this.stop()
    } else {
      const k = 2 / this.feel.lag
      this.x.integrate(dt, k)
      this.y.integrate(dt, k)
      if (time - this.lastInput >= this.feel.lag * 2500) {
        this.x.position = this.x.goal
        this.y.position = this.y.goal
        this.x.velocity = this.y.velocity = 0
        if (this.state === 'settle') this.stop()
      }
    }
  }
  push(dx: number, dy: number, time: number, limit: number, reduced = false) {
    if (this.state !== 'held' || !(dx || dy)) return
    this.integrate(time)
    if (time - this.lastInput > this.feel.lag * 1350) {
      // Continue from the visible position when resuming a fine adjustment.
      const u = Math.min(1, ((time - this.lastInput) / this.feel.lag - 1350) / 1150)
      const mix = u * u * (3 - 2 * u)
      for (const a of [this.x, this.y]) {
        a.position += (a.goal - a.position) * mix
        a.velocity *= 1 - mix
      }
    }
    this.x.goal += dx
    this.y.goal += dy
    this.lastInput = time
    this.limit = limit
    this.lastDX = dx
    this.lastDY = dy
    if (reduced) {
      this.x.position = this.x.goal
      this.y.position = this.y.goal
      this.x.velocity = this.y.velocity = 0
    }
  }
  release(time: number, reduced = false) {
    if (this.state !== 'held') return
    this.integrate(time)
    const speed = Math.hypot(this.x.velocity, this.y.velocity)
    // Retain short precise strokes, but never fling against a reversal.
    const stopped = time - this.lastInput > 85 || speed < this.limit * 0.12
    const braking = this.x.velocity * this.lastDX + this.y.velocity * this.lastDY <= 0
    if (reduced || !this.limit || stopped || braking) {
      this.state = 'settle'
      return
    }
    const scale = Math.min(1, this.limit / speed)
    this.x.velocity *= scale
    this.y.velocity *= scale
    this.remaining = this.feel.coast
    this.state = 'coast'
  }
  frame(time: number, reduced = false): Pair | undefined {
    if (this.state === 'idle') return
    if (reduced && this.state === 'coast') {
      this.stop()
      return
    }
    this.integrate(time)
    if (reduced && (this.state === 'held' || this.state === 'settle')) {
      this.x.position = this.x.goal
      this.y.position = this.y.goal
      this.x.velocity = this.y.velocity = 0
    }
    // Ease out the last few percent by the hold deadline. Only affect
    // delivered coordinates, leaving the analytical spring frame-independent.
    const u = Math.min(1, Math.max(0, ((time - this.lastInput) / this.feel.lag - 1350) / 1150))
    const mix = this.state === 'held' || this.state === 'settle' ? u * u * (3 - 2 * u) : 0
    const dx = this.x.read(mix),
      dy = this.y.read(mix)
    if (dx || dy) return [dx, dy]
  }
}

// Remove the initial dead distance once. Do not discard later subpixel moves.
export function dragVector(x: number, y: number, threshold: number): Pair {
  const gain = Math.max(0, 1 - threshold / (Math.hypot(x, y) || 1))
  return [x * gain, y * gain]
}
