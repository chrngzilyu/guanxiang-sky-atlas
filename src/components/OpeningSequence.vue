<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onStage } from '../render/stageClock'
import { drawDial, ease } from '../render/armillaryDial'

defineProps<{ arriving: boolean }>()
const emit = defineEmits<{ finish: []; reveal: [seconds: number] }>()
const dial = ref<HTMLCanvasElement>()
const film = ref<HTMLVideoElement>()
const veil = ref<HTMLElement>()
const pixels = Math.max(innerWidth, (innerHeight * 16) / 9) * devicePixelRatio
const params = new URLSearchParams(location.search)
const quality = params.get('openingQuality')
// 根据屏幕、内存与网络状况选择开场视频清晰度，避免在低端设备上一开始就下载 75 MiB 的 4K 文件。
const connection = (
  navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
    deviceMemory?: number
  }
).connection
const saveData = connection?.saveData === true
const slowNetwork = /(^|-)2g$/.test(connection?.effectiveType ?? '')
const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
const lowMemory = typeof deviceMemory === 'number' && deviceMemory < 4
const ultra =
  quality === '4k' ||
  (quality !== '1440' &&
    quality !== '1080' &&
    pixels > 3200 &&
    !saveData &&
    !slowNetwork &&
    !lowMemory)
const base = import.meta.env.BASE_URL + 'opening/'
const url = ref(base + (ultra ? 'armillary-4k.webm' : 'armillary.webm'))
const scale = Math.min(2, Math.max(1, pixels / 1920))
const width = Math.round(1920 * scale)
const height = Math.round(1080 * scale)
let playing = false
let pendingPlay = 0
function mediaError() {
  if (done) return
  if (url.value.endsWith('-4k.webm') && film.value?.currentTime === 0) {
    pendingPlay++
    playing = false
    url.value = base + 'armillary.webm'
    return
  }
  finish()
}
let off: (() => void) | undefined
let watchdog = 0
let done = false
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function finish() {
  if (done) return
  done = true
  emit('finish')
}
onMounted(() => {
  const video = film.value!
  const context = dial.value!.getContext('2d')
  // 省流量模式或减少动态效果时直接跳过开场，不再请求本地视频。
  if (!context || reduced.matches || saveData) return finish()
  reduced.addEventListener('change', finish)
  watchdog = window.setTimeout(finish, 26000)
  context.setTransform(width / 1920, 0, 0, height / 1080, 0, 0)
  drawDial(context, 0)
  let last = -1,
    t = 0,
    sky = -1
  off = onStage((now) => {
    // Cold texture uploads can occupy the first frames. Preserve the dial's motion.
    if (last >= 0) t += Math.min(0.045, (now - last) / 1000)
    last = now
    if (t >= 1.98 && !playing && video.readyState >= 2) {
      playing = true
      const request = ++pendingPlay
      video.play().catch(() => {
        if (request === pendingPlay) mediaError()
      })
    }
    if (!playing || dial.value!.style.opacity !== '0') {
      // Hold the white dial until a real frame can replace it.
      const handoff =
        video.readyState >= 2 || playing ? Math.min(t, 1.98 + video.currentTime) : Math.min(t, 1.83)
      drawDial(context, Math.min(handoff, 2.03))
      // Follow the grazing light across the metal without doubling the engraved strokes.
      const wipe = ease(handoff, 1.83, 2.16)
      if (wipe > 0) {
        const edge = 2200 * wipe - 140
        context.save()
        context.globalCompositeOperation = 'destination-out'
        const gradient = context.createLinearGradient(edge - 75, 0, edge + 75, 0)
        gradient.addColorStop(0, '#000')
        gradient.addColorStop(1, 'transparent')
        context.fillStyle = gradient
        context.fillRect(0, 0, 1920, 1080)
        context.restore()
      }
      if (wipe === 1) dial.value!.style.opacity = '0'
    }
    const at = video.currentTime
    // Let the sky appear between the rings before the camera enters the moving tube.
    veil.value!.style.opacity = String(1 - 0.34 * ease(at, 2.4, 7) - 0.66 * ease(at, 8.1, 10.9))
    if (at >= 11.67 || video.ended) {
      if (sky < 0) sky = now
      const seconds = (now - sky) / 1000
      emit('reveal', seconds)
      if (seconds >= 2.95) finish()
    }
  })
})
onBeforeUnmount(() => {
  done = true
  clearTimeout(watchdog)
  off?.()
  reduced.removeEventListener('change', finish)
  const video = film.value!
  video.pause()
  video.removeAttribute('src')
  video.load()
})
</script>

<template>
  <section class="overture" aria-label="观象开场">
    <div ref="veil" class="veil"></div>
    <video
      ref="film"
      :src="saveData ? undefined : url"
      :data-quality="ultra ? '4k' : '1080p'"
      muted
      playsinline
      preload="auto"
      aria-hidden="true"
      @error="mediaError"
    />
    <canvas ref="dial" :width="width" :height="height" aria-hidden="true" />
    <button v-if="!arriving" @click="finish">跳过开场 <span>↗</span></button>
  </section>
</template>

<style scoped>
.overture,
.veil,
video,
canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.overture {
  z-index: 5;
}
.veil {
  background: radial-gradient(ellipse at 48% 45%, #18212b, #05070a 71%, #010203);
}
video,
canvas {
  object-fit: cover;
}

button {
  position: absolute;
  bottom: 5vh;
  right: var(--pad);
  pointer-events: auto;
  font-size: 13px;
  letter-spacing: 0.14em;
  color: #ffffffc2;
  text-shadow: 0 1px 6px black;
}
button span {
  font-size: 17px;
}
</style>
