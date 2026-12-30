import AxeBuilder from '@axe-core/playwright'
import { test, expect } from '@playwright/test'
import { openArchive, openSky } from './helpers'

type Violation = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number]

function seriousViolations(violations: Violation[]) {
  return violations
    .filter((item) => item.impact === 'serious' || item.impact === 'critical')
    .map((item) => `${item.id}(${item.impact}): ${item.nodes.length} 处`)
}

test.describe('体验度量与基础无障碍', () => {
  test('首屏耗时、WebGL 2、帧率与按需加载', async ({ page }, testInfo) => {
    await openSky(page)
    await page.waitForTimeout(400)

    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
      const paints = Object.fromEntries(
        performance.getEntriesByType('paint').map((entry) => [entry.name, entry.startTime]),
      )
      const canvas = document.querySelector('canvas.sky') as HTMLCanvasElement
      const gl = canvas.getContext('webgl2')
      let renderer = 'unknown'
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        renderer = ext
          ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
          : String(gl.getParameter(gl.RENDERER))
      }
      const memory = (
        performance as Performance & {
          memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number }
        }
      ).memory
      const resources = performance.getEntriesByType('resource').map((entry) => entry.name)
      return {
        viewport: [innerWidth, innerHeight],
        dpr: devicePixelRatio,
        domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
        loadEvent: Math.round(nav.loadEventEnd),
        firstPaint: paints['first-paint'] ? Math.round(paints['first-paint']) : null,
        firstContentfulPaint: paints['first-contentful-paint']
          ? Math.round(paints['first-contentful-paint'])
          : null,
        webgl2: !!gl,
        renderer,
        jsHeapUsedMB: memory ? Math.round(memory.usedJSHeapSize / 1048576) : null,
        asyncChunks: resources.filter((name) =>
          /\/(Lab|Chronicles|GuestStar|BodyScene|Archive|BodyDetail|Theatre|Essays)-[^/]+\.(js|css)$/.test(
            name,
          ),
        ),
      }
    })

    const frame = await page.evaluate(
      () =>
        new Promise<{ frames: number; fps: number }>((resolve) => {
          let frames = 0
          const start = performance.now()
          const tick = (now: number) => {
            frames++
            if (now - start >= 1000) {
              resolve({
                frames,
                fps: Math.round(((frames * 1000) / (now - start)) * 10) / 10,
              })
            } else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
    )

    const report = { ...metrics, ...frame }
    console.log('体验指标：', JSON.stringify(report, null, 2))
    await testInfo.attach('experience-metrics', {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    })
    await testInfo.attach(`first-screen-${testInfo.project.name}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })

    expect(metrics.webgl2).toBe(true)
    expect(metrics.domContentLoaded).toBeLessThan(8000)
    expect(metrics.firstContentfulPaint).toBeLessThan(8000)
    expect(frame.fps).toBeGreaterThan(5)
    expect(metrics.asyncChunks).toEqual([])
  })

  test('主界面与个人星空的基础无障碍扫描', async ({ page }) => {
    await openSky(page)
    const mainResult = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze()
    expect(
      seriousViolations(mainResult.violations),
      JSON.stringify(mainResult.violations, null, 2),
    ).toEqual([])

    await openArchive(page)
    await page.waitForTimeout(300)
    const archiveResult = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze()
    expect(
      seriousViolations(archiveResult.violations),
      JSON.stringify(archiveResult.violations, null, 2),
    ).toEqual([])
  })
})
