<script setup lang="ts">
import { dragVector, skyFeel } from '../render/weightedDrag'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
import OpeningSequence from './OpeningSequence.vue'
import WikiExcerpt from './WikiExcerpt.vue'
import { wiki, wikiUrl, loadWiki } from '../astro/wiki'
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import type { RecordsByHip } from '../astro/records'
import RegionArticle from './RegionArticle.vue'
import { earliest, latest } from '../astro/day'
import DayScale from './DayScale.vue'
import SolarArticle from './SolarArticle.vue'
import { solarStories } from '../content/portraits'
import { membership, type Group } from '../astro/membership'
import { describeStar } from '../astro/profile'
import { useViewStore } from '../stores/view'
import { SkyRenderer, type Overlay } from '../render/SkyRenderer'
import { label, type Star, type Catalog, tianguan, startTime, clamp, wrap } from '../domain/types'
import { onStage } from '../render/stageClock'
import { Vector3, Matrix3 } from 'three'
import { fitFigure } from '../render/fitFigure'
import { eq, rotation } from '../astro/sky'
import { obscured, curvature, focal, unproject, frameRays } from '../render/horizon'
import { starAt, searchStars, nextNight, rad } from '../astro/sky'
import { byId, apparent, nextAbove, searchBodies, type SolarTarget } from '../astro/bodies'
import { atlas, type Area } from '../astro/atlas'
import { figures } from '../render/figures'
import { Ambience } from '../render/ambience'
import { topics, labs } from '../content/labs'
import Glyph from './Glyph.vue'

// 重型面板改为按需加载：首次打开星图时只下载首屏必要的代码，
// 用户点击「时空」「天象志」或进入天体特写时再加载对应的 chunk。
const GuestStar = defineAsyncComponent(() => import('./GuestStar.vue'))
const Archive = defineAsyncComponent(() => import('./Archive.vue'))
const Lab = defineAsyncComponent(() => import('./Lab.vue'))
const Chronicles = defineAsyncComponent(() => import('./Chronicles.vue'))
const BodyDetail = defineAsyncComponent(() => import('./BodyDetail.vue'))

const v = useViewStore()
const records = shallowRef<RecordsByHip>({})
const failedRecords = ref(false)
async function loadRecords(signal?: AbortSignal) {
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'data/observations.json', { signal })
    if (!response.ok) throw Error()
    const book = await response.json()
    if (!book?.[15404]?.spin) throw Error()
    if (!signal?.aborted) {
      records.value = book
      failedRecords.value = false
    }
  } catch {
    if (!signal?.aborted) failedRecords.value = true
  }
}
const canvas = ref<HTMLCanvasElement>(),
  ink = ref<HTMLCanvasElement>(),
  input = ref<HTMLInputElement>()
const data = shallowRef<Catalog>(),
  failure = ref(''),
  message = ref(''),
  query = ref(''),
  search = ref(false)
const info = ref<HTMLDialogElement>(),
  panel = ref<HTMLDialogElement>()
const ui = reactive<Overlay>({
  paused: false,
  area: null,
  pollution: 0,
  ground: 'auto',
  enhanced: true,
  detail: null,
  lens: false,
  x: innerWidth / 2,
  y: innerHeight / 2,
  radius: 220,
  clean: false,
  dawn: -1,
  hover: '',
  overArt: '',
  group: '',
})
const environment = ref<HTMLDialogElement>()
const offset = ref(8)
const siteDraft = reactive({ name: '天津', lat: 39.13, lon: 117.2, offset: 8 })
function editSite() {
  Object.assign(siteDraft, {
    name: v.site.name,
    lat: v.site.latDeg,
    lon: v.site.lonDegEast,
    offset: offset.value,
  })
  environment.value?.showModal()
}
function applySite() {
  const d = siteDraft
  if (!d.name.trim() || ![d.lat, d.lon, d.offset].every(Number.isFinite)) return
  if (v.sphere) leaveSphere()
  v.site = {
    name: d.name.trim(),
    latDeg: d.lat,
    lonDegEast: d.lon,
    elevationM: 0,
    zone: 'UTC' + (d.offset >= 0 ? '+' : '') + d.offset,
  }
  offset.value = d.offset
  environment.value?.close()
}
let sound: Ambience | undefined
const audible = ref(false),
  opening = ref(false)
const arriving = ref(false)
function reveal(seconds: number) {
  renderer?.setOpening(seconds)
  arriving.value = seconds > 2.08
}
function dismiss() {
  if (!opening.value) return
  renderer?.setOpening(null)
  arriving.value = false
  opening.value = false
}
function intro() {
  if (reducedMotion.matches) return
  opening.value = true
  renderer?.setOpening(-1)
}
// A page restored from the back/forward cache doesn't mount again.
function restoreOpening(event: PageTransitionEvent) {
  if (
    !event.persisted ||
    !renderer ||
    ui.detail ||
    ui.dawn >= 0 ||
    document.querySelector('dialog[open]')
  )
    return
  intro()
}
async function toggleSound() {
  if (sound) {
    sound.dispose()
    sound = undefined
    audible.value = false
    return
  }
  try {
    sound = new Ambience()
    await sound.start()
    audible.value = !!sound
  } catch {
    sound?.dispose()
    sound = undefined
    notice('浏览器未允许声音，可继续静音观测')
  }
}
watch(
  () => ui.dawn >= 0 || ui.paused,
  (active) => sound?.level(active),
)
const savedLens = ref(false)
const innerH = ref(innerHeight)
function viewport() {
  innerH.value = innerHeight
}
const fixed = ref(false)
const channels = [
  ['none', '自然', 'natural'],
  ['modern', '现代星座', 'modern'],
  ['chinese', '中国星官', 'chinese'],
] as const
const catalog = computed(() => new Map(data.value?.stars.map((s) => [s.id, s])))
const star = computed(() => (v.selected ? catalog.value.get(v.selected) : undefined))
const body = computed(() => byId.get(v.selected ?? ''))
const solar = computed(() => (body.value ? apparent(body.value, v.utcMs, v.site) : null))
const position = computed(() => (star.value ? starAt(star.value, v.utcMs, v.site) : solar.value))
const areas = computed(() => (data.value ? atlas(data.value) : []))
const index = computed(() => (data.value ? membership(data.value, areas.value) : undefined))
const areaResults = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  return areas.value
    .filter((a) => [a.key, a.name, a.alias].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.name === q) - Number(a.name === q))
    .slice(0, 6)
})
const reading = shallowRef<Group>()
const reader = ref<HTMLElement>()
const leaf = ref(0)
const hasNotes = computed(
  () =>
    !!(
      body.value ||
      profile.value?.sections.length ||
      profile.value?.history.length ||
      profile.value?.sources.length ||
      (star.value && wiki.value[star.value.id]?.lead && profile.value?.intro)
    ),
)
const columns = computed(() =>
  reading.value
    ? ['百科', '星图导览', '成员索引']
    : [
        star.value && !wiki.value[star.value.id]?.lead ? '概览' : '百科',
        hasNotes.value ? '观象手记' : '',
        '观测数据',
      ],
)
function switchLeaf(i: number) {
  leaf.value = i
  if (reader.value) reader.value.scrollTop = 0
}
function snapshot() {
  const el = reader.value
  return {
    article: reading.value,
    leaf: leaf.value,
    selected: v.selected,
    culture: v.culture,
    group: ui.group,
    area: ui.area,
    tracking: v.tracking,
    trail: v.trail,
    top: el?.scrollTop ?? 0,
    focus: el ? [...el.querySelectorAll('button,summary')].indexOf(document.activeElement!) : -1,
    expanded: el ? [...el.querySelectorAll('details')].map((n) => n.open) : [],
  }
}
const pages = shallowRef<ReturnType<typeof snapshot>[]>([])
function resetPages() {
  leaf.value = 0
  pages.value = []
  reading.value = undefined
}
function readPage(item: Group | Star) {
  stopFlight()
  ui.hover = ''
  pages.value = [...pages.value, snapshot()]
  leaf.value = 0
  if ('anchors' in item) reading.value = item
  else {
    reading.value = undefined
    ui.area = null
    ui.group = ''
    v.tracking = v.trail = false
    v.selected = item.id
  }
  nextTick(() => {
    if (reader.value) {
      reader.value.scrollTop = 0
      reader.value.focus({ preventScroll: true })
    }
  })
}
function prior() {
  const state = pages.value.at(-1)
  if (!state) return
  pages.value = pages.value.slice(0, -1)
  leaf.value = state.leaf
  reading.value = state.article
  v.selected = state.selected
  v.culture = state.culture
  ui.hover = ''
  ui.group = state.group
  ui.area = state.area
  v.tracking = state.tracking
  v.trail = state.trail
  nextTick(() => {
    const el = reader.value
    if (!el) return
    el.querySelectorAll('details').forEach((n, i) => (n.open = state.expanded[i] ?? false))
    el.scrollTop = state.top
    const btn = el.querySelectorAll<HTMLElement>('button,summary')[state.focus]
    ;(btn ?? el).focus({ preventScroll: true })
  })
}
let flight: (() => void) | undefined
function stopFlight() {
  flight?.()
  flight = undefined
}
function showRegion(g: Group) {
  stopFlight()
  renderer?.motion.stop()
  const a = areas.value.find((a) => index.value?.groups.get(a.key) === g)
  const anchor =
    a?.anchor ??
    [...g.anchors]
      .map((id) => index.value?.catalog.get(id))
      .filter((s): s is Star => !!s)
      .sort((a, b) => a.mag - b.mag)[0]
  if (!anchor) return
  if (v.sphere) leaveSphere()
  v.tracking = false
  v.selected = anchor.id
  highlight(g)
  ui.area = a ?? null
  const m = new Matrix3().fromArray(rotation(v.utcMs, v.site).flat())
  const rays = [...g.anchors].flatMap((id) => {
    const star = index.value?.catalog.get(id)
    return star ? [new Vector3(...eq(star.raDeg, star.decDeg)).applyMatrix3(m)] : []
  })
  if (a && (figures[a.key] || a.key === '白虎')) {
    const paper = fitFigure(a, catalog.value).matrix.invert()
    for (const x of [0.05, 0.5, 0.95])
      for (const y of [0.05, 0.5, 0.95])
        rays.push(new Vector3(x, y, 1).applyMatrix3(paper).normalize().applyMatrix3(m))
  }
  if (ui.ground !== 'hidden' && rays.some((r) => obscured(r.x, r.y, r.z))) showSphere(false)
  nextTick(() => {
    if (v.selected !== anchor.id) return
    const left = document.querySelector('.details')?.getBoundingClientRect().right ?? 0
    const end = frameRays(
      rays,
      innerWidth,
      innerHeight,
      Math.min(left + 24, innerWidth * 0.45),
      v.science,
    )
    const t0 = performance.now(),
      az = v.azDeg,
      alt = v.altDeg,
      f = v.fovDeg
    const travel = (t: number) => {
      const u = matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 1
          : clamp((t - t0) / 620, 0, 1),
        k = u * u * (3 - 2 * u)
      v.pan(az + k * (wrap(end.azDeg - az + 180) - 180), alt + k * (end.altDeg - alt))
      v.zoom(f + k * (end.fov - f))
      if (u >= 1) stopFlight()
    }
    flight = onStage(travel)
    travel(t0)
  })
}
const extraResults = computed(() => {
  const q = query.value.trim()
  if (!q || !index.value) return []
  return [...new Set(index.value.groups.values())]
    .filter((g) => g.chinese && g.title.includes(q) && !areas.value.some((a) => a.name === g.title))
    .sort((a, b) => a.title.length - b.title.length)
    .slice(0, 4)
})
function openGroup(g: Group) {
  if (chapter.value === 'atlas') closeBook()
  clearStar()
  search.value = false
  query.value = ''
  input.value?.blur()
  reading.value = g
  showRegion(g)
}
function closeMenus(e: PointerEvent) {
  const el = e.target as HTMLElement
  if (el !== canvas.value) renderer?.motion.stop()
  if (!el.closest('.chapters')) menu.value = ''
  if (!el.closest('.search')) search.value = false
}
function returnToGround() {
  if (v.sphere) leaveSphere()
  else ui.ground = 'auto'
}
function chooseArea(a: Area) {
  openGroup(index.value!.groups.get(a.key)!)
}
function submit() {
  const a = areaResults.value[0],
    s = solarResults.value[0]
  const q = query.value.trim().toLowerCase()
  if (a && [a.name, a.key, a.alias].some((k) => k.toLowerCase() === q)) chooseArea(a)
  else if (s) choose(s)
  else if (
    extraResults.value[0]?.title === q &&
    !results.value.some((s) => label(s) === q || s.cn === q)
  )
    openGroup(extraResults.value[0])
  else if (results.value.length) choose(results.value[0])
  else if (extraResults.value[0]) openGroup(extraResults.value[0])
  else if (a) chooseArea(a)
}
const solarResults = computed(() => searchBodies(query.value))
function blocked(azDeg: number, altDeg: number) {
  const az = azDeg * rad,
    alt = altDeg * rad
  return obscured(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt))
}
const below = computed(
  () => !!position.value && blocked(position.value.azDeg, position.value.altDeg),
)
const results = computed(() =>
  query.value.trim()
    ? searchStars(data.value?.stars ?? [], query.value, label)
    : [26451, 27989, 21421, 24436, 11767]
        .map((i) => catalog.value.get(`hip:${i}`))
        .filter((s): s is Star => !!s),
)
const profile = computed(() =>
  star.value && index.value
    ? describeStar(star.value, index.value, ui.group, records.value)
    : undefined,
)
function pointRoute(target: Star) {
  const h = starAt(target, v.utcMs, v.site)
  const behind = blocked(h.azDeg, h.altDeg)
  if (solid.value && behind) {
    notice(label(target) + (h.altDeg < 0 ? '在地平线下' : '被山脊遮挡'))
    return
  }
  renderer?.motion.stop()
  v.pan(h.azDeg, behind && ui.ground === 'auto' ? Math.min(-6, h.altDeg) : h.altDeg)
  if (v.fovDeg < 32 || v.fovDeg > 65) v.zoom(46)
  ui.hover = target.id === v.selected ? '' : target.id
}
const localDirection = computed(() => {
  if (!position.value) return ''
  const { azDeg, altDeg } = position.value
  const dir = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(azDeg / 45) % 8]
  return (
    v.site.name +
    ' · ' +
    date.value +
    ' ' +
    clock.value.slice(0, 5) +
    '　' +
    dir +
    '方 ' +
    azDeg.toFixed(1) +
    '°，' +
    (altDeg < 0 ? '地平线下 ' : '高度 ') +
    Math.abs(altDeg).toFixed(1) +
    '°' +
    (altDeg >= 0 && below.value ? '，山脊后方' : '')
  )
})
function highlight(g: Group) {
  ui.area = null
  changeCulture(g.chinese ? 'chinese' : 'modern')
  ui.group = g.id
}
const zoneMs = computed(() => offset.value * 3600000),
  hour = 3600000
const local = computed(() => new Date(v.utcMs + zoneMs.value).toISOString())
const clock = computed(() => local.value.slice(11, 19))
const date = computed(() => local.value.slice(0, 10))
const solid = computed(() => ui.ground === 'solid' && !v.sphere)
watch(
  () => ui.ground,
  (mode) => {
    if (v.sphere) leaveSphere()
    renderer?.motion.stop()
    if (mode === 'solid' && (v.altDeg < 0 || below.value)) v.pan(v.azDeg, Math.max(0, v.altDeg))
  },
)
function lookBelow() {
  if (solid.value) showSphere()
  else {
    center()
    v.altDeg = Math.min(-4, v.altDeg)
    if (position.value && position.value.altDeg - v.altDeg > v.fovDeg * 0.38) v.zoom(46)
  }
}
let renderer: SkyRenderer | undefined, request: AbortController | undefined
let groundView: {
  az: number
  alt: number
  fov: number
  time: number
  speed: number
  tracking: boolean
} | null = null
function showSphere(move = true) {
  groundView = {
    az: v.azDeg,
    alt: v.altDeg,
    fov: v.fovDeg,
    time: v.utcMs,
    speed: v.speed,
    tracking: v.tracking,
  }
  v.speed = 0
  v.sphere = true
  if (move) center()
}
function leaveSphere() {
  stopFlight()
  v.sphere = false
  if (groundView) {
    v.pan(groundView.az, groundView.alt)
    v.zoom(groundView.fov)
    v.setTime(groundView.time)
    v.speed = groundView.speed
    v.tracking = groundView.tracking
    groundView = null
  }
}
function clearStar() {
  stopFlight()
  resetPages()
  renderer?.motion.stop()
  ui.hover = ui.overArt = ''
  ui.group = ''
  ui.area = null
  if (v.sphere) leaveSphere()
  v.clear()
}
let lastPointer = [innerWidth / 2, innerHeight / 2]
let down:
  | { id: number; x: number; y: number; ax: number; ay: number; alt: number; moved: boolean }
  | undefined
// 触屏双指缩放状态：记录每根手指的位置以及手势开始时的距离与视野角。
const touchPoints = new Map<number, { x: number; y: number }>()
let pinch: { distance: number; fov: number } | undefined
let timer = 0,
  previousFocus: HTMLElement | null = null
let detailReturn: ReturnType<typeof snapshot> | undefined
function notice(text: string) {
  message.value = text
  clearTimeout(timer)
  timer = window.setTimeout(() => (message.value = ''), 3600)
}
function changeCulture(mode: typeof v.culture) {
  stopFlight()
  ui.group = ''
  ui.overArt = ui.hover = ''
  if (ui.area && (mode === 'none' || ui.area.chinese !== (mode === 'chinese'))) ui.area = null
  v.culture = mode
  closeLens()
}
function closeLens() {
  fixed.value = false
  ui.lens = false
}
function lensToggle() {
  if (!fixed.value && !ui.lens) {
    ui.x = innerWidth / 2
    ui.y = innerHeight / 2
  }
  fixed.value = !fixed.value
  ui.lens = fixed.value
}
function clean() {
  ui.clean = !ui.clean
  closeLens()
  search.value = false
}
function openDetail(target: SolarTarget | Star) {
  stopFlight()
  renderer?.motion.stop()
  previousFocus = document.activeElement as HTMLElement
  detailReturn = reader.value ? snapshot() : undefined
  menu.value = ''
  search.value = false
  query.value = ''
  input.value?.blur()
  ui.detail = {
    target,
    pitch: 0,
    yaw: 0,
    zoom: 1,
    status: 'map' in target && target.map ? 'loading' : 'ready',
  }
}
function closeDetail() {
  ui.detail = null
  nextTick(() => {
    if (reader.value && detailReturn) {
      const state = detailReturn
      reader.value
        .querySelectorAll('details')
        .forEach((n, i) => (n.open = state.expanded[i] ?? false))
      reader.value.scrollTop = state.top
    }
    detailReturn = undefined
    if (previousFocus?.classList.contains('solar-entry'))
      document.querySelector<HTMLButtonElement>('.solar-entry')?.focus()
    else if (previousFocus?.classList.contains('story'))
      document.querySelector<HTMLButtonElement>('.folio-tools .story')?.focus()
    else if (previousFocus !== input.value) previousFocus?.focus()
  })
}
function doubleClick(e: MouseEvent) {
  const picked = renderer?.pick(e.clientX, e.clientY)
  const b = byId.get(picked?.id ?? '')
  if (b) openDetail(b)
  else if (picked && 'hip' in picked && (picked.name || picked.cn || picked.mag <= 1.8))
    openDetail(picked)
}
function choose(s: Star | SolarTarget) {
  if (s.id === 'body:Earth') {
    openDetail(byId.get(s.id)!)
    return
  }
  clearStar()
  v.selected = s.id
  if (!below.value || ui.ground === 'hidden') center()
  search.value = false
  query.value = ''
  input.value?.blur()
}
function center() {
  stopFlight()
  renderer?.motion.stop()
  if (!position.value) return
  v.pan(position.value.azDeg, position.value.altDeg)
  if (v.fovDeg > 46) v.zoom(46)
}
function jump() {
  let next = body.value
    ? nextAbove(body.value, v.utcMs, v.site)
    : star.value
      ? nextNight(star.value, v.utcMs, v.site)
      : null
  // Move past the illustrated ridge as well as the mathematical horizon.
  while (next && ui.ground !== 'hidden' && next <= v.utcMs + 24 * hour) {
    const h = body.value ? apparent(body.value, next, v.site) : starAt(star.value!, next, v.site)
    if (h && !blocked(h.azDeg, h.altDeg)) break
    next = body.value ? nextAbove(body.value, next, v.site) : nextNight(star.value!, next, v.site)
  }
  if (!next || next > v.utcMs + 24 * hour) {
    notice(body.value ? '未来 24 小时内没有合适的升起时段' : '未来 24 小时内没有合适的夜间时段')
    return
  }
  setTime(next)
  v.sphere = false
  center()
}
function setTime(ms: number) {
  v.speed = 0
  v.setTime(ms)
}
function changeSite(name: string) {
  if (v.sphere) leaveSphere()
  offset.value = 8
  v.site = {
    ...v.site,
    name,
    zone: 'Asia/Shanghai',
    latDeg: name === '天津' ? 39.13 : 34.8,
    lonDegEast: name === '天津' ? 117.2 : 114.31,
  }
}
function reset() {
  stopFlight()
  resetPages()
  renderer?.motion.stop()
  ui.group = ''
  ui.hover = ui.overArt = ''
  ui.area = null
  ui.ground = 'auto'
  ui.pollution = 0
  groundView = null
  offset.value = 8
  const eco = v.eco
  v.$reset()
  v.eco = eco
  closeLens()
  ui.clean = false
  ui.enhanced = true
  search.value = false
  query.value = ''
}
const menu = ref(''),
  chapter = ref('')
const book = ref<HTMLDialogElement>()
const isLab = ref(false)
function openBook(id: string, lab = false) {
  stopFlight()
  renderer?.motion.stop()
  isLab.value = lab
  menu.value = ''
  search.value = false
  if (id === 'sn1054') {
    openStory()
    return
  }
  chapter.value = id
  ui.paused = true
  nextTick(() => book.value?.showModal())
}
function closeBook() {
  book.value?.close()
  chapter.value = ''
  ui.paused = false
}
function openStory() {
  stopFlight()
  previousFocus = document.activeElement as HTMLElement
  savedLens.value = fixed.value
  closeLens()
  search.value = false
  ui.dawn = 0
  nextTick(() => panel.value?.showModal())
}
function back() {
  panel.value?.close()
  ui.dawn = -1
  if (savedLens.value) ui.lens = fixed.value = true
  nextTick(() => previousFocus?.focus())
}
function key(e: KeyboardEvent) {
  renderer?.motion.stop()
  if (e.key !== 'Escape') dismiss()
  if (
    e.isComposing ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    info.value?.open ||
    environment.value?.open
  )
    return
  if (ui.dawn >= 0 || ui.detail || ui.paused) return
  if (e.key === 'Escape' && opening.value) {
    dismiss()
    return
  }
  if (e.key === 'Escape') {
    if (menu.value) menu.value = ''
    else if (search.value || document.activeElement === input.value) {
      search.value = false
      input.value?.blur()
    } else if (ui.lens) closeLens()
    else if (ui.clean) ui.clean = false
    else if (v.sphere) leaveSphere()
    else if (pages.value.length) prior()
    else clearStar()
    return
  }
  if (
    (e.target instanceof HTMLInputElement && e.target.type !== 'range') ||
    e.target instanceof HTMLSelectElement
  )
    return
  if (
    e.code === 'Space' &&
    !(
      e.target instanceof HTMLButtonElement ||
      (e.target instanceof HTMLElement && e.target.closest('summary'))
    )
  ) {
    e.preventDefault()
    if (!fixed.value) [ui.x, ui.y] = lastPointer
    ui.lens = true
  }
  if (e.repeat) return
  if (e.key === '/') {
    e.preventDefault()
    ui.clean = false
    nextTick(() => input.value?.focus())
  }
  if (e.code === 'KeyH') clean()
  if (e.code === 'KeyF') fullscreen()
}
function release(e: KeyboardEvent) {
  if (e.code === 'Space' && !fixed.value) ui.lens = false
}
function blur() {
  renderer?.motion.stop()
  down = undefined
  touchPoints.clear()
  pinch = undefined
  if (!fixed.value) ui.lens = false
  ui.overArt = ''
  ui.hover = ''
}
function press(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touchPoints.size === 2) {
      const [a, b] = [...touchPoints.values()]
      pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, fov: v.fovDeg }
      renderer?.motion.stop()
      down = undefined
      return
    }
  }
  if (e.button !== 0 || down) return
  renderer?.motion.stop()
  if (ui.lens && !fixed.value) {
    fixed.value = true
    return
  }
  search.value = false
  input.value?.blur()
  canvas.value?.setPointerCapture(e.pointerId)
  down = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: 0, ay: 0, alt: v.altDeg, moved: false }
}
function move(e: PointerEvent) {
  if (opening.value) return
  if (touchPoints.has(e.pointerId)) {
    touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  // 双指张合：以手势开始时两指距离为基准调整视野角，不触发星体点选。
  if (pinch && touchPoints.size >= 2) {
    const [a, b] = [...touchPoints.values()]
    const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1
    v.zoom(pinch.fov * (pinch.distance / distance))
    return
  }
  if (down && down.id !== e.pointerId) return
  if (!fixed.value) {
    lastPointer = [e.clientX, e.clientY]
    if (ui.lens) {
      ui.x = e.clientX
      ui.y = e.clientY
    }
  }
  if (!down) {
    ui.hover = renderer?.pick(e.clientX, e.clientY)?.id ?? ''
    ui.overArt = renderer?.hoverFigure(e.clientX, e.clientY, ui.hover) ?? ''
    return
  }
  const dx = e.clientX - down.x,
    dy = e.clientY - down.y
  if (!down.moved) {
    if (Math.hypot(dx, dy) <= skyFeel.threshold) return
    v.tracking = false
    renderer?.motion.begin(e.timeStamp)
  }
  stopFlight()
  down.moved = true
  ui.overArt = ''
  ui.hover = ''
  const aspect = innerWidth / innerHeight
  const lens = curvature(v.fovDeg, aspect, v.science)
  const slope = focal(v.fovDeg, lens)
  const ray = (x: number, y: number) => {
    const px = (2 * x - innerWidth) / innerHeight,
      py = 1 - (2 * y) / innerHeight
    const dir = unproject(px, py, slope, lens)
    const angle = Math.acos(clamp(-dir.z, -1, 1)) / (Math.hypot(px, py) || 1)
    return [px * angle, py * angle]
  }
  const [px, py] = dragVector(dx, dy, skyFeel.threshold)
  const start = ray(down.x, down.y),
    end = ray(down.x + px, down.y + py)
  const ax = (skyFeel.gain * (start[0] - end[0])) / rad / Math.max(0.32, Math.cos(down.alt * rad))
  const ay =
    clamp(down.alt + (skyFeel.gain * (start[1] - end[1])) / rad, solid.value ? 0 : -89.9, 89.9) -
    down.alt
  renderer?.motion.push(
    ax - down.ax,
    ay - down.ay,
    e.timeStamp,
    Math.min(102, v.fovDeg * 0.73),
    reducedMotion.matches,
  )
  down.ax = ax
  down.ay = ay
}
function cancelDrag(e: PointerEvent) {
  touchPoints.delete(e.pointerId)
  if (touchPoints.size < 2) pinch = undefined
  if (down?.id === e.pointerId) blur()
}
function up(e: PointerEvent) {
  if (touchPoints.has(e.pointerId)) {
    touchPoints.delete(e.pointerId)
    if (pinch) {
      if (touchPoints.size < 2) pinch = undefined
      return
    }
  }
  if (down?.id !== e.pointerId) return
  if (down?.moved) renderer?.motion.release(e.timeStamp, reducedMotion.matches)
  if (down && !down.moved) {
    const picked = renderer?.pick(e.clientX, e.clientY)
    if (picked) {
      resetPages()
      ui.group = ''
      ui.area = null
      v.selected = picked.id
      v.tracking = false
      ui.clean = false
    } else clearStar()
  }
  down = undefined
}
function wheel(e: WheelEvent) {
  stopFlight()
  renderer?.motion.stop()
  ui.hover = ui.overArt = ''
  down = undefined
  touchPoints.clear()
  pinch = undefined
  if (ui.lens) ui.radius = clamp(ui.radius - e.deltaY * 0.3, 85, innerHeight * 0.55)
  else v.zoom(v.fovDeg * Math.exp(e.deltaY * 0.001))
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('浏览器未允许全屏，可继续在窗口中观测')
  }
}
async function load() {
  request?.abort()
  renderer?.dispose()
  renderer = undefined
  request = new AbortController()
  const signal = request.signal
  failure.value = ''
  data.value = undefined
  try {
    const r = await fetch(import.meta.env.BASE_URL + 'data/stars.json', { signal })
    if (!r.ok) throw Error('星表读取失败')
    const d: Catalog = await r.json()
    if (signal.aborted) return
    if (!d.stars?.some((s) => s.id === tianguan) || !d.groups || !d.paths) throw Error('星表不完整')
    data.value = d
    void loadRecords(signal)
    void loadWiki(signal)
    renderer = new SkyRenderer(
      canvas.value!,
      ink.value!,
      d,
      index.value!,
      v,
      ui,
      (dt) => v.setTime(v.utcMs + dt * v.speed * 1000),
      (text) => {
        if (text.includes('显卡') || !text) failure.value = text
        else notice(text)
      },
    )
    const navigation = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined
    if (navigation?.type !== 'reload') intro()
  } catch {
    if (!signal.aborted) failure.value = '无法加载星空，请检查本地数据和 WebGL 2 支持。'
  }
}
watch([v, ui], () => renderer?.invalidate(), { deep: true })
onMounted(() => {
  load()
  window.addEventListener('pageshow', restoreOpening)
  window.addEventListener('pagehide', dismiss)
  window.addEventListener('resize', viewport)
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', blur)
  document.addEventListener('visibilitychange', blur)
})
onBeforeUnmount(() => {
  stopFlight()
  sound?.dispose()
  clearTimeout(timer)
  request?.abort()
  renderer?.dispose()
  window.removeEventListener('pageshow', restoreOpening)
  window.removeEventListener('pagehide', dismiss)
  window.removeEventListener('resize', viewport)
  window.removeEventListener('keydown', key)
  window.removeEventListener('keyup', release)
  window.removeEventListener('blur', blur)
  document.removeEventListener('visibilitychange', blur)
})
</script>

<template>
  <main
    @pointerdown.capture="dismiss"
    @wheel.capture="dismiss"
    @pointerdown="closeMenus"
    @click="
      ($event as MouseEvent).detail && ($event.target as HTMLElement).closest('button')?.blur()
    "
  >
    <canvas
      ref="canvas"
      class="sky"
      :class="{ pointing: ui.hover }"
      aria-label="拖动观星，滚轮缩放，点击选择恒星"
      @dblclick="doubleClick"
      @pointerdown="press"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="cancelDrag"
      @lostpointercapture="cancelDrag"
      @pointerleave="ui.hover = ui.overArt = ''"
      @wheel.prevent="wheel"
    />
    <canvas ref="ink" class="ink" aria-hidden="true" />
    <div v-if="failure || !data" class="loading" role="status">
      {{ failure || '正在载入星表…' }}<button v-if="failure" @click="load">重新加载</button>
    </div>
    <BodyDetail
      v-else-if="ui.detail"
      :records="records"
      :index="index!"
      v-model="ui.detail"
      @close="closeDetail"
    />
    <template v-else-if="ui.dawn < 0">
      <div
        v-if="ui.lens"
        class="lens"
        :style="{ left: ui.x + 'px', top: ui.y + 'px', width: ui.radius * 2 + 'px' }"
      >
        <span :class="{ above: ui.y + ui.radius > innerH - 165 }"
          >{{ v.culture === 'chinese' ? '现代星座' : '中国星官' }} ·
          {{ fixed ? '已固定' : '滚轮调节' }}</span
        >
      </div>
      <button class="reveal" v-if="ui.clean" aria-label="显示界面" @click="clean">
        <Glyph name="fullscreen" />
      </button>
      <OpeningSequence v-if="opening" :arriving="arriving" @finish="dismiss" @reveal="reveal" />
      <div
        v-if="!ui.clean"
        class="hud"
        :class="{ concealed: opening && !arriving, arriving }"
        :inert="opening && !arriving"
      >
        <header>
          <div class="brand">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor">
              <circle cx="20" cy="20" r="16" />
              <ellipse cx="20" cy="20" rx="21" ry="7" transform="rotate(-37 20 20)" />
              <path d="M20 3Q20 20 33 20Q20 20 20 37Q20 20 7 20Q20 20 20 3" fill="currentColor" />
              <circle cx="32" cy="10" r="2" fill="currentColor" /></svg
            >观象
          </div>
          <nav aria-label="星图">
            <button
              v-for="[id, text, icon] in channels"
              :key="id"
              :aria-pressed="v.culture === id"
              @click="changeCulture(id)"
            >
              <Glyph :name="icon" />{{ text }}
            </button>
            <div class="chapters">
              <button
                :aria-expanded="menu === 'history'"
                @click="menu = menu === 'history' ? '' : 'history'"
              >
                天象志 ﹀
              </button>
              <section class="results" v-if="menu === 'history'">
                <button @click="openBook('sn1054')">天关客星 <small>1054</small></button>
                <button @click="openBook('muye')">牧野之战 <small>三种断代</small></button>
                <button @click="openBook('halley')">哈雷彗星 <small>三次回归</small></button>
                <button v-for="t in topics" :key="t[0]" @click="openBook(t[0])">
                  {{ t[1] }} <small>探究</small>
                </button>
              </section>
            </div>
            <div class="chapters">
              <button
                :aria-expanded="menu === 'labs'"
                @click="menu = menu === 'labs' ? '' : 'labs'"
              >
                时空 ﹀
              </button>
              <section class="results" v-if="menu === 'labs'">
                <button @click="openBook('archive')">个人星空 <small>海报</small></button>
                <button @click="openBook('light')">星光年代 <small>寻星</small></button>
                <button v-for="t in labs" :key="t[0]" @click="openBook(t[0], true)">
                  {{ t[1] }} <small>实验</small>
                </button>
              </section>
            </div>
          </nav>
          <div class="actions">
            <button
              class="solar-entry"
              title="打开太阳系三维特写"
              aria-label="太阳系三维特写"
              @click="openDetail(body ?? byId.get('body:Saturn')!)"
            >
              <Glyph name="planet" />太阳系 3D
            </button>
            <button
              @click="v.science = !v.science"
              title="切换科学与沉浸模式"
              :aria-pressed="v.science"
            >
              <Glyph name="science" />{{ v.science ? '科学' : '沉浸' }}
            </button>
            <button
              @click="toggleSound"
              aria-label="环境音"
              :title="audible ? '关闭环境音' : '开启环境音'"
              :aria-pressed="audible"
            >
              <Glyph :name="audible ? 'sound' : 'mute'" />
            </button>
            <button title="使用帮助与来源" aria-label="使用帮助与来源" @click="info?.showModal()">
              <Glyph name="info" />
            </button>
            <button title="全屏 F" aria-label="全屏" @click="fullscreen">
              <Glyph name="fullscreen" />
            </button>
          </div>
        </header>
        <div class="search">
          <form @submit.prevent="submit()">
            <Glyph name="search" /><input
              ref="input"
              type="search"
              v-model="query"
              placeholder="搜索天体、星区或 HIP"
              aria-label="搜索天体"
              @focus="search = true"
              @input="search = true"
            /><kbd>/</kbd>
          </form>
          <section v-if="search" class="results">
            <small>{{ query ? '搜索结果' : '冬夜推荐' }}</small>
            <button v-for="a in areaResults" :key="a.key" @click="chooseArea(a)">
              {{ a.name }}<small>{{ a.chinese ? '中国星图' : a.key }}</small>
            </button>
            <button v-for="g in extraResults" :key="g.id" @click="openGroup(g)">
              {{ g.title }}<small>中国星官</small>
            </button>
            <button v-for="b in solarResults" :key="b.id" @click="choose(b)">
              {{ b.name }} <small>{{ b.key }}</small>
            </button>
            <button v-for="s in results" :key="s.id" @click="choose(s)">
              {{ label(s) }} <small>{{ s.id.replace(':', ' ').toUpperCase() }}</small>
            </button>
            <p
              v-if="
                !results.length &&
                !solarResults.length &&
                !areaResults.length &&
                !extraResults.length
              "
            >
              未在本地星表中找到
            </p>
          </section>
        </div>
        <aside
          v-if="(star || body) && position && !search"
          class="details"
          :key="(reading?.id ?? v.selected) + '-' + pages.length"
        >
          <div class="folio-head">
            <button v-if="pages.length" class="reader-back" @click="prior">
              ←　返回{{ pages.at(-1)?.article?.title || '星体' }}
            </button>
            <button class="close" aria-label="关闭信息" @click="clearStar">
              <Glyph name="cross" />
            </button>
            <template v-if="reading && index">
              <small class="kicker">{{
                reading.chinese ? '中国星图' : '现代星座　/　' + reading.art
              }}</small>
              <h2>
                {{ reading.title }}
                <i v-if="!reading.chinese">{{
                  areas.find((a) => a.key === reading?.art)?.alias
                }}</i>
              </h2>
            </template>
            <template v-else-if="star && profile">
              <small class="kicker"
                >{{ ui.area?.name || '恒星' }}　/　{{
                  star.id.replace(':', ' ').toUpperCase()
                }}</small
              >
              <h2>
                {{ label(star) }} <i>{{ star.name !== label(star) ? star.name : '' }}</i>
              </h2>
              <div class="affiliation" aria-label="星图归属">
                <span>高亮</span>
                <button
                  :aria-pressed="v.culture === 'modern'"
                  title="在星图中高亮星座"
                  @click="highlight(profile.west)"
                >
                  {{ profile.west.title }}
                </button>
                <button
                  v-for="g in profile.groups"
                  :key="g.id"
                  :aria-pressed="v.culture === 'chinese' && profile.east === g"
                  title="在星图中高亮星官"
                  @click="highlight(g)"
                >
                  {{
                    star.cn && star.cn !== label(star) && star.cn.startsWith(g.title)
                      ? star.cn
                      : g.title
                  }}
                </button>
              </div>
            </template>
            <template v-else-if="body">
              <small class="kicker">太阳系　/　{{ body.key }}</small>
              <h2>
                {{ body.name }} <i>{{ body.alias.split(' ')[0] }}</i>
              </h2>
            </template>
            <div class="folio-tabs" role="group" aria-label="阅读栏目">
              <template v-for="(name, i) in columns" :key="i">
                <button v-if="name" :aria-pressed="leaf === i" @click="switchLeaf(i)">
                  {{ name }}
                </button>
              </template>
            </div>
          </div>
          <div class="folio-scroll" ref="reader" tabindex="0" :aria-label="columns[leaf]">
            <RegionArticle
              v-if="reading && index"
              :group="reading"
              :index="index"
              :leaf="leaf"
              :records="records"
              @read="readPage"
              @member="readPage"
            />
            <template v-else>
              <div v-show="leaf === 0">
                <template v-if="star && profile">
                  <WikiExcerpt :subject="star.id">
                    <p v-if="profile.intro" class="star-summary">{{ profile.intro }}</p>
                  </WikiExcerpt>
                  <button v-if="failedRecords" @click="loadRecords(request?.signal)">
                    重新载入观测档案
                  </button>
                  <div class="reader"><h3>所属星区</h3></div>
                  <div class="read-links">
                    <button
                      v-for="g in [profile.west, ...profile.groups]"
                      :key="g.id"
                      @click="readPage(g)"
                    >
                      读{{ g.title }} <Glyph name="arrow" />
                    </button>
                  </div>
                  <button v-if="star?.id === tianguan" class="story guest" @click="openStory">
                    <span>1054</span>天关客星<Glyph name="arrow" />
                  </button>
                </template>
                <template v-else-if="body && solar">
                  <WikiExcerpt :subject="body.id">
                    <p class="star-summary">{{ solarStories[body.key] }}</p>
                  </WikiExcerpt>
                  <p v-if="body.key === 'Sun'">请勿直视太阳或用普通望远镜观日。</p>
                </template>
              </div>
              <div v-show="leaf === 1">
                <SolarArticle v-if="body" :body="body" />
                <section class="reader" v-if="profile">
                  <section v-if="star && wiki[star.id]?.lead && profile.intro">
                    <p>{{ profile.intro }}</p>
                  </section>
                  <section v-for="item in profile.sections" :key="item.title">
                    <h3>{{ item.title }}</h3>
                    <p>{{ item.text }}</p>
                    <template v-if="item.title === '认星路线' && profile.waypoint && star">
                      <small>{{ localDirection }}</small>
                      <div class="index-links route-links">
                        <button @click="pointRoute(profile.waypoint)">
                          ① 找{{ label(profile.waypoint) }}
                        </button>
                        <button @click="pointRoute(star)">② 找{{ label(star) }}</button>
                      </div>
                    </template>
                  </section>
                  <template v-if="profile.history.length">
                    <h3>旧星表里的它</h3>
                    <ol class="epochs">
                      <li v-for="entry in profile.history" :key="entry.no">
                        <time>{{ entry.year }}</time><span>{{ entry.name }}</span
                        ><small>{{ entry.no }}</small>
                      </li>
                    </ol>
                  </template>
                  <button
                    v-if="profile.neighbor"
                    class="next-star"
                    @click="readPage(profile.neighbor)"
                  >
                    接着看　{{ label(profile.neighbor) }} <Glyph name="arrow" />
                  </button>
                </section>
                <details v-if="profile?.sources.length" class="star-facts sources">
                  <summary>资料出处</summary>
                  <p v-if="star && wiki[star.id] && !wiki[star.id].lead">
                    <a :href="wikiUrl(wiki[star.id])" target="_blank" rel="noopener noreferrer">
                      中文维基百科 · {{ wiki[star.id].title }} ↗
                    </a>
                  </p>
                  <p v-for="source in profile.sources" :key="source">{{ source }}</p>
                </details>
              </div>
              <section class="reader observations" v-show="leaf === 2">
                <h3>{{ v.site.name }} · 当地观测</h3>
                <div class="numbers">
                  <span
                    >方位角<b>{{ position.azDeg.toFixed(2) }}°</b></span
                  >
                  <span
                    >高度角<b>{{ position.altDeg.toFixed(2) }}°</b></span
                  >
                  <span v-if="star"
                    >视星等<b>{{ star.mag.toFixed(2) }}</b></span
                  >
                  <span v-if="solar"
                    >距离<b>{{
                      solar.au < 0.01 ? Math.round(solar.km) + ' km' : solar.au.toFixed(2) + ' au'
                    }}</b></span
                  >
                </div>
                <template v-if="star">
                  <h3>星表参数 · J2000</h3>
                  <div>赤经　{{ star.raDeg.toFixed(3) }}°</div>
                  <div>赤纬　{{ star.decDeg.toFixed(3) }}°</div>
                  <div v-if="star.distPc">距离　{{ (star.distPc * 3.26156).toFixed(1) }} 光年</div>
                  <div v-if="star.spect">光谱　{{ star.spect }}</div>
                  <div v-if="star.ci !== null">色指数　B−V {{ star.ci.toFixed(3) }}</div>
                  <div v-if="star.absolute !== undefined">
                    绝对星等　{{ star.absolute.toFixed(2) }}
                  </div>
                  <div v-if="star.hd">HD　{{ star.hd }}</div>
                  <div v-if="star.pmRa !== null && star.pmDec !== null">
                    自行　{{ star.pmRa }} / {{ star.pmDec }} 毫角秒/年
                  </div>
                </template>
                <template v-if="body">
                  <h3>天体参数</h3>
                  <div>平均直径　{{ body.diameter.toLocaleString('zh-CN') }} 千米</div>
                  <p>{{ body.guide }}</p>
                </template>
              </section>
            </template>
          </div>
          <div class="folio-tools">
            <button v-if="reading" class="show-group" @click="showRegion(reading)">
              在星图中看　↗
            </button>
            <template v-else>
              <template v-if="below && !v.sphere && ui.ground !== 'hidden'"
                ><div class="rise">
                  <span>{{ position.altDeg < 0 ? '地平线下' : '山脊后方' }}</span>
                  <button @click="jump">{{ body ? '找升起时刻' : '找夜间升起时刻' }}</button><button
                    @click="lookBelow"
                  >
                    {{ solid ? '查看天球位置' : '向下查看' }}
                  </button>
                </div></template
              >
              <div v-if="!below || !solid" class="row">
                <button
                  @click="below && !v.sphere && ui.ground === 'auto' ? lookBelow() : center()"
                >
                  <Glyph name="center" />居中</button
                ><button :aria-pressed="v.tracking" @click="v.tracking = !v.tracking">追踪</button
                ><button :aria-pressed="v.trail" @click="v.trail = !v.trail">轨迹 ±2h</button>
              </div>
              <button v-if="body" class="story" @click="openDetail(body)">
                <Glyph name="planet" />{{ body.name }}特写
              </button>
              <button
                v-if="star && (star.name || star.cn || star.mag <= 1.8)"
                class="story"
                @click="openDetail(star)"
              >
                <Glyph name="planet" />三维星体
              </button>
            </template>
          </div>
        </aside>
        <div v-if="!v.selected && !ui.lens && !search" class="guide">
          <button @click="choose(catalog.get(tianguan)!)"><Glyph name="center" />定位天关</button
          ><span></span><kbd>空格</kbd> 按住对照星图
        </div>
        <div class="tools">
          <button class="quality" aria-label="星区目录" title="星区目录" @click="openBook('atlas')">
            星区
          </button>
          <button
            class="quality"
            title="切换高清与流畅画质"
            aria-label="画质"
            @click="v.eco = !v.eco"
          >
            {{ v.eco ? '流畅' : '高清' }}
          </button>
          <button title="复位至天津冬夜" aria-label="复位" @click="reset">
            <Glyph name="reset" />
          </button>
          <button
            v-if="v.culture !== 'none' && !v.science"
            title="星尘虚影"
            aria-label="星尘虚影"
            :aria-pressed="v.mist"
            @click="v.mist = !v.mist"
          >
            <Glyph name="mist" />
          </button>
          <button
            title="天镜 · 按住空格移动，点击固定"
            aria-label="天镜"
            :aria-pressed="ui.lens"
            @click="lensToggle"
          >
            <Glyph name="lens" />
          </button>
          <button title="隐藏界面 H" aria-label="隐藏界面" @click="clean">
            <Glyph name="hide" />
          </button>
        </div>
        <div v-if="v.sphere || ui.ground === 'hidden'" class="floating">
          <button @click="returnToGround">天球视图 · 恢复地平遮挡</button>
        </div>
        <footer>
          <section class="location">
            <span class="place"
              ><button
                aria-label="自定义观测条件"
                title="地点、时区、白天星图与地面"
                @click="editSite"
              >
                <Glyph name="place" />
              </button>
              <select
                aria-label="观测地点"
                :value="v.site.zone === 'Asia/Shanghai' ? v.site.name : 'custom'"
                @change="changeSite(($event.target as HTMLSelectElement).value)"
              >
                <option>天津</option>
                <option>开封</option>
                <option v-if="v.site.zone !== 'Asia/Shanghai'" value="custom" disabled>
                  {{ v.site.name }}
                </option>
              </select>
              <button @click="openDetail(byId.get('body:Earth')!)">地球</button>
              <small
                >{{ Math.abs(v.site.latDeg).toFixed(2) }}° {{ v.site.latDeg >= 0 ? 'N' : 'S' }}　{{
                  Math.abs(v.site.lonDegEast).toFixed(2)
                }}° {{ v.site.lonDegEast >= 0 ? 'E' : 'W' }}</small
              ></span
            >
            <div>{{ clock }} <button @click="setTime(Date.now())">现在</button></div>
            <label
              >{{ date.replaceAll('-', ' / ') }}　UTC{{ offset >= 0 ? '+' : '' }}{{ offset }}
              <input
                type="datetime-local"
                aria-label="当地观测时间"
                :min="new Date(earliest + zoneMs).toISOString().slice(0, 16)"
                :max="new Date(latest + zoneMs).toISOString().slice(0, 16)"
                :value="local.slice(0, 16)"
                @change="
                  setTime(Date.parse(($event.target as HTMLInputElement).value + ':00Z') - zoneMs)
                "
            /></label>
          </section>
          <section class="timeline">
            <div class="transport">
              <button @click="setTime(v.utcMs - 2 * hour)" title="后退两小时">
                <Glyph name="back" />−2h
              </button>
              <button
                aria-label="倒放"
                :aria-pressed="v.speed < 0"
                @click="v.speed = v.speed < 0 ? 0 : -600"
              >
                ◁
              </button>
              <button
                class="play"
                @click="v.speed = v.speed ? 0 : 600"
                :aria-label="v.speed ? '暂停' : '播放'"
              >
                <Glyph :name="v.speed ? 'pause' : 'play'" />
              </button>
              <small>{{ v.speed === 0 ? '600×' : v.speed + '×' }}</small>
              <button @click="setTime(v.utcMs + 2 * hour)" title="前进两小时">
                +2h<Glyph name="next" />
              </button>
            </div>
            <DayScale :time="v.utcMs" :offset="zoneMs" @seek="setTime" />
          </section>
          <section class="orientation">
            <div>
              <svg
                width="46"
                height="46"
                viewBox="0 0 48 48"
                fill="none"
                stroke="currentColor"
                :style="{ transform: 'rotate(' + -v.azDeg + 'deg)' }"
              >
                <circle cx="24" cy="24" r="21" stroke-dasharray="1 4.5" />
                <path d="M24 5l5 19-5-2-5 2Z" fill="currentColor" />
                <path d="M24 43l5-19-5 2-5-2Z" /></svg
              ><span
                ><strong v-if="v.altDeg < 0" class="below-tag">地平线下</strong>方位
                {{ wrap(v.azDeg).toFixed(1) }}°<br />高度 {{ v.altDeg.toFixed(1) }}°</span
              >
            </div>
            <small
              >{{ v.utcMs === startTime ? '演示时刻 · ' : '' }}视野
              {{ v.fovDeg.toFixed(1) }}°</small
            >
          </section>
        </footer>
      </div>
    </template>
    <div class="notice" v-if="message" role="status">{{ message }}</div>
    <dialog ref="book" class="book" aria-label="专题阅读" @cancel.prevent="closeBook">
      <button class="exit" @click="closeBook">←　返回星空 <kbd>Esc</kbd></button>
      <section class="atlas" v-if="chapter === 'atlas'">
        <h1>星区目录</h1>
        <small>点星区读故事、认成员。✧ 表示有星尘意象。</small>
        <template v-for="cn in [true, false]" :key="String(cn)"
          ><h2>{{ cn ? '二十八宿 · 四象 · 三垣 · 星官' : '现代星座 · 88' }}</h2>
          <div>
            <button
              v-for="a in areas.filter((x) => x.chinese === cn)"
              :key="a.key"
              @click="chooseArea(a)"
            >
              {{ a.name }} {{ figures[a.key] || ['Ori', '白虎'].includes(a.key) ? '✧' : '' }}
            </button>
          </div></template
        >
      </section>
      <Chronicles
        v-else-if="chapter === 'muye' || chapter === 'halley'"
        :id="chapter"
        :key="chapter"
      />
      <Archive
        v-else-if="(chapter === 'archive' || chapter === 'light') && data"
        :id="chapter"
        :catalog="data"
        @select="
          (s) => {
            closeBook()
            choose(s)
          }
        "
      />
      <Lab v-else-if="chapter && data" :id="chapter" :lab="isLab" :catalog="data" :key="chapter" />
    </dialog>
    <dialog ref="environment" class="info site" aria-label="观测条件">
      <button class="close" @click="environment?.close()" aria-label="关闭">
        <Glyph name="cross" />
      </button>
      <h2>观测条件</h2>
      <form @submit.prevent="applySite">
        <label>地点名称<input required maxlength="18" v-model="siteDraft.name" /></label>
        <label
          >纬度（北正）<input
            required
            type="number"
            min="-90"
            max="90"
            step="any"
            v-model.number="siteDraft.lat"
        /></label>
        <label
          >经度（东正）<input
            required
            type="number"
            min="-180"
            max="180"
            step="any"
            v-model.number="siteDraft.lon"
        /></label>
        <label
          >UTC 偏移（小时）<input
            required
            type="number"
            min="-12"
            max="14"
            step=".25"
            v-model.number="siteDraft.offset"
        /></label>
        <small>保留当前绝对时刻，仅换算当地时间。实验案例采用独立条件。</small>
        <button type="submit">应用地点与时区</button>
      </form>
      <label
        >光污染<input type="range" min="0" max="1" step=".01" v-model.number="ui.pollution"
      /></label>
      <label
        >白天星图<select v-model="ui.enhanced" aria-label="白天星图">
          <option :value="true">增强可见度</option>
          <option :value="false">自然亮度</option>
        </select></label
      >
      <label
        >地面<select v-model="ui.ground" aria-label="地面">
          <option value="auto">随视角渐透</option>
          <option value="solid">实景遮挡</option>
          <option value="hidden">隐藏地面</option>
        </select></label
      >
    </dialog>
    <dialog ref="info" class="info" aria-label="观星指南">
      <button class="close" @click="info?.close()" aria-label="关闭"><Glyph name="cross" /></button>
      <h2>观星指南</h2>
      <p>
        拖动转向，滚轮缩放，点击恒星查看数据。搜索天关，可从信息栏进入 1054
        年的故事。点击左下角图钉自定义地点、时区、白天星图与地面，点击地名切换预设，点击日期修改当地时间。
      </p>
      <p>
        按住空格移动天镜，滚轮调节范围，点击右侧天镜按钮固定。H 隐藏界面，F 全屏，Esc 逐层退出。
      </p>
      <p>流畅画质降低星空的内部渲染分辨率，保留文字与星线精度。</p>
      <p>
        悬停查看一组星，点击锁定。点星名下的星座或星官，可以在两幅星图间对照。科学模式关闭虚影并展开观测数据。双击亮星或行星进入特写。
      </p>
      <p>
        星表来自 HYG，连线与星名参考 Stellarium。百科参考香港太空馆、《史记·天官书》、NASA
        和哈勃任务资料。中文维基百科节选按 CC BY-SA 4.0 共享。<a
          href="./CREDITS.txt"
          target="_blank"
          rel="noopener"
          >数据与影像署名 ↗</a
        >
      </p>
    </dialog>
    <dialog ref="panel" class="history" aria-label="天关客星专题" @cancel.prevent="back">
      <button class="exit" @click="back">←　返回星空 <kbd>Esc</kbd></button>
      <GuestStar v-if="ui.dawn >= 0" v-model="ui.dawn" />
    </dialog>
  </main>
</template>
