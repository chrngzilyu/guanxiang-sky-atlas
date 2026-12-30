import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, '')
const docs = [
  'PRD',
  'DESIGN',
  'ARCHITECTURE',
  'ASTRONOMY',
  'HISTORY',
  'SOURCES',
  'ASSETS',
  'CODEX_WORKFLOW',
  'ROADMAP',
  'TASKS',
  'TESTING',
  'DEMO',
].map((n) => 'docs/' + n + '.md')
const markdown = ['README.md', 'AGENTS.md', 'planning/STATUS.md', 'tools/README.md', ...docs]
let links = 0
for (const file of [
  ...markdown,
  'tools/test_prepare_stars.py',
  'tools/prepare_stars.py',
  '.gitignore',
]) {
  const content = read(file)
  assert(content.trim() && !content.includes('\uFFFD'), 'Encoding or empty: ' + file)
  if (!file.endsWith('.md')) continue
  for (const [, url] of content.matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
    if (/^(https?:|#|mailto:)/.test(url)) continue
    const target = path.resolve(root, path.dirname(file), decodeURIComponent(url.split('#')[0]))
    assert(
      !path.relative(root, target).startsWith('..') && fs.existsSync(target),
      file + ' -> ' + url,
    )
    links++
  }
}
console.log('OK: local Markdown links:', links)

function readCsv(file) {
  const rows = []
  let inside = false,
    field = '',
    row = []
  const input = read(file).replace(/\r\n/g, '\n').trimEnd() + '\n'
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (c === '"') {
      if (inside && input[i + 1] === '"') {
        field += c
        i++
      } else inside = !inside
    } else if (!inside && (c === ',' || c === '\n')) {
      row.push(field)
      field = ''
      if (c === '\n') {
        rows.push(row)
        row = []
      }
    } else field += c
  }
  assert(!inside && rows.length > 1, file)
  const header = rows.shift()
  return rows.map((r, i) => {
    assert.equal(r.length, header.length, file + ' row ' + (i + 2))
    return Object.fromEntries(header.map((key, j) => [key, r[j]]))
  })
}
const sourceList = [
  ...read('docs/SOURCES.md').matchAll(/^\| ([A-Z]{2}\d{2}) \| .*?\]\(https?:/gm),
].map((m) => m[1])
const sources = new Set(sourceList)
assert.equal(sources.size, sourceList.length)
for (const file of markdown) {
  for (const [id] of read(file).matchAll(/\b(?:HS|TL|GY)\d\d\b/g))
    assert(sources.has(id), file + ' ' + id)
}
const { events, schemaVersion } = JSON.parse(read('planning/events.json'))
assert.equal(schemaVersion, 1)
assert.equal(events.length, 9)
assert.equal(events.filter((e) => e.level === 'flagship').length, 3)
assert.equal(events.filter((e) => e.level === 'standard').length, 6)
assert.equal(new Set(events.map((e) => e.id)).size, events.length)
const history = read('docs/HISTORY.md')
for (const e of events) {
  assert(history.includes(e.id) && history.includes(e.title), e.id)
  assert(e.question && e.template && e.basis && e.caution && e.steps.length >= 2, e.id)
  assert(e.sourceIds.length > 0 && e.sourceIds.every((id) => sources.has(id)), 'Source ' + e.id)
  assert(Array.isArray(e.cases) && (e.status !== 'planning' || !e.cases.length), e.id)
}
const assets = readCsv('planning/assets.csv')
assert.equal(new Set(assets.map((a) => a.key)).size, assets.length)
for (const a of assets) {
  assert(a.key && a.owner && a.path && a.status, a.key)
  for (const id of a.sourceIds.split(/\s+/).filter(Boolean))
    assert(sources.has(id), a.key + ' ' + id)
  if (['reference', 'cleared'].includes(a.status))
    assert(fs.existsSync(path.join(root, a.path)), a.path)
}
console.log('OK: events, sources, asset rows:', events.length, sources.size, assets.length)

const checks = new Set(readCsv('planning/checks.csv').map((q) => q.id))
const expected = new Set([...read('docs/TESTING.md').matchAll(/^\| (Q\d+) \|/gm)].map((m) => m[1]))
assert.deepEqual(checks, expected)
const tasks = new Set(),
  covered = new Set()
for (const line of read('docs/TASKS.md')
  .split(/\r?\n/)
  .filter((l) => /^- \[[ xX]\] T/.test(l))) {
  const [task, deps, description, tests] = line
    .slice(6)
    .split('|')
    .map((x) => x.trim())
  assert(/^T\d+$/.test(task) && !tasks.has(task) && description && tests, line)
  if (deps !== '无')
    for (const dep of deps.split(/\s+/)) assert(tasks.has(dep), 'Dependency: ' + line)
  for (const q of tests.split(/\s+/)) {
    assert(checks.has(q), 'Test: ' + line)
    covered.add(q)
  }
  tasks.add(task)
}
assert.deepEqual(covered, checks)
assert(tasks.has('T19') && tasks.size >= 19 && checks.size >= 13)
console.log('OK: ordered tasks and acceptance checks:', tasks.size, checks.size)
const proto = read('reference/white-tiger.html')
const scripts = [...proto.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
assert(scripts.length && !/<(?:script|img|link)\b[^>]*(?:src|href)\s*=\s*['"]https?:/i.test(proto))
for (const m of scripts) new Script(m[1], { filename: 'white-tiger.html' })
const hash = createHash('sha256').update(proto.replace(/\r\n/g, '\n')).digest('hex')
assert.equal(
  hash,
  '72ca40b22df11faf9fca7babbfdab18154f1791a57765f078d60f142d59e28c9',
  'Prototype changed',
)
console.log('OK: reference script syntax and original content. Preparation checks only.')
