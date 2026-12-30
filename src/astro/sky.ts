import { Observer, Rotation_EQJ_HOR, Equator, Body } from 'astronomy-engine'
import { clamp, wrap, type Site, type Star } from '../domain/types'

export const rad = Math.PI / 180
export type Direction = [number, number, number]
export function eq(ra: number, dec: number): Direction {
  const r = Math.cos(dec * rad)
  return [r * Math.cos(ra * rad), r * Math.sin(ra * rad), Math.sin(dec * rad)]
}
export function horizontal([x, y, z]: Direction) {
  return { azDeg: wrap(Math.atan2(x, -z) / rad), altDeg: Math.asin(clamp(y, -1, 1)) / rad }
}
export function rotate(m: number[][], [a, b, c]: Direction): Direction {
  return [0, 1, 2].map((i) => a * m[0][i] + b * m[1][i] + c * m[2][i]) as Direction
}
export const observer = (s: Site) => new Observer(s.latDeg, s.lonDegEast, s.elevationM)
export function rotation(ms: number, s: Site) {
  // Astronomy Engine columns are north, west, zenith components. Camera uses east, up, south.
  return Rotation_EQJ_HOR(new Date(ms), observer(s)).rot.map(([n, w, u]) => [-w, u, -n])
}
export function starAt(star: Star, ms: number, s: Site) {
  return horizontal(rotate(rotation(ms, s), eq(star.raDeg, star.decDeg)))
}
export function solarAt(body: Body, ms: number, s: Site) {
  const e = Equator(body, new Date(ms), observer(s), false, true)
  return eq(e.ra * 15, e.dec)
}
export function nextNight(star: Star, ms: number, s: Site) {
  for (let n = 1; n <= 96; n++) {
    const t = ms + n * 900000,
      m = rotation(t, s)
    if (
      rotate(m, eq(star.raDeg, star.decDeg))[1] > 0.05 &&
      rotate(m, solarAt(Body.Sun, t, s))[1] < -0.105
    )
      return t
  }
  return null
}
export function searchStars(stars: Star[], query: string, display: (s: Star) => string) {
  const key = query.trim().toLowerCase().replace(/[:\s]/g, '')
  const matches = (s: Star) =>
    [
      display(s),
      s.name,
      s.cn ?? '',
      s.hd ? 'HD' + s.hd : '',
      (s.bayer ?? '') + (s.con ?? ''),
      (s.flam ?? '') + (s.con ?? ''),
      s.id.replace(':', ''),
      String(s.hip ?? ''),
      ...(s.hip === 26451 ? ['金牛座ζ', 'ζtau', 'zetatauri'] : []),
    ].map((s) => s.toLowerCase().replace(/\s/g, ''))
  return stars
    .map((s) => ({
      s,
      rank: matches(s).reduce(
        (a, n) => Math.min(a, n === key ? 0 : n.startsWith(key) ? 1 : n.includes(key) ? 2 : 3),
        3,
      ),
    }))
    .filter((i) => i.rank < 3)
    .sort((a, b) => a.rank - b.rank || a.s.mag - b.s.mag)
    .slice(0, 6)
    .map((i) => i.s)
}
