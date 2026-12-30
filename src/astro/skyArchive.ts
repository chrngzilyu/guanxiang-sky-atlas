import { snapshot, type Draft } from './archive'

/** 旧版只保存一份草稿的 localStorage 键名。 */
export const LEGACY_SKY_KEY = 'guanxiang.sky.v1'
/** 新版带版本号、可以保存多条配置的键名。 */
export const SKY_ARCHIVE_KEY = 'guanxiang.sky.v2'
export const SKY_SCHEMA_VERSION = 2 as const
export const MAX_SKY_RECORDS = 100

export interface SavedSky {
  id: string
  name: string
  draft: Draft
  updatedAt: number
}

export interface SkyArchive {
  version: typeof SKY_SCHEMA_VERSION
  records: SavedSky[]
}

/** 只依赖 getItem / setItem 的最小存储接口，便于单元测试注入内存实现。 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export type SkyStoreErrorCode = 'INVALID_JSON' | 'INVALID_DATA' | 'EMPTY' | 'UNSUPPORTED_VERSION'

export class SkyStoreError extends Error {
  code: SkyStoreErrorCode

  constructor(code: SkyStoreErrorCode, message: string) {
    super(message)
    this.name = 'SkyStoreError'
    this.code = code
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** 校验并规范一份草稿；沿用 snapshot 的天文/格式校验，避免非法坐标进入存档。 */
export function normalizeDraft(value: unknown): Draft | null {
  if (!isRecord(value)) return null
  if (
    typeof value.date !== 'string' ||
    typeof value.clock !== 'string' ||
    typeof value.offset !== 'number' ||
    typeof value.name !== 'string' ||
    typeof value.lat !== 'number' ||
    typeof value.lon !== 'number' ||
    typeof value.hide !== 'boolean'
  )
    return null
  const draft: Draft = {
    date: value.date,
    clock: value.clock,
    offset: value.offset,
    name: value.name.trim().slice(0, 18),
    lat: value.lat,
    lon: value.lon,
    hide: value.hide,
  }
  return snapshot(draft) ? draft : null
}

export function createSkyId(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10)
  return 'sky-' + Date.now().toString(36) + '-' + random
}

function cleanName(name: string, draft: Draft): string {
  return name.trim().slice(0, 40) || `${draft.name || '个人'}星空 · ${draft.date}`
}

function normalizeSavedSky(value: unknown): SavedSky | null {
  if (!isRecord(value)) return null
  const draft = normalizeDraft(value.draft)
  if (!draft) return null
  const id =
    typeof value.id === 'string' && value.id.trim() ? value.id.trim().slice(0, 80) : createSkyId()
  const name = typeof value.name === 'string' ? cleanName(value.name, draft) : cleanName('', draft)
  const updatedAt =
    typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) ? value.updatedAt : 0
  return { id, name, draft, updatedAt }
}

export function createSavedSky(
  draft: Draft,
  name = '',
  updatedAt = Date.now(),
  id = createSkyId(),
): SavedSky {
  const copy: Draft = { ...draft }
  return { id, name: cleanName(name, copy), draft: copy, updatedAt }
}

/** 把任意版本的 JSON 对象转换为当前版本的存档结构。 */
export function normalizeArchive(value: unknown): SkyArchive {
  if (isRecord(value) && typeof value.version === 'number' && value.version > SKY_SCHEMA_VERSION) {
    throw new SkyStoreError(
      'UNSUPPORTED_VERSION',
      `该文件来自更新的版本（v${value.version}），当前页面只能读取 v${SKY_SCHEMA_VERSION} 及更早的存档。`,
    )
  }
  // 兼容直接导入一份草稿（旧版导出格式，或只有 date/clock 等字段的对象）。
  const directDraft = normalizeDraft(value)
  if (directDraft) {
    return { version: SKY_SCHEMA_VERSION, records: [createSavedSky(directDraft, '导入的星空')] }
  }
  if (!isRecord(value)) {
    throw new SkyStoreError('INVALID_DATA', '文件内容不是观象的星空配置。')
  }
  // 兼容 { version: 1, draft: {...} } 这类包装格式。
  if ('draft' in value && !('records' in value)) {
    const draft = normalizeDraft(value.draft)
    if (!draft) throw new SkyStoreError('INVALID_DATA', '配置里的日期、坐标或时区无效。')
    return { version: SKY_SCHEMA_VERSION, records: [createSavedSky(draft, '导入的星空')] }
  }
  if (!Array.isArray(value.records)) {
    throw new SkyStoreError('INVALID_DATA', '文件缺少 records 配置列表。')
  }
  const records: SavedSky[] = []
  const ids = new Set<string>()
  for (const item of value.records) {
    const record = normalizeSavedSky(item)
    if (!record) continue
    if (ids.has(record.id)) record.id = createSkyId()
    ids.add(record.id)
    records.push(record)
  }
  if (value.records.length > 0 && records.length === 0) {
    throw new SkyStoreError('INVALID_DATA', '文件中的配置都不完整或日期、坐标无效。')
  }
  if (records.length > MAX_SKY_RECORDS) {
    throw new SkyStoreError('INVALID_DATA', `一次最多保存 ${MAX_SKY_RECORDS} 条配置。`)
  }
  return { version: SKY_SCHEMA_VERSION, records }
}

export function parseSkyArchive(text: string): SkyArchive {
  if (!text.trim()) throw new SkyStoreError('EMPTY', '文件内容为空。')
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new SkyStoreError('INVALID_JSON', '不是有效的 JSON 文件，请确认导出时文件完整。')
  }
  return normalizeArchive(value)
}

export function serializeSkyArchive(archive: SkyArchive): string {
  return JSON.stringify({ version: SKY_SCHEMA_VERSION, records: archive.records }, null, 2) + '\n'
}

export function parseLegacyDraft(text: string | null): Draft | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    if (isRecord(value) && 'draft' in value) return normalizeDraft(value.draft)
    return normalizeDraft(value)
  } catch {
    return null
  }
}

/** 把旧版单条草稿转换为 v2 存档；旧键保留不删，避免升级中断时丢掉原始数据。 */
export function legacyArchive(text: string | null, now = Date.now()): SkyArchive | null {
  const draft = parseLegacyDraft(text)
  if (!draft) return null
  const record = createSavedSky(draft, `${draft.name || '个人'}星空 · 旧版迁移`, now)
  return { version: SKY_SCHEMA_VERSION, records: [record] }
}

export interface LoadArchiveResult {
  archive: SkyArchive
  /** 是否从旧版单条记录迁移而来。 */
  migrated: boolean
  /** 新版存档存在但已损坏；此时不覆盖原始内容，交由用户导入备份或手动清理。 */
  corrupt: boolean
  /** 迁移成功但写回失败（如隐私模式、配额不足）。 */
  writeError?: unknown
}

export function createEmptyArchive(): SkyArchive {
  return { version: SKY_SCHEMA_VERSION, records: [] }
}

export function loadLocalArchive(storage: StorageLike, now = Date.now()): LoadArchiveResult {
  const current = storage.getItem(SKY_ARCHIVE_KEY)
  if (current !== null) {
    try {
      return { archive: parseSkyArchive(current), migrated: false, corrupt: false }
    } catch {
      return { archive: createEmptyArchive(), migrated: false, corrupt: true }
    }
  }
  const legacy = legacyArchive(storage.getItem(LEGACY_SKY_KEY), now)
  if (!legacy) return { archive: createEmptyArchive(), migrated: false, corrupt: false }
  try {
    storage.setItem(SKY_ARCHIVE_KEY, serializeSkyArchive(legacy))
    return { archive: legacy, migrated: true, corrupt: false }
  } catch (error) {
    return { archive: legacy, migrated: true, corrupt: false, writeError: error }
  }
}

export function saveLocalArchive(storage: StorageLike, archive: SkyArchive): void {
  storage.setItem(SKY_ARCHIVE_KEY, serializeSkyArchive(archive))
}

/** 用同一 id 更新记录，不存在时插入到最前面。 */
export function upsertSkyRecord(archive: SkyArchive, record: SavedSky): SkyArchive {
  const next = archive.records.filter((item) => item.id !== record.id)
  next.unshift(record)
  return { version: SKY_SCHEMA_VERSION, records: next.slice(0, MAX_SKY_RECORDS) }
}

export function removeSkyRecord(archive: SkyArchive, id: string): SkyArchive {
  return { version: SKY_SCHEMA_VERSION, records: archive.records.filter((item) => item.id !== id) }
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.date === b.date &&
    a.clock === b.clock &&
    a.offset === b.offset &&
    a.name === b.name &&
    a.lat === b.lat &&
    a.lon === b.lon &&
    a.hide === b.hide
  )
}

/** 合并导入的存档：同 id 且内容相同则跳过，同 id 不同内容则换新 id 保留两份。 */
export function mergeArchives(
  current: SkyArchive,
  incoming: SkyArchive,
): { archive: SkyArchive; added: number; skipped: number } {
  const records = [...current.records]
  const ids = new Set(records.map((record) => record.id))
  let added = 0
  let skipped = 0
  for (const record of incoming.records) {
    const existing = records.find((item) => item.id === record.id)
    if (existing) {
      if (sameDraft(existing.draft, record.draft)) {
        skipped++
        continue
      }
      let copy = { ...record, draft: { ...record.draft } }
      while (ids.has(copy.id)) copy = { ...copy, id: createSkyId() }
      ids.add(copy.id)
      records.push(copy)
      added++
    } else {
      records.push({ ...record, draft: { ...record.draft } })
      ids.add(record.id)
      added++
    }
  }
  return {
    archive: { version: SKY_SCHEMA_VERSION, records: records.slice(0, MAX_SKY_RECORDS) },
    added,
    skipped,
  }
}

/** 把 localStorage 异常翻译成用户能照做的恢复建议（隐私模式 / 配额不足是两类常见情况）。 */
export function describeStorageError(error: unknown): string {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return '本机存储空间不足：请先“导出配置”备份，再删除旧记录或清理本站点的浏览器数据后重试。'
  }
  if (name === 'SecurityError') {
    return '浏览器禁止了本地存储（常见于隐私模式或“阻止所有 Cookie”）：请用“导出配置”保存 JSON，或允许本站点存储后重试。'
  }
  return '本机存储不可用：请检查浏览器隐私设置，或先用“导出配置”保存 JSON 备份。'
}
