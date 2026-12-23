export const minute = 60_000
export const day = 1440 * minute
export function midnight(utc: number, offset: number) {
  return Math.floor((utc + offset) / day) * day - offset
}
export function terrain(mode: 'auto' | 'hidden' | 'solid', altitude: number) {
  if (mode === 'hidden') return 0
  if (mode === 'solid') return 1
  const x = Math.min(1, Math.max(0, (altitude + 12) / 20))
  return 0.075 + 0.925 * x * x * (3 - 2 * x)
}

export const earliest = Date.parse('1900-01-01T00:00:00+08:00')
export const latest = Date.parse('2100-12-31T23:59:59+08:00')
