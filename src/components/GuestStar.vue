<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'
import DawnLandscape from './DawnLandscape.vue'
import Theatre from './Theatre.vue'
import { onStage } from '../render/stageClock'
import { sn1054 } from '../content/sn1054'
const dawn = defineModel<number>({ required: true })
const band = ref(0)
const bands = [
  ['年代对照', '', '', ''],
  [
    '射电',
    'b',
    'VLA · NRAO/AUI/NSF',
    '望向外缘。低能量的相对论电子可以在很长的时间里发出射电波，铺展出一大片弥漫的辐射。',
  ],
  [
    '红外',
    'c',
    'Spitzer · JPL/Caltech',
    '沿着弧形丝带从一端移到另一端。尘埃吸收能量，再通过红外线释放出来。',
  ],
  [
    '可见光',
    'd',
    'Hubble · NASA, ESA/Hubble',
    '细丝是爆发抛出的物质。不同元素在各自的波长上发光，留下颜色各异的结构。',
  ],
  [
    '紫外',
    'e',
    'XMM-Newton · ESA',
    '把外围的丝缕与中心的弥漫光比较。紫外波段提供了一条追踪高能粒子辐射的线索。',
  ],
  [
    'X 射线',
    'f',
    'Chandra · CXC',
    '注意中心的亮环和喷流。释放 X 射线的高能电子损失能量很快，明亮区域更集中在脉冲星附近。',
  ],
  [
    '合成',
    'a',
    'G. Dubner 等 · NASA / ESA',
    '把五座望远镜的信号叠在同一视野，比较冷尘埃、发光气体和高速粒子各自占据的位置。颜色用来区分波段。',
  ],
]
const step = ref(0),
  burst = ref(0.39),
  cut = ref(51),
  zoom = ref(1),
  failed = ref(false),
  run = ref(false),
  memo = ref(0)
const captions = ['清晨的异客', '史官的笔记', '恒星的终章', '两幅底片之间']
const link = ref<HTMLElement>()
const notes = [
  [
    '天关',
    '先认出金牛座的一颗星。它在牛角尖附近，传统星图把这里想象成一道关口。天关是路标，当年发生爆发的是旁边另一颗星。把两点分开，千年后的追寻才有了起点。',
  ],
  [
    '客星',
    '古人把相对位置稳定的群星看成天空的常住居民。突然出现、日后又消退的亮点，就像从别处来访的客人。这个名字记录了观察经验，单凭这两个字，还不能判断它是一颗新星，还是一场超新星爆发。',
  ],
  [
    '太白',
    '太白是金星。它在适宜的条件下白天也能看见。在没有测光仪的时代，借一颗熟悉的行星来比照，今天的读者也能想象那颗客星有多么明亮。比喻给出了亮度量级，不能精确到小数点后的星等。',
  ],
  [
    '昼见',
    '日出时，阳光经过大气散射，蓝色的天幕越来越亮。恒星依然在原处，眼睛却渐渐分不清星光与背景。白日中还能分辨的客星，引起了观测者格外的注意。把晨光拉回最左边，再看一次谁先隐去。',
  ],
]
const event = computed(() =>
  burst.value < 0.25
    ? '元素分层'
    : burst.value < 0.32
      ? '核心坍缩'
      : burst.value < 0.54
        ? '冲击波穿出'
        : '脉冲星与抛射物',
)
const timeline = [
  '大质量恒星用一生把轻元素聚变成更重的元素。剖开生命末期一颗典型大质量恒星，可以看到不同的燃烧层。越接近核心，维持燃烧所需的温度越高，能支撑的时间也越短。',
  '核心失去足以抗衡引力的支撑，物质向内坠落。电子和质子可以结合成中子，带走能量的中微子大量产生。伸手拖慢这个过程，留意最先改变尺度的是中心。',
  '核心深处的物质急剧压缩，冲击波向外传播。大量中微子把一部分能量交给外围物质，帮助爆发。抛射物膨胀、冷却，一度明亮的光源随后逐渐暗淡。这里将不同时间尺度依次展开。',
  '抛出的气体继续前进，中心留下极致密的中子星。它的磁轴与自转轴错开，辐射束扫过地球时就出现一次脉冲。真实的蟹状星云脉冲星每秒约转三十圈。画面把节奏放慢，方便看清方向。',
]
let last = 0
const off = onStage((t) => {
  const dt = Math.min(80, t - last)
  last = t
  if (!run.value) return
  const target = step.value === 2 ? burst : dawn
  target.value = Math.min(1, target.value + dt / 14000)
  if (target.value === 1) run.value = false
})
onBeforeUnmount(off)
function go(i: number) {
  step.value = i
  run.value = false
  if (i === 1) dawn.value = 0.38
  if (i === 0) dawn.value = 0.12
  if (link.value) link.value.scrollTop = 0
}
function play() {
  const target = step.value === 2 ? burst : dawn
  if (target.value >= 1) target.value = 0
  run.value = !run.value
}
</script>
<template>
  <div class="guest" :class="{ dark: step > 1 }">
    <DawnLandscape v-if="step < 2" :light="dawn" />
    <nav class="leaves">
      <button v-for="(c, i) in captions" :key="c" :aria-pressed="step === i" @click="go(i)">
        0{{ i + 1 }}　{{ c }}
      </button>
    </nav>
    <div ref="link" class="folio" :key="step">
      <small>天象志　／　北宋 · 至和元年</small>
      <h1>{{ step === 0 ? '天关客星' : step === 3 ? '蟹状星云' : captions[step] }}</h1>
      <template v-if="step === 0">
        <h2>日出之后，谁还留在天上？</h2>
        <p>
          公元 1054
          年的一个清晨。想象你站在汴京的屋脊之上，东方已泛白。天关旁边，昨夜熟悉的星图多出了一点光。
        </p>
        <p class="live">
          {{
            dawn < 0.05
              ? '先找到天关，再拖动下方的晨光。'
              : dawn < 0.7
                ? '一颗客星出现了。让晨光继续向前，看看它和天关谁先隐去。'
                : '天关已隐入天光，客星依然醒目。史料还记录了此后约二十三天的白昼可见期。'
          }}
        </p>
        <button class="gold" @click="go(1)">读一读史官的记录　→</button>
        <details>
          <summary>观测手记　·　清晨与二十三天</summary>
          <p>
            屏幕上的晨光只走过一次日出。把它与跨越三个多星期的记录分开，才能明白古人的惊讶。一颗星在日出后仍然可见，第二天、第三天，观测者又能找到它。史料给出的可见时长，让今天的天文学家得以约束爆发的亮度。
          </p>
          <p>
            我们不知道每一天的天气、观测间隔和每位观测者的视力。这里保留天关与遗迹的相对位置，让天色渐变，探究亮度反差。晨光的刻度不对应某一天的精确时分。
          </p>
        </details>
      </template>
      <template v-if="step === 1">
        <blockquote>至和元年五月己丑，出天關東南，可數寸，歲餘稍沒。</blockquote>
        <small>《宋史》卷五十六　天文志 · 客星</small>
        <p>至和元年五月的己丑日，在天关东南不远处出现一颗客星。过了一年多，它才渐渐隐去。</p>
        <div class="words">
          <button
            v-for="([name], i) in notes"
            :key="name"
            :aria-pressed="memo === i"
            @click="
              () => {
                memo = i
                dawn = [0, 0.14, 0.44, 0.95][i]
              }
            "
          >
            {{ name }}
          </button>
        </div>
        <p>{{ notes[memo][1] }}</p>
        <details>
          <summary>史官怎样把一颗星写进历史</summary>
          <p>
            今天，我们可以给一颗星写下精确的赤经、赤纬。宋代观测者留给后人的却是一句方位描述。他们先指明一颗可以反复辨认的星，再记下新来的亮点在什么方向，离它多远。这里的「寸」说的是天上的间隔，把手里的尺子举到眼前量一量，就能体会这种记法为何依赖约定。
          </p>
          <p>
            「至和」把事件放在宋仁宗的年号中，「己丑」又把这一天放进六十天循环的干支纪日中。后人需要核对历法，才能把不同地域、不同语言留下的记录排到同一根时间线上。
          </p>
          <p>
            宋代朝廷有专人观测、记录和上报天象。异常天象也可能被放进当时有关朝政和吉凶的议论。时隔千年，史书的用处又变了。天文学家从记载中寻找位置和可见时长，研究亮星消失以后还留下了什么。
          </p>
          <p>
            原文中的东南与今天星云中心相对天关的方向存在差异。古籍方位按原文保留，画面采用现代星表和遗迹坐标。仅凭这一句无法在天空精确反推出一颗恒星的位置。
          </p>
        </details>
        <button class="gold" @click="go(2)">追到光的源头　→</button>
      </template>
      <template v-if="step === 2">
        <h2>{{ event }}</h2>
        <p>{{ timeline[burst < 0.25 ? 0 : burst < 0.32 ? 1 : burst < 0.54 ? 2 : 3] }}</p>
        <details>
          <summary>这颗星为何会爆发？</summary>
          <p>
            用手掌托住一本书，重力向下拉，手掌向上托。恒星内部的平衡也有两个方向。引力把物质拉向中心，向外递减的压强则抵抗这种收缩。恒星靠内部释放的能量维持高温，向太空辐射掉的能量还可以不断得到补充。
          </p>
          <p>
            但这样的平衡有尽头。当中心失去支撑，演化的节奏突然加快。恒星花了漫长的岁月形成今天的内部结构，核心的坍缩却可能只需不到几秒。外部气体感受到这场变化、被抛向星际空间，又要经历不同的时间尺度。
          </p>
          <p>
            蟹状星云里留下了一颗中子星。这条证据把我们的讨论指向核心坍缩。至于前身星晚年的内部结构和触发坍缩的具体途径，科学家仍在比较不同模型。屏幕上可以逐层拆看的结构展示了其中的物理过程。
          </p>
        </details>
        <details>
          <summary>为什么能从遗迹读出过去？</summary>
          <p>
            你看到的丝缕有些正在远离我们，有些正在靠近。光谱中，同一条元素谱线偏向红端或蓝端的程度，告诉我们视线方向上的速度。隔许多年再拍一张照片，还能量出丝缕沿天空移动的角距离。两种测量合起来，才有机会把一片扁平的图像读成立体的遗迹。
          </p>
          <p>
            若把纤维的运动向过去倒推，可以估计它们何时聚在一起。困难在于速度并非始终不变。中心脉冲星不断向周围注入能量，膨胀中的气体也会受到推动。不同纤维给出的日期有分散，恰是值得研究的线索。
          </p>
          <p>
            1054
            年标记光抵达地球的年代。恒星真正发生剧变时，那些光还要在星际空间穿行数千年，才会被地球上的眼睛接住。
          </p>
        </details>
        <button class="gold" @click="go(3)">走进哈勃的视野　→</button>
      </template>
      <template v-if="step === 3">
        <h2>{{ band ? bands[band][0] + '中的星云' : '用二十五年，看见一瞬' }}</h2>
        <p v-if="band">{{ bands[band][3] }}</p>
        <p v-else>
          拖动右侧的分界线。先看星云外围明亮的细丝，再找一颗背景恒星作参照。哪些细丝向外移了？
        </p>
        <p>
          在金牛座的这片天空，梅西耶把这团朦胧的光编为一号。今天你看到的
          M1，正是那颗客星留给我们的遗迹。
        </p>
        <details>
          <summary>两台相机看见的颜色</summary>
          <p>
            早期影像来自哈勃的第二代广域与行星相机，后期影像由第三代广域相机取得。滤镜把某些波段的光挑出来，再通过配色合成。对比轮廓时，优先追踪能在两幅影像中同时辨认的结节。两次拍摄的覆盖范围和灵敏度有差别，边缘缺口不能当成气体突然消失。
          </p>
          <p>
            发亮的细丝里，有在爆发中抛出的气体。内侧弥漫的偏蓝光辉另有来源。高速电子在磁场中改变运动方向，产生同步辐射。为这些粒子不断供应能量的，是脉冲星逐渐失去的自转能量。
          </p>
        </details>
        <details>
          <summary>最后一页　·　两种凝望</summary>
          <p>
            看久了这团星云，再把目光移回天关。公元 1054
            年的观测者没有见到这些彩色的纤维，只有一个比天空亮得多的点。他们能做的，是记下这个点靠近哪一颗星，持续了多久，在哪一天终于消失。
          </p>
          <p>
            今天的研究者把两次拍摄取得的星场排在一起，用远处的恒星对齐画面，再去寻找那些稍稍挪动的丝缕。两幅底片之间只隔了二十五年，仍足够让人的眼睛追上一次跨越千年的变化。
          </p>
          <p>
            如果没有古人记下的那个清晨，今天依然能看见这团发光的气体。可我们很难如此具体地说出，曾有人在一个夏日的白昼，抬头看见了它最明亮的时刻。
          </p>
        </details>
        <button class="gold" @click="go(0)">←　回看晨空</button>
      </template>
      <details>
        <summary>原文与研究依据</summary>
        <p>《宋史》卷五十六「客星」条。《宋会要辑稿》天文门客星相关记录。{{ sn1054.evidence }}</p>
        <p>
          NASA / ESA / STScI，Hubble Revisits Crab Nebula to Track 25 Years of
          Expansion（2026）。哈勃 M1 档案，ESA/Hubble heic0515a。详细出处见<a
            href="./CREDITS.txt"
            target="_blank"
            >资料索引</a
          >。
        </p>
      </details>
    </div>
    <template v-if="step < 2">
      <section class="dawn">
        <button @click="play">{{ run ? '暂停' : '播放晨光' }}</button><input
          type="range"
          min="0"
          max="1"
          step=".001"
          aria-label="晨光变化"
          v-model.number="dawn"
          @input="run = false"
        />
        <div><span>出现前</span><span>晨光</span><span>日出后</span></div>
      </section>
      <button class="modern" @click="go(3)">现代望远镜　·　M1　↗</button>
    </template>
    <section class="burst" v-if="step === 2">
      <Theatre :state="{ id: 'nova', p: burst }" />
      <button @click="play">{{ run ? '暂停' : '播放爆发' }}</button><input
        type="range"
        aria-label="爆发进程"
        v-model.number="burst"
        min="0"
        max="1"
        step=".001"
        @input="run = false"
      />
      <div class="words">
        <button
          v-for="(n, i) in ['分层', '坍缩', '爆发', '遗迹']"
          :key="n"
          @click="
            () => {
              run = false
              burst = [0.06, 0.27, 0.34, 0.92][i]
            }
          "
        >
          {{ n }}
        </button>
      </div>
    </section>
    <section v-if="step === 3" class="photo">
      <div class="words bands">
        <button
          v-for="(row, i) in bands"
          :key="row[0]"
          :aria-pressed="band === i"
          @click="
            () => {
              band = i
              zoom = 1
              failed = false
            }
          "
        >
          {{ row[0] }}
        </button>
      </div>
      <div class="frames" v-if="!failed">
        <img
          v-if="band"
          :key="band"
          :src="'/media/potw1720' + bands[band][1] + '.jpg'"
          :alt="bands[band][0]"
          :style="{ scale: zoom }"
          loading="lazy"
          decoding="async"
          @error="failed = true"
        />
        <template v-else>
          <img
            src="/media/7EJ7V1.jpg"
            alt="2024 年蟹状星云"
            :style="{ scale: zoom }"
            loading="lazy"
            decoding="async"
            @error="failed = true"
          />
          <div :style="{ clipPath: 'inset(0 ' + (100 - cut) + '% 0 0)' }">
            <img
              src="/media/AGPT8W.jpg"
              alt="1999 年蟹状星云"
              :style="{ scale: zoom }"
              loading="lazy"
              decoding="async"
              @error="failed = true"
            />
          </div>
          <i :style="{ left: cut + '%' }"></i>
          <span>1999</span><span>2024</span>
          <input type="range" aria-label="两期影像分界线" v-model.number="cut" />
        </template>
      </div>
      <button v-else @click="failed = false">影像载入失败，重试</button>
      <div class="words">
        <template v-if="!band"
          ><button @click="cut = 100">1999</button><button @click="cut = 50">并置对照</button
          ><button @click="cut = 0">2024</button></template
        ><button @click="zoom = zoom === 1 ? 2 : 1">
          {{ zoom === 1 ? '放大中心' : '完整视场' }}
        </button>
      </div>
      <small>{{
        band ? bands[band][2] : 'Hubble · NASA / ESA / STScI · W. Blair · J. DePasquale'
      }}</small>
    </section>
  </div>
</template>
<style scoped>
.guest {
  position: absolute;
  inset: 0;
}
.dark {
  background: radial-gradient(ellipse at 66% 45%, #112235, #030912 74%);
}
.leaves {
  position: absolute;
  top: 4.8vh;
  right: 5vw;
  display: flex;
  gap: 2vw;
  letter-spacing: 0.1em;
  z-index: 2;
}
.leaves button {
  font-size: 14px;
  padding: 4px 0 9px;
  border-bottom: 1px solid transparent;
}
.leaves button[aria-pressed='true'] {
  border-color: var(--gold);
}
.folio {
  position: absolute;
  left: var(--pad);
  top: 15vh;
  width: 32vw;
  max-height: 60vh;
  overflow: auto;
  padding-right: 1.6vw;
  scrollbar-width: thin;
  scrollbar-color: #cea66955 transparent;
  scrollbar-gutter: stable;
}
.dark .folio {
  max-height: 77vh;
}
.folio p {
  font-size: clamp(14px, 1vw, 18px);
  line-height: 2;
  color: #e4ebf4;
  letter-spacing: 0.035em;
  text-shadow: 0 1px 4px #041124;
}
h1 {
  margin: 12px 0 20px;
}
h2,
blockquote {
  font: 22px/1.65 var(--song);
  color: var(--gold);
  margin: 10px 0;
}
small,
summary {
  color: #b6c8dd;
  letter-spacing: 0.09em;
  line-height: 1.8;
}
.gold {
  padding: 10px 0;
  color: var(--gold);
  letter-spacing: 0.14em;
}
details {
  margin: 14px 0;
}
summary {
  cursor: pointer;
}
.burst,
.photo {
  position: absolute;
  inset: 13vh 4vw auto auto;
  width: 57vw;
  height: 80vh;
  background: transparent;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1vh;
}
.burst .theatre {
  height: 63vh;
}
.frames {
  position: relative;
  height: min(63vh, 52vw);
  aspect-ratio: 1;
  overflow: hidden;
}
.frames img,
.frames div,
.frames input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.frames input {
  cursor: ew-resize;
  opacity: 0;
  margin: 0;
}
.frames:focus-within {
  outline: 1px solid var(--gold);
}
.frames span {
  position: absolute;
  top: 4%;
  left: 5%;
  font: 18px var(--num);
  text-shadow: 0 1px 8px black;
}
.frames span + span {
  right: 5%;
  left: auto;
}
.frames i {
  position: absolute;
  height: 100%;
  width: 1px;
  background: #ffe6b8;
}
.frames i::after {
  position: absolute;
  top: 50%;
  content: '↔';
  padding: 4px 6px;
  background: #efd9b3;
  color: #192032;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}
.words {
  display: flex;
  justify-content: space-between;
  gap: 1.2vw;
  color: #e7d1ad;
}
.bands {
  gap: 1vw;
  flex-wrap: wrap;
  color: #aac2d6;
}
.bands button {
  font-size: 13px;
  padding: 4px 0;
}
.bands [aria-pressed='true'] {
  border-bottom: 1px solid var(--gold);
}
.burst input {
  accent-color: var(--gold);
  width: 100%;
}
@media (max-height: 700px) {
  .folio {
    top: 13vh;
    max-height: 57vh;
  }
  .dawn {
    bottom: 4vh;
  }
}
@media (max-width: 760px) {
  .leaves {
    top: 10px;
    right: 14px;
    left: 14px;
    justify-content: flex-end;
    gap: 16px;
  }
  .leaves button {
    min-height: 34px;
    padding: 4px 0 7px;
    font-size: 12px;
  }
  .folio {
    left: 14px;
    right: 14px;
    top: 11vh;
    width: auto;
    max-height: 46vh;
    padding-right: 0;
  }
}
</style>
