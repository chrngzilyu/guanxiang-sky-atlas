import { modernNames } from './constellations'
export type TargetId =
  | `hip:${number}`
  | `hyg:${number}`
  | `body:${string}`
  | `dso:${string}`
  | `event:${string}`
export interface Site {
  name: string
  latDeg: number
  lonDegEast: number
  elevationM: number
  zone: string
}
export interface Star {
  id: TargetId
  name: string
  cn?: string
  spect?: string
  bayer?: string
  flam?: string
  con?: string
  hd?: string
  absolute?: number
  hip: number | null
  raDeg: number
  decDeg: number
  mag: number
  distPc: number | null
  ci: number | null
  pmRa: number | null
  pmDec: number | null
}
export interface Catalog {
  edges: string[]
  stars: Star[]
  paths: { groupId: string; thin: boolean; ids: TargetId[] }[]
  groups: Record<string, { name: string; hips: number[] }>
}
export interface ViewState {
  site: Site
  utcMs: number
  speed: number
  fovDeg: number
  azDeg: number
  altDeg: number
  selected: TargetId | null
  tracking: boolean
  culture: 'modern' | 'chinese' | 'none'
  eco: boolean
  science: boolean
  mist: boolean
  trail: boolean
  sphere: boolean
}
export const tianjin: Site = {
  name: '天津',
  latDeg: 39.13,
  lonDegEast: 117.2,
  elevationM: 0,
  zone: 'Asia/Shanghai',
}
export const startTime = Date.parse('2026-12-21T23:00:00+08:00')
export const tianguan = 'hip:26451'
export const names: Record<number, string> = {
  54061: '天枢',
  53910: '天璇',
  58001: '天玑',
  59774: '天权',
  62956: '玉衡',
  65378: '开阳',
  67301: '摇光',
  65477: '辅',
  26451: '天关',
  21421: '毕宿五',
  27989: '参宿四',
  24436: '参宿七',
  11767: '北极星',
  91262: '织女星',
  97649: '牛郎星',
  80763: '心宿二',
  17702: '昴宿六',
  32349: '天狼星',
  24608: '五车二',
  25428: '五车五',
  37826: '北河三',
  37279: '南河三',
  36850: '北河二',
  25336: '参宿五',
  26727: '参宿一',
  26311: '参宿二',
  25930: '参宿三',
  27366: '参宿六',
  71683: '南门二',
  69673: '大角星',
  102098: '天津四',
  65474: '角宿一',
  113368: '北落师门',
}
const greek: Record<string, string> = {
  Alp: 'α',
  Bet: 'β',
  Gam: 'γ',
  Del: 'δ',
  Eps: 'ε',
  Zet: 'ζ',
  Eta: 'η',
  The: 'θ',
  Iot: 'ι',
  Kap: 'κ',
  Lam: 'λ',
  Mu: 'μ',
  Nu: 'ν',
  Xi: 'ξ',
  Omi: 'ο',
  Pi: 'π',
  Rho: 'ρ',
  Sig: 'σ',
  Tau: 'τ',
  Ups: 'υ',
  Phi: 'φ',
  Chi: 'χ',
  Psi: 'ψ',
  Ome: 'ω',
}
export const label = (s: Star) => {
  if (names[s.hip ?? 0]) return names[s.hip ?? 0]
  if (s.cn) return s.cn
  const region = modernNames[s.con ?? '']
  if (region && s.bayer)
    return region + (greek[s.bayer.slice(0, 3)] ?? s.bayer.slice(0, 3)) + s.bayer.slice(3)
  if (region && s.flam) return region + s.flam
  if (s.name) return s.name
  if (region)
    return region + ' · ' + (s.hip ? 'HIP ' + s.hip : s.id.replace(':', ' ').toUpperCase())
  return s.hip ? `HIP ${s.hip}` : s.id.replace(':', ' ').toUpperCase()
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const wrap = (deg: number) => ((deg % 360) + 360) % 360
