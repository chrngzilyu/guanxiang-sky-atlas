import { WeightedDrag, bodyFeel, dragVector } from './weightedDrag'
import { AngularMotion } from './pan'
import { onStage } from './stageClock'

type Move = (e: PointerEvent) => void
type OrbitOptions = {
  weighted?: boolean
  radiansPerPixel: number
  zoom: () => number
  rotate: (yaw: number, pitch: number) => void
  // An object picked in the scene gets exclusive control until release.
  pick?: (e: PointerEvent) => Move | undefined
}

export function orbitDrag(surface: HTMLElement, options: OrbitOptions) {
  // A longer time constant gives the camera a weighted, physical follow-through.
  // The previous value stopped almost immediately on high-refresh displays.
  const motion = new AngularMotion(0.72)
  const weighted = options.weighted ? new WeightedDrag(bodyFeel) : undefined
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let drag: { id: number; x: number; y: number; ax: number; ay: number; move?: Move } | undefined
  let previous = 0
  function stop() {
    const id = drag?.id
    drag = undefined
    weighted?.stop()
    motion.stop()
    if (id !== undefined && surface.hasPointerCapture(id)) surface.releasePointerCapture(id)
  }
  function press(e: PointerEvent) {
    if (e.button !== 0 || drag || (e.target as Element).closest('button,article,input')) return
    weighted?.begin(e.timeStamp)
    motion.begin(e.timeStamp)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: 0, ay: 0, move: options.pick?.(e) }
    surface.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return
    if (drag.move) return drag.move(e)
    if (weighted) {
      const [x, y] = dragVector(e.clientX - drag.x, e.clientY - drag.y, bodyFeel.threshold)
      const z = Math.max(1, options.zoom())
      const unit = (options.radiansPerPixel * bodyFeel.gain) / Math.sqrt(z)
      weighted.push(
        (x - drag.ax) * unit,
        (y - drag.ay) * unit,
        e.timeStamp,
        1.65 / z,
        reduced.matches,
      )
      drag.ax = x
      drag.ay = y
      return
    }
    const dx = (e.clientX - drag.x) * options.radiansPerPixel
    const dy = (e.clientY - drag.y) * options.radiansPerPixel
    drag.x = e.clientX
    drag.y = e.clientY
    options.rotate(dx, dy)
    motion.sample(dx, dy, e.timeStamp, 4.2 / Math.max(1, options.zoom()))
  }
  function release(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return
    if (drag.move) return stop()
    if (weighted) {
      weighted.release(e.timeStamp, reduced.matches)
      drag = undefined
      return
    }
    if (reduced.matches) return stop()
    previous = e.timeStamp
    motion.release(previous)
    drag = undefined
  }
  function cancel(e: PointerEvent) {
    // The browser also reports lost capture after every normal pointerup.
    if (drag?.id === e.pointerId) stop()
  }
  const off = onStage((now) => {
    const delta = weighted
      ? weighted.frame(now, reduced.matches)
      : motion.advance(Math.min(0.2, (now - previous) / 1000), reduced.matches)
    previous = now
    if (delta) options.rotate(...delta)
  })
  surface.addEventListener('pointerdown', press)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerup', release)
  surface.addEventListener('pointercancel', cancel)
  surface.addEventListener('lostpointercapture', cancel)
  window.addEventListener('blur', stop)
  document.addEventListener('visibilitychange', stop)
  return {
    stop,
    dispose() {
      stop()
      off()
      surface.removeEventListener('pointerdown', press)
      surface.removeEventListener('pointermove', move)
      surface.removeEventListener('pointerup', release)
      surface.removeEventListener('pointercancel', cancel)
      surface.removeEventListener('lostpointercapture', cancel)
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    },
  }
}
