import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const browser = await chromium.launch()
let passed = 0
try {
  for (const [source, portable] of [
    ['index.html', false],
    ['dist/JobAtlas-Portfolio.html', true],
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
    const demo = page.frameLocator('iframe')
    await demo.locator('.network').waitFor()
    assert.match(await demo.locator('#rolePicker option:checked').innerText(), /AI 产品经理/)
    assert.equal(await demo.locator('#rolePicker option').count(), 9)
    assert.ok(await demo.locator('#rolePicker').isVisible())
    assert.ok(await page.locator('#loading').isHidden())
    passed++
    assert.equal(await demo.locator('.network [data-kind=roleQuestion]').count(), 4)
    await demo.locator('[data-act="project"]').click()
    await page.locator('#demo').waitFor({ state: 'hidden' })
    passed++
    const tab = page.getByRole('tab', { selected: true })
    for (const width of [1440, 1024, 820, 390, 320]) {
      await page.setViewportSize({ width, height: width > 900 ? 900 : 844 })
      await page.mouse.click(1, 1)
      if (portable) await page.screenshot({ path: 'dist/showcase-' + width + '.png', fullPage: true })
      for (const name of ['graph', 'source', 'copy', 'recall', 'check']) {
        assert.equal(await tab.getAttribute('id'), name)
        await page.locator('figure:not([hidden]) img').evaluate((img) => img.decode())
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
      for (const filename of ['JobAtlas.pdf', 'JobAtlas.pptx']) {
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
    await workspace.locator('#mapSearch input').fill('历史工单')
    await workspace.locator('#mapSearch button').click()
    await workspace.locator('#mapHits [data-act="map:f1"]').click()
    assert.match(await workspace.locator('#graphInspector').innerText(), /客服知识库检索评估/)
    passed++
    await workspace.locator('.steps [data-act="nav:home"]').click()
    await workspace.locator('[data-act="note:2"]').click()
    assert.match(await workspace.locator('li.lit').innerText(), /未测线上解决率/)
    await workspace.locator('[data-act="evaluation"]').click()
    assert.match(await workspace.locator('.evaluation').innerText(), /32 条岗位要求/)
    await workspace.locator('[data-act="close"]').click()
    await demo.locator('[data-act="project"]').click()
    await page.locator('#demo').waitFor({ state: 'hidden' })
    await page.locator('.start').click()
    assert.ok(await workspace.locator('#note-2[open]').isVisible())
    await page.setViewportSize({ width: 390, height: 844 })
    await workspace.locator('[data-act="view:paper"]').click()
    assert.ok(await workspace.locator('.document').isVisible())
    await demo.locator('[data-act="project"]').click()
    await page.locator('#demo').waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    await page.close()
    const mem = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } })
    mem.setDefaultTimeout(5000)
    await mem.goto(new URL('../' + source + '#memory', import.meta.url).href)
    const preview = mem.frameLocator('iframe')
    await preview.locator('.memoryMap').waitFor()
    assert.match(await preview.locator('.memCues').innerText(), /200 条工单/)
    await mem.goto(new URL('../' + source + '#case', import.meta.url).href)
    assert.ok(await mem.locator('#demo').isHidden())
    await mem.goto(new URL('../' + source, import.meta.url).href)
    await preview.locator('#rolePicker').waitFor()
    await mem.close()
    passed++
  }
  console.log('通过 ' + passed + '，失败 0')
} finally {
  await browser.close()
}
