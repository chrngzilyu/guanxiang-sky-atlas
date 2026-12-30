import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

// 产物体积门禁：在 CI 中防止首屏 JS 或单个 chunk 悄悄膨胀。
// 数值留有一定余量，当前构建应能直接通过；若未来确实需要更大的依赖，请在这里写明原因。
const budgets = {
  entryGzipKb: 180,
  initialJsGzipKb: 380,
  singleChunkRawKb: 500,
  minAsyncChunks: 8,
}

const root = resolve(fileURLToPath(new URL('../', import.meta.url)), 'dist')
const html = await readFile(resolve(root, 'index.html'), 'utf8')
const assetsDir = resolve(root, 'assets')

function kb(bytes) {
  return Number((bytes / 1024).toFixed(2))
}

async function measure(file) {
  const raw = await readFile(file)
  return { raw: raw.length, gzip: gzipSync(raw, { level: 9 }).length }
}

// index.html 里的 script src 与 modulepreload 就是浏览器首次打开页面会立刻请求的 JS。
const initialFiles = [
  ...new Set(
    [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.js)"/g)].map((match) => match[1]),
  ),
]
const allFiles = (await readdir(assetsDir)).filter((name) => name.endsWith('.js'))
const rows = []
let initialGzip = 0
let largestRaw = 0
let entryGzip = 0
for (const name of allFiles) {
  const file = resolve(assetsDir, name)
  const info = await measure(file)
  const initial = initialFiles.includes(`assets/${name}`)
  if (initial) initialGzip += info.gzip
  largestRaw = Math.max(largestRaw, info.raw)
  if (name.startsWith('index-')) entryGzip = info.gzip
  rows.push({ name, ...info, initial })
}
rows.sort((a, b) => b.raw - a.raw)
console.log('产物体积检查（dist/assets 下的 JS）')
for (const row of rows) {
  console.log(
    `${row.initial ? '首屏' : '按需'}  ${String(kb(row.raw)).padStart(8)} kB  gzip ${String(kb(row.gzip)).padStart(8)} kB  ${row.name}`,
  )
}
console.log('---')
console.log(`首屏 JS 合计 gzip：${kb(initialGzip)} kB（预算 ${budgets.initialJsGzipKb} kB）`)
console.log(`入口 index chunk gzip：${kb(entryGzip)} kB（预算 ${budgets.entryGzipKb} kB）`)
console.log(`最大单 chunk：${kb(largestRaw)} kB（预算 ${budgets.singleChunkRawKb} kB）`)
console.log(
  `按需 JS chunk 数量：${rows.filter((row) => !row.initial).length}（至少 ${budgets.minAsyncChunks} 个）`,
)

const failures = []
if (initialGzip > budgets.initialJsGzipKb * 1024) failures.push('首屏 JS gzip 超出预算')
if (entryGzip > budgets.entryGzipKb * 1024) failures.push('入口 index chunk gzip 超出预算')
if (largestRaw > budgets.singleChunkRawKb * 1024) failures.push('存在超过预算的单个 JS chunk')
if (rows.filter((row) => !row.initial).length < budgets.minAsyncChunks)
  failures.push('按需加载的 JS chunk 数量不足，可能未正确拆分')
if (failures.length) {
  console.error('\n体积检查未通过：\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('\n体积检查通过 ✓')
