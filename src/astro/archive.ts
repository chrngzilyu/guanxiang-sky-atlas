import { type Site, type Star } from '../domain/types'
import { lightYears } from './labs'
export const periods = [
  ['唐', 618, 907],
  ['宋', 960, 1279],
  ['元', 1271, 1368],
  ['明', 1368, 1644],
  ['清', 1644, 1912],
] as const
export function nearest(stars: Star[], year: number, age: number, period: number, limit: number) {
  const [lo, hi] = period < 0 ? [age, age] : [year - periods[period][2], year - periods[period][1]]
  return stars
    .flatMap((s) => {
      const distance = lightYears(s)
      return !distance || distance > limit
        ? []
        : [
            {
              s,
              distance,
              delta: Math.max(0, lo - distance, distance - hi),
              year: Math.round(year - distance),
            },
          ]
    })
    .sort((a, b) => a.delta - b.delta || a.s.mag - b.s.mag)
    .slice(0, 6)
}
export interface Draft {
  date: string
  clock: string
  offset: number
  name: string
  lat: number
  lon: number
  hide: boolean
}
export function snapshot(d: Draft) {
  const stamp = d.date + 'T' + d.clock
  const ms = Date.parse(stamp + ':00Z')
  if (
    !Number.isFinite(ms) ||
    new Date(ms).toISOString().slice(0, 16) !== stamp ||
    d.date < '1900-01-01' ||
    d.date > '2100-12-31' ||
    !Number.isFinite(d.lat) ||
    Math.abs(d.lat) > 90 ||
    !Number.isFinite(d.lon) ||
    Math.abs(d.lon) > 180 ||
    !Number.isFinite(d.offset) ||
    d.offset < -12 ||
    d.offset > 14 ||
    !Number.isInteger(d.offset * 4) ||
    typeof d.name !== 'string' ||
    typeof d.hide !== 'boolean'
  )
    return null
  const site: Site = {
    name: d.name.trim().slice(0, 18) || '自定义地点',
    latDeg: d.lat,
    lonDegEast: d.lon,
    elevationM: 0,
    zone: 'UTC' + (d.offset >= 0 ? '+' : '') + d.offset,
  }
  return { site, ms: ms - d.offset * 3600000 }
}
