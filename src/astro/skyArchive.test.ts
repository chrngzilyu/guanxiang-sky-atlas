import { describe, expect, it } from 'vitest'
import {
  LEGACY_SKY_KEY,
  SKY_ARCHIVE_KEY,
  SkyStoreError,
  createSavedSky,
  describeStorageError,
  legacyArchive,
  loadLocalArchive,
  mergeArchives,
  normalizeArchive,
  parseSkyArchive,
  removeSkyRecord,
  saveLocalArchive,
  serializeSkyArchive,
  upsertSkyRecord,
  type SkyArchive,
  type StorageLike,
} from './skyArchive'
import type { Draft } from './archive'

function memoryStorage(
  seed: Record<string, string> = {},
): StorageLike & { data: Record<string, string> } {
  const data = { ...seed }
  return {
    data,
    getItem(key) {
      return key in data ? data[key] : null
    },
    setItem(key, value) {
      data[key] = value
    },
    removeItem(key) {
      delete data[key]
    },
  }
}

const draft: Draft = {
  date: '2026-12-31',
  clock: '21:30',
  offset: 8,
  name: '天津',
  lat: 39.13,
  lon: 117.2,
  hide: false,
}

describe('个人星空存档 v2', () => {
  it('序列化与解析可以往返，并保留版本号和所有配置', () => {
    const archive: SkyArchive = {
      version: 2,
      records: [
        createSavedSky(draft, '跨年冬夜', 1000, 'sky-a'),
        createSavedSky({ ...draft, name: '北京', lat: 39.9 }, '北京', 2000, 'sky-b'),
      ],
    }
    const parsed = parseSkyArchive(serializeSkyArchive(archive))
    expect(parsed.version).toBe(2)
    expect(parsed.records).toHaveLength(2)
    expect(parsed.records[0]).toMatchObject({ id: 'sky-a', name: '跨年冬夜', draft })
    expect(parsed.records[1].draft.name).toBe('北京')
  })

  it('拒绝非法 JSON、空文件、无效坐标和更高版本', () => {
    expect(() => parseSkyArchive('')).toThrowError(SkyStoreError)
    expect(() => parseSkyArchive('{bad')).toThrowError(/JSON/)
    expect(() =>
      normalizeArchive({
        version: 2,
        records: [{ id: 'x', name: '坏数据', draft: { ...draft, lat: 200 }, updatedAt: 1 }],
      }),
    ).toThrowError(/不完整|无效/)
    expect(() => normalizeArchive({ version: 9, records: [] })).toThrowError(/更新的版本/)
  })

  it('可以直接导入单份草稿（兼容旧版导出文件）', () => {
    const parsed = parseSkyArchive(JSON.stringify(draft))
    expect(parsed.version).toBe(2)
    expect(parsed.records).toHaveLength(1)
    expect(parsed.records[0].draft).toEqual(draft)
  })

  it('从旧版 v1 键迁移到 v2，同时保留旧键', () => {
    const storage = memoryStorage({ [LEGACY_SKY_KEY]: JSON.stringify(draft) })
    const result = loadLocalArchive(storage, 123456)
    expect(result.migrated).toBe(true)
    expect(result.corrupt).toBe(false)
    expect(result.archive.records).toHaveLength(1)
    expect(result.archive.records[0].draft).toEqual(draft)
    expect(storage.data[SKY_ARCHIVE_KEY]).toContain('"version": 2')
    expect(storage.data[LEGACY_SKY_KEY]).toBe(JSON.stringify(draft))
  })

  it('旧版数据损坏时返回空存档且不会抛出异常', () => {
    const storage = memoryStorage({ [LEGACY_SKY_KEY]: '{broken' })
    const result = loadLocalArchive(storage)
    expect(result.archive.records).toEqual([])
    expect(result.migrated).toBe(false)
    expect(storage.data[SKY_ARCHIVE_KEY]).toBeUndefined()
  })

  it('新版存档损坏时不覆盖原始内容，提示 corrupt', () => {
    const storage = memoryStorage({ [SKY_ARCHIVE_KEY]: '{broken' })
    const result = loadLocalArchive(storage)
    expect(result.corrupt).toBe(true)
    expect(result.archive.records).toEqual([])
    expect(storage.data[SKY_ARCHIVE_KEY]).toBe('{broken')
  })

  it('迁移写回失败时仍把记录交给界面，并带回错误', () => {
    const storage = memoryStorage({ [LEGACY_SKY_KEY]: JSON.stringify(draft) })
    storage.setItem = () => {
      const error = new Error('quota')
      error.name = 'QuotaExceededError'
      throw error
    }
    const result = loadLocalArchive(storage)
    expect(result.archive.records).toHaveLength(1)
    expect(result.migrated).toBe(true)
    expect(describeStorageError(result.writeError)).toContain('存储空间不足')
  })

  it('合并导入时跳过完全相同的记录，并为同 id 不同内容的记录生成新 id', () => {
    const base: SkyArchive = {
      version: 2,
      records: [createSavedSky(draft, '原记录', 1000, 'sky-1')],
    }
    const incoming: SkyArchive = {
      version: 2,
      records: [
        createSavedSky(draft, '原记录副本', 1000, 'sky-1'),
        createSavedSky({ ...draft, clock: '22:00' }, '不同时间', 2000, 'sky-1'),
      ],
    }
    const merged = mergeArchives(base, incoming)
    expect(merged.added).toBe(1)
    expect(merged.skipped).toBe(1)
    expect(merged.archive.records).toHaveLength(2)
    expect(new Set(merged.archive.records.map((record) => record.id)).size).toBe(2)
  })

  it('更新、删除记录会生成新的存档对象且不修改原对象', () => {
    const base: SkyArchive = {
      version: 2,
      records: [createSavedSky(draft, '旧名字', 1000, 'sky-1')],
    }
    const updated = upsertSkyRecord(base, { ...base.records[0], name: '新名字', updatedAt: 2000 })
    expect(updated.records[0].name).toBe('新名字')
    expect(base.records[0].name).toBe('旧名字')
    const removed = removeSkyRecord(updated, 'sky-1')
    expect(removed.records).toEqual([])
    expect(updated.records).toHaveLength(1)
  })

  it('写入后可以重新读取', () => {
    const storage = memoryStorage()
    const archive = legacyArchive(JSON.stringify(draft), 42)!
    saveLocalArchive(storage, archive)
    const loaded = loadLocalArchive(storage)
    expect(loaded.migrated).toBe(false)
    expect(loaded.archive.records[0].draft).toEqual(draft)
  })

  it('为隐私模式与配额不足给出不同的恢复建议', () => {
    const quota = new Error('quota')
    quota.name = 'QuotaExceededError'
    const security = new Error('blocked')
    security.name = 'SecurityError'
    expect(describeStorageError(quota)).toContain('删除')
    expect(describeStorageError(security)).toContain('隐私模式')
    expect(describeStorageError(new Error('other'))).toContain('导出配置')
  })
})
