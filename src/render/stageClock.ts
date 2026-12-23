// The existing WebGL loop owns the clock even while the main sky is paused.
const callbacks = new Set<(t: number) => void>()
export function onStage(fn: (t: number) => void) {
  callbacks.add(fn)
  return () => {
    callbacks.delete(fn)
  }
}
export function tickStage(t: number) {
  if (!document.hidden) for (const fn of callbacks) fn(t)
}
