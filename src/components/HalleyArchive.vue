<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ year: number; stage: number }>()
const f = computed(() => (props.stage + 100) / 200)
const stop = computed(() => (props.stage < -34 ? 0 : props.stage > 34 ? 2 : 1))
const nights = [
  [
    '二月丙午',
    '危宿',
    '長七尺餘，西指南斗',
    '史官先写彗头的位置，再交代尾巴朝向。南斗在这里是方向标。',
  ],
  [
    '三月乙丑',
    '两岐',
    '長五丈，其末兩岐',
    '尾端分成两股。记录还分别给出了它们所指的地方，读到这里，试找出分叉的位置。',
  ],
  [
    '三月己巳',
    '张宿',
    '長八丈餘，在張',
    '彗头已经移到张宿。分叉在乙丑的第二天就消失了，尾巴却还在变长。',
  ],
]
const night = computed(() => nights[stop.value])
const thread = [
  '左边的人群抬手指向天空。顺着指尖，视线会越过塔楼，抵达上缘的一颗星。',
  '沿着上沿找那束扇形的金线。绣工用短针缝出发散的彗尾，又用红线勾出了星芒。',
  '右边，报信人俯身靠近王座。下方的边饰里还藏着几条船，像是下一幕故事的开头。',
]
const seconds = computed(() => Math.round(props.stage * 4) / 10)
const encounter = computed(() =>
  seconds.value < -7.6
    ? '探测器以约每秒 68 千米的相对速度逼近。尘粒迎面而来，小小的撞击也足以改变姿态。'
    : seconds.value < 0
      ? '近遇前 7.6 秒，一次较强的撞击令探测器摇摆。天线偏离了地球的方向。'
      : '乔托号从距彗核约 596 千米处掠过。地面的人还要等一会儿，才能知道它是否活了下来。',
)
</script>
<template>
  <div class="archive">
    <div class="frame" v-if="year === 1066">
      <img
        src="/media/lab/bayeux.jpg"
        alt="贝叶挂毯中的人群、彗星和王座"
        :style="{
          transformOrigin: 15 + f * 70 + '% ' + (60 - 60 * Math.sin(f * Math.PI)) + '%',
          transform: 'scale(' + (1.8 + Math.sin(f * Math.PI) * 0.8) + ')',
        }"
        loading="lazy"
        decoding="async"
      />
      <small>贝叶挂毯　·　Myrabella 摄</small>
    </div>
    <div v-else-if="year === 837" class="frame record">
      <svg viewBox="0 0 640 340" aria-label="按唐代三条记录对照彗尾长度与分岔">
        <defs>
          <linearGradient id="brush">
            <stop stop-color="#97dafa" stop-opacity=".8" />
            <stop offset="1" stop-color="#cfefff" stop-opacity="0" />
          </linearGradient>
          <radialGradient id="head">
            <stop stop-color="white" />
            <stop offset=".24" stop-color="#bbe7ff" stop-opacity=".8" />
            <stop offset="1" stop-color="#5bb5fa" stop-opacity="0" />
          </radialGradient>
        </defs>
        <circle
          v-for="j in 315"
          :key="j"
          :cx="(j * 237.9 + Math.cos(j) * 19) % 640"
          :cy="(j * 149.6 + Math.sin(j) * 38) % 340"
          :r="j % 9 === 0 ? 1.4 : 0.62"
          fill="#c1ddff"
          :opacity="0.35 + 0.27 * Math.cos(j + f * 7)"
        />
        <g
          :transform="
            'translate(' + (400 + f * 122) + ' ' + (170 + 32 * Math.sin(f * 4)) + ') rotate(192)'
          "
        >
          <path
            :d="
              'M0 0 Q100 -6 ' + [100, 296, 470][stop] + ' -44 L' + [100, 296, 470][stop] + ' 15 Z'
            "
            fill="url(#brush)"
          />
          <path v-if="stop === 1" d="M0 0Q144 4 285 71L300 26Z" fill="url(#brush)" />
          <circle r="44" fill="url(#head)" />
          <circle r="4" fill="white" />
        </g>
      </svg>
      <div class="date">开成二年　·　{{ night[0] }}　/　{{ night[1] }}</div>
      <div class="verse">{{ night[2] }}</div>
      <small>《新唐书》卷三十二　·　依文绘意</small>
    </div>
    <div class="frame fly" v-else>
      <svg viewBox="0 0 640 340" aria-label="乔托号飞掠哈雷彗星的示意轨迹">
        <defs>
          <linearGradient id="metal">
            <stop stop-color="#445770" />
            <stop offset=".32" stop-color="#fff4c9" />
            <stop offset="1" stop-color="#855d34" />
          </linearGradient>
        </defs>
        <path d="M0 105H640M320 105V239" stroke="#e9cf97" opacity=".5" stroke-dasharray="3 5" />
        <g
          :transform="
            'translate(' +
            (320 + stage * 2.7) +
            ' 105) rotate(' +
            (seconds >= -7.6 ? 15 * Math.sin(stage * 0.18) : 0) +
            ')'
          "
        >
          <path d="M-30 -12H-12V12H-30Z M-43 -21Q-15 0 -43 21Z" fill="url(#metal)" />
          <path d="M-32 -21H23V21H-32Z" fill="#23466b" stroke="#95bad6" />
          <path v-for="i in 8" :key="i" :d="'M' + (i * 6 - 31) + ' -21v42'" stroke="#5885ac" />
          <path d="M-32 -10H22M-32 10H22" stroke="#92bcd8" />
          <path d="M20 -25H26V25H20Z M-49 -2H-30V2H-49Z" fill="url(#metal)" />
        </g>
        <g fill="#ffe3b4">
          <circle
            v-for="j in 170"
            :key="j"
            :cx="(j * 204.11 + 640 - stage * 2.3) % 640"
            :cy="(j * 63.11 + Math.cos(j) * 14) % 340"
            :r="j % 9 === 0 ? 1.3 : 0.62"
            :opacity="0.48 + 0.35 * Math.cos(j + f * 7)"
          />
        </g>
        <text x="332" y="174" fill="#eed6ad" font-size="14">596 km</text>
      </svg>
      <div class="rock"></div>
      <div class="date">最接近时刻　{{ seconds > 0 ? '+' : '' }}{{ seconds }} 秒</div>
      <small>1986　·　乔托号近遇示意</small>
    </div>
    <p>{{ year === 837 ? night[3] : year === 1066 ? thread[stop] : encounter }}</p>
  </div>
</template>
<style scoped>
.frame {
  height: clamp(214px, 38vh, 535px);
  position: relative;
  overflow: hidden;
  background: radial-gradient(ellipse at 53% 73%, #193854, #060f1f 80%);
}
svg,
img {
  display: block;
  width: 100%;
  height: 100%;
}
img {
  object-fit: cover;
  object-position: 50% 0%;
}
.frame::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, #040911a8, transparent 22%);
}
small,
.date,
.verse {
  position: absolute;
  z-index: 1;
  left: 5%;
  top: 9%;
  letter-spacing: 0.13em;
  color: #d6e7f4;
}
.verse {
  top: auto;
  bottom: 19%;
  font: clamp(19px, 1.8vw, 32px) var(--song);
  color: var(--gold);
}
small {
  bottom: 4%;
  top: auto;
  font-size: 11px;
  letter-spacing: 0.07em;
}
.rock {
  position: absolute;
  left: 50%;
  top: 71%;
  width: 23%;
  aspect-ratio: 2.25;
  transform: translate(-50%, -50%) rotate(-17deg);
  border-radius: 54% 39% 53% 40%;
  background:
    linear-gradient(170deg, transparent, #090f19 71%),
    url('/media/lab/mercury.jpg') center/185%;
  box-shadow: -8px -4px 23px #82caef4f;
}
p {
  line-height: 1.75;
  color: #c0d2e1;
  font-size: 14px;
  min-height: 3.5em;
  margin: 12px 0;
}
</style>
