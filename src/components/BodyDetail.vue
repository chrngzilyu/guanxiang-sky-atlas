<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed } from 'vue'
import { bodies, apparent, moonPercent, type SolarTarget } from '../astro/bodies'
import { clamp, label, type Star } from '../domain/types'
import { useViewStore } from '../stores/view'
import { orbitDrag } from '../render/orbitDrag'
import type { Detail } from '../render/BodyScene'

import type { Membership } from '../astro/membership'
import type { RecordsByHip } from '../astro/records'
import { describeStar } from '../astro/profile'
import WikiExcerpt from './WikiExcerpt.vue'
import { wiki } from '../astro/wiki'
import SolarArticle from './SolarArticle.vue'
import { solarStories } from '../content/portraits'
const props = defineProps<{ index: Membership; records: RecordsByHip }>()
const model = defineModel<Detail>({ required: true })
const emit = defineEmits<{ close: [] }>()
const v = useViewStore()
const dialog = ref<HTMLDialogElement>()
const hidden = ref(false)
const siteOffset = v.site.zone === 'Asia/Shanghai' ? 8 : Number(v.site.zone.slice(3))
const target = computed(() => model.value.target)
const isStar = (value: typeof target.value): value is Star => 'hip' in value
const star = computed(() => (isStar(target.value) ? target.value : null))
const body = computed(() => (isStar(target.value) ? null : target.value))
const name = computed(() => (star.value ? label(star.value) : (body.value?.name ?? '')))
const profile = computed(() =>
  star.value ? describeStar(star.value, props.index, undefined, props.records) : null,
)
const pos = computed(() => (body.value ? apparent(body.value, v.utcMs, v.site) : null))
let drag: ReturnType<typeof orbitDrag> | undefined
function choose(target: SolarTarget | Star) {
  const starTarget = isStar(target)
  drag?.stop()
  model.value = {
    target,
    zoom: 1,
    yaw:
      !starTarget && target.key === 'Mars'
        ? -0.21
        : !starTarget && target.key === 'Jupiter'
          ? 0.23
          : !starTarget && target.key === 'Earth'
            ? 3.02
            : !starTarget && target.key === 'Neptune'
              ? -1.18
              : -Math.PI / 2,
    pitch:
      !starTarget && target.key === 'Saturn'
        ? 0.36
        : !starTarget && target.key === 'Earth'
          ? 0.54
          : 0.04,
    status:
      !starTarget && (target.map || ['Mercury', 'Mars', 'Saturn'].includes(target.key))
        ? 'loading'
        : 'ready',
  }
}
function zoom(f: number) {
  drag?.stop()
  model.value.zoom = clamp(model.value.zoom * f, 0.55, 2.7)
}
function toggleClean() {
  hidden.value = !hidden.value
  model.value.clean = hidden.value
}
function key(e: KeyboardEvent) {
  if (!dialog.value?.open || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key.startsWith('Arrow')) drag?.stop()
  const d = model.value
  if (e.code === 'KeyH' && !e.repeat) {
    toggleClean()
    e.preventDefault()
  }
  if (e.key === 'ArrowRight') d.yaw += 0.18
  if (e.key === 'ArrowLeft') d.yaw -= 0.18
  if (e.key === 'ArrowDown') d.pitch = clamp(d.pitch + 0.18, -1.56, 1.56)
  if (e.key === 'ArrowUp') d.pitch = clamp(d.pitch - 0.18, -1.56, 1.56)
  if (e.key === '+' || e.key === '=') zoom(1.12)
  if (e.key === '-') zoom(0.89)
}
onMounted(() => {
  choose(target.value)
  dialog.value?.showModal()
  if (dialog.value) {
    drag = orbitDrag(dialog.value, {
      radiansPerPixel: 0.0056,
      weighted: true,
      zoom: () => model.value.zoom,
      rotate(dx, dy) {
        model.value.yaw += dx
        model.value.pitch = clamp(model.value.pitch + dy, -1.56, 1.56)
      },
    })
  }
  window.addEventListener('keydown', key)
})
onUnmounted(() => {
  drag?.dispose()
  window.removeEventListener('keydown', key)
})
</script>
<template>
  <dialog
    ref="dialog"
    class="orbit"
    :class="{ clean: hidden }"
    aria-label="天体特写"
    :data-status="model.status"
    @cancel.prevent="emit('close')"
    @wheel.prevent="zoom(Math.exp(-$event.deltaY * 0.001))"
  >
    <template v-if="!hidden">
      <button class="exit" @click="emit('close')">←　返回星空 <kbd>Esc</kbd></button>
      <div v-if="body" class="strip">
        <button
          v-for="b of bodies"
          :key="b.id"
          :aria-pressed="body.key === b.key"
          @click="choose(b)"
        >
          {{ b.name }}
        </button>
      </div>
      <article :key="target.id" @wheel.stop>
        <small>{{
          star ? '恒星档案　/　' + star.id.toUpperCase() : '太阳系　/　' + body?.key.toUpperCase()
        }}</small>
        <h1>{{ name }}</h1>
        <WikiExcerpt :subject="target.id">
          <p v-if="body">{{ solarStories[body.key] }}</p>
          <p v-else-if="profile">{{ profile.intro }}</p>
        </WikiExcerpt>
        <p v-if="body?.key === 'Sun'">请勿直视太阳或用普通望远镜观日。</p>
        <template v-if="profile">
          <section v-if="wiki[target.id]?.lead && profile.intro">
            <h3>观象手记</h3>
            <p>{{ profile.intro }}</p>
          </section>
          <section v-for="item in profile.sections" :key="item.title">
            <h3>{{ item.title }}</h3>
            <p>{{ item.text }}</p>
          </section>
        </template>
        <SolarArticle v-if="body" :body="body" />
        <dl>
          <template v-if="body">
            <div>
              <dt>平均直径</dt>
              <dd>{{ body.diameter.toLocaleString('en-US') }} km</dd>
            </div>
            <div v-if="pos">
              <dt>距{{ v.site.name }}观测者</dt>
              <dd>
                {{
                  pos.au < 0.01
                    ? Math.round(pos.km).toLocaleString('en-US') + ' km'
                    : pos.au.toFixed(4) + ' au'
                }}
              </dd>
            </div>
            <div v-if="body.key === 'Moon'">
              <dt>地心视亮面占比</dt>
              <dd>{{ moonPercent(v.utcMs) }}%</dd>
            </div>
            <div v-if="!pos">
              <dt>观测地点</dt>
              <dd>{{ v.site.name }}</dd>
            </div>
          </template>
          <template v-else-if="star">
            <div>
              <dt>视星等</dt>
              <dd>{{ star.mag.toFixed(2) }}</dd>
            </div>
            <div v-if="star.spect">
              <dt>光谱型</dt>
              <dd>{{ star.spect }}</dd>
            </div>
            <div v-if="star.distPc">
              <dt>距离</dt>
              <dd>{{ (star.distPc * 3.26156).toFixed(1) }} 光年</dd>
            </div>
            <div v-if="star.ci !== null">
              <dt>色指数 B−V</dt>
              <dd>{{ star.ci.toFixed(3) }}</dd>
            </div>
            <div v-if="star.absolute !== undefined">
              <dt>绝对星等</dt>
              <dd>{{ star.absolute.toFixed(2) }}</dd>
            </div>
            <div v-if="star.hd">
              <dt>HD</dt>
              <dd>{{ star.hd }}</dd>
            </div>
          </template>
        </dl>
        <small
          >{{
            new Date(v.utcMs + siteOffset * 3600000).toISOString().slice(0, 16).replace('T', ' ')
          }}　UTC{{ siteOffset >= 0 ? '+' : '' }}{{ siteOffset }}</small
        >
        <p class="credit" role="status" v-if="body && model.status !== 'ready'">
          {{
            model.status === 'fallback'
              ? '部分素材未加载，已保留可旋转的基础模型'
              : '正在载入本地素材…'
          }}
        </p>
        <button v-if="model.status === 'fallback' && body" @click="choose(body)">
          重试贴图或模型
        </button>
      </article>
      <div class="spin">
        拖动旋转　·　滚轮缩放 <button aria-label="缩小" @click="zoom(0.85)">−</button
        >{{ model.zoom.toFixed(1) }}×<button aria-label="放大" @click="zoom(1.18)">＋</button
        ><button @click="choose(target)">复位</button>
        <button @click="toggleClean" title="按 H 恢复界面">纯净视图 <kbd>H</kbd></button>
      </div>
    </template>
    <button v-else class="reveal" @click="toggleClean">H</button>
  </dialog>
</template>
<style scoped>
.orbit {
  position: fixed;
  inset: 0;
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  background: linear-gradient(90deg, #07101f 0%, #050b15cc 22%, transparent 38%);
  border: none;
  touch-action: none;
  user-select: none;
  cursor: grab;
  outline: none;
}
.orbit.clean,
.orbit::backdrop {
  background: none;
}
.orbit:active {
  cursor: grabbing;
}
.strip,
.spin {
  position: absolute;
  display: flex;
  align-items: center;
  gap: clamp(6px, 1vw, 25px);
  left: 63.5%;
  transform: translateX(-50%);
  white-space: nowrap;
}
.strip {
  top: 5vh;
}
.strip button[aria-pressed='true'] {
  border-bottom: 1px solid var(--gold);
}
article {
  position: absolute;
  left: var(--pad);
  width: clamp(245px, 22vw, 350px);
  top: 48%;
  transform: translateY(-46%);
  cursor: default;
  user-select: text;
  max-height: 76vh;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #99b6db66 transparent;
  padding-right: 12px;
  overscroll-behavior: contain;
}
h1 {
  font-size: clamp(38px, 4vw, 68px);
  margin: 20px 0;
}
article > small:first-child {
  color: var(--gold);
  letter-spacing: 0.18em;
}
dl {
  border-block: 1px solid var(--edge);
  padding: 14px 0;
  margin: 22px 0 14px;
}
dl div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
}
dt,
.spin,
.credit {
  font-size: 13px;
  color: var(--dim);
}
dd {
  margin: 0;
  font: 17px var(--num);
}
.credit {
  font-size: 12px;
  margin-top: 26px;
}
.spin {
  bottom: 5vh;
  font-variant-numeric: tabular-nums;
}
.spin button {
  color: var(--gold);
}
.strip,
.spin,
article {
  text-shadow:
    0 1px 5px black,
    0 1px 10px black;
}
@media (max-width: 1100px) {
  .strip {
    gap: 0;
  }
}
@media (max-width: 760px) {
  .orbit {
    background: linear-gradient(0deg, #050b15f2 0%, #07101fcc 44%, transparent 72%);
  }
  .strip {
    left: 14px;
    right: 14px;
    top: 2vh;
    transform: none;
    overflow-x: auto;
    gap: 12px;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .strip button {
    flex: none;
  }
  article {
    left: 14px;
    right: 14px;
    top: auto;
    bottom: 66px;
    width: auto;
    max-height: 38vh;
    transform: none;
    padding-right: 0;
  }
  h1 {
    margin: 8px 0 10px;
    font-size: 36px;
  }
  .spin {
    left: 50%;
    bottom: 2vh;
    transform: translateX(-50%);
    gap: 8px;
    font-size: 12px;
  }
}
</style>
