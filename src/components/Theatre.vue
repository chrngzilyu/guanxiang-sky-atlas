<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { theatre, type SceneState } from '../render/orbitTheatre'
const props = defineProps<{ state: SceneState }>()
const emit = defineEmits<{ move: [value: number] }>()
const target = ref<HTMLCanvasElement>(),
  error = ref(false)
let model: ReturnType<typeof theatre> | undefined
function load() {
  error.value = false
  try {
    model = theatre(
      target.value!,
      () => props.state,
      (p) => emit('move', p),
    )
  } catch (e) {
    console.error(e)
    error.value = true
  }
}
watch(
  () => props.state,
  () => model?.dirty(),
  { deep: true },
)
onMounted(load)
onBeforeUnmount(() => model?.dispose())
</script>
<template>
  <div class="theatre">
    <canvas ref="target" aria-label="三维演示，拖动旋转，滚轮缩放"></canvas>
    <button class="reset" @click="model?.reset()">↺　复位视角</button>
    <small v-if="!error" class="hint">拖动旋转　·　滚轮缩放</small>
    <button v-else class="retry" @click="load">重新加载三维画面</button>
    <slot />
  </div>
</template>
<style scoped>
.theatre {
  position: relative;
  height: clamp(280px, 51vh, 680px);
  isolation: isolate;
  overflow: hidden;
  background: radial-gradient(ellipse at 47% 50%, #14324f8c, transparent 72%);
}
canvas {
  width: 100%;
  height: 100%;
  display: block;
  cursor: grab;
  touch-action: none;
}
canvas:active {
  cursor: grabbing;
}
.hint,
.reset,
.retry {
  position: absolute;
  bottom: 3%;
  font-size: 12px;
  color: #abc5dc;
  letter-spacing: 0.1em;
}
.hint {
  left: 1.5%;
  pointer-events: none;
}
.reset {
  right: 1.5%;
  padding: 0;
}
.retry {
  inset: 30%;
}
</style>
