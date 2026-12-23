import { Body, Equator, Illumination, KM_PER_AU } from 'astronomy-engine'
import type { Site } from '../domain/types'
import { horizontal, observer, rotate, rotation, solarAt } from './sky'

function body(
  key: Body,
  name: string,
  alias: string,
  diameter: number,
  color: string,
  guide: string,
  credit = '观象 · 光球层',
  map = '',
) {
  return { key, name, id: `body:${key}` as const, alias, diameter, color, guide, credit, map }
}
// Rounded mean diameters, km. Sky markers and close-ups have independent visual scales.
export const bodies = [
  body(
    Body.Sun,
    '太阳',
    '日',
    1391400,
    '#ffb038',
    '亮斑勾勒出太阳大气中的活动区。请勿直视太阳或用普通望远镜观日。',
    'NASA SVS · STEREO / SDO 304 Å 活动区',
    'sun-304.jpg',
  ),
  body(
    Body.Mercury,
    '水星',
    '辰星',
    4879,
    '#a59b92',
    '水星贴近太阳出没，日出前或日落后才有机会在低空辨认。',
    'Blender · USGS 信使号高程与 Solar System Scope 8K 表面图',
  ),
  body(
    Body.Venus,
    '金星',
    '太白 启明 长庚',
    12104,
    '#ead2a9',
    '厚厚的云层遮住地表。它有时在清晨出现，有时在黄昏出现。',
    'Solar System Scope · 4K 金星云层',
    'venus-4k.jpg',
  ),
  body(
    Body.Earth,
    '地球',
    '家园',
    12742,
    '#507ca5',
    '从这里出发看星空。转动地球，找一找东亚海岸与华北平原。',
    'Solar System Scope · 8K 地表、云层与夜景',
    'earth.jpg',
  ),
  body(
    Body.Moon,
    '月球',
    '月亮 太阴',
    3475,
    '#bebbb6',
    '深色的月海是古老的熔岩平原。转到背面，比较两侧的深色区域。',
    'NASA / GSFC / Arizona State University · LRO',
    'moon.jpg',
  ),
  body(
    Body.Mars,
    '火星',
    '荧惑',
    6779,
    '#c8643a',
    '含铁矿物氧化让沙尘带上红色。火星在古代中国又叫荧惑。',
    'Blender · NASA MOLA 高程与 Solar System Scope 8K 表面图',
  ),
  body(
    Body.Jupiter,
    '木星',
    '岁星',
    139822,
    '#d9b58e',
    '沿着云带找南半球的大红斑。那是一场持续了数百年的巨大风暴。',
    'NASA / ESA / A. Simon / M. H. Wong · Hubble 2019',
    'jupiter-hubble.jpg',
  ),
  body(
    Body.Saturn,
    '土星',
    '镇星 填星',
    116464,
    '#e1c79a',
    '将圆环转到侧面，看它收成一条细线。环中有大大小小的冰粒。',
    'Blender · 改编自 NASA 土星模型，星环投影实时计算',
  ),
  body(
    Body.Uranus,
    '天王星',
    '',
    50724,
    '#97d6db',
    '天王星几乎横躺着自转。辨认它通常需要双筒镜或望远镜。',
    'NASA · 天王星三维模型云层图',
    'uranus.png',
  ),
  body(
    Body.Neptune,
    '海王星',
    '',
    49244,
    '#6889d9',
    '太阳系八颗行星中，它离太阳最远。从地面观测需要望远镜。',
    'NASA · 海王星三维模型云层图',
    'neptune.png',
  ),
]
export type SolarTarget = (typeof bodies)[number]
export const skyBodies = bodies.filter((b) => b.key !== Body.Earth)
export const byId = new Map<string, SolarTarget>(bodies.map((b) => [b.id, b]))
export function searchBodies(q: string) {
  const text = q.trim().toLowerCase()
  return text
    ? bodies
        .filter((b) =>
          [b.key, b.name, b.id, ...b.alias.split(' ')].some((x) => x.toLowerCase().includes(text)),
        )
        .sort((a, b) => Number(b.name === text) - Number(a.name === text))
    : []
}
export function apparent(b: SolarTarget, t: number, s: Site) {
  if (b.key === Body.Earth) return null
  const e = Equator(b.key, new Date(t), observer(s), false, true)
  const pos = horizontal(rotate(rotation(t, s), solarAt(b.key, t, s)))
  return { ...pos, km: e.dist * KM_PER_AU, au: e.dist }
}
export function nextAbove(b: SolarTarget, t: number, s: Site) {
  if (b.key === Body.Earth) return null
  for (let n = 1; n <= 96; n++) {
    const ms = t + n * 900000
    if (rotate(rotation(ms, s), solarAt(b.key, ms, s))[1] > 0.05) return ms
  }
  return null
}
export function moonPercent(t: number) {
  return (Illumination(Body.Moon, new Date(t)).phase_fraction * 100).toFixed(1)
}
