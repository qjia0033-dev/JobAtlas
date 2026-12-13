import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import interviews from '../src/role-examples.json' with { type: 'json' }

const browser = await chromium.launch()
const questions = interviews[0].qs
let total = 0
const same = (actual, expected, hint) => {
  assert.deepEqual(actual, expected, hint)
  total++
}
const near = (actual, expected, hint) => {
  assert.ok(Math.abs(actual - expected) < 0.5, hint + ' · ' + actual + ' / ' + expected)
  total++
}

async function drag(page, start, dx, dy) {
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 6 })
  await page.mouse.up()
}

async function gestures(page, root, node) {
  const point = root.locator('.point[data-node="' + node + '"]')
  const pan = root.locator('.atlasPan')
  const zoom = (key) => root.locator('[data-zoom="' + key + '"]')
  const selected = () => root.locator('.point[aria-pressed=true]').getAttribute('data-node')
  const wire = root.locator('g[data-a="' + node + '"] .ink, g[data-b="' + node + '"] .ink').first()
  const center = async () => {
    const box = await point.boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width }
  }
  await root.scrollIntoViewIfNeeded()
  const initial = await center()
  const active = await selected()
  const path = await wire.getAttribute('d')
  const box = await pan.boundingBox()
  const dx = initial.x < box.x + box.width / 2 ? 36 : -36
  const dy = initial.y < box.y + box.height / 2 ? 20 : -20
  same(await point.getAttribute('aria-pressed'), 'false')
  await drag(page, initial, dx, dy)
  const moved = await center()
  near(moved.x, initial.x + dx, '节点水平拖动')
  near(moved.y, initial.y + dy, '节点垂直拖动')
  same((await wire.getAttribute('d')) !== path, true, '连线未随节点移动')
  same(await selected(), active)
  same(await page.locator('dialog[open]').count(), 0)

  // Start on visible empty space, avoiding labels and clickable wires.
  const blank = await pan.evaluate((el) => {
    const r = el.getBoundingClientRect()
    for (let y = r.top + 12; y < r.bottom - 36; y += 16) {
      for (let x = r.left + 12; x < r.right - 44; x += 16) {
        const target = document.elementFromPoint(x, y)
        if (el.contains(target) && !target.closest('[data-act]')) return { x, y }
      }
    }
    throw Error('图中找不到可平移的空白处')
  })
  const world = root.locator('.atlasWorld')
  const before = await world.boundingBox()
  await drag(page, blank, 30, 19)
  const after = await world.boundingBox()
  near(after.x, before.x + 30, '画布水平平移')
  near(after.y, before.y + 19, '画布垂直平移')
  near((await center()).x, moved.x + 30, '节点跟随画布')
  same(await selected(), active)
  same(await page.locator('dialog[open]').count(), 0)

  await zoom('in').click()
  same((await center()).width > initial.width, true, '放大节点')
  await zoom('out').click()
  near((await center()).width, initial.width, '等比缩回')
  await zoom('out').click()
  same((await center()).width < initial.width, true, '缩小节点')
  await zoom('fit').click()
  const reset = await center()
  near(reset.x, initial.x, '复位水平坐标')
  near(reset.y, initial.y, '复位垂直坐标')
  near(reset.width, initial.width, '复位缩放比例')
  same(await selected(), active)

  const compact = await root.boundingBox()
  await zoom('expand').click()
  same(await zoom('expand').getAttribute('aria-label'), '收起图谱')
  const large = await root.boundingBox()
  same(large.height > compact.height, true, '展开后画布高度')
  await zoom('expand').click()
  same(await zoom('expand').getAttribute('aria-label'), '展开图谱')
  near((await root.boundingBox()).height, compact.height, '收起后画布高度')
  await zoom('expand').click()
  await page.keyboard.press('Escape')
  near((await root.boundingBox()).height, compact.height, 'Esc 收起图谱')
  same(await selected(), active)
  await point.click()
}

try {
  for (const viewport of [
    { width: 1440, height: 980 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport, offline: true, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) errors.push('remote')
    })
    page.setDefaultTimeout(3500)
    const open = (route) =>
      page.goto(new URL('../demo/JobAtlas.html?example=museum#' + route, import.meta.url).href)
    await open('preparation')
    await gestures(page, page.locator('.atlas.network'), 'd2')
    same(await page.locator('#graphInspector .inspectorHead h2').innerText(), questions[2].text)
    await open('memory')
    const memory = page.locator('.atlas.memoryMap')
    await gestures(page, memory, 'q1')
    same(await page.locator('.memory > h3').innerText(), questions[0].text)
    const clue = '核准版本'
    const shared = memory.locator('.point[data-kind=shared][data-act^="memoryCue:"][aria-label="' + clue + '"]')
    await shared.click()
    const modal = page.locator('dialog[open]')
    same(await modal.locator('h2').innerText(), '记忆点 · ' + clue)
    same(await modal.locator('.record').allInnerTexts(), [questions[1].text, questions[3].text])
    await modal.getByText(questions[3].text, { exact: true }).click()
    same(await modal.count(), 0)
    same(await page.locator('.memory > h3').innerText(), questions[3].text)
    same(await page.locator('#recallAnswer .quote').first().isVisible(), false)
    same(errors, [])
    await page.close()
  }
  console.log('通过 ' + total + '，失败 0')
} catch (error) {
  console.error('通过 ' + total + '，失败 1')
  throw error
} finally {
  await browser.close()
}
