import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { initial } from '../src/workspace.js'
import { preparationGraph } from '../src/preparation.js'
const { nodes } = preparationGraph(initial().apps[0])
const browser = await chromium.launch()
const widths = [1440, 1024, 820, 390, 320]
const size = (width) => ({ width, height: width > 900 ? 900 : 844 })
const hash = (page) => new URL(page.url()).hash

async function home(page, fresh = false) {
  await page.locator('#viewer').waitFor({ state: 'hidden' })
  await page.locator('#landing').waitFor()
  assert.ok(['', '#home'].includes(hash(page)))
  assert.ok(await page.locator('#demo').isHidden())
  assert.ok(await page.locator('.shell').isHidden())
  if (fresh) {
    for (const attr of ['src', 'srcdoc']) {
      assert.equal(await page.locator('#demo iframe').getAttribute(attr), null)
    }
  }
}

async function inWorkspace(page, route = '#workspace', view = '.network') {
  await page.locator('#demo').waitFor()
  const app = page.frameLocator('#demo iframe')
  await app.locator(view).waitFor()
  await page.locator('#loading').waitFor({ state: 'hidden' })
  assert.equal(hash(page), route)
  assert.ok(await page.locator('#landing').isHidden())
  assert.ok(await page.locator('.shell').isHidden())
  return app
}

async function firstRun(page) {
  const app = await inWorkspace(page, '#workspace', '#firstRun #add')
  const form = app.locator('#firstRun #add')
  assert.ok(await form.locator('#newVersion').isVisible())
  assert.ok(await form.locator('#file').isEnabled())
  assert.ok(await form.locator('#savedVersion').isHidden())
  for (const field of ['company', 'position', 'jdText', 'facts']) {
    const input = form.locator('[name=' + field + ']')
    assert.ok(await input.isVisible())
    assert.ok(await input.isEditable())
    assert.equal(await input.inputValue(), '')
  }
  assert.ok(await app.locator('.network').isHidden())
  assert.ok(await app.locator('#firstRun [data-act=sampleWorkspace]').isVisible())
  assert.ok(await app.locator('html').evaluate((el) => el.scrollWidth <= el.clientWidth))
  return app
}

async function chooseSample(page) {
  const app = await firstRun(page)
  await app.locator('#firstRun [data-act=sampleWorkspace]').click()
  await inWorkspace(page, '#preparation')
  assert.ok(await app.locator('#firstRun').isHidden())
  assert.match(await app.locator('#rolePicker option:checked').innerText(), /AI 产品经理/)
  return app
}

async function personalApplication(page) {
  const app = await firstRun(page)
  const form = app.locator('#firstRun #add')
  const fields = {
    company: '青川物流',
    position: '仓储产品经理',
    jdText: '核对库存记录\n设计仓库交接流程',
    facts: '库存核对｜逐条核对货物的到货与库存记录。\n仓库交接｜编写仓库交接流程。',
  }
  for (const [key, value] of Object.entries(fields)) await form.locator('[name=' + key + ']').fill(value)
  await form.locator('button[type=submit]').click()
  async function checkOwn() {
    await inWorkspace(page)
    const selected = app.locator('#rolePicker option:checked')
    await selected.filter({ hasText: fields.position }).waitFor({ state: 'attached' })
    assert.equal(await selected.innerText(), fields.position + ' · ' + fields.company)
    assert.equal(await app.locator('.prepTitle .exampleTag').count(), 0)
    assert.equal(await app.locator('.network [data-kind=roleQuestion]').count(), 2)
  }
  await checkOwn()
  await page.reload()
  await checkOwn()
  await app.locator('[data-act=homepage]').click()
  await home(page)
  await page.locator('#tryExample').click()
  await inWorkspace(page, '#preparation')
  await app.locator('.prepTitle .exampleTag').waitFor({ state: 'attached' })
  assert.match(await app.locator('#rolePicker option:checked').innerText(), /AI 产品经理/)
  await app.locator('[data-act=homepage]').click()
  await home(page)
  await page.locator('#enter').click()
  await checkOwn()
  await app.locator('[data-act=homepage]').click()
  await home(page)
  await page.reload()
  await home(page, true)
  await page.locator('#tryExample').click()
  await inWorkspace(page, '#preparation')
  assert.match(await app.locator('#rolePicker option:checked').innerText(), /AI 产品经理/)
}

async function project(page) {
  await page.locator('.shell .start').waitFor()
  assert.equal(hash(page), '#case')
  assert.ok(await page.locator('#landing').isHidden())
  assert.ok(await page.locator('#demo').isHidden())
}

// After a resize, decode() can still resolve for the previous picture source.
async function previewSize(page) {
  await page.waitForFunction(() => {
    const img = document.querySelector('#preview img')
    const source = document.querySelector('#preview source')
    const expected = matchMedia(source.media).matches
      ? new URL(source.srcset, document.baseURI).href
      : img.src
    return img.currentSrc === expected && img.complete && img.naturalWidth > 0
  })
  return page.locator('#preview img').evaluate(async (img) => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
}

async function topics(page) {
  const landing = page.locator('#landing')
  const buttons = landing.locator('.chart [data-topic]')
  const basis = landing.locator('#basis')
  const reveal = landing.locator('#reveal')
  const text = (id) => landing.locator('#' + id).innerText()
  async function check(i, expanded) {
    const { drill } = nodes.get('d' + i)
    const { need } = nodes.get('r' + i)
    const active = landing.locator('.chart [data-topic][aria-pressed=true]')
    assert.equal(await active.getAttribute('data-topic'), String(i))
    for (const mark of ['.spine', '.axis']) {
      assert.equal(await landing.locator(mark + '.active').getAttribute('data-rel'), String(i))
    }
    assert.ok((await active.innerText()).includes(drill.label))
    assert.equal(await text('index'), String(i + 1).padStart(2, '0'))
    assert.equal(await text('question'), drill.text)
    assert.equal(await basis.getAttribute('aria-expanded'), String(expanded))
    assert.equal(await reveal.isVisible(), expanded)
    if (expanded) {
      assert.equal(await text('need'), need.text)
      assert.equal(await text('sourceTitle'), need.sourceIds.length ? '简历原文' : '简历缺口')
      assert.equal(await text('evidenceText'), need.note)
      assert.equal(await text('follow'), drill.followUp)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.equal(await buttons.count(), 4)
  assert.equal(await landing.locator('.chart .role').innerText(), nodes.get('role').title)
  await check(2, false)
  await basis.press('Enter')
  await check(2, true)
  for (let i = 0; i < 4; i++) {
    const topic = landing.locator('.chart [data-topic="' + i + '"]')
    if (i === 1) await topic.press('Space')
    else await topic.click()
    await check(i, true)
  }
  await landing.locator('#next').click()
  await check(0, true)
  await landing.locator('#back').press('Enter')
  await check(3, true)
  await basis.click()
  await check(3, false)
  await home(page, true)
}

let passed = 0
try {
  for (const [source, portable] of [
    ['index.html', false],
    ['dist/JobAtlas-Portfolio.html', true],
  ]) {
    const url = new URL('../' + source, import.meta.url).href
    const errors = []
    async function open(width, route = '') {
      const page = await browser.newPage({ viewport: size(width), offline: true, reducedMotion: 'reduce' })
      page.setDefaultTimeout(5000)
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)))
      page.on('request', (r) => {
        if (/^https?:/.test(r.url())) errors.push('unexpected web request')
      })
      await page.goto(url + route)
      return page
    }
    const page = await open(1440)
    await home(page, true)
    if (!portable) {
      const code = page.locator('#landing a[data-repository]')
      assert.equal(await code.getAttribute('href'), 'https://github.com/qjia0033-dev/JobAtlas')
      assert.equal(await code.getAttribute('target'), '_blank')
      passed++
    }
    for (const [id, target] of [
      ['enter', '#workspace'],
      ['tryExample', '#preparation'],
      ['caseLink', '#case'],
    ]) {
      assert.equal(await page.locator('#' + id).getAttribute('href'), target)
    }
    for (const width of widths) {
      await page.setViewportSize(size(width))
      const picture = await previewSize(page)
      const mobile = width <= 660
      assert.equal(picture[0] < picture[1], mobile)
      assert.ok(picture[0] >= width && picture[1] > 0)
      assert.ok(await page.locator('#enter').evaluate((el) => el.getBoundingClientRect().height >= 44))
      for (const item of [page.locator('#enter'), page.locator('#landing .chart')]) {
        const box = await item.boundingBox()
        assert.ok(
          box && box.y >= 0 && box.y < size(width).height && box.x >= 0 && box.x + box.width <= width,
          item.toString() + ' outside viewport ' + width,
        )
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (portable) await page.screenshot({ path: 'dist/landing-' + width + '.png', fullPage: true })
      passed++
    }
    await topics(page)
    passed++
    await page.setViewportSize(size(1440))
    await page.reload()
    await home(page, true)
    await topics(page)
    passed++
    // A visitor can view the product and its case study without loading the workspace.
    await page.locator('#caseLink').click()
    await project(page)
    await page.locator('#homeLink').click()
    await home(page, true)
    passed++
    await page.setViewportSize(size(390))
    await previewSize(page)
    const dialog = page.locator('#viewer')
    await page.locator('#preview').click()
    await dialog.waitFor()
    assert.equal(hash(page), '#screenshot')
    await page.locator('#viewer img').evaluate((el) => el.decode())
    assert.equal(await page.locator('#viewer img').evaluate((el) => el.naturalWidth), 780)
    assert.ok(await page.locator('#demo').isHidden())
    await page.goBack()
    await dialog.waitFor({ state: 'hidden' })
    await home(page, true)
    await page.goForward()
    await dialog.waitFor()
    await page.keyboard.press('Escape')
    await page.waitForURL((url) => url.hash !== '#screenshot')
    await home(page, true)
    passed++
    await page.locator('#preview').focus()
    assert.equal(await page.evaluate(() => document.activeElement.id), 'preview')
    await page.keyboard.press('Enter')
    await dialog.waitFor()
    await page.locator('#viewer img').focus()
    await page.keyboard.press('Space')
    assert.equal(await page.locator('#viewer img').getAttribute('aria-pressed'), 'true')
    await page.locator('#viewer [data-close]').click()
    await page.waitForURL((url) => url.hash !== '#screenshot')
    await home(page, true)
    passed++
    await page.locator('#enter').click()
    await firstRun(page)
    await page.goBack()
    await home(page)
    passed++
    await page.setViewportSize(size(1440))
    await page.locator('#enter').click()
    await firstRun(page)
    await page.goBack()
    await home(page)
    await page.goForward()
    const demo = await chooseSample(page)
    passed++
    assert.equal(await demo.locator('#rolePicker option').count(), 9)
    assert.ok(await demo.locator('#rolePicker').isVisible())
    assert.ok(await page.locator('#loading').isHidden())
    passed++
    assert.equal(await demo.locator('.network [data-kind=roleQuestion]').count(), 4)
    await demo.locator('[data-act="project"]').click()
    await project(page)
    passed++
    const tab = page.locator('.shell').getByRole('tab', { selected: true })
    const currentPanel = page.locator('.shell figure[role=tabpanel]:visible')
    for (const width of widths) {
      await page.setViewportSize(size(width))
      await page.mouse.click(1, 1)
      if (portable) await page.screenshot({ path: 'dist/showcase-' + width + '.png', fullPage: true })
      for (const name of ['graph', 'source', 'copy', 'recall', 'check']) {
        assert.equal(await tab.getAttribute('id'), name)
        await currentPanel.locator('img').evaluate((img) => img.decode())
        assert.ok(await currentPanel.locator('img').evaluate((el) => el.naturalWidth > 0 && el.width > 0))
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
        await tab.press('ArrowRight')
      }
      assert.equal(await tab.getAttribute('id'), 'graph')
      passed++
    }
    await currentPanel.locator('button').click()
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
          page.locator('.shell a[download="' + filename + '"]').click(),
        ])
        assert.equal(download.suggestedFilename(), filename)
        const [copy, original] = await Promise.all([
          readFile(await download.path()),
          readFile('docs/' + filename),
        ])
        assert.ok(copy.equals(original))
        passed++
      }
    }
    await page.setViewportSize({ width: 1366, height: 820 })
    const workspace = page.frameLocator('#demo iframe')
    await page.locator('.shell .start').click()
    await inWorkspace(page, '#preparation')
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
    await project(page)
    await page.locator('.shell .start').click()
    await page.locator('#demo').waitFor()
    assert.equal(hash(page), '#preparation')
    assert.ok(await workspace.locator('#note-2[open]').isVisible())
    await page.setViewportSize({ width: 390, height: 844 })
    await workspace.locator('[data-act="view:paper"]').click()
    assert.ok(await workspace.locator('.document').isVisible())
    await demo.locator('[data-act="project"]').click()
    await project(page)
    await page.close()
    const own = await open(1440, '#case')
    await project(own)
    await own.locator('.shell .start').click()
    await personalApplication(own)
    await own.close()
    passed++
    const example = await open(390)
    await example.locator('#tryExample').click()
    const sampleApp = await inWorkspace(example, '#preparation')
    assert.match(await sampleApp.locator('#rolePicker option:checked').innerText(), /AI 产品经理/)
    await example.goBack()
    await home(example)
    await example.locator('#enter').click()
    await firstRun(example)
    await example.close()
    passed++
    const direct = await open(390, '#workspace')
    const app = await chooseSample(direct)
    const sample = '我把工单按咨询频次分组，先找影响最大的环节。'
    await app.locator('#practiceNext').click()
    await app.locator('#rolePractice [name=answer]').fill(sample)
    await app.locator('dialog[open] [data-act=close]').click()
    await direct.reload()
    await inWorkspace(direct, '#preparation')
    assert.equal((await app.locator('#practiceNext').innerText()).trim(), '继续草稿')
    passed++
    await app.locator('[data-act=homepage]').click()
    await home(direct)
    await direct.reload()
    await home(direct, true)
    await direct.locator('#enter').focus()
    await direct.keyboard.press('Enter')
    await chooseSample(direct)
    assert.equal((await app.locator('#practiceNext').innerText()).trim(), '继续草稿')
    await app.locator('#practiceNext').click()
    assert.equal(await app.locator('#rolePractice [name=answer]').inputValue(), sample)
    passed++
    await direct.close()
    passed++
    const mem = await open(390, '#memory')
    const preview = mem.frameLocator('#demo iframe')
    await preview.locator('.memoryMap').waitFor()
    assert.equal(hash(mem), '#memory')
    assert.match(await preview.locator('.memCues').innerText(), /200 条工单/)
    await mem.goto(url + '#case')
    await project(mem)
    await mem.goto(url)
    await home(mem)
    await mem.locator('#enter').click()
    await firstRun(mem)
    await mem.goto(url + '#memory')
    await preview.locator('.memoryMap').waitFor()
    assert.equal(await preview.locator('[data-act=homepage]').isVisible(), true)
    passed++
    await mem.close()
    assert.deepEqual(errors, [])
    passed++
  }
  console.log('通过 ' + passed + '，失败 0')
} finally {
  await browser.close()
}
