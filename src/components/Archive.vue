<script setup lang="ts">
import { ref, reactive, computed, watchEffect } from 'vue'
import { label, type Catalog, type Star } from '../domain/types'
import { periods, nearest, snapshot, type Draft } from '../astro/archive'
import { localStamp } from '../astro/labs'
import { poster, editions } from '../render/poster'
import { useViewStore } from '../stores/view'
const props = defineProps<{ id: string; catalog: Catalog }>()
const emit = defineEmits<{ select: [s: Star] }>()
const v = useViewStore()
const offset = v.site.zone === 'Asia/Shanghai' ? 8 : Number(v.site.zone.slice(3))
const start = localStamp(v.utcMs + (offset - 8) * 3600000)
const year = Number(start.slice(0, 4))
const period = ref(-1),
  age = ref(20),
  limit = ref(2100)
const stars = computed(() =>
  (period.value >= 0 || (Number.isFinite(age.value) && age.value >= 0 && age.value <= 150)) &&
  limit.value >= 1 &&
  limit.value <= 5000
    ? nearest(props.catalog.stars, year, age.value, period.value, limit.value)
    : [],
)
const draft = reactive<Draft>({
  date: start.slice(0, 10),
  clock: start.slice(11),
  name: v.site.name,
  lat: v.site.latDeg,
  lon: v.site.lonDegEast,
  offset,
  hide: true,
})
const style = ref(0),
  preview = ref<HTMLCanvasElement>(),
  feedback = ref('')
const result = ref<ReturnType<typeof poster>>()
const valid = computed(() => !!snapshot(draft))
watchEffect(
  () => {
    if (preview.value) result.value = poster(preview.value, draft, style.value, props.catalog)
  },
  { flush: 'post' },
)
const key = 'guanxiang.sky.v1'
function record(action: string) {
  try {
    if (action === 'save' && valid.value) {
      localStorage.setItem(key, JSON.stringify(draft))
      feedback.value = '已保存到本机，再次保存会覆盖此条记录'
    }
    if (action === 'read') {
      const data = JSON.parse(localStorage.getItem(key) || 'null')
      if (!data || !snapshot(data)) {
        feedback.value = '未找到可读取的记录'
        return
      }
      Object.assign(draft, data)
      feedback.value = '已读取，可继续编辑'
    }
    if (action === 'delete') {
      localStorage.removeItem(key)
      feedback.value = '本机记录已清除'
    }
  } catch {
    feedback.value = '本机存储不可用，仍可编辑与导出'
  }
}
function download() {
  if (!valid.value) return
  const title = editions[style.value]
  preview.value?.toBlob((blob) => {
    if (!blob) {
      feedback.value = '导出失败，请重试'
      return
    }
    const a = document.createElement('a'),
      url = URL.createObjectURL(blob)
    a.download = '观象-' + title + '.png'
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }, 'image/png')
}
</script>
<template>
  <div class="archive">
    <template v-if="id === 'light'">
      <section>
        <small>时空　/　{{ year }} 年的来信</small>
        <h1>星光年代</h1>
        <p>现在抵达的星光，是什么时候出发的？</p>
        <label
          >寻找方式<select v-model.number="period">
            <option :value="-1">按年龄匹配</option>
            <option v-for="([name, from, to], i) in periods" :key="name" :value="i">
              {{ name }} · {{ from }} – {{ to }} 年
            </option>
          </select></label
        >
        <label v-if="period < 0"
          >年龄（岁）<input type="number" min="0" max="150" v-model.number="age"
        /></label>
        <label
          >距离上限（光年）<input type="number" min="1" max="5000" v-model.number="limit"
        /></label>
        <p>每光年约对应一年的光行时间。以观测年份倒推，接近朝代边界时只能估算。</p>
        <small
          >HYG 4.1 ·
          排除空值、非正距离和距离哨兵。星表测距有误差，此处未逐星复核视差质量。点击星名回到观星。</small
        >
      </section>
      <section>
        <h2 v-if="stars.length">
          {{ stars[0].delta > 0.5 ? '没有精确匹配，以下最接近' : '抵达这一年的星光' }}
        </h2>
        <p v-else>没有符合条件的恒星，请调整年龄或距离上限。</p>
        <button v-for="r in stars" :key="r.s.id" class="match" @click="emit('select', r.s)">
          <div>
            {{ label(r.s) }}<small>{{ r.s.id }}</small>
          </div>
          <span
            >约 {{ r.distance.toFixed(1) }} 光年<br />约
            {{ r.year > 0 ? r.year : '前 ' + (1 - r.year) }} 年</span
          >
          <small
            >{{ r.delta === 0 ? '落在范围内' : '相差 ' + r.delta.toFixed(2) + ' 年' }}　↗</small
          >
        </button>
      </section></template
    >
    <template v-else>
      <section>
        <small>时空　/　全天图</small>
        <h1>个人星空</h1>
        <div class="grid">
          <label
            >当地日期<input type="date" min="1900-01-01" max="2100-12-31" v-model="draft.date"
          /></label>
          <label>当地时间<input type="time" v-model="draft.clock" /></label>
          <label>地点名称<input maxlength="18" v-model="draft.name" /></label>
          <label
            >UTC 偏移（小时）<input
              type="number"
              min="-12"
              max="14"
              step=".25"
              v-model.number="draft.offset"
          /></label>
          <label
            >纬度（北正）<input
              type="number"
              min="-90"
              max="90"
              step="any"
              v-model.number="draft.lat"
          /></label>
          <label
            >经度（东正）<input
              type="number"
              min="-180"
              max="180"
              step="any"
              v-model.number="draft.lon"
          /></label>
        </div>
        <div class="switch">
          <button
            v-for="(s, i) in editions"
            :key="s"
            :aria-pressed="style === i"
            @click="style = i"
          >
            {{ s }}
          </button>
        </div>
        <label class="hide"><input type="checkbox" v-model="draft.hide" />在海报上隐藏地点</label>
        <button class="export" :disabled="!valid" @click="download">导出 PNG　↓</button>
        <p>点击保存后，日期、时间和坐标会留在此浏览器。请用同一地址读取。</p>
        <div>
          <button :disabled="!valid" @click="record('save')">保存到本机</button
          ><button @click="record('read')">读取记录</button
          ><button @click="record('delete')">清除记录</button>
        </div>
        <small role="status">{{ feedback }}</small>
      </section>
      <section>
        <canvas v-show="valid" ref="preview" aria-label="海报预览" />
        <div v-if="valid && result">
          <small>地平线上方的行星　{{ result.planets }}<br />部分星宿　{{ result.mansions }}</small>
        </div>
        <p v-else>请检查日期、时间、时区和坐标。年份范围为 1900 至 2100。</p>
      </section></template
    >
  </div>
</template>
<style scoped>
.archive {
  display: grid;
  grid-template-columns: 37% 55%;
  gap: 8%;
  align-items: center;
  margin: auto;
  width: min(81vw, 1330px);
  min-height: 100%;
  padding: 9vh 0 3vh;
}
h1 {
  font-size: clamp(28px, 3vw, 48px);
}
label,
small {
  font-size: 13px;
  line-height: 1.8;
  color: var(--dim);
}
label {
  display: block;
  margin: 8px 0;
}
input:not([type='checkbox']),
select {
  display: block;
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--edge);
  color: var(--paper);
  background: #091524;
  padding: 8px;
  color-scheme: dark;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
.match {
  width: 100%;
  justify-content: space-between;
  text-align: left;
  border-bottom: 1px solid var(--edge);
  padding: 12px;
  font-size: 15px;
  line-height: 1.7;
}
.match div {
  width: 37%;
  font-size: 19px;
  font-family: var(--song);
}
.match div small {
  display: block;
  font: 12px var(--num);
  margin-top: 3px;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 18px;
}
.switch {
  margin: 12px 0;
}
.export {
  background: var(--gold);
  color: #071322;
  padding: 10px 24px;
}
.hide {
  display: inline-block;
  margin-right: 18px;
}
canvas {
  width: min(100%, 69vh);
  display: block;
  margin: auto;
}
section + section {
  text-align: center;
}
p {
  font-size: 14px;
}
</style>
