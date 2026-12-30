import { expect, type Page } from '@playwright/test'

/** 打开构建后的站点，并用“减少动态效果”跳过开场视频，保证测试稳定且省流量。 */
export async function openSky(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator('canvas.sky')).toBeVisible()
  await page.waitForTimeout(250)
}

/** 从顶部「时空」菜单进入「个人星空」。 */
export async function openArchive(page: Page) {
  const nav = page.getByRole('navigation', { name: '星图' })
  await nav.getByRole('button', { name: /时空/ }).click()
  await page.locator('.chapters .results button').filter({ hasText: '个人星空' }).click()
  await expect(page.locator('.archive')).toBeVisible()
}
