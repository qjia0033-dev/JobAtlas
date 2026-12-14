import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

// Only an isolated, offline browser with the fictional product manager fixture
// may produce the two public homepage images.
const browser = await chromium.launch()
try {
  await Promise.all(
    [
      ['desktop', 1360, 818],
      ['phone', 390, 844],
    ].map(async ([device, width, height]) => {
      const page = await browser.newPage({
        viewport: { width, height },
        offline: true,
        colorScheme: 'light',
        deviceScaleFactor: 2,
        reducedMotion: 'reduce',
      })
      await page.goto(new URL('../demo/JobAtlas.html#preparation', import.meta.url).href)
      await page.locator('.network').waitFor()
      assert.equal(await page.locator('#rolePicker option:checked').innerText(), 'AI 产品经理 · 澄屿科技')
      assert.equal(await page.locator('.network [data-kind=roleQuestion]').count(), 4)
      await page.evaluate(() => document.fonts.ready)
      await page.mouse.move(0, 0)
      await page.screenshot({
        path: fileURLToPath(new URL('../docs/images/workspace-' + device + '.png', import.meta.url)),
      })
      await page.close()
    }),
  )
} finally {
  await browser.close()
}
