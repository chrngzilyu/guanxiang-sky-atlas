import {
  Illumination,
  Body,
  Ecliptic,
  GeoVector,
  HelioVector,
  MoonPhase,
  Rotation_EQD_EQJ,
  SearchAltitude,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
} from 'astronomy-engine'
import { clamp, type Star, type Site } from '../domain/types'
import {
  observer,
  rad,
  eq,
  starAt,
  horizontal,
  rotate,
  rotation,
  solarAt,
  type Direction,
} from './sky'
export const day = 86400000
export const localStamp = (ms: number) =>
  new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
export function angle(a: Direction, b: Direction) {
  return (
    Math.acos(
      clamp(
        a.reduce((sum, x, i) => sum + x * b[i], 0),
        -1,
        1,
      ),
    ) / rad
  )
}
export function lightYears(s: Star) {
  return s.distPc && Number.isFinite(s.distPc) && s.distPc > 0 && s.distPc < 100000
    ? s.distPc * 3.26156
    : null
}
export function separation(a: Star, b: Star) {
  const da = lightYears(a),
    db = lightYears(b)
  if (!da || !db) return null
  const A = eq(a.raDeg, a.decDeg),
    B = eq(b.raDeg, b.decDeg)
  return Math.hypot(...A.map((v, i) => da * v - db * B[i]))
}
export function pole(year: number) {
  return rotate(Rotation_EQD_EQJ(new Date(Date.UTC(year, 0, 1))).rot, [0, 0, 1])
}
export function marsSeries() {
  const rows = Array.from({ length: 211 }, (_, i) => {
    const t = Date.UTC(2024, 8, 20) + day * i
    const e = Ecliptic(GeoVector(Body.Mars, new Date(t), true))
    return { t, x: e.elon, y: e.elat }
  })
  const stops = rows.filter(
    (r, i) => i > 0 && i < rows.length - 1 && (r.x - rows[i - 1].x) * (rows[i + 1].x - r.x) < 0,
  )
  return { rows, stops }
}
export function orbit(key: Body, t: number) {
  const v = Ecliptic(HelioVector(key, new Date(t)))
  return [300 + 100 * v.vec.x, 195 - 100 * v.vec.y]
}
export function dusk(s: Star, month: number, site: Site) {
  const t = SearchAltitude(
    Body.Sun,
    observer(site),
    -1,
    new Date(Date.UTC(2026, month - 1, 15)),
    1,
    -6,
  )?.date.getTime()
  return t ? { t, ...starAt(s, t, site) } : null
}
export function phase(t: number) {
  const r = MoonPhase(new Date(t)) * rad
  return { r, fraction: Illumination(Body.Moon, new Date(t)).phase_fraction }
}
export function eclipse(lunar: boolean, site: Site) {
  if (lunar) {
    const l = SearchLunarEclipse(new Date('2025-08-01'))
    const peak = l.peak.date.getTime(),
      d = l.sd_partial * 60000
    return {
      start: peak - d,
      peak,
      end: peak + d,
      total: l.sd_total / l.sd_partial,
      depth: l.obscuration,
    }
  }
  const s = SearchLocalSolarEclipse(new Date('2020-01-01'), observer(site))
  return {
    start: s.partial_begin.time.date.getTime(),
    peak: s.peak.time.date.getTime(),
    end: s.partial_end.time.date.getTime(),
    depth: s.obscuration,
    total: 0,
  }
}
export function eclipseFrame(lunar: boolean, e: ReturnType<typeof eclipse>, p: number, site: Site) {
  const t = e.peak + p * (p < 0 ? e.peak - e.start : e.end - e.peak)
  const alt = horizontal(
    rotate(rotation(t, site), solarAt(lunar ? Body.Moon : Body.Sun, t, site)),
  ).altDeg
  return { t, alt }
}

// Uniform apparent motion. Require internal and external tangencies to match
// the observed contact intervals, even for nearly central eclipses.
export function lunarChord(total: number, phase: number) {
  const r = 80,
    d = clamp(total, 0, 0.99)
  const shadow = Math.max(180, (r * (1 + d)) / (1 - d) + 2)
  const half = Math.sqrt((4 * shadow * r) / (1 - d * d))
  return { x: phase * half, y: Math.sqrt(Math.max(0, (shadow + r) ** 2 - half ** 2)), shadow }
}
