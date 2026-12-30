import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { openArchive, openSky } from './helpers'

const ARCHIVE_KEY = 'guanxiang.sky.v2'
const LEGACY_KEY = 'guanxiang.sky.v1'

async function readStored(page: import('@playwright/test').Page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  }, ARCHIVE_KEY)
}

test.describe('个人星空存档与导出', () => {
  test('保存多条配置、导出 PNG/JSON、合并导入并在重载后保留', async ({ page }) => {
    await openSky(page)
    await openArchive(page)
    await expect(page.locator('.records-head')).toContainText('v2')

    await page.getByLabel('配置名称').fill('自动化测试星空')
    await page.locator('.archive').getByLabel('地点名称').fill('测试观测站')
    await page.getByRole('button', { name: '保存为新记录' }).click()
    await expect(page.locator('.records [role="status"]')).toContainText('已保存')

    const first = await readStored(page)
    expect(first.version).toBe(2)
    expect(first.records).toHaveLength(1)
    expect(first.records[0].name).toBe('自动化测试星空')
    expect(first.records[0].draft.name).toBe('测试观测站')

    // 导出 PNG 海报并检查文件头与大小。
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /导出 PNG/ }).click(),
    ])
    expect(pngDownload.suggestedFilename()).toMatch(/^观象-.*\.png$/)
    const pngPath = await pngDownload.path()
    expect(pngPath).toBeTruthy()
    const png = await readFile(pngPath!)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.length).toBeGreaterThan(5000)

    // 导出全部配置 JSON。
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /导出全部配置 JSON/ }).click(),
    ])
    expect(jsonDownload.suggestedFilename()).toMatch(/^观象-星空配置-.*\.json$/)
    const jsonPath = await jsonDownload.path()
    const exportedText = await readFile(jsonPath!, 'utf8')
    const exported = JSON.parse(exportedText)
    expect(exported.version).toBe(2)
    expect(exported.records).toHaveLength(1)
    expect(exported.records[0].name).toBe('自动化测试星空')

    // 保存第二条记录。
    await page.getByRole('button', { name: '新建' }).click()
    await page.getByLabel('配置名称').fill('第二条配置')
    await page.getByLabel('当地时间').fill('22:15')
    await page.getByRole('button', { name: '保存为新记录' }).click()
    await expect.poll(async () => (await readStored(page))?.records?.length).toBe(2)

    // 导入刚才导出的备份：同一条记录应被跳过，不会重复增长。
    const fileInput = page.locator('input[type="file"]')
    await fileInput.setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportedText),
    })
    await expect(page.locator('.records [role="status"]')).toContainText(/没有新增配置|跳过 1 条/)
    expect((await readStored(page)).records).toHaveLength(2)

    // 导入一份旧版单条草稿格式的 JSON，应作为新记录合并进去。
    const legacyDraft = {
      date: '2025-07-07',
      clock: '20:00',
      offset: 8,
      name: '上海',
      lat: 31.23,
      lon: 121.47,
      hide: true,
    }
    await fileInput.setInputFiles({
      name: 'draft.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(legacyDraft)),
    })
    await expect(page.locator('.records [role="status"]')).toContainText('已导入 1 条配置')
    await expect.poll(async () => (await readStored(page)).records.length).toBe(3)

    // 重载后配置仍保留，并且可以读取回表单。
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(page.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
    await openArchive(page)
    await expect(page.locator('.saved-list li')).toHaveCount(3)
    await expect(page.locator('.saved-list')).toContainText('自动化测试星空')
    await expect(page.locator('.saved-list')).toContainText('第二条配置')
    await page.locator('.saved-list button').filter({ hasText: '导入的星空' }).click()
    await expect(page.locator('.archive').getByLabel('地点名称')).toHaveValue('上海')
  })

  test('旧版 v1 存档自动迁移到 v2 且保留原始旧键', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
    const legacy = {
      date: '2026-01-15',
      clock: '19:30',
      offset: 8,
      name: '天津',
      lat: 39.13,
      lon: 117.2,
      hide: false,
    }
    await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
      key: LEGACY_KEY,
      value: legacy,
    })
    await page.reload()
    await expect(page.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
    await openArchive(page)

    await expect(page.locator('.saved-list')).toContainText('旧版迁移')
    const migrated = await readStored(page)
    expect(migrated.version).toBe(2)
    expect(migrated.records).toHaveLength(1)
    expect(migrated.records[0].draft.name).toBe('天津')
    const oldValue = await page.evaluate((key) => localStorage.getItem(key), LEGACY_KEY)
    expect(oldValue).not.toBeNull()
  })
})
