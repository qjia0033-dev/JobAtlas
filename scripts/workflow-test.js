import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import ai from '../src/ai-examples.json' with { type: 'json' }

const [product, solutions] = ai
const first = ['我会先复盘退款工单，确认客服在哪一步找不到依据。', '我选原文引用，方便客服复查条款。']
const second = ['我会同时展示通用条款和仍需核对的例外条件。', '我会把转人工的原因和缺失的条款逐项对照。']
const other = ['我会请现场客服重演一次查找退款条款的过程。', '先请主管选出最常遇到的退款例外。']
const browser = await chromium.launch()
let total = 0
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
    offline: true,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) errors.push('remote')
  })
  page.setDefaultTimeout(4000)
  const same = (actual, expected, hint) => {
    assert.deepEqual(actual, expected, hint)
    total++
  }
  const at = (s) => page.locator(s)
  const picker = at('#rolePicker')
  const answer = at('#rolePractice [name=answer]')
  const follow = at('#rolePractice details#roleFollow [name=follow]')
  const nav = (screen) => at('#workflow [data-act="nav:' + screen + '"]').click()
  const progress = async (n) => {
    same(await at('.prepProgress b').innerText(), n + ' / 4')
    same(await at('.prepProgress progress').evaluate((el) => [el.value, el.max]), [n, 4])
  }
  const form = async (q, values) => {
    same(await at('#rolePractice h2').innerText(), q.text)
    same([await answer.inputValue(), await follow.inputValue()], values, q.label)
    if (values[1]) {
      same(await follow.isVisible(), true)
      same(await at('#draftStatus').innerText(), '已恢复本机草稿')
    }
  }
  const next = async (q, values = ['', '']) => {
    await at('#practiceNext').click()
    await form(q, values)
  }
  const fill = async ([main, extra]) => {
    await answer.fill(main)
    if (!(await follow.isVisible())) await at('#roleFollow summary').click()
    await follow.fill(extra)
    same(await at('#draftStatus').innerText(), '草稿已保存到本机')
  }
  const close = async () => {
    await at('dialog[open] [data-act=close]').click()
    same(await at('#rolePractice').isVisible(), false)
  }
  const submit = async (n) => {
    await at('#rolePractice button[type=submit]').click()
    same(await at('#rolePractice').isVisible(), false)
    await progress(n)
  }
  const records = async (n) => {
    await nav('records')
    same(await at('#main [data-act^="record:"]').count(), n)
  }
  const checkRecord = async (q, values) => {
    same(await at('.memory > h3').innerText(), q.text)
    await at('#recallAnswer summary').click()
    same(await at('#recallAnswer h3').innerText(), q.followUp)
    same(await at('#recallAnswer .quote:visible').allInnerTexts(), values)
  }

  await page.goto(new URL('../demo/JobAtlas.html#preparation', import.meta.url).href)
  same(await picker.inputValue(), 'saved:0')
  await progress(0)
  await next(product.qs[0])
  await fill(first)
  await close()
  await page.reload()
  await progress(0)
  await next(product.qs[0], first)
  await close()
  await records(0)
  same((await at('#main').textContent()).includes(first[0]), false)
  await nav('practice')

  // Drafts for the same question number in different applications must coexist.
  await picker.selectOption('saved:1')
  await progress(0)
  await next(solutions.qs[0])
  await fill(other)
  await close()
  await picker.selectOption('saved:0')
  await next(product.qs[0], first)
  await submit(1)
  await next(product.qs[1])
  await fill(second)
  await close()
  await progress(1)
  await records(1)
  await checkRecord(product.qs[0], first)
  same((await at('#main').textContent()).includes(second[0]), false)
  await nav('practice')

  // Opening another unattempted question must not copy or replace the pending draft.
  await at('.mapToolbar [data-act="map:role"]').click()
  await at('.network [data-act="map:d2"]').click()
  await at('#graphInspector [data-act="roleTrain:d2"]').click()
  await form(product.qs[2], ['', ''])
  await close()
  await picker.selectOption('saved:1')
  await progress(0)
  await next(solutions.qs[0], other)
  await close()
  await records(0)
  await nav('practice')
  await picker.selectOption('saved:0')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await progress(1)
  same(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '移动页面横向溢出')
  await next(product.qs[1], second)
  same(await at('dialog[open]').evaluate((d) => d.scrollWidth <= d.clientWidth), true, '移动表单横向溢出')
  const revised = [second[0], second[1] + ' 先处理高频缺口。']
  await fill(revised)
  await close()
  await next(product.qs[1], revised)
  await submit(2)
  await next(product.qs[2])
  await close()
  await records(2)
  await checkRecord(product.qs[1], revised)
  await nav('practice')
  for (const i of [2, 3]) {
    const q = product.qs[i]
    await next(q)
    await fill([q.preview.answer, q.preview.follow])
    await submit(i + 1)
  }
  same(await at('#practiceNext').getAttribute('data-act'), 'nav:records')
  await at('#practiceNext').click()
  same(await at('#main [data-act^="record:"]').count(), 4)
  await checkRecord(product.qs[3], [product.qs[3].preview.answer, product.qs[3].preview.follow])
  same(errors, [])
  console.log('通过 ' + total + '，失败 0')
} catch (error) {
  console.error('通过 ' + total + '，失败 1')
  throw error
} finally {
  await browser.close()
}
