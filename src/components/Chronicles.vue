<script setup lang="ts">
import { onStage } from '../render/stageClock'
import Theatre from './Theatre.vue'
import HalleyArchive from './HalleyArchive.vue'
import Essays from './Essays.vue'
import { ref, computed, onBeforeUnmount } from 'vue'
import { muye, returns } from '../content/history'
import { clamp } from '../domain/types'
const props = defineProps<{ id: string }>()
const clue = ref(-1),
  candidate = ref(0),
  dawn = ref(false),
  light = ref(38)
const exhibit = ref(0)
const inscription = ref(0)
const passages = [
  ['甲子朝', '右起第一列。甲子是日名，朝是清晨。记下这一天，再往左读。'],
  ['辛未', '第二列末尾。最近的辛未在甲子七天后，叙事从战场转向王的赏赐。'],
]
const choice = computed(() => muye.cases[candidate.value])
const index = ref(0),
  stage = ref(0)
const passage = computed(() => returns[index.value])
const playing = ref(false),
  chart = ref(false)
const archive = ref(false)
const markers = computed(() =>
  !archive.value
    ? ['接近', '近日点', '远离']
    : [
        ['危宿', '彗尾分岔', '张宿'],
        ['仰望', '彗星', '王座'],
        ['接近', '最近点', '远离'],
      ][index.value],
)
function chooseYear(i: number) {
  index.value = i
  archive.value = true
  playing.value = false
  stage.value = -100
}
function toggleArchive() {
  archive.value = !archive.value
  chart.value = false
  playing.value = false
  stage.value = archive.value ? -100 : 0
}
function play() {
  if (stage.value >= 100) stage.value = -100
  playing.value = !playing.value
}
let then = 0
const off = onStage((t) => {
  const dt = Math.min(t - then, 80)
  then = t
  if (playing.value) {
    stage.value = Math.min(100, stage.value + dt * 0.011)
    if (stage.value === 100) playing.value = false
  }
})
onBeforeUnmount(off)
const comet = computed(() => {
  const angle = stage.value * 0.015
  const x = 330 - 230 * Math.cos(angle),
    y = 205 - 147 * Math.sin(angle)
  return { x, y, rotation: (Math.atan2(y - 205, x - 153) * 180) / Math.PI }
})
let last = 0
function wheel(e: WheelEvent) {
  if (
    !(e.target as Element).closest('.diagram') ||
    (e.target as Element).closest('canvas') ||
    props.id !== 'halley' ||
    (e.target as Element).closest('.diagram')!.scrollHeight >
      (e.target as Element).closest('.diagram')!.clientHeight + 2 ||
    performance.now() - last < 300
  )
    return
  chooseYear(clamp(index.value + Math.sign(e.deltaY), 0, 2))
  last = performance.now()
}
</script>
<template>
  <div class="chron" @wheel="wheel">
    <template v-if="id === 'muye'">
      <template v-if="!dawn">
        <section>
          <small>天象志　/　商周之际</small>
          <h1>牧野之战</h1>
          <p>知道是甲子日清晨，能推断是哪一年吗？</p>
          <div class="objects">
            <button
              v-for="(title, i) in ['器形演示', '馆藏实物', '读铭文']"
              :key="title"
              :aria-pressed="exhibit === i"
              @click="exhibit = i"
            >
              {{ title }}
            </button>
          </div>
          <Theatre v-if="exhibit === 0" :state="{ id: 'muye', p: (clue + 1) / 3 }" />
          <figure v-else-if="exhibit === 1">
            <img
              src="/media/lab/gui.jpg"
              alt="中国国家博物馆藏利簋"
              loading="lazy"
              decoding="async"
            />
            <figcaption>中国国家博物馆藏　·　Siyuwj 摄　·　CC BY-SA 4.0</figcaption>
          </figure>
          <div v-else class="rubbing">
            <div class="paper">
              <img
                src="/media/lab/rubbing.jpg"
                alt="利簋铭文，右起竖读"
                loading="lazy"
                decoding="async"
              />
              <i :class="{ later: inscription === 1 }"></i>
            </div>
            <aside>
              <button
                v-for="([title], i) in passages"
                :key="title"
                :aria-pressed="inscription === i"
                @click="inscription = i"
              >
                {{ title }}
              </button>
              <p>{{ passages[inscription][1] }}</p>
              <small>铭文图　·　陇右甘南</small>
            </aside>
          </div>
          <template v-if="exhibit === 0">
            <div class="inscription">珷 征 商　　唯 甲 子 朝</div>
            <small>利簋　／　铭文节释</small>
          </template>
        </section>
        <section>
          <h2>三条线索</h2>
          <div class="switch">
            <button
              v-for="(c, i) in muye.clues"
              :key="i"
              :aria-pressed="clue === i"
              @click="clue = clue === i ? -1 : i"
            >
              {{ c.title }}
            </button>
          </div>
          <p class="read">
            {{
              clue < 0
                ? '选择线索查看出处，再选年份对比。再次点击同一条线索，可以恢复全部。'
                : muye.clues[clue].origin + '　' + muye.clues[clue].text
            }}
          </p>
          <table>
            <thead>
              <tr>
                <th>候选年</th>
                <th v-for="c in muye.clues" :key="c.title">{{ c.title }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(c, i) in muye.cases" :key="c.year">
                <td>
                  <button :aria-pressed="candidate === i" @click="candidate = i">
                    前 {{ c.year }}
                  </button>
                </td>
                <td
                  v-for="(cell, j) in c.cells"
                  :key="j"
                  :class="{
                    dim: clue >= 0 && clue !== j,
                    lit: cell === '支持' && (clue === j || clue === -1),
                  }"
                >
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
          <p>
            <strong>{{ choice.source }}</strong>　{{ choice.note }}
          </p>
          <small>点选年份，比较各研究采用的线索。</small>
          <br /><button class="primary" @click="dawn = true">
            走进前 {{ choice.year }} 年的黎明　→
          </button>
          <Essays id="muye" history />
        </section>
      </template>
      <section
        v-else
        class="plain"
        :style="{
          background:
            'linear-gradient(#081529,#4c607b 50%,hsl(26 83% ' +
            (34 + light * 0.5) +
            '%) 77%,#241c27)',
        }"
      >
        <div
          class="rising"
          :style="{ bottom: 19 + light * 0.24 + '%', opacity: light / 100 }"
        ></div>
        <svg viewBox="0 0 1600 440" preserveAspectRatio="none">
          <path
            fill="#484051"
            opacity=".7"
            d="M0 257L207 210 305 224 524 182 739 241 900 205 1111 221 1320 154 1600 240V440H0Z"
          />
          <path fill="#33323b" d="M0 277L460 252 810 289 1240 245 1600 260V440H0Z" />
          <g
            v-for="i in 24"
            :key="i"
            :transform="
              'translate(' +
              (i * 73 - 80 + light * 0.1) +
              ' ' +
              (310 - 16 * Math.sin(i)) +
              ') scale(' +
              ((i % 4) * 0.22 + 0.3) +
              ')'
            "
            fill="#20212c"
          >
            <path d="M0 15V-125L2 -138 5 -125V15Z" />
            <path
              :d="
                'M4 -119 Q30 ' +
                (-125 + Math.sin(i * 3) * 13) +
                ' 68 -107 L56 -95 72 -77 Q37 -81 4 -74Z'
              "
              :fill="i % 3 ? '#25202a' : '#50232a'"
              class="banner"
              :style="{ animationDelay: -i * 0.24 + 's' }"
            />
            <path
              d="M14 -97L27 -110 40 -97 27 -84Z"
              stroke="#b38458"
              opacity=".58"
              stroke-width="2"
              fill="none"
            />
            <g
              v-for="n in 9"
              :key="n"
              :transform="'translate(' + (n * 16 - 90) + ' ' + Math.sin(n * i) * 5 + ')'"
            >
              <path d="M-7 17L-5 -15 -3 -19Q-9 -29 0 -30Q8 -30 4 -20L8 -9 11 14Z" />
              <path d="M10 12L9 -43 6 -45 9 -57 13 -45 11 -43 12 12Z" />
            </g>
          </g>
          <path fill="#0d111b" d="M0 310Q340 261 771 322T1600 287V440H0Z" />
        </svg>
        <div>
          <small>牧野平原　/　候选年代</small>
          <h1>前 {{ choice.year }} 年</h1>
          <h2>
            {{ light < 31 ? '出征 · 岁在鹑火' : light < 66 ? '昧爽 · 甲子之朝' : '日升 · 牧野' }}
          </h2>
          <p>
            {{
              light < 31
                ? '《国语》把岁星的位置系在出征之时。那天和甲子日的清晨，隔着一段行军的路。'
                : light < 66
                  ? '「时甲子昧爽，王朝至于商郊牧野。」《牧誓》留下天将明的时刻，利簋上也能读到甲子朝。'
                  : choice.note
            }}
          </p>
          <button @click="dawn = false">←　回到证据对照</button>
        </div>
        <label>晨光 <input type="range" v-model.number="light" /></label>
      </section>
    </template>
    <template v-else>
      <section>
        <small>天象志　/　1P · HALLEY</small>
        <h1>哈雷彗星</h1>
        <div class="switch">
          <button
            v-for="(r, i) in returns"
            :key="r.year"
            :aria-pressed="index === i"
            @click="chooseYear(i)"
          >
            {{ r.year }} 年
          </button>
        </div>
        <p>
          近日点　<strong>{{ passage.day }}</strong
          ><br /><small>{{ passage.calendar }} · 历书时 ET</small>
        </p>
        <h2>{{ passage.encounter }}</h2>
        <p>{{ passage.text }}</p>
        <small>{{ passage.source }}<br />近日点、近地日和人们看到彗星的日期各有不同。</small>
        <Essays id="halley" history />
      </section>
      <section class="diagram">
        <div class="ends">
          <button @click="toggleArchive">
            {{ archive ? '返回三维轨道' : '进入这一年的现场 ↗' }}
          </button>
          <button v-if="!archive" @click="chart = !chart">
            {{ chart ? '返回三维轨道' : '俯视轨道 ↗' }}
          </button>
          <button @click="play">{{ playing ? '暂停' : archive ? '播放现场' : '播放回归' }}</button>
        </div>
        <HalleyArchive v-if="archive" :year="passage.year" :stage="stage" />
        <Theatre v-else-if="!chart" :state="{ id: 'halley', p: stage / 200 + 0.5 }" />
        <svg v-else viewBox="0 0 660 390" aria-label="日心轨道图">
          <defs>
            <linearGradient id="tail">
              <stop stop-color="#e1fffd" />
              <stop offset="1" stop-color="#74afb9" stop-opacity="0" />
            </linearGradient>
            <radialGradient id="sun">
              <stop stop-color="#ffedaa" />
              <stop offset=".23" stop-color="#e8ac57" />
              <stop offset="1" stop-color="#f59443" stop-opacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            cx="330"
            cy="205"
            rx="230"
            ry="147"
            stroke="#d3bc8680"
            fill="none"
            stroke-dasharray="3 5"
          />
          <circle cx="153" cy="205" r="37" fill="url(#sun)" />
          <text x="127" y="259" fill="#d3bc86">太阳</text>
          <g
            :transform="'translate(' + comet.x + ' ' + comet.y + ') rotate(' + comet.rotation + ')'"
          >
            <path d="M0 0L127 -10V10Z" fill="url(#tail)" />
            <circle r="5" fill="#edffff" />
          </g>
          <text x="430" y="50" fill="#b9c6d4">{{ passage.year }} 年回归</text></svg
        ><small v-if="!archive">离子尾为什么总是背向太阳？</small>
        <input
          type="range"
          @input="playing = false"
          :aria-label="archive ? '年代场景进度' : '彗星轨道阶段'"
          min="-100"
          max="100"
          v-model.number="stage"
        />
        <div class="ends">
          <button
            v-for="(m, i) in markers"
            :key="m"
            @click="
              () => {
                playing = false
                stage = i * 100 - 100
              }
            "
          >
            {{ m }}
          </button>
        </div>
        <p v-if="!archive">
          太阳风吹动带电的气体。拖动滑块，看看彗星离开太阳时，尾巴会跑到哪一边。
        </p>
        <div v-if="!archive" class="epoch" :key="index">
          <b>{{ ['唐 · 长安', '英格兰 · 挂毯', '乔托号 · 飞掠'][index] }}</b>　{{
            [
              '史官连夜记录，彗尾一度出现分岔。点击上方「进入这一年的现场」逐条读。',
              '顺着绣线上举起的手指，寻找 1066 年的天外来客。',
              '1986 年 3 月，探测器从约 596 千米处掠过彗核。',
            ][index]
          }}
        </div>
      </section>
    </template>
  </div>
</template>
<style scoped>
.chron {
  display: grid;
  grid-template-columns: 41% 53%;
  gap: 6%;
  width: min(90vw, 1570px);
  align-items: center;
  margin: auto;
  min-height: 100%;
  padding: 12vh 0 6vh;
}
.objects {
  display: flex;
  gap: 24px;
  border-bottom: 1px solid var(--edge);
  margin: 0 0 12px;
}
.objects button,
.rubbing button {
  padding: 8px 0;
  color: #aec3d4;
}
.objects button[aria-pressed='true'],
.rubbing button[aria-pressed='true'] {
  color: var(--gold);
  box-shadow: inset 0 -1px currentColor;
}
figure {
  margin: 0;
}
figure img {
  display: block;
  width: 100%;
  height: 44vh;
  object-fit: contain;
}
figcaption {
  font-size: 12px;
  text-align: center;
  color: var(--dim);
  padding: 12px 0;
}
.rubbing {
  display: flex;
  align-items: center;
  gap: 6%;
  font-size: 14px;
  line-height: 1.9;
}
.rubbing aside {
  max-width: 44%;
}
.rubbing button {
  margin-right: 14px;
}
.paper {
  width: min(49%, 27vh);
  position: relative;
}
.paper img {
  display: block;
  width: 100%;
}
.paper i {
  position: absolute;
  top: 52%;
  height: 33%;
  left: 71%;
  width: 22%;
  border: 1px solid #efc177;
  background: #d6984030;
  box-shadow: 0 0 0 999px #020b1a88;
  transition:
    top 0.4s,
    left 0.4s,
    height 0.4s;
}
.paper i.later {
  left: 49%;
  top: 80%;
  height: 19%;
}
.paper {
  overflow: hidden;
}
.plain h2 {
  color: var(--gold);
  font: 24px var(--song);
}
.plain p {
  line-height: 1.9;
  min-height: 6em;
}
.plain div {
  max-width: 43vw;
}
@media (prefers-reduced-motion: no-preference) {
  .banner {
    animation: wind 3.3s ease-in-out infinite alternate;
    transform-box: fill-box;
    transform-origin: left center;
  }
  @keyframes wind {
    from {
      transform: skewY(-6deg) scaleX(0.88);
    }
    to {
      transform: skewY(8deg);
    }
  }
}
h1 {
  font-size: clamp(33px, 3.7vw, 68px);
}
small {
  line-height: 1.9;
}
strong,
.primary {
  color: var(--gold);
  font-weight: 400;
}
.primary {
  margin-top: 18px;
  border-bottom: 1px solid var(--edge);
  padding-left: 0;
}
.read {
  min-height: 6em;
}
table {
  width: 100%;
  text-align: center;
  border-collapse: collapse;
  font-size: 14px;
}
th,
td {
  font-weight: 400;
  padding: 6px;
  color: var(--dim);
  border-bottom: 1px solid var(--edge);
}
.lit {
  color: #9bded6;
}
.dim {
  opacity: 0.38;
}
input {
  width: 100%;
  display: block;
  accent-color: var(--gold);
  margin: 18px 0 0;
  cursor: ew-resize;
}
.ends {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--dim);
}
.plain {
  position: absolute;
  inset: 0;
  padding: 17vh 10vw;
}
.plain div {
  width: 460px;
  position: relative;
}
.plain svg {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 43vh;
}
.plain label {
  position: absolute;
  bottom: 6vh;
  width: 35vw;
  left: 33vw;
}

.epoch {
  border-top: 1px solid var(--edge);
  padding: 12px 0;
  color: #b8ccdf;
  line-height: 1.7;
}
.epoch b {
  color: var(--gold);
  font-weight: 400;
}
.chron > section:not(.plain) {
  max-height: 82vh;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #ebcb9455 transparent;
  padding-right: 16px;
}
.chron .diagram {
  overflow: auto !important;
}
.inscription {
  font: clamp(20px, 2vw, 36px) var(--song);
  letter-spacing: 0.16em;
  text-align: center;
  color: var(--gold);
  padding: 16px 0 5px;
}
.inscription + small {
  display: block;
  text-align: center;
}
.chron h1 {
  margin: 12px 0;
}
.chron .theatre {
  height: 44vh;
}
.plain .rising {
  position: absolute;
  left: 69%;
  width: 8vw;
  height: 8vw;
  border-radius: 50%;
  background: #fff6cb;
  box-shadow:
    0 0 4vw 2vw #ffb86eaa,
    0 0 12vw 7vw #ed82464d;
}
.plain {
  overflow: hidden;
}
.plain::before {
  mix-blend-mode: soft-light;
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, #07111fc7, transparent 72%),
    url('/media/filaments.png') center 9% / cover;
  mask-image: linear-gradient(transparent 34%, #0007 61%, #000 93%);
  opacity: 0.46;
}
@media (max-height: 745px) {
  .chron .theatre {
    height: 39vh;
  }
  .chron h1 {
    font-size: 34px;
  }
}
@media (max-width: 760px) {
  .chron {
    grid-template-columns: 1fr;
    align-items: start;
    gap: 22px;
    width: 92vw;
    padding: 10vh 0 4vh;
  }
  .chron figure img {
    height: 34vh;
  }
}
</style>
