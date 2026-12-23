import { emblems } from '../render/emblems'
import { Constellation, Rotation_EQD_EQJ } from 'astronomy-engine'
import { eq, rotate, type Direction } from './sky'
import { type Catalog, type Star, label } from '../domain/types'
import { modernNames } from '../domain/constellations'
export { modernNames }
export const asterisms = [
  '弧矢',
  '天狼',
  '参旗',
  '北斗',
  '天船',
  '五车',
  '河鼓',
  '玉井',
  ...Object.keys(emblems).filter((key) => !/^[A-Za-z]/.test(key)),
]
export const beasts: Record<string, string> = {
  青龙: '角亢氐房心尾箕',
  白虎: '奎娄胃昴毕觜参',
  朱雀: '井鬼柳星张翼轸',
  玄武: '斗牛女虚危室壁',
}
export const region = (s: Star) => Constellation(s.raDeg / 15, s.decDeg).symbol
export function atlas(data: Catalog) {
  const stars = new Map(data.stars.map((s) => [s.hip, s]))
  const groups = Object.entries(data.groups)
  function build(key: string, name: string, groupIds: string[], chinese: boolean, alias = '') {
    const ids = groupIds.flatMap((id) => data.groups[id].hips)
    const paths = data.paths
      .filter((p) => groupIds.includes(p.groupId))
      .flatMap((p) => {
        const parts: (typeof p.ids)[] = [[]]
        for (const id of p.ids) {
          if (stars.has(Number(id.slice(4)))) parts.at(-1)!.push(id)
          else parts.push([])
        }
        return parts.filter((ids) => ids.length > 1).map((ids) => ({ ...p, ids }))
      })
    const list = [...new Set(ids)]
      .map((n) => stars.get(n))
      .filter((s): s is Star => !!s)
      .sort((a, b) => a.mag - b.mag)
    const anchor = list[0]
    const direction = chinese
      ? Object.keys(beasts).find((b) => beasts[b].includes(name[0]))
      : undefined
    const summary = asterisms.includes(name)
      ? '中国星官'
      : chinese
        ? direction
          ? direction + '七宿之一'
          : beasts[name]
            ? beasts[name].split('').join('、')
            : '三垣之一，合并左右垣显示'
        : alias + ' · ' + key
    return {
      key,
      groupIds,
      paths,
      name,
      alias,
      chinese,
      list,
      anchor,
      summary: summary + ' · ' + list.length + ' 颗锚星，最亮为' + label(anchor),
    }
  }
  const result = groups.flatMap(([id, g]) => {
    const key = id.slice(-3)
    if (id.includes('western')) return [build(key, modernNames[key], [id], false, g.name)]
    if (/^.[宿]$/.test(g.name) || asterisms.includes(g.name))
      return [build(g.name, g.name, [id], true)]
    return []
  })
  for (const name of [...Object.keys(beasts), '紫微垣', '天市垣', '太微垣']) {
    const ids = groups
      .filter(([, g]) =>
        beasts[name]
          ? g.name.length === 2 && g.name.endsWith('宿') && beasts[name].includes(g.name[0])
          : g.name.replace(/[左右]/, '') === name,
      )
      .map(([id]) => id)
    result.push(build(name, name, ids, true))
  }
  return result
}
export type Area = ReturnType<typeof atlas>[number]
// B1875 grid sampled every degree. Constellation() remains authoritative for object membership.
const epoch = Rotation_EQD_EQJ(new Date('1875-01-01T00:00:00Z')).rot
function decimal(s: string) {
  const [h, m, sec] = s.replace(/^[+-]/, '').split(':').map(Number)
  return (h + m / 60 + sec / 3600) * (s.startsWith('-') ? -1 : 1)
}
export function boundaries(edges: string[], symbol: string) {
  const lines: Direction[][] = []
  for (const line of edges) {
    const [, , ra, d, ra2, d2, ...regions] = line.split(' ')
    if (!regions.some((r) => r.slice(0, 3) === symbol.toUpperCase())) continue
    const a = decimal(ra) * 15,
      b = decimal(d),
      da = (decimal(ra2) * 15 - a + 360) % 360,
      db = decimal(d2) - b
    const n = Math.max(1, Math.ceil(Math.max(da, Math.abs(db))))
    lines.push(
      Array.from({ length: n + 1 }, (_, i) =>
        rotate(epoch, eq(a + (da * i) / n, b + (db * i) / n)),
      ),
    )
  }
  return lines
}
