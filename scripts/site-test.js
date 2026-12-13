import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const browser = await chromium.launch()
let passed = 0
try {
  for (const [source, portable] of [
    ['index.html', false],
    ['dist/RoleTrace-Portfolio.html', true],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      offline: true,
      reducedMotion: 'reduce',
    })
    const errors = []
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('unexpected web request')
    })
    await page.goto(new URL('../' + source, import.meta.url).href)
    const tab = page.getByRole('tab', { selected: true })
    for (const width of [1440, 1024, 820, 390, 320]) {
      await page.setViewportSize({ width, height: width > 900 ? 900 : 844 })
      await page.mouse.click(1, 1)
      if (portable) await page.screenshot({ path: 'dist/showcase-' + width + '.png', fullPage: true })
      for (const name of ['graph', 'source', 'copy', 'check']) {
        assert.equal(await tab.getAttribute('id'), name)
        assert.ok(
          await page.locator('figure:not([hidden]) img').evaluate((el) => el.naturalWidth > 0 && el.width > 0),
        )
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
        await tab.press('ArrowRight')
      }
      assert.equal(await tab.getAttribute('id'), 'graph')
      passed++
    }
    await page.locator('figure:not([hidden]) button').click()
    await page.locator('#viewer img').click()
    assert.ok(await page.locator('.zoomed').isVisible())
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#viewer').isHidden())
    passed++
    if (portable) {
      assert.equal(await page.locator('[data-repository]').count(), 0)
      for (const filename of ['RoleTrace.pdf', 'RoleTrace.pptx']) {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('a[download="' + filename + '"]').click(),
        ])
        assert.equal(download.suggestedFilename(), filename)
        const [copy, original] = await Promise.all([readFile(await download.path()), readFile('docs/' + filename)])
        assert.ok(copy.equals(original))
        passed++
      }
    }
    await page.setViewportSize({ width: 1366, height: 820 })
    const workspace = page.frameLocator('iframe')
    await page.locator('.start').click()
    await workspace.locator('.network').waitFor()
    await workspace.locator('#mapSearch input').fill('SQL')
    await workspace.locator('#mapSearch button').click()
    await workspace.locator('#mapHits [data-act="map:f1"]').click()
    assert.match(await workspace.locator('#graphInspector').innerText(), /校园活动报名页优化/)
    passed++
    await workspace.locator('.steps [data-act="nav:home"]').click()
    await workspace.locator('[data-act="note:2"]').click()
    assert.match(await workspace.locator('li.lit').innerText(), /未做随机对照实验/)
    await workspace.locator('[data-act="evaluation"]').click()
    assert.match(await workspace.locator('.evaluation').innerText(), /32 条岗位要求/)
    await workspace.locator('[data-act="close"]').click()
    await page.locator('#demo [data-close]').click()
    await page.locator('.start').click()
    assert.ok(await workspace.locator('#note-2[open]').isVisible())
    await page.setViewportSize({ width: 390, height: 844 })
    await workspace.locator('[data-act="view:paper"]').click()
    assert.ok(await workspace.locator('.document').isVisible())
    await page.locator('#demo [data-close]').click()
    assert.deepEqual(errors, [])
    await page.close()
    passed++
  }
  console.log('通过 ' + passed + '，失败 0')
} finally {
  await browser.close()
}
