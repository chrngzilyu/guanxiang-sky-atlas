import type { Catalog, Star } from '../domain/types'
import { beasts, modernNames, region, type Area } from './atlas'

export type Group = {
  id: string
  title: string
  art: string
  chinese: boolean
  anchors: Set<string>
  members: Set<string>
  paths: Catalog['paths']
}

// The line drawing and the area of sky have different memberships. Keep both.
const disambiguate: Record<string, string> = {
  '104': '鬼宿',
  '105': '胃宿',
  '106': '胃宿',
  '115': '井宿',
  '269': '井宿',
  '270': '太微垣',
}
export function membership(data: Catalog, areas: Area[]) {
  const groups = new Map<string, Group>()
  const chinese = new Map<string, Group[]>()
  const modern = new Map<string, Group>()
  const byName = new Map<string, Group[]>()
  function add(map: Map<string, Group[]>, id: string, g: Group) {
    const list = map.get(id) ?? []
    if (!list.includes(g)) list.push(g)
    map.set(id, list)
  }
  for (const [id, raw] of Object.entries(data.groups)) {
    // Six historical labels have neither members nor lines in the source.
    if (!raw.hips.length) continue
    const cn = id.includes('chinese')
    const district = cn && disambiguate[id.slice(-3)]
    const title = district
      ? raw.name + ' (' + district + ')'
      : cn
        ? (({ Tortoise: '龟', Judging: '平' } as Record<string, string>)[raw.name] ?? raw.name)
        : modernNames[id.slice(-3)]
    const anchors = new Set(raw.hips.map((hip) => 'hip:' + hip))
    const parent = Object.keys(beasts).find(
      (k) => title.length === 2 && title.endsWith('宿') && beasts[k].includes(title[0]),
    )
    const group: Group = {
      id,
      title,
      chinese: cn,
      anchors,
      members: new Set(anchors),
      paths: data.paths.filter((p) => p.groupId === id),
      art: cn
        ? (parent ?? (title === '天关' ? '白虎' : title.replace(/[左右]垣$/, '垣')))
        : id.slice(-3),
    }
    groups.set(id, group)
    if (cn) {
      add(byName, title, group)
      if (title.includes(' ')) add(byName, title.split(' ')[0], group)
      for (const key of anchors) add(chinese, key, group)
    }
  }
  const catalog = new Map<string, Star>(data.stars.map((s) => [s.id, s]))
  for (const star of data.stars) {
    const key = region(star)
    const west = groups.get('CON western ' + (key === 'TrA' ? 'Tra' : key))
    if (west) {
      modern.set(star.id, west)
      west.members.add(star.id)
    }
    if (!star.cn) continue
    const root = star.cn.replace(/增?[一二三四五六七八九十]+$/, '')
    const candidates = byName.get(root)
    if (candidates?.length) {
      // Separate same-name asterisms by the nearest recorded member on the sky.
      const nearest = (g: Group) =>
        Math.max(
          ...[...g.anchors].map((id) => {
            const t = catalog.get(id)
            if (!t) return -Infinity
            const r = Math.PI / 180
            return (
              Math.sin(star.decDeg * r) * Math.sin(t.decDeg * r) +
              Math.cos(star.decDeg * r) *
                Math.cos(t.decDeg * r) *
                Math.cos((star.raDeg - t.raDeg) * r)
            )
          }),
        )
      const g =
        candidates.length === 1
          ? candidates[0]
          : (candidates.find((x) => x.anchors.has(star.id)) ??
            [...candidates].sort((a, b) => nearest(b) - nearest(a))[0])
      g.members.add(star.id)
      add(chinese, star.id, g)
      const list = chinese.get(star.id)!
      if (list[0] !== g) chinese.set(star.id, [g, ...list.filter((other) => other !== g)])
    }
  }
  for (const a of areas) {
    const children = a.groupIds.map((id) => groups.get(id)!)
    if (children.length === 1) {
      groups.set(a.key, children[0])
      continue
    }
    groups.set(a.key, {
      id: a.key,
      title: a.name,
      chinese: a.chinese,
      art: a.key,
      paths: a.paths,
      anchors: new Set(a.list.map((s) => s.id)),
      members: new Set(children.flatMap((g) => [...g.members])),
    })
  }
  function forStar(s: Star, cn: boolean) {
    return cn ? chinese.get(s.id)?.[0] : modern.get(s.id)
  }
  return { groups, modern, chinese, forStar, areas, catalog }
}
export type Membership = ReturnType<typeof membership>
