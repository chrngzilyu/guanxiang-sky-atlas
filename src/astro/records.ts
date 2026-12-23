import { label, type Star } from '../domain/types'
import { brahe, caseStudies } from '../content/chapters'
import { portraits } from '../content/portraits'

export interface Evidence {
  old?: Record<string, number>
  ref?: [number, string]
  delta?: number
  pair?: [number, number, boolean]
  orbit?: number
  acc?: boolean
  period?: number
  phot?: [number, number, number, boolean]
  gc?: [string, string]
  cycle?: number
  disk?: [string, number, string]
  wds?: [string, string, string, number, number, number, number, number, number]
  hr?: number
  sb?: string
  sbDays?: number
  rotation?: number
  spin?: [number, number]
  rv?: [number, number, number]
  cannon?: string
}
export type RecordsByHip = Record<number, Evidence>
export const epochs: Record<string, [string, string, string]> = {
  P: ['公元二世纪', '托勒密', '544/A31'],
  U: ['1437', '兀鲁伯', '544/A31'],
  F: ['1603', '德豪特曼', '530/A93'],
  K: ['1627', '第谷星表 · 开普勒版', '516/A28'],
  E: ['1679', '哈雷', '530/A93'],
  H: ['1690', '赫维留', '516/A29'],
}
const changes: Record<string, string> = {
  EA: '食双星的轨道几乎侧对地球。两星交替挡住对方时，合在一起的光会突然变暗，食外亮度相对平稳。',
  EB: '这对星近得让引力拉长了星体。即便没发生掩食，朝向我们的发光面积也在变化。',
  EW: '两颗星贴得很近，几乎共用一层外壳。观察一个周期，可以看到深度相近的两次变暗。',
  ACV: '星面各处的化学元素分布不均匀。有些元素集中在磁场控制的区域，随着自转，亮暗不同的区域轮流朝向地球。',
  DSCT: '这颗星在振动，同一片表面还能同时参与几种不同的振动。要跟上它的节拍，观测者得在一夜里反复测光。',
  BCEP: '这颗炽热的星会脉动。把几个小时的光谱按时间排开，可以追踪星面一边起伏、一边改变亮度。',
  DCEP: '它是一颗造父变星。外层膨胀又收缩，亮度跟着起伏。天文学家能从脉动的节拍估计这一类星本身有多亮。',
  SRB: '它的明暗变化时而显出节拍，时而又难以预测。观测者要把许多个夜晚的记录接在一起，才能看清这种交替。',
  ELL: '近邻的引力把星体拉成椭球。绕行时我们从不同角度看它，一个周期内能两次看到较宽的一面。',
  GDOR: '浮力让这颗星的内部物质反复上下振荡。不同振动叠加，留下了能用来探查星体内部的明暗变化。',
  GCAS: '这颗热星会向赤道附近抛出气体。星周气体的多寡也影响亮度，因而很难用一张固定的日历预报下一次变化。',
}
function span(days: number) {
  return days > 730
    ? Number((days / 365.25).toPrecision(3)) + ' 年'
    : days >= 1
      ? Number(days.toPrecision(4)) + ' 天'
      : Number((days * 24).toPrecision(3)) + ' 小时'
}
export function historyOf(d?: Evidence) {
  return Object.entries(epochs).flatMap(([key, [year, name, table]]) =>
    d?.old?.[key] ? [{ year, name, table, no: key + ' ' + d.old[key] }] : [],
  )
}
export function readEvidence(
  s: Star,
  catalog: Map<string, Star>,
  records: RecordsByHip,
  peers: Star[],
) {
  const hip = s.hip ?? 0,
    d = records[hip] ?? {},
    study = caseStudies[hip],
    name = label(s)
  const sources = new Set<string>()
  const add = (title: string, text: string, source: string) => {
    sections.push({ title, text })
    sources.add(source)
  }
  const sections: { title: string; text: string }[] = []
  const history = historyOf(d)
  const hipSource = 'ESA，Hipparcos（1997）I/239 · HIP ' + hip
  const bsc = 'Hoffleit 等，《亮星星表》第五版（1991）V/50 · HR ' + d.hr
  const hd = 'Cannon、Pickering，《亨利·德雷珀星表》（1918–1924）III/135A · HD ' + s.hd
  const rvSource = (r: number[]) => 'Wilson，《恒星视向速度总表》（1953）III/21 · GCRV ' + r[0]
  if (study) add(study[1], study[2], study[4])
  if (d.old?.K && brahe[d.old.K])
    add(
      '第谷手稿里的位置',
      brahe[d.old.K],
      '第谷 1598 年手稿，Verbunt 与 van Gent 对勘本，K ' + d.old.K + '。',
    )
  if (d.ref) {
    const ref = catalog.get('hip:' + d.ref[0])
    if (ref && ref.id !== s.id)
      add(
        '哈雷怎样标定它',
        '在哈雷的南天星表里，' +
          label(ref) +
          '是标定' +
          name +
          '的参照星。两者之间记下的角距为 ' +
          d.ref[1].replace(':', '°').replace(':', '′') +
          '″。在没有照相机的年代，已知星和待测星之间的夹角，能把一个新位置接到原有的星图上。',
        'Verbunt 与 van Gent（2011），J/A+A/530/A93 · E ' + d.old?.E + '，HIP1、d1。',
      )
  }
  if (d.gc && !study) {
    const type = d.gc[1]
      .split('/')[0]
      .replace(/^DSCTC$/, 'DSCT')
      .replace(/^DCEPS$/, 'DCEP')
    const explanation = changes[type]
    if (explanation)
      add(
        '星光的节拍',
        '在《变星总表》中，' +
          name +
          '另有一个名字 ' +
          d.gc[0] +
          '。' +
          (d.cycle ? '星表记下的周期约为 ' + span(d.cycle) + '。' : '') +
          explanation,
        'Samus 等，GCVS 5.1（2020）· ' + d.gc.join(' / '),
      )
  }
  if (d.orbit) {
    add(
      '一条看不见的轨道',
      '依巴谷卫星记录' +
        name +
        '的位置时，天文学家还要把绕行造成的偏移算进去。轨道表给出的一圈约为 ' +
        span(d.orbit) +
        '。' +
        (d.orbit > 1461
          ? '这比卫星本身的观测期还长，单靠这段观测看不完整整一圈。'
          : '在精密星图上，周期性的偏移也能留下伴星的线索。'),
      hipSource + ' · hip_dm_o，P',
    )
  }
  const near = peers.filter((t) => t.id !== s.id)
  if (!study && d.delta !== undefined && d.old?.K && !brahe[d.old.K]) {
    const delta = d.delta
    const paired = near
      .map((t) => ({ star: t, value: records[t.hip ?? 0]?.delta }))
      .filter((a): a is { star: Star; value: number } => a.value !== undefined)
      .sort((a, b) => Math.abs(b.value - delta) - Math.abs(a.value - delta))[0]
    const line =
      delta === 0
        ? '在对勘表保留的小数位内，两个位置重合。'
        : delta < 3
          ? '相差的角度只有平均满月视直径的十分之一以内。'
          : delta < 15
            ? '这段间隔不到半个月面的宽度。'
            : delta > 32
              ? '要从一个位置移到另一个位置，得跨过比满月直径还大的角度。'
              : '可以用约半度宽的满月作尺子来比一比。'
    const other = paired && Math.abs(paired.value - delta) > 4 ? paired : null
    if (other)
      sources.add(
        '对照星 · Verbunt 与 van Gent（2010）J/A+A/516/A28 · K ' + records[other.star.hip!]!.old!.K,
      )
    const example = other
      ? '同一幅图里的' + label(other.star) + '，两处坐标相差 ' + other.value + ' 角分。'
      : '当时还没有望远镜，第谷靠带刻度的仪器逐次量取星位。'
    add(
      '第谷把它画在了哪里',
      '把第谷笔下的' +
        name +
        '和还原到同一年代的现代星位叠起来，两者相隔 ' +
        delta +
        ' 角分。' +
        line +
        example,
      'Verbunt 与 van Gent（2010）J/A+A/516/A28 · K ' + d.old.K + '，Delta（角分）',
    )
  }
  if (d.wds && hip !== 16244) {
    const [code, disc, comp, a, b, n, x, y, contrast] = d.wds
    const diff = Math.abs(x - y)
    const contrastText =
      contrast > 4
        ? '两点亮度悬殊，按星表星等换算，较亮的一点约有另一点的 ' +
          Number(Math.pow(10, 0.4 * contrast).toPrecision(2)) +
          ' 倍亮。强光里的暗点比单看间距想象的更难分辨。'
        : contrast >= 0 && contrast < 0.5
          ? '两点的亮度相差不到半个星等，辨认它们时最有用的线索是相对位置。'
          : '仅凭天空中这一段间隔，还不能判断两点在太空中是否也靠得很近。'
    const motion =
      diff < 0.1
        ? '相隔 ' + (b - a) + ' 年，这两次记下的间距几乎相同。'
        : diff / x > 0.3
          ? '到 ' + b + ' 年，两点已经' + (y > x ? '分开到' : '靠近到') + ' ' + y + ' 角秒。'
          : '到 ' + b + ' 年，记录的间距为 ' + y + ' 角秒。'
    const first = a + ' 年，观测者在' + name + '这里分出了相距 ' + x + ' 角秒的两点光。'
    const pairText =
      n >= 100
        ? '从 ' +
          a +
          ' 年到 ' +
          b +
          ' 年，《华盛顿双星星表》为' +
          name +
          '这对光点收录了 ' +
          n +
          ' 次观测。首次记下的间距是 ' +
          x +
          ' 角秒，末次为 ' +
          y +
          ' 角秒。' +
          contrastText
        : x < 1
          ? '把一角秒再分成十份，' +
            name +
            '的两个光点在 ' +
            a +
            ' 年只相隔其中的 ' +
            Number((10 * x).toFixed(1)) +
            ' 份。' +
            motion +
            contrastText
          : diff / x > 0.3
            ? '在 ' +
              (b - a) +
              ' 年间，' +
              name +
              '这对光点的间距从 ' +
              x +
              ' 角秒变成了 ' +
              y +
              ' 角秒。' +
              (y < x
                ? '若在 ' + b + ' 年试着把它们分开，就比 ' + a + ' 年更考验望远镜的分辨本领。'
                : '只看间距，' + b + ' 年的观测者会比 ' + a + ' 年的同行更容易分清它们。') +
              contrastText
            : first + motion + contrastText
    add(
      '望远镜里的两点光',
      pairText,
      'Mason 等，《华盛顿双星星表》B/wds · ' +
        [code, disc, comp].join(' ') +
        '，共 ' +
        n +
        ' 次观测。',
    )
  } else if (d.pair && hip !== 16244) {
    const [sep, diff] = d.pair
    add(
      '分开两束光',
      '依巴谷卫星在' +
        name +
        '测得两个分量，间隔 ' +
        sep +
        ' 角秒。' +
        (sep < 1
          ? '这样小的间距，肉眼只会看见一个光点。'
          : '从地面分辨这对星，空气的扰动也会影响观测。') +
        '两者在卫星测光波段相差 ' +
        diff +
        ' 星等。',
      hipSource + ' · H64、H66',
    )
  }
  if (d.sb && hip !== 27989 && !d.orbit && !study) {
    const what = d.sb.includes('2')
      ? '两套谱线交替分开、靠拢，记录了两颗星朝不同方向运动的过程。'
      : d.sb.includes('1')
        ? '光谱里只有一组明显的谱线，但它们会来回移动，暴露出另一颗星的引力。'
        : '把不同夜晚的光谱叠在一起，谱线位置的移动能揭示望远镜里难以分开的伴星。'
    add(
      '光谱中的伴星',
      '《亮星星表》将' +
        name +
        '列作分光双星。' +
        (d.sbDays ? '当时汇集的观测给出约 ' + span(d.sbDays) + ' 的轨道周期。' : '') +
        what,
      bsc + ' · n_RadVel、SB 注记',
    )
  }
  if (d.disk) {
    const [bib, size, band] = d.disk
    add(
      '量出星面的宽度',
      bib.slice(0, 4) +
        ' 年发表的测量给' +
        name +
        '的星面量出了约 ' +
        size +
        ' 毫角秒的角直径。' +
        (size > 10
          ? '它在天空里张开的角度相当可观，许多同样明亮的星看上去还不到它的十分之一宽。'
          : '若把一角秒平分成一千份，它在视野中只占其中约 ' +
            Number(size.toPrecision(2)) +
            ' 份。') +
        '计算时还要考虑星面边缘比中央暗的现象。',
      'JMMC 实测角直径表 II/345，HD ' + s.hd + '，LDdiam · ' + band + ' · ' + bib,
    )
  }
  if (d.spin && ![15404, 15444, 16244].includes(hip) && d.spin[0] >= 140) {
    const [speed, count] = d.spin
    add(
      '高速自转的痕迹',
      '自转星表汇集了' +
        name +
        '的 ' +
        count +
        ' 项测量，得到的自转速度投影约为每秒 ' +
        speed +
        ' 公里。' +
        (s.spect?.includes('n')
          ? '它的光谱分类里还带着一个小写的 n，指的就是模糊展宽的谱线。'
          : '从地球看，星面转向我们的那一侧和背离我们的那一侧，会把同一条谱线拉向不同方向。'),
      'Głębocki 与 Gnaciński（2005）III/244/mean · HD ' + s.hd,
    )
  }
  if (d.rv && sections.length < 3) {
    const [, n, rv] = d.rv
    const opposite = near.find((t) => {
      const v = records[t.hip ?? 0]?.rv?.[2]
      return v !== undefined && v * rv < 0 && Math.min(Math.abs(v), Math.abs(rv)) > 5
    })
    const other = opposite && records[opposite.hip!]?.rv
    const text =
      Math.abs(rv) < 4
        ? '在这批底片上，谱线偏移很小。这只说明它沿视线的运动不明显，横过天空的运动还得靠多年星图来量。'
        : '观测者找的是底片上暗线的位置。与实验室中的同一条线相比，它们偏向了' +
          (rv < 0 ? '蓝' : '红') +
          '端。'
    if (other) sources.add(rvSource(other))
    const direction = rv < 0 ? '接近' : '远离'
    const lead =
      other && opposite
        ? '在星图上，' +
          name +
          '和' +
          label(opposite) +
          '同在一片天区。把它们的光谱放在一起，一颗的暗线偏蓝，另一颗却偏红。威尔逊的星表记录了这两个相反的方向，' +
          name +
          '以每秒约 ' +
          Math.abs(rv) +
          ' 公里' +
          direction +
          '太阳，' +
          label(opposite) +
          '则以每秒约 ' +
          Math.abs(other[2]) +
          ' 公里' +
          (rv < 0 ? '远离' : '接近') +
          '太阳。'
        : '威尔逊在 1953 年出版的星表里，汇集了' +
          name +
          '的 ' +
          n +
          ' 张光谱底片所给出的结果。' +
          (rv
            ? '当时测得它沿视线以每秒约 ' +
              Math.abs(rv) +
              ' 公里的速度' +
              (rv < 0 ? '接近' : '远离') +
              '太阳。'
            : '当时测得的日心视向速度接近零。') +
          text
    add(other ? '两个方向的星光' : '玻璃底片里的运动', lead, rvSource(d.rv))
  }
  if (d.cannon && !study && sections.length < 3) {
    const prev = d.cannon.trim()
    const now = s.spect
    const match = near.find((t) => records[t.hip ?? 0]?.cannon === prev && t.spect !== now)
    const comparison = match
      ? '同一星区的' +
        label(match) +
        '也归在这一栏。后来两颗星的光谱又被细分，分别记作 ' +
        now +
        ' 与 ' +
        match.spect +
        '。'
      : now?.startsWith(prev)
        ? '在今天的星表里，这个记号仍保留在 ' +
          now +
          ' 里。把两个时代的记录并排读，就能认出同一条分类线索。'
        : '本地现代星表把它记作 ' +
          now +
          '。两份星表的分类精度和依据有差异，不能由此断定恒星在一百年间变了温度。'
    if (match && now && match.spect) sources.add('对照星 · Henry Draper Catalogue，HD ' + match.hd)
    add(
      '哈佛的分类底片',
      '二十世纪初，坎农和同事整理恒星光谱时，给' +
        name +
        '留下了 ' +
        prev +
        ' 的分类。' +
        (now && (!match || match.spect)
          ? comparison
          : '在哈佛的底片上，观测者要靠一条条暗线的相对强弱把它和旁边的光谱分开。'),
      hd,
    )
  }
  if (d.phot && sections.length < 2) {
    const [count, hi, lo, stable] = d.phot
    add(
      '卫星反复看了多少次',
      '依巴谷卫星为' +
        name +
        '留下 ' +
        count +
        ' 次测光。把这些读数按亮度排序，中间约九成落在卫星测光波段的 ' +
        hi +
        ' 到 ' +
        lo +
        ' 等之间。' +
        (stable
          ? '这批观测中，它被列作亮度稳定的星。'
          : '这个范围本身不能证明恒星有周期性变光，仍需按时间检查测光记录。'),
      hipSource + ' · H47、H49、H50、H52',
    )
  }
  for (const entry of history)
    sources.add('Verbunt 与 van Gent · J/A+A/' + entry.table + ' · ' + entry.no)
  const old = portraits[hip]
  const lead = study?.[0] || (old && !/光年|光在路上|星光只走|光在路上|光只走/.test(old) ? old : '')
  const intro = lead || sections.shift()?.text || ''
  if (old && lead === old)
    sources.add('观象星体小传 · 星名与位置见香港太空馆、HYG 4.1，延伸阅读见本地资料索引。')
  return {
    intro,
    sections,
    history,
    sources: [...sources],
    related: study && catalog.get('hip:' + study[3]),
  }
}
