<script setup lang="ts">
import Theatre from './Theatre.vue'
import Essays from './Essays.vue'
import { onStage } from '../render/stageClock'
import { computed, ref, onBeforeUnmount } from 'vue'
import { Body } from 'astronomy-engine'
import { topics, labs } from '../content/labs'
import {
  phase,
  localStamp,
  day,
  angle,
  dusk,
  separation,
  lightYears,
  pole,
  eclipse,
  eclipseFrame,
  lunarChord,
  marsSeries,
  orbit,
} from '../astro/labs'
import { eq, rad, starAt } from '../astro/sky'
import { bodies, apparent } from '../astro/bodies'
import { useViewStore } from '../stores/view'
import { label, tianjin, type Catalog } from '../domain/types'
const props = defineProps<{ id: string; catalog: Catalog; lab: boolean }>()
const v = useViewStore()
const town = ref(0)
const sites = [
  v.site.zone === 'Asia/Shanghai' || props.id === 'scale' ? v.site : tianjin,
  { ...tianjin, name: '上海', latDeg: 31.23, lonDegEast: 121.47 },
  { ...tianjin, name: '成都', latDeg: 30.66, lonDegEast: 104.06 },
]
const site = computed(() => sites[town.value])

const entry = computed(() => (props.lab ? labs : topics).find((x) => x[0] === props.id)!)
const find = (hip: number) => props.catalog.stars.find((s) => s.hip === hip)!
const altair = find(97649),
  vega = find(91262),
  antares = find(80763),
  betel = find(27989)
const dir = (s: typeof altair) => eq(s.raDeg, s.decDeg)
const gap = angle(dir(altair), dir(vega)) * rad
const ly = (s: typeof altair) => lightYears(s)!
const progress = ref(50),
  space = ref(false),
  variant = ref(false)
const p = computed(() => progress.value / 100)
const mars = computed(marsSeries)
const row = computed(() => mars.value.rows[Math.round(p.value * 210)])
const xy = (r: { x: number; y: number }) => [550 - (r.x - 98) * 16, 324 - r.y * 60]
const marsOrbit = computed(() => [orbit(Body.Earth, row.value.t), orbit(Body.Mars, row.value.t)])
const month = computed(() => Math.round(p.value * 4) + 6)
const season = computed(() => [6, 7, 8, 9, 10].map((m) => dusk(antares, m, site.value)))
const fire = computed(() => season.value[month.value - 6])
const seasonStart = computed(() => Date.UTC(2026, variant.value ? 5 : 11, 21, 10))
const hours = computed(() =>
  [betel, antares].map((s) =>
    Array.from(
      { length: 121 },
      (_, i) => starAt(s, seasonStart.value + (i * day) / 240, site.value).altDeg,
    ),
  ),
)
const hourIndex = computed(() => Math.round(p.value * 120))
const epoch = computed(() => Math.round(1000 + 3000 * p.value))
const north = computed(() => pole(epoch.value))
const polarPath = Array.from({ length: 61 }, (_, i) => pole(1000 + 50 * i))
const moonTime = computed(() => v.utcMs + (p.value - 0.5) * 30 * day)
const experiment = ref(false),
  inclination = ref(5.14),
  distance = ref(384400),
  guides = ref(true),
  plot = ref(false)
const playing = ref(false),
  rate = ref(1)
const lunar = computed(() => {
  if (!experiment.value) return phase(moonTime.value)
  const r = p.value * Math.PI * 2
  return { r, fraction: (1 - Math.cos(r) * Math.cos(inclination.value * rad)) / 2 }
})
const phaseName = computed(
  () =>
    ['新月', '娥眉月', '上弦', '盈凸月', '满月', '亏凸月', '下弦', '残月'][
      Math.round((lunar.value.r / Math.PI) * 4) % 8
    ],
)
const shift = computed(() =>
  Math.abs(384400 * Math.sin(inclination.value * rad) * Math.cos(lunar.value.r)),
)
const separationKm = computed(() => Math.hypot(shift.value, 384400 * Math.sin(lunar.value.r)))
// Cross-section normal to incident sunlight. Both radii and offsets use kilometres.
const axisScale = computed(() => 42 / Math.max(42000, separationKm.value + 6500))
const axisY = computed(
  () => 54 + 384400 * Math.sin(inclination.value * rad) * Math.cos(lunar.value.r) * axisScale.value,
)
const axisX = computed(() => 77 + 384400 * Math.sin(lunar.value.r) * axisScale.value)
const drag = (p: number) => {
  space.value = true
  experiment.value = true
  playing.value = false
  progress.value = p * 100
}
let lastFrame = 0
const off = onStage((t) => {
  const dt = Math.min(80, t - lastFrame)
  lastFrame = t
  if (playing.value) {
    progress.value = Math.min(100, progress.value + dt * 0.005 * rate.value)
    if (progress.value >= 100) playing.value = false
  }
})
onBeforeUnmount(off)
function play() {
  if (progress.value >= 100) progress.value = 0
  playing.value = !playing.value
}
const moonPath = computed(() => {
  const { r, fraction } = lunar.value
  const side = r < Math.PI ? 1 : 0
  return (
    'M0 -110A110 110 0 0 ' +
    side +
    ' 0 110 A' +
    Math.max(0.001, Math.abs(110 * (1 - 2 * fraction))) +
    ' 110 0 0 ' +
    (fraction < 0.5 ? 1 - side : side) +
    ' 0 -110Z'
  )
})
const event = computed(() => eclipse(variant.value, site.value))
const fraction = computed(() => p.value * 2 - 1)
const moment = computed(() => eclipseFrame(variant.value, event.value, fraction.value, site.value))
const obscurer = computed(() => {
  const q = fraction.value
  if (variant.value) {
    const cut = lunarChord(event.value.total, q)
    return [cut.x, cut.y, cut.shadow]
  }
  // Equal apparent disks, calibrated to the calculated obscuration at maximum.
  let a = 0,
    b = 1
  for (let i = 0; i < 24; i++) {
    const r = (a + b) / 2
    if ((2 * (Math.acos(r) - r * Math.sqrt(1 - r * r))) / Math.PI > event.value.depth) a = r
    else b = r
  }
  return [q * 160 * Math.sqrt(1 - a * a), a * 160]
})
const first = ref(3),
  second = ref(6)
const pair = computed(() =>
  [bodies[first.value], bodies[second.value]].map((b) => ({
    b,
    value: variant.value ? (apparent(b, v.utcMs, site.value)?.km ?? 0) : b.diameter,
  })),
)
const biggest = computed(() => Math.max(1, ...pair.value.map((x) => x.value)))
const hue = ['#9cddd7', '#efba73']
const peakAt = ref(0.55)
const glow = computed(
  () =>
    0.12 +
    0.8 * p.value -
    (variant.value ? 0 : 0.54 * Math.exp(-(((p.value - peakAt.value) / 0.12) ** 2))),
)
const theatreMode = computed(() =>
  ['phase', 'eclipse', 'pole', 'mars', 'scale', 'altair-vega'].includes(props.id),
)
const scene = computed(() => {
  const base = { id: props.id, p: p.value, variant: variant.value, guides: guides.value }
  switch (props.id) {
    case 'phase':
      return {
        ...base,
        angle: lunar.value.r,
        inclination: experiment.value ? inclination.value : 5.14,
      }
    case 'eclipse':
      return { ...base, inclination: 0, distance: distance.value }
    case 'scale':
      return {
        ...base,
        pair: [first.value, second.value],
        ratios: pair.value.map((a) =>
          space.value ? Math.sqrt(a.value / biggest.value) : a.value / biggest.value,
        ),
      }
    case 'altair-vega':
      return {
        ...base,
        angle: gap,
        ratios: [ly(altair), ly(vega)].map((n) => n / Math.max(ly(altair), ly(vega))),
        p: space.value ? p.value : 0,
      }
    case 'mars':
      return { ...base, orbit: marsOrbit.value }
    default:
      return base
  }
})
const lunarSize = computed(() => 3475 / distance.value / (1391400 / 149597871))
function view(i: number) {
  space.value = !!i
  if (props.id === 'phase') {
    if (i && !experiment.value) progress.value = (lunar.value.r * 50) / Math.PI
    if (!i) progress.value = 50
    experiment.value = !!i
  }
  if (props.id === 'eclipse' && i) {
    playing.value = false
    variant.value = false
    progress.value = 50
  }
  if (props.id === 'altair-vega') {
    playing.value = false
    progress.value = i ? 100 : 0
  }
}
const views: Record<string, string[]> = {
  'altair-vega': ['地球视角', '空间距离'],
  phase: ['星历日期', '自由实验'],
  eclipse: ['当地食程', '全食与环食'],
  mars: ['恒星背景', '日心视角'],
  pole: ['天极轨迹', '角距变化'],
  scale: ['线性比例', '平方根压缩'],
}
</script>
<template>
  <div class="lab">
    <section class="copy">
      <small>{{ lab ? '时空　/　天文实验' : '天象志　/　星与人' }}</small>
      <h1>{{ entry[1] }}</h1>
      <h3>{{ entry[2] }}</h3>
      <p>{{ entry[3] }}</p>
      <div class="switch" v-if="views[id]">
        <button
          v-for="(txt, i) in views[id]"
          :key="txt"
          :aria-pressed="space === !!i"
          @click="view(i)"
        >
          {{ txt }}
        </button>
      </div>
      <div v-if="['eclipse', 'double-dawn', 'shen-shang', 'scale'].includes(id)" class="switch">
        <button
          v-for="(txt, i) in id === 'eclipse'
            ? ['日食', '月食']
            : id === 'scale'
              ? ['直径', '观测距离']
              : id === 'shen-shang'
                ? ['冬至前后', '夏至前后']
                : ['前 899 年方案', '无遮挡对照']"
          :key="txt"
          :aria-pressed="variant === !!i"
          @click="
            () => {
              variant = !!i
              if (id === 'eclipse') space = false
            }
          "
        >
          {{ txt }}
        </button>
      </div>
      <div v-if="id === 'scale'">
        <select aria-label="天体甲" v-model.number="first">
          <option v-for="(b, i) in bodies" :key="i" :value="i">{{ b.name }}</option>
        </select>
        <select aria-label="天体乙" v-model.number="second">
          <option v-for="(b, i) in bodies" :key="i" :value="i">{{ b.name }}</option>
        </select>
      </div>
      <div v-if="id === 'scale'" class="options">
        <button
          @click="
            () => {
              first = 0
              second = 4
            }
          "
        >
          太阳和月球</button
        ><button
          @click="
            () => {
              first = 3
              second = 6
            }
          "
        >
          地球和木星
        </button>
      </div>
      <div v-if="id === 'eclipse' && !space" class="switch">
        <button v-for="(s, i) in sites" :key="i" @click="town = i" :aria-pressed="i === town">
          {{ s.name }}
        </button>
      </div>
      <Essays :id="id" :history="!lab" />
      <small
        v-if="
          site.name !== v.site.name &&
          id !== 'eclipse' &&
          ['eclipse', 'flow-fire', 'shen-shang'].includes(id)
        "
        >本案例使用天津 UTC+8 参考条件</small
      >
    </section>
    <section class="stage">
      <div v-if="theatreMode || id === 'shen-shang' || id === 'flow-fire'" class="stage-nav">
        <button @click="plot = false" :aria-pressed="!plot">
          {{ theatreMode ? '立体演示' : '观测实景' }}
        </button>
        <button @click="plot = true" :aria-pressed="plot">
          {{ id === 'phase' || id === 'eclipse' ? '观测窗口' : '测量图' }}
        </button>
        <button
          v-if="!plot && theatreMode && id !== 'scale'"
          @click="guides = !guides"
          :aria-pressed="guides"
        >
          {{ guides ? '隐藏辅助线' : '显示辅助线' }}
        </button>
      </div>
      <div class="presentation" :class="{ landscape: !theatreMode }">
        <Theatre v-if="theatreMode && !plot" :state="scene" @move="drag" />
        <svg
          v-if="id === 'phase' && experiment && !plot && guides"
          class="cross-section"
          viewBox="0 0 154 130"
          role="img"
          aria-label="沿阳光方向看地月投影，中心距与球径同比例"
        >
          <circle cx="77" cy="54" r="42" fill="none" stroke="#94aaba44" stroke-dasharray="2 4" />
          <path d="M18 54H136M77 8V100" stroke="#94aaba55" />
          <line x1="77" y1="54" :x2="axisX" :y2="axisY" stroke="#efd49f" />
          <circle
            cx="77"
            cy="54"
            :r="6371 * axisScale"
            fill="#68beec"
            stroke="#79d3ef"
            stroke-width=".5"
          />
          <circle
            :cx="axisX"
            :cy="axisY"
            :r="1737.5 * axisScale"
            fill="#ffe8bc"
            stroke="#ffe8bc"
            stroke-width=".6"
          />
          <text x="77" y="116" text-anchor="middle">沿阳光看 · 地月同比例</text>
        </svg>
        <div
          v-if="!theatreMode && !plot"
          class="vista"
          :class="id"
          :style="{
            '--light': id === 'double-dawn' ? Math.max(0, glow) : id === 'flow-fire' ? 0.27 : 0.035,
            '--month': month,
          }"
        >
          <div v-if="id === 'double-dawn'" class="sun" :style="{ top: 89 - p * 63 + '%' }">
            <i v-if="!variant" :style="{ left: (p - peakAt) * 580 + '%' }"></i>
          </div>
          <template v-if="id === 'flow-fire'">
            <template v-for="(point, i) in season" :key="i">
              <span
                v-if="point"
                class="spark"
                :class="{ faint: month !== i + 6 }"
                :style="{
                  left: 12 + (point.azDeg - 120) * 0.46 + '%',
                  bottom: 23 + point.altDeg * 1.7 + '%',
                }"
                >{{ i + 6 }}月</span
              >
            </template>
          </template>
          <template v-if="id === 'shen-shang'">
            <span
              v-for="(h, i) in hours"
              :key="i"
              class="spark"
              :style="{
                left: (i ? 72 : 26) + '%',
                bottom: 23 + h[hourIndex] * 0.83 + '%',
                color: hue[i],
                opacity: h[hourIndex] > 0 ? 1 : 0,
              }"
              >{{ i ? '心宿二' : '参宿四' }}</span
            >
          </template>
          <div class="hills"></div>
          <small>{{
            id === 'flow-fire'
              ? '大火西行　／　暮光中的心宿二'
              : id === 'shen-shang'
                ? '两颗星的升落　／　高度对比'
                : variant
                  ? '无遮挡的清晨'
                  : p < peakAt - 0.1
                    ? '第一次曙光'
                    : p < peakAt + 0.1
                      ? '月影经过'
                      : '天色重明'
          }}</small>
        </div>
        <svg
          v-if="theatreMode || plot"
          :class="{ inset: theatreMode && !plot }"
          viewBox="0 0 600 390"
          role="img"
          :aria-label="entry[1] + '观测图'"
        >
          <defs>
            <radialGradient id="pearl" cx=".36" cy=".28" r=".75">
              <stop stop-color="#fff7e4" />
              <stop offset="1" stop-color="#a29986" />
            </radialGradient>
            <radialGradient id="solar">
              <stop stop-color="#fffad8" />
              <stop offset="1" stop-color="#ffad57" />
            </radialGradient>
            <clipPath id="disk"><circle r="80" /></clipPath>
          </defs>
          <g v-if="id === 'flow-fire'">
            <path
              d="M30 280H570 M30 200H570 M30 120H570"
              stroke="#a7cede44"
              stroke-dasharray="3 5"
            />
            <text x="30" y="306">东</text>
            <text x="290" y="306">南</text>
            <text x="550" y="306">西</text>
            <text x="32" y="268">地平</text>
            <g v-for="(a, i) in season" :key="i">
              <g
                v-if="a"
                :transform="
                  'translate(' + (300 + (a.azDeg - 180) * 2.8) + ' ' + (280 - a.altDeg * 6) + ')'
                "
                :opacity="month === i + 6 ? 1 : 0.48"
              >
                <circle :r="month === i + 6 ? 8 : 4" fill="#f2a573" />
                <text y="-18" text-anchor="middle">{{ i + 6 }} 月</text>
              </g>
            </g>
          </g>
          <g v-if="id === 'shen-shang'">
            <path d="M40 190H560" stroke="#c4ddec66" />
            <text x="37" y="181">地平</text>
            <g v-for="(values, j) in hours" :key="j">
              <polyline
                :points="values.map((a, i) => [40 + (520 * i) / 120, 190 - a * 2]).join(' ')"
                fill="none"
                :stroke="hue[j]"
                stroke-width="2"
              />
              <circle :cx="40 + p * 520" :cy="190 - values[hourIndex] * 2" r="6" :fill="hue[j]" />
            </g>
            <path :d="'M' + (40 + p * 520) + ' 12v344'" stroke="#e4eaf374" />
            <text
              v-for="(s, i) in ['18:00', '21:00', '00:00', '03:00', '06:00']"
              :key="i"
              :x="22 + 130 * i"
              y="383"
            >
              {{ s }}
            </text>
          </g>
          <g v-if="id === 'altair-vega'">
            <g transform="translate(95 339)">
              <circle r="10" fill="#82cce6" />
              <text y="32">地球</text>
              <g
                v-for="(s, i) in [altair, vega]"
                :key="i"
                :transform="'rotate(' + (28 + (i * gap) / rad) + ')'"
              >
                <path
                  :d="'M0 0V-' + (space ? 270 + (ly(s) * 13 - 270) * p : 270)"
                  stroke="#ddbd8791"
                  stroke-dasharray="4 6"
                />
                <circle :cy="space ? -270 - (ly(s) * 13 - 270) * p : -270" r="6" :fill="hue[i]" />
                <text
                  :transform="
                    'translate(0 ' +
                    (space ? -270 - (ly(s) * 13 - 270) * p : -270) +
                    ') rotate(' +
                    (-28 - (i * gap) / rad) +
                    ')'
                  "
                  x="18"
                >
                  {{ label(s) }} · {{ ly(s).toFixed(1) }} 光年
                </text>
              </g>
              <line
                v-if="space"
                :x1="(270 + (ly(altair) * 13 - 270) * p) * Math.sin(28 * rad)"
                :y1="-(270 + (ly(altair) * 13 - 270) * p) * Math.cos(28 * rad)"
                :x2="(270 + (ly(vega) * 13 - 270) * p) * Math.sin(28 * rad + gap)"
                :y2="-(270 + (ly(vega) * 13 - 270) * p) * Math.cos(28 * rad + gap)"
                stroke="#d6edff"
              />
            </g>
          </g>
          <g v-if="id === 'mars'">
            <template v-if="!space">
              <circle
                v-for="n in 85"
                :key="n"
                :cx="25 + ((n * 179) % 550)"
                :cy="25 + ((n * 221) % 320)"
                r="1.2"
                fill="#aabeda"
              />
              <polyline
                :points="mars.rows.map(xy).join(' ')"
                stroke="#d3926b"
                fill="none"
                stroke-width="1.6"
              />
              <g v-for="s in mars.stops" :key="s.t" :transform="'translate(' + xy(s) + ')'">
                <circle r="10" stroke="#ffe2b1" fill="none" />
                <text x="-37" y="-22">留 · {{ localStamp(s.t).slice(5, 10) }}</text>
              </g>
              <circle :cx="xy(row)[0]" :cy="xy(row)[1]" r="7" fill="#ff9969" />
              <text x="34" y="370">← 东　地心黄经与黄纬，纵向放大</text>
            </template>
            <template v-else>
              <circle cx="300" cy="195" r="14" fill="url(#solar)" />
              <line
                :x1="marsOrbit[0][0]"
                :y1="marsOrbit[0][1]"
                :x2="marsOrbit[1][0]"
                :y2="marsOrbit[1][1]"
                stroke="#e9cc99"
                stroke-dasharray="4 4"
              />
              <g v-for="(r, i) in marsOrbit" :key="i">
                <circle
                  cx="300"
                  cy="195"
                  :r="Math.hypot(r[0] - 300, r[1] - 195)"
                  stroke="#aabeda55"
                  fill="none"
                />
                <circle :cx="r[0]" :cy="r[1]" r="7" :fill="hue[i]" />
                <text :x="r[0] + 12" :y="r[1]">{{ i ? '火星' : '地球' }}</text>
              </g>
              <text x="30" y="381">黄道面投影 · 圆圈标记当日向径，天体放大</text>
            </template>
          </g>
          <g v-if="id === 'pole'">
            <template v-if="!space">
              <g transform="translate(375 190)">
                <circle v-for="i in 3" :key="i" :r="i * 85" stroke="#a3b8cf40" fill="none" />
                <polyline
                  :points="polarPath.map((a) => [a[0] * 980, -a[1] * 980]).join(' ')"
                  stroke="#87d2ca"
                  fill="none"
                />
                <circle :cx="north[0] * 980" :cy="-north[1] * 980" r="6" fill="#87d2ca" />
                <text :x="north[0] * 980 - 32" :y="-north[1] * 980 + 35">北天极</text>
                <circle
                  :cx="dir(find(11767))[0] * 980"
                  :cy="-dir(find(11767))[1] * 980"
                  r="5"
                  fill="#ffd897"
                />
                <text x="-19" y="-35">北极星</text>
              </g>
            </template>
            <template v-else>
              <path d="M45 48V330H560" fill="none" stroke="#e7f0ff55" />
              <polyline
                :points="
                  polarPath
                    .map((a, i) => [45 + 8.5 * i, 330 - 21 * angle(a, dir(find(11767)))])
                    .join(' ')
                "
                stroke="#87d2ca"
                fill="none"
              />
              <circle
                :cx="45 + 510 * p"
                :cy="330 - 21 * angle(north, dir(find(11767)))"
                r="6"
                fill="#ecca8a"
              />
              <text x="45" y="30">北极星距天极</text>
              <text x="35" y="362">1000 年</text>
              <text x="500" y="362">4000 年</text>
            </template>
          </g>

          <g v-if="id === 'phase'">
            <g transform="translate(300 176) scale(1.32)">
              <defs>
                <clipPath id="litmoon"><path :d="moonPath" /></clipPath>
              </defs>
              <circle r="110" fill="#091524" stroke="#61778a" />
              <image
                href="/media/lab/moon.jpg"
                x="-220"
                y="-110"
                width="440"
                height="220"
                clip-path="url(#litmoon)"
              />
            </g>
            <text x="300" y="371" text-anchor="middle">{{ phaseName }}　·　地球视角</text>
          </g>
          <g v-if="id === 'eclipse'">
            <g transform="translate(300 184) scale(1.8)">
              <circle r="80" :fill="variant ? 'url(#pearl)' : 'url(#solar)'" />
              <g clip-path="url(#disk)">
                <image
                  v-if="variant"
                  href="/media/lab/moon.jpg"
                  x="-160"
                  y="-80"
                  width="320"
                  height="160"
                />
                <circle
                  :cx="space ? 0 : obscurer[0]"
                  :cy="space ? 0 : obscurer[1]"
                  :r="space ? 80 * lunarSize : variant ? obscurer[2] : 80"
                  :fill="variant ? '#602419cc' : '#08101a'"
                />
              </g>
            </g>
            <text x="300" y="370" text-anchor="middle">
              {{
                space
                  ? lunarSize >= 1
                    ? '日全食'
                    : '日环食'
                  : variant
                    ? '月球进入地影'
                    : '当地太阳视圆面'
              }}
            </text>
          </g>
          <g v-if="id === 'scale'">
            <g
              v-for="({ b, value }, i) in pair"
              :key="i"
              :transform="'translate(' + (150 + 300 * i) + ' 163)'"
            >
              <circle
                v-if="!variant"
                :r="113 * (space ? Math.sqrt(value / biggest) : value / biggest)"
                :fill="b.color"
              />
              <rect
                v-else
                x="-105"
                :y="105 - 205 * (space ? Math.sqrt(value / biggest) : value / biggest)"
                :height="205 * (space ? Math.sqrt(value / biggest) : value / biggest)"
                width="210"
                :fill="b.color"
              />
              <text text-anchor="middle" y="152">{{ b.name }}</text>
              <text text-anchor="middle" y="183">
                {{ Math.round(value).toLocaleString('en-US') }} km
              </text>
            </g>
          </g>
        </svg>
      </div>
      <div v-if="id === 'phase'" class="options">
        <template v-if="experiment">
          <span
            >{{
              !plot && guides ? '左上蓝点为地球，金点为月球。' : ''
            }}按平均地月距离计算偏移。</span
          >
          <label
            >轨道倾角　{{ inclination.toFixed(2) }}°
            <input type="range" min="0" max="10" step=".01" v-model.number="inclination"
          /></label>
          <button
            @click="
              () => {
                playing = false
                inclination = 0
                progress = 0
              }
            "
          >
            共面新月</button
          ><button
            @click="
              () => {
                playing = false
                inclination = 5.14
                progress = 0
              }
            "
          >
            倾斜新月
          </button>
          <span
            >{{
              separationKm < 8050
                ? Math.cos(lunar.r) > 0
                  ? '月影接近地球'
                  : '月球接近地影'
                : '影轴错开'
            }}
            · {{ Math.round(separationKm).toLocaleString() }} km</span
          >
        </template>
        <span v-else>拖动月球进入自由实验。金线指向阳光传播方向，蓝色锥体标出背光区。</span>
      </div>
      <div v-if="id === 'eclipse' && space" class="options">
        <label
          >地月距离　{{ distance.toLocaleString() }} km
          <input type="range" min="356000" max="407000" step="100" v-model.number="distance"
        /></label>
        <span
          >同心时月面与日面直径比 {{ lunarSize.toFixed(3) }}　{{
            lunarSize >= 1 ? '全食' : '环食'
          }}</span
        >
      </div>
      <div v-if="id === 'double-dawn' && !variant" class="options">
        <label
          >食甚相对时机　<input
            type="range"
            min=".06"
            step=".01"
            max=".85"
            v-model.number="peakAt" /></label
        ><button @click="peakAt = 0.1">提前</button><button @click="peakAt = 0.55">日出附近</button>
      </div>
      <div class="experiment-note" v-if="id === 'scale'">
        <template v-if="variant">{{
          pair
            .map(
              (a) =>
                a.b.name +
                '　' +
                (a.value > 0
                  ? (((2 * Math.asin(a.b.diameter / 2 / a.value)) / rad) * 60).toFixed(2) + '′'
                  : '观测起点'),
            )
            .join('　／　')
        }}</template>
        <template v-else
          >直径之比　{{ (pair[0].value / pair[1].value).toPrecision(4) }}　·　同一比例下，体积之比约
          {{ Math.pow(pair[0].value / pair[1].value, 3).toPrecision(4) }}</template
        >
      </div>
      <div class="signal">
        <template v-if="id === 'flow-fire'"
          >{{ site.name }} · 太阳高度 −6°　{{
            fire
              ? localStamp(fire.t) +
                '　方位 ' +
                fire.azDeg.toFixed(1) +
                '°　高度 ' +
                fire.altDeg.toFixed(1) +
                '°'
              : '无相应暮光'
          }}</template
        >
        <template v-if="id === 'shen-shang'"
          >{{ site.name }} {{ localStamp(seasonStart + (hourIndex * day) / 240) }}　<span
            v-for="(a, i) in hours"
            :key="i"
            :style="{ color: hue[i] }"
            >{{ i ? '心宿二' : '参宿四' }} {{ a[hourIndex].toFixed(1) }}°
            {{ a[hourIndex] > 0 ? '地平上' : '地平下' }}　</span
          ></template
        >
        <template v-if="id === 'mars'"
          >{{ localStamp(row.t).slice(0, 10) }}　黄经 {{ row.x.toFixed(1) }}°　{{
            row.t >= mars.stops[0].t && row.t <= mars.stops[1].t ? '逆行' : '顺行'
          }}
          · 留点按日采样</template
        >
        <template v-if="id === 'pole'"
          >公元 {{ epoch }} 年　北极星距天极约
          {{ angle(north, dir(find(11767))).toFixed(2) }}°</template
        >
        <template v-if="id === 'altair-vega'">{{
          space
            ? (p < 0.999 ? '正在展开远近　·　' : '') +
              '实际空间间隔约 ' +
              separation(altair, vega)?.toFixed(1) +
              ' 光年'
            : '天空角距 ' + (gap / rad).toFixed(1) + '° · 等半径投影'
        }}</template>
        <template v-if="id === 'double-dawn'">留意日出与食甚的先后顺序</template>
        <template v-if="id === 'scale'"
          ><div>
            {{
              pair
                .map((a) => a.b.name + '　' + Math.round(a.value).toLocaleString() + ' km')
                .join('　　　')
            }}
          </div>
          {{ space ? '平方根压缩，便于辨认小值' : '同一线性尺度' }}　{{
            variant ? site.name + ' · ' + localStamp(v.utcMs) : '平均直径'
          }}</template
        >
        <template v-if="id === 'phase'"
          >{{ experiment ? '自定相位' : localStamp(moonTime) }}　{{ phaseName }} · 亮面约
          {{ (lunar.fraction * 100).toFixed(1) }}%</template
        >
        <template v-if="id === 'eclipse' && space"
          >日月视圆面中心重合 · 调整距离查看日面边缘</template
        >
        <template v-if="id === 'eclipse' && !space"
          >{{ site.name }}　{{ localStamp(moment.t) }}　{{
            moment.alt < 0 ? '地平下不可见' : '高度 ' + moment.alt.toFixed(1) + '°'
          }}　{{
            variant ? (Math.abs(fraction) <= event.total ? '全食' : '偏食') : '日偏食'
          }}</template
        >
      </div>
      <div
        class="playback"
        v-if="id !== 'scale' && !(id === 'eclipse' && space) && !(id === 'altair-vega' && !space)"
      >
        <button @click="play">{{ playing ? '暂停' : '播放' }}</button>
        <input
          type="range"
          min="0"
          max="100"
          :step="id === 'flow-fire' ? 25 : 0.1"
          v-model.number="progress"
          @input="playing = false"
          aria-label="实验进度"
        />
        <button @click="rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1">{{ rate }}×</button>
        <button
          @click="
            () => {
              progress = 0
              playing = false
            }
          "
        >
          重来
        </button>
      </div>
      <div v-if="id === 'eclipse' && !space" class="switch ends">
        <button
          v-for="(t, i) in [event.start, event.peak, event.end]"
          :key="i"
          @click="
            () => {
              playing = false
              progress = i * 50
            }
          "
        >
          {{ ['初亏', '食甚', '复圆'][i] }} {{ localStamp(t).slice(11) }}
        </button>
      </div>
      <small v-else-if="!experiment && ['phase', 'flow-fire', 'shen-shang', 'scale'].includes(id)"
        >UTC+8　·　{{ id === 'phase' ? '以观测时刻为中心，前后各 15 天' : '现代观测条件' }}</small
      >
    </section>
  </div>
</template>
<style scoped>
.lab {
  display: grid;
  grid-template-columns: minmax(0, 34fr) minmax(0, 60fr);
  gap: 5%;
  align-items: center;
  min-height: 100%;
  padding: 10vh max(4.5vw, calc(50vw - 868px)) 5vh;
}
h1 {
  font-size: clamp(33px, 3.4vw, 60px);
  margin: 24px 0;
}
h3 {
  font: 20px/1.5 var(--song);
  color: var(--gold);
}
p {
  font-size: 15px;
  line-height: 2.1;
  margin: 20px 0 25px;
}
small {
  display: block;
  line-height: 1.8;
  margin-top: 18px;
}
svg {
  width: 100%;
  max-height: 59vh;
  overflow: visible;
}
text {
  fill: #c4d3de;
  font-size: 13px;
}
.signal {
  color: #c0dfd9;
  line-height: 2;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
input {
  width: 100%;
  margin: 20px 0 0;
  cursor: ew-resize;
}
.ends {
  justify-content: space-between;
}
.switch {
  margin: 12px 0;
}
select {
  border: 1px solid var(--edge);
  color: var(--paper);
  background: #0b1828;
  padding: 8px 18px;
  margin-right: 12px;
}

.copy {
  max-height: 83vh;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #ebcb9455 transparent;
  padding: 0 1.3vw 16px 0;
}
.stage {
  min-width: 0;
}
.stage-nav,
.options,
.playback {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
.stage-nav {
  border-bottom: 1px solid var(--edge);
  padding-bottom: 12px;
  letter-spacing: 0.1em;
}
.stage-nav button:last-child {
  margin-left: auto;
  color: #9fbbcb;
  font-size: 13px;
}
.presentation {
  position: relative;
  overflow: hidden;
  background: radial-gradient(ellipse at 49% 45%, #10294088, transparent 73%);
}
.presentation > svg {
  display: block;
  max-height: 51vh;
}
.presentation .cross-section {
  position: absolute;
  inset: 3% auto auto 0;
  width: 23%;
  max-height: 42%;
  height: auto;
  pointer-events: none;
  background: #06121ec4;
  border-radius: 8px;
}
.cross-section text {
  font-size: 11px;
}
.presentation .inset {
  position: absolute;
  right: 0;
  top: 3%;
  width: 29%;
  height: auto;
  pointer-events: none;
  background: #06121ed9;
  border: 1px solid #97afc833;
  border-radius: 8px;
  padding: 5px;
}
.inset text {
  font-size: 23px;
}
.playback {
  flex-wrap: nowrap;
  border-top: 1px solid var(--edge);
  padding: 15px 0 0;
}
.playback button {
  flex: none;
  padding: 3px;
  color: var(--gold);
  min-width: 2.7em;
}
.playback input,
.options input {
  margin: 0;
  min-width: 0;
}
.options {
  font-size: 13px;
  line-height: 1.85;
  color: #becfe0;
  margin: 10px 0;
  gap: 12px;
}
.options input {
  max-width: 128px;
  vertical-align: middle;
}
.options button {
  color: #efd3a8;
}
.signal {
  padding: 8px 0;
  min-height: 2.3em;
  font-size: 14px;
}
.experiment-note {
  color: var(--gold);
  text-align: center;
  margin-top: 10px;
}
.stage small {
  margin-top: 8px;
}
@media (max-height: 780px) {
  .presentation > svg,
  .presentation .theatre {
    height: 45vh;
  }
  .presentation svg.inset {
    height: auto;
  }
  .stage-nav {
    padding-bottom: 6px;
  }
  .options {
    margin: 5px 0;
  }
}

.vista {
  position: relative;
  height: 48vh;
  overflow: hidden;
  background:
    linear-gradient(0deg, #f4a76b8c, transparent 52%),
    url('/media/dust.webp') center 42% / cover;
  border-radius: 4px;
}
.vista::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(#3f7caa, #ffc59d 70%, #ec8c4e);
  opacity: var(--light);
}
.vista .hills {
  position: absolute;
  inset: auto 0 0;
  height: 30%;
  background: url('/media/summit1.jpg') 50% 28%/100% auto;
  clip-path: polygon(
    0 12%,
    8% 17%,
    15% 11%,
    33% 22%,
    45% 19%,
    59% 29%,
    76% 13%,
    82% 16%,
    93% 7%,
    100% 12%,
    100% 100%,
    0 100%
  );
  filter: brightness(calc(0.24 + var(--light) * 0.61)) saturate(0.65);
}
.vista small {
  position: absolute;
  left: 4%;
  bottom: 6%;
  z-index: 1;
  color: white;
  text-shadow: 0 2px 3px black;
}
.sun {
  width: 15%;
  aspect-ratio: 1;
  position: absolute;
  border-radius: 50%;
  background: #fff5ce;
  box-shadow: 0 0 45px 20px #ffb14d91;
  left: 42%;
  overflow: hidden;
}
.sun i {
  position: absolute;
  background: #101726;
  width: 98%;
  height: 98%;
  border-radius: 50%;
  top: 1%;
}
.spark {
  position: absolute;
  color: #ffd192;
  transition: opacity 0.45s;
  white-space: nowrap;
  text-shadow: 0 1px 6px #03142b;
}
.spark::before {
  content: '';
  display: block;
  width: 7px;
  height: 7px;
  background: white;
  border-radius: 50%;
  box-shadow:
    0 0 12px 5px currentColor,
    0 0 25px 8px currentColor;
  margin: 0 auto 14px;
}
.faint {
  opacity: 0.42;
}
.presentation .inset {
  width: 23%;
  top: 1%;
}
.copy .switch button {
  padding: 6px 0;
}
.presentation .inset {
  background: #051321e6;
}
.presentation:has(.theatre) .inset {
  max-width: 180px;
}
@media (max-width: 760px) {
  .lab {
    grid-template-columns: 1fr;
    align-items: start;
    gap: 18px;
    padding: 9vh 16px 4vh;
  }
  .lab h1 {
    margin: 12px 0;
    font-size: 34px;
  }
  .lab p {
    margin: 12px 0 16px;
    line-height: 1.8;
  }
  .lab svg {
    max-height: 38vh;
  }
}
</style>
