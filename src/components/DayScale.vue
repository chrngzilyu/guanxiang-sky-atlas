<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { midnight, day, minute, earliest, latest } from '../astro/day'
import { clamp } from '../domain/types'
const props = defineProps<{ time: number; offset: number }>()
const emit = defineEmits<{ seek: [utc: number] }>()
const localStart = computed(() => midnight(props.time, props.offset))
const origin = ref<number>()
const start = computed(() => origin.value ?? localStart.value)
const unavailable = computed(() => ({
  left: clamp((earliest - start.value) / day, 0, 1) * 100,
  right: clamp((start.value + day - latest) / day, 0, 1) * 100,
}))
const progress = computed(() => clamp((props.time - start.value) / day, 0, 1) * 100)
const label = computed(() =>
  new Date(props.time + props.offset).toISOString().slice(0, 16).replace('T', ' '),
)
const ticks = computed(() => {
  const shift = ((((start.value + props.offset) / minute) % 120) + 120) % 120
  return Array.from({ length: 13 }, (_, i) => {
    const m = 120 * i + (shift ? 120 - shift : 0)
    const h = new Date(start.value + props.offset + m * minute).getUTCHours()
    return { m, text: m === 1440 && h === 0 ? '24' : String(h).padStart(2, '0') }
  }).filter((t) => t.m <= 1440)
})
let drag:
  | {
      id: number
      el: HTMLInputElement
      base: number
      left: number
      width: number
      edge: number
      x: number
    }
  | undefined
let timer = 0
function seek() {
  if (!drag) return
  const x = (drag.x - drag.left) / drag.width
  const raw = drag.base + Math.round(x * 1440 + drag.edge) * minute
  const next = clamp(raw, earliest, latest)
  if (next !== raw) {
    drag.edge += Math.round((next - raw) / minute)
    origin.value = midnight(next, props.offset)
    emit('seek', next)
    return
  }
  origin.value = next - Math.round(clamp(x, 0, 1) * 1440) * minute
  emit('seek', next)
}
function begin(e: PointerEvent) {
  if (e.button !== 0 || drag) return
  const el = e.currentTarget as HTMLInputElement
  const { left, width } = el.getBoundingClientRect()
  el.focus({ preventScroll: true })
  el.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, el, base: localStart.value, left, width, edge: 0, x: e.clientX }
  seek()
  timer = window.setInterval(() => {
    if (!drag) return
    const dx = drag.x - clamp(drag.x, drag.left, drag.left + drag.width)
    if (dx && !((dx < 0 && props.time <= earliest) || (dx > 0 && props.time >= latest))) {
      drag.edge += Math.sign(dx) * Math.ceil(Math.min(24, Math.abs(dx) / 6))
      seek()
    }
  }, 50)
  window.addEventListener('blur', end)
}
function move(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return
  drag.x = e.clientX
  seek()
}
function end(e?: Event) {
  if (!drag || (e instanceof PointerEvent && e.pointerId !== drag.id)) return
  const { el, id } = drag
  drag = undefined
  if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
  clearInterval(timer)
  window.removeEventListener('blur', end)
  origin.value = undefined
}
function key(e: KeyboardEvent) {
  const delta: Record<string, number> = {
    ArrowLeft: -1,
    ArrowDown: -1,
    ArrowRight: 1,
    ArrowUp: 1,
    PageUp: 60,
    PageDown: -60,
  }
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    emit('seek', clamp(localStart.value + (e.key === 'End' ? day : 0), earliest, latest))
    return
  }
  if (delta[e.key]) {
    e.preventDefault()
    emit('seek', (Math.floor(props.time / minute) + delta[e.key]) * minute)
  }
}
onBeforeUnmount(() => end())
</script>
<template>
  <div
    class="scale"
    :style="{
      '--shift': ((-((start + offset) % (120 * minute)) / (120 * minute)) * 100) / 11 + '%',
    }"
  >
    <i v-if="unavailable.left" :style="{ left: 0, width: unavailable.left + '%' }"></i>
    <i v-if="unavailable.right" :style="{ right: 0, width: unavailable.right + '%' }"></i>
    <input
      type="range"
      :aria-valuemin="Math.max(earliest, start)"
      :aria-valuemax="Math.min(latest, start + day)"
      aria-label="拖动观测时间"
      :aria-valuetext="label"
      :min="start"
      :max="start + day"
      :step="minute"
      :value="time"
      @pointerdown.prevent="begin"
      @pointermove="move"
      @pointerup="end"
      @lostpointercapture="end"
      @pointercancel="end"
      @keydown="key"
      @input="!drag && emit('seek', Number(($event.target as HTMLInputElement).value))"
    />
    <div :style="{ left: progress + '%' }">
      <output>{{ label.slice(-5) }}</output>
    </div>
  </div>
  <div class="ticks">
    <span v-for="t in ticks" :key="t.m" :style="{ left: t.m / 14.4 + '%' }">{{ t.text }}</span>
  </div>
</template>
<style scoped>
.scale {
  background: none;
  overflow: visible;
}
.scale::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 11px;
  pointer-events: none;
  background-position: var(--shift) bottom;
  background-size:
    calc(100% / 12) 5px,
    calc(100% / 12) 11px;
  background-image:
    repeating-linear-gradient(90deg, #bad0ed70 0 1px, transparent 1px calc(100% / 8)),
    repeating-linear-gradient(90deg, #bad0edb0 0 1px, transparent 1px 100%);
  background-repeat: repeat-x;
}
.scale i {
  position: absolute;
  top: 0;
  height: 100%;
  background: #07111be0;
  pointer-events: none;
}
.scale input {
  touch-action: none;
}
.scale output {
  position: absolute;
  left: 1px;
  transform: translateX(-50%);
  bottom: 26px;
  font: 12px var(--num);
  color: var(--gold);
  background: #091728ed;
  border: 1px solid #ecc89250;
  border-radius: 5px;
  padding: 3px 6px;
  opacity: 0;
  transition: opacity 0.16s;
}
.scale:hover output,
.scale:focus-within output {
  opacity: 1;
}
.ticks {
  position: relative;
  height: 15px;
}
.ticks span {
  position: absolute;
}
</style>
