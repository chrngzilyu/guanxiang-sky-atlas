import { test, expect } from '@playwright/test'
import { openArchive, openSky } from './helpers'

test('小屏与触屏布局：资料面板改为底部抽屉，时间轴重排，个人星空单列显示', async ({ page }) => {
  await openSky(page)
  const viewport = page.viewportSize()!

  const timeline = page.locator('.timeline')
  await expect(timeline).toBeVisible()
  const timelineBox = (await timeline.boundingBox())!
  expect(timelineBox.x).toBeGreaterThanOrEqual(0)
  expect(timelineBox.x + timelineBox.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(timelineBox.y + timelineBox.height).toBeLessThanOrEqual(viewport.height + 1)

  const search = page.getByRole('searchbox', { name: '搜索天体' })
  await search.fill('天关')
  const result = page.locator('.search .results button').filter({ hasText: /天关/ }).first()
  await expect(result).toBeVisible()
  await result.click()

  const details = page.locator('.details')
  await expect(details).toBeVisible()
  await expect(details).toContainText('天关')
  const detailsBox = (await details.boundingBox())!
  expect(detailsBox.x).toBeGreaterThanOrEqual(0)
  expect(detailsBox.x + detailsBox.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(detailsBox.y + detailsBox.height).toBeLessThanOrEqual(viewport.height + 1)
  // 小屏上资料面板是收缩的底部抽屉，不应盖住整片星空。
  expect(detailsBox.height).toBeLessThanOrEqual(viewport.height * 0.5 + 2)

  // 返回后可以切换星图，并进入个人星空查看单列布局。
  await page.keyboard.press('Escape')
  const nav = page.getByRole('navigation', { name: '星图' })
  await nav.getByRole('button', { name: '中国星官' }).click()
  await expect(nav.getByRole('button', { name: '中国星官' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await openArchive(page)
  await page.waitForTimeout(250)
  const archiveColumns = await page
    .locator('.archive')
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length)
  expect(archiveColumns).toBe(1)
  const widths = await page.locator('.archive').evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }))
  expect(widths.scrollWidth).toBeLessThanOrEqual(widths.clientWidth + 2)
  await expect(page.getByRole('button', { name: /保存为新记录/ })).toBeVisible()
})
