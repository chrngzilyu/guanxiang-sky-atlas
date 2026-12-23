import { label, type Star } from '../domain/types'
import { readEvidence, type RecordsByHip } from './records'
import { districtByGroup, districtNotes, traditions } from '../content/starlore'
import { eq, rad } from './sky'
import { beasts } from './atlas'
import type { Membership } from './membership'

function distance(a: Star, b: Star) {
  const v = eq(a.raDeg, a.decDeg),
    w = eq(b.raDeg, b.decDeg)
  return (
    Math.acos(
      Math.min(
        1,
        Math.max(
          -1,
          v.reduce((n, t, i) => n + t * w[i], 0),
        ),
      ),
    ) / rad
  )
}
export function describeStar(
  s: Star,
  index: Membership,
  choice?: string,
  records: RecordsByHip = {},
) {
  const west = index.modern.get(s.id)!
  const groups = index.chinese.get(s.id) ?? []
  const east = groups.find((g) => g.id === choice) ?? groups[0]
  const root = east?.title.split(' ')[0] ?? s.cn?.replace(/增?[一二三四五六七八九十]+$/, '') ?? ''
  const district = east?.title.match(/\(附?(.{1,2}[宿垣])\)/)?.[1] ?? districtByGroup.get(root)
  const legend = traditions[root] ?? districtNotes[district ?? ''] ?? ''
  const art = district
    ? Object.keys(beasts).find((k) => district.endsWith('宿') && beasts[k].includes(district[0]))
    : undefined
  const heritage = [art, district, root !== district ? root : ''].filter(Boolean).join(' · ')
  const area = index.areas.find((a) => a.key === west.art)!
  const local =
    east && [...east.anchors].map((id) => index.catalog.get(id)).filter((t): t is Star => !!t)
  const candidates = local?.some((t) => t.id !== s.id && t.mag < 5.6) ? local : area.list
  const neighbor =
    candidates
      .filter((t) => t.id !== s.id && t.mag < 5.6)
      .sort((a, b) => distance(a, s) - distance(b, s))[0] ?? area.list.find((t) => t.id !== s.id)
  const details = readEvidence(s, index.catalog, records, local?.length ? local : area.list)
  const sections = [...details.sections]
  const connected = new Set<string>()
  for (const path of east?.paths ?? []) {
    path.ids.forEach((id, i) => {
      if (id !== s.id) return
      if (i) connected.add(path.ids[i - 1])
      if (i + 1 < path.ids.length) connected.add(path.ids[i + 1])
    })
  }
  const route = [...connected].map((id) => index.catalog.get(id)).filter((t): t is Star => !!t)
  const place = heritage || west.title
  const added = s.cn?.includes('增')
  if (s.cn && east) {
    const line = route.length
      ? '在' + east.title + '的图案里，沿星线可以直接走到' + route.map(label).join('、') + '。'
      : added
        ? '「增」是后来补入这组星名的标记。找它时可以先认出原有的主星。'
        : east.anchors.size === 1
          ? '这一处星官只用一颗主星标记。'
          : ''
    const alias = label(s) !== s.cn ? '又名' + s.cn + '。' : ''
    sections.push({
      title: place,
      text: alias + line + (line ? '' : '在现代星图中，' + s.cn + '落在' + west.title + '。'),
    })
  }
  if (neighbor && (s.cn || details.intro)) {
    const sep = distance(s, neighbor)
    const da = (s.raDeg - neighbor.raDeg) * rad
    const a = neighbor.decDeg * rad,
      b = s.decDeg * rad
    const angle =
      Math.atan2(
        Math.sin(da) * Math.cos(b),
        Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(da),
      ) / rad
    const dir = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][
      (Math.round(angle / 45) + 8) % 8
    ]
    const span = sep < 1 ? (sep * 60).toFixed(1) + ' 角分' : sep.toFixed(1) + '°'
    sections.push({
      title: '认星路线',
      text:
        '从' +
        label(neighbor) +
        '向天球' +
        dir +
        '方找约 ' +
        span +
        '，便是' +
        label(s) +
        '。' +
        (s.mag > 6.5 ? '这颗星较暗，适合用双筒镜寻找。' : ''),
    })
  }
  return {
    ...details,
    waypoint: neighbor,
    sections,
    west,
    east,
    groups,
    heritage,
    legend,
    neighbor: details.related ?? neighbor,
  }
}
