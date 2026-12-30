<script setup lang="ts">
import { ref, reactive, computed, watchEffect, onMounted } from 'vue'
import { label, type Catalog, type Star } from '../domain/types'
import { periods, nearest, snapshot, type Draft } from '../astro/archive'
import { localStamp } from '../astro/labs'
import { poster, editions } from '../render/poster'
import { useViewStore } from '../stores/view'
import {
  SkyStoreError,
  createEmptyArchive,
  createSavedSky,
  describeStorageError,
  loadLocalArchive,
  mergeArchives,
  parseSkyArchive,
  removeSkyRecord,
  saveLocalArchive,
  serializeSkyArchive,
  upsertSkyRecord,
  type SavedSky,
  type SkyArchive,
} from '../astro/skyArchive'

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
  feedback = ref(''),
  storageWarning = ref('')
const result = ref<ReturnType<typeof poster>>()
const valid = computed(() => !!snapshot(draft))
watchEffect(
  () => {
    if (preview.value) result.value = poster(preview.value, draft, style.value, props.catalog)
  },
  { flush: 'post' },
)

// 本地存档状态：v2 可以保存多条配置，并兼容旧版 v1 单条草稿。
const archive = ref<SkyArchive>(createEmptyArchive())
const currentId = ref<string | null>(null)
const recordName = ref('')
const fileInput = ref<HTMLInputElement>()
const sortedRecords = computed(() =>
  [...archive.value.records].sort((a, b) => b.updatedAt - a.updatedAt),
)

onMounted(() => {
  try {
    const loaded = loadLocalArchive(localStorage)
    archive.value = loaded.archive
    if (loaded.corrupt) {
      feedback.value = '本机新版存档无法解析，已按空存档打开；原始数据没有被覆盖。'
      storageWarning.value =
        '可以尝试导入之前导出的 JSON 备份；确认不需要后，再清除本站点的浏览器数据。'
    } else if (loaded.migrated) {
      feedback.value = `已把旧版记录迁移为 v2 存档（共 ${loaded.archive.records.length} 条）。`
      if (loaded.writeError) storageWarning.value = describeStorageError(loaded.writeError)
    }
  } catch (error) {
    storageWarning.value = describeStorageError(error)
  }
})

function writeArchive(next: SkyArchive, success: string) {
  archive.value = next
  try {
    saveLocalArchive(localStorage, next)
    storageWarning.value = ''
    feedback.value = success
    return true
  } catch (error) {
    storageWarning.value = describeStorageError(error)
    feedback.value = '修改已保留在当前页面，但未写入本机：' + storageWarning.value
    return false
  }
}

function saveRecord() {
  if (!valid.value) {
    feedback.value = '请先修正日期、时间、时区或坐标，再保存配置。'
    return
  }
  const existing = currentId.value
    ? archive.value.records.find((item) => item.id === currentId.value)
    : undefined
  const stamp = Date.now()
  const record: SavedSky = existing
    ? {
        ...existing,
        name: recordName.value.trim().slice(0, 40) || existing.name,
        draft: { ...draft },
        updatedAt: stamp,
      }
    : createSavedSky(draft, recordName.value, stamp)
  writeArchive(
    upsertSkyRecord(archive.value, record),
    existing ? `已更新「${record.name}」` : `已保存「${record.name}」`,
  )
  currentId.value = record.id
  recordName.value = record.name
}

function newRecord() {
  currentId.value = null
  recordName.value = ''
  feedback.value = '已切换到新记录：填好名称和参数后点击“保存为新记录”。'
}

function readRecord(record: SavedSky) {
  Object.assign(draft, record.draft)
  currentId.value = record.id
  recordName.value = record.name
  feedback.value = `已读取「${record.name}」，可继续编辑后更新。`
}

function removeCurrent() {
  if (!currentId.value) return
  const target = archive.value.records.find((item) => item.id === currentId.value)
  const next = removeSkyRecord(archive.value, currentId.value)
  writeArchive(next, `已删除「${target?.name ?? '当前记录'}」`)
  currentId.value = null
  recordName.value = ''
}

function triggerDownload(blob: Blob, filename: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.download = filename
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function exportArchive() {
  const hasSaved = archive.value.records.length > 0
  if (!hasSaved && !valid.value) {
    feedback.value = '还没有可导出的配置，请先填写有效参数并保存。'
    return
  }
  // 没有任何已保存记录时，把当前表单也带上，避免用户忘了点保存就导出空文件。
  const payload: SkyArchive = hasSaved
    ? archive.value
    : { version: 2, records: [createSavedSky(draft, recordName.value)] }
  const blob = new Blob([serializeSkyArchive(payload)], { type: 'application/json' })
  const date = new Date().toISOString().slice(0, 10)
  triggerDownload(blob, `观象-星空配置-${date}.json`)
  feedback.value = `已导出 ${payload.records.length} 条配置 JSON，可在其他浏览器导入。`
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const incoming = parseSkyArchive(await file.text())
    if (incoming.records.length === 0) {
      feedback.value = '导入失败：文件里没有可导入的配置。'
      return
    }
    const merged = mergeArchives(archive.value, incoming)
    if (merged.added === 0) {
      feedback.value = `没有新增配置：${merged.skipped} 条相同记录已存在。`
      return
    }
    writeArchive(
      merged.archive,
      `已导入 ${merged.added} 条配置${merged.skipped ? `，跳过 ${merged.skipped} 条相同记录` : ''}`,
    )
  } catch (error) {
    feedback.value =
      error instanceof SkyStoreError
        ? '导入失败：' + error.message
        : '导入失败：' + describeStorageError(error)
  } finally {
    input.value = ''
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
    triggerDownload(blob, '观象-' + title + '.png')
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
        <p>
          点击保存后，日期、时间和坐标会留在此浏览器。请用同一地址读取；也可以导出 JSON
          备份，在其他浏览器导入。
        </p>

        <div class="records">
          <div class="records-head">
            <h3>
              本机配置 <small>存档 v{{ archive.version }}</small>
            </h3>
            <span>{{ archive.records.length }} / 100</span>
          </div>
          <label
            >配置名称<input
              maxlength="40"
              v-model="recordName"
              placeholder="例如：天津冬夜"
              @keyup.enter="saveRecord"
          /></label>
          <div class="record-actions">
            <button :disabled="!valid" @click="saveRecord">
              {{ currentId ? '更新当前记录' : '保存为新记录' }}
            </button>
            <button :disabled="!currentId" @click="newRecord">新建</button>
            <button :disabled="!currentId" @click="removeCurrent">删除当前</button>
          </div>
          <ul v-if="sortedRecords.length" class="saved-list">
            <li v-for="r in sortedRecords" :key="r.id">
              <button :aria-pressed="r.id === currentId" @click="readRecord(r)">
                <span>{{ r.name }}</span>
                <small>{{ r.draft.date }} {{ r.draft.clock }} · {{ r.draft.name }}</small>
              </button>
            </li>
          </ul>
          <p v-else class="empty">还没有保存的配置。保存后可一次导出全部配置，在其他浏览器导入。</p>
          <div class="record-actions">
            <button :disabled="!archive.records.length && !valid" @click="exportArchive">
              导出全部配置 JSON ↓
            </button>
            <button @click="fileInput?.click()">导入配置 JSON ↑</button>
            <input
              ref="fileInput"
              class="file"
              type="file"
              accept=".json,application/json"
              aria-label="选择要导入的配置 JSON 文件"
              @change="importFile"
            />
          </div>
          <small role="status">{{ feedback }}</small>
          <small v-if="storageWarning" class="storage-warning" role="alert">{{
            storageWarning
          }}</small>
          <p class="hint">
            存档带版本号 v{{ archive.version }}，旧版 v1
            记录首次打开会自动迁移；导入配置会合并到现有记录，不会覆盖已保存的其他配置。
          </p>
        </div>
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
.records {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--edge);
}
.records-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.records-head h3 {
  margin: 0 0 6px;
  font: 20px var(--song);
  letter-spacing: 0.06em;
}
.records-head span {
  font: 12px var(--num);
  color: var(--dim);
}
.record-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin: 8px 0;
}
.record-actions button {
  border-bottom: 1px solid var(--edge);
  padding: 6px 4px;
  font-size: 13px;
}
.record-actions button:hover:not(:disabled) {
  border-color: var(--gold);
}
.saved-list {
  list-style: none;
  margin: 10px 0;
  padding: 0;
  max-height: 170px;
  overflow: auto;
  scrollbar-width: thin;
}
.saved-list li + li {
  border-top: 1px solid #bed6fa18;
}
.saved-list button {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  text-align: left;
  padding: 8px 4px;
  font-size: 14px;
}
.saved-list button[aria-pressed='true'] {
  color: var(--gold);
  background: #ebcb9410;
}
.saved-list small {
  flex: none;
  font: 11px var(--num);
}
.empty {
  margin: 8px 0;
  font-size: 13px;
  color: var(--dim);
}
.file {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.storage-warning {
  display: block;
  color: #ffb7a3;
  line-height: 1.65;
}
.hint {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--dim);
}
@media (max-width: 760px) {
  .archive {
    grid-template-columns: 1fr;
    width: min(92vw, 560px);
    gap: 22px;
    align-items: start;
    padding: 8vh 0 3vh;
  }
  section + section {
    text-align: left;
  }
  .saved-list {
    max-height: 150px;
  }
}
</style>
