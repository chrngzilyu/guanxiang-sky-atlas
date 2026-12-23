import { label, type Star } from '../domain/types'
import { skyNotes } from '../content/constellationNotes'
import { districtByGroup, districtNotes, traditions, fieldNotes } from '../content/starlore'
import deep from '../content/deep.json'
import { beasts } from './atlas'
import { songNotes, wallsNotes, eastNotes, westNotes } from '../content/song'
import type { Membership, Group } from './membership'
import type { RecordsByHip } from './records'
const shapes: Record<string, string> = {
  青龙: '春夜从角宿一开始，向东经过亢、氐、房，直到红色的心宿二，再沿弯曲的尾宿走向箕宿。龙的身体很长，龙角刚从地平线上冒出来时，龙尾还藏在地下。',
  白虎: '秋夜先找一小撮挤在一起的昴星，再找摊成 V 字形的毕宿。把视野放宽，西边有奎宿围起的星圈，东边有参宿整齐的三星。这些大小、疏密迥异的图案，都在白虎七宿里。',
  朱雀: '从冬夜的井宿向东走，先经过鬼宿中央一小团淡光，再循弯曲的柳宿抵达星宿。到春夜，翼、轸一带逐渐升高，才能把南方大鸟的长翼看得更完整。',
  玄武: '北方玄武由龟与蛇交缠而成。沿夏季银河先找到斗宿，向东经过牛、女、虚、危，最终会遇到室、壁围出的秋夜大四边形。七夕熟悉的牛郎与织女都在牛宿天区。',
}
const specials: Record<string, [string, string, string]> = {
  天船: [
    '东汉永平三年六月，观测者看见一颗彗星。《后汉书》把它出现的位置记在天船以北。只要认得那艘船，读者就知道该向哪片天空望去。',
    '银河上的渡船',
    '《宋史》把船放在大陵北面、银河之中。九颗星排成的船能载人渡过水路。《后汉书》的编者还把这次彗星的出现和同年的水灾联系起来，留下了当时人们解读天象的方式。今天读星图时要留意，天船一和天船增一是两颗不同的星。',
  ],
  参宿: [
    districtNotes['参宿'],
    '两片难相见的星空',
    '杜甫《赠卫八处士》里的「商」常解作心宿的大火。心宿二和参宿三星在天空中相隔很远。冬夜猎户高悬时，蝎心还在脚下。把时间拨到夏夜，升起的又是另一方。诗人用两组星的交替出没，写出老友重逢的难得。',
  ],
  猎户座: [
    skyNotes.Ori,
    '猎人的两副面孔',
    '在第谷的手稿里，沿腰带从西往东读，三颗星的次序是参宿三、参宿二、参宿一。中国星图从另一头数起，腰带加上两肩两足就组成了参宿的核心。抬起的手臂附近还有另一组星官，叫参旗。',
  ],
  北斗: [
    traditions['北斗'],
    '一把斗怎样指北',
    '连接斗口的天璇和天枢，从天枢再往外延长这段距离的五倍左右，就能遇见北极星。把时间向前拨几小时，斗柄已经换了方向，沿着斗口找到的那一点却仍靠近正北。',
  ],
  织女: [
    traditions['织女'],
    '隔河怎样相望',
    '织女一就是织女星。隔着银河，河鼓二在河鼓三星中间，是故事里的牛郎。古诗用「盈盈一水间」写下两人看似近在咫尺的距离。把视野再拉远，天津四会和两颗亮星围出夏季大三角。',
  ],
}
const types: Record<string, string> = {
  G: '星系',
  GCl: '球状星团',
  OCl: '疏散星团',
  PN: '行星状星云',
  HII: '电离氢区',
  Neb: '星云',
  'Cl+N': '星团与星云',
  SNR: '超新星遗迹',
  RfN: '反射星云',
  EmN: '发射星云',
  DrkN: '暗星云',
}
export function regionBook(g: Group, index: Membership, records: RecordsByHip) {
  const cn = g.chinese,
    title = g.title,
    key = g.art
  const root = title.split(' ')[0]
  const district = title.match(/\(附?(.{1,2}[宿垣])\)/)?.[1] ?? districtByGroup.get(root)
  const get = (ids: Iterable<string>) =>
    [...ids].map((id) => index.catalog.get(id)).filter((s): s is Star => !!s)
  const anchors = get(g.anchors),
    others = get([...g.members].filter((id) => !g.anchors.has(id)))
  const members = [...anchors, ...others]
  const songText = cn
    ? (songNotes[title] ?? wallsNotes[title] ?? eastNotes[title] ?? westNotes[title])
    : undefined
  const volume = eastNotes[title] ? '五十' : westNotes[title] ? '五十一' : '四十九'
  const intro =
    specials[title]?.[0] ??
    songText ??
    (cn
      ? (shapes[title] ?? fieldNotes[title] ?? traditions[root] ?? districtNotes[root])
      : skyNotes[key])
  const area = index.areas.find((a) => a.key === g.id || a.key === title || (!cn && a.key === key))
  const sections: { title: string; text: string }[] = []
  if (district === '南极星区')
    sections.push({ title: '南天的中文星图', text: districtNotes[district] })
  const links = new Set<Group>()
  function link(h?: Group) {
    if (h && h !== g) links.add(h)
  }
  if (specials[title]) sections.push({ title: specials[title][1], text: specials[title][2] })
  if (cn) {
    if (beasts[title]) for (const k of beasts[title]) link(index.groups.get(k + '宿'))
    if (district) link(index.groups.get(district))
    if (title === district)
      for (const child of new Set(index.groups.values())) {
        if (
          child.chinese &&
          child !== g &&
          (child.title.match(/\(附?(.{1,2}[宿垣])\)/)?.[1] ??
            districtByGroup.get(child.title.split(' ')[0])) === title
        )
          link(child)
      }
    link(index.groups.get(key))
    for (const star of members) link(index.modern.get(star.id))
    if (anchors.length)
      sections.push({
        title: '换一幅星图',
        text:
          [...new Set(anchors.map((s) => index.modern.get(s.id)!))]
            .map(
              (w) =>
                anchors
                  .filter((s) => index.modern.get(s.id) === w)
                  .slice(0, 3)
                  .map(label)
                  .join('、') +
                '在' +
                w.title,
            )
            .join('。') + '。',
      })
  } else {
    for (const s of members) for (const h of index.chinese.get(s.id) ?? []) link(h)
    const borrowed = anchors.filter((s) => index.modern.get(s.id) !== g)
    if (borrowed.length)
      sections.push({
        title: '跨过边界的星线',
        text: borrowed
          .map(
            (s) =>
              label(s) +
              '参与了这幅图的连线，按正式天区划分则属于' +
              index.modern.get(s.id)?.title +
              '。',
          )
          .join(''),
      })
  }
  const dates = [
    ['P', '托勒密的《天文学大成》'],
    ['U', '兀鲁伯 1437 年的星表'],
    ['F', '德豪特曼 1603 年的南天星表'],
    ['K', '开普勒在 1627 年刊行的第谷星表'],
    ['E', '哈雷 1679 年的南天星表'],
    ['H', '赫维留 1690 年的星表'],
  ]
  const entries = dates
    .map(([k, book]) => ({ k, book, stars: anchors.filter((s) => records[s.hip ?? 0]?.old?.[k]) }))
    .filter((h) => h.stars.length)
  const h = entries[0]
  if (h && !specials[title]) {
    const t = h.stars.slice(0, 3)
    const who = t.map(label).join('、')
    const compare = entries.at(-1)
    const extra = compare && compare !== h && compare.stars.find((s) => !h.stars.includes(s))
    sections.push({
      title: '在旧星表中寻踪',
      text:
        '沿着今天的星图去查' +
        h.book +
        '，可以认出' +
        who +
        '。' +
        (extra
          ? '再翻到' + compare.book + '，还可以找到' + label(extra) + '。'
          : '这些位置是现代研究者将旧坐标和依巴谷星表逐一比对后辨认出来的。'),
    })
  }
  const objects = cn
    ? []
    : ((deep as Record<string, (string | number)[][]>)[key] ?? []).map(([id, type, ra, dec]) => {
        const angle = (s: Star) =>
          (Math.acos(
            Math.min(
              1,
              Math.sin((s.decDeg * Math.PI) / 180) * Math.sin((+dec * Math.PI) / 180) +
                Math.cos((s.decDeg * Math.PI) / 180) *
                  Math.cos((+dec * Math.PI) / 180) *
                  Math.cos(((s.raDeg - +ra) * Math.PI) / 180),
            ),
          ) *
            180) /
          Math.PI
        const star = [...anchors].sort((a, b) => angle(a) - angle(b))[0]
        return { id, kind: types[type], near: label(star), distance: angle(star).toFixed(1) }
      })
  const sources = cn
    ? ['香港太空馆《中国星区、星官及星名英译表》《中国星空神话》', 'Stellarium 中国星图 · ' + g.id]
    : [
        '香港太空馆《西方星座表》 · ' + area?.alias,
        'Stellarium 西方星图 · ' + key,
        'Mattia Verga，OpenNGC · 天体类别及 J2000 坐标',
      ]
  if (title === '北斗') sources.push('《史记·天官书》北斗条。')
  if (title === '天船')
    sources.push('《后汉书·天文志中》明帝永平三年六月条。《宋史》卷五十一 · 天船条。')
  if (title === '猎户座') sources.push('第谷手稿，K 866–868，Verbunt 与 van Gent（2010）。')
  if (fieldNotes[title]) sources.push('HYG 4.1 · 星名、视星等与现代天区对照。')
  if (songText && !specials[title])
    sources.push('《宋史》卷' + volume + '《天文志》· ' + title + ' 相关记述。')
  if (h)
    sources.push(
      ...[h, entries.at(-1)!]
        .filter((v, i, a) => a.indexOf(v) === i)
        .map(
          (a) =>
            'Verbunt 与 van Gent 对勘 · ' +
            a.stars.map((s) => a.k + records[s.hip!]!.old![a.k]).join('、'),
        ),
    )
  return {
    title,
    area,
    intro: intro || anchors.map(label).join('、') + '组成了' + title + '。',
    sections,
    anchors,
    others,
    members,
    links: [...links],
    objects,
    sources,
    district,
  }
}
