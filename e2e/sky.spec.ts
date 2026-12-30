import { test, expect } from '@playwright/test'
import { openSky } from './helpers'

test.describe('星图主流程', () => {
  test('搜索天关、切换中国星官、打开资料并进入三维特写', async ({ page }) => {
    await openSky(page)

    const search = page.getByRole('searchbox', { name: '搜索天体' })
    await search.fill('天关')
    // 搜索结果里先出现名为“天关”的星官，再出现恒星天关（HIP 26451）；这里选恒星。
    const result = page
      .locator('.search .results button')
      .filter({ hasText: /HIP 26451/i })
      .first()
    await expect(result).toBeVisible()
    await result.click()

    const details = page.locator('.details')
    await expect(details).toBeVisible()
    await expect(details).toContainText('天关')

    const nav = page.getByRole('navigation', { name: '星图' })
    await nav.getByRole('button', { name: '中国星官' }).click()
    await expect(nav.getByRole('button', { name: '中国星官' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // 打开资料栏目：切换第一个标签页并确认正文/数据已经渲染。
    const tabs = details.locator('.folio-tabs button')
    await expect(tabs.first()).toBeVisible()
    await tabs.first().click()
    await expect(details.locator('.folio-scroll')).toContainText(/天关|金牛|ζ|Zeta/i)

    // 打开三维特写时应按需请求 BodyScene chunk，而不是首屏一次性下载。
    const bodySceneChunk = page.waitForResponse((response) =>
      /\/assets\/BodyScene-.*\.js$/.test(response.url()),
    )
    const detailButton = page
      .locator('.folio-tools button')
      .filter({ hasText: /三维星体|特写/ })
      .first()
    await expect(detailButton).toBeVisible()
    await detailButton.click()
    const chunkResponse = await bodySceneChunk
    expect(chunkResponse.ok()).toBeTruthy()

    const dialog = page.getByRole('dialog', { name: '天体特写' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('天关')
    await dialog.getByRole('button', { name: /返回星空/ }).click()
    await expect(dialog).toBeHidden()
  })

  test('拖动、搜索快捷键与键盘交互', async ({ page }) => {
    await openSky(page)

    const orientation = page.locator('.orientation')
    const beforeDrag = await orientation.innerText()
    const canvas = page.locator('canvas.sky')
    const box = (await canvas.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 36, {
      steps: 8,
    })
    await page.mouse.up()
    await expect.poll(async () => orientation.innerText()).not.toBe(beforeDrag)

    // “/” 聚焦搜索框，回车选中“天关”。
    await page.keyboard.press('/')
    const search = page.getByRole('searchbox', { name: '搜索天体' })
    await expect(search).toBeFocused()
    await search.fill('天关')
    await page.keyboard.press('Enter')
    await expect(page.locator('.details')).toContainText('天关')

    // H 隐藏/恢复界面。
    await page.keyboard.press('h')
    await expect(page.locator('button.reveal')).toBeVisible()
    await page.keyboard.press('h')
    await expect(page.locator('button.reveal')).toHaveCount(0)

    // 按住空格显示天镜，松开后恢复。
    const lensButton = page.getByRole('button', { name: '天镜' })
    await page.keyboard.down('Space')
    await expect(lensButton).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.up('Space')
    await expect(lensButton).toHaveAttribute('aria-pressed', 'false')

    // Esc 逐层退出详情面板。
    await page.keyboard.press('Escape')
    await expect(page.locator('.details')).toHaveCount(0)
  })
})
