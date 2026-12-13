import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import ai from '../src/ai-examples.json' with { type: 'json' }
import museum from '../src/role-examples.json' with { type: 'json' }

const { qs } = ai[0]
const grades = [
  ['known', '记得'],
  ['forgot', '忘了'],
  ['fresh', '未自评'],
  ['fuzzy', '有点忘'],
]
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
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('remote')
  })
  page.setDefaultTimeout(4000)
  await page.goto(new URL('../demo/JobAtlas.html#preparation', import.meta.url).href)
  const same = (actual, expected, message) => {
    assert.deepEqual(actual, expected, message)
    total++
  }
  const at = (s) => page.locator(s)
  const act = (id) =>
    at('[data-act="' + id + '"]:visible')
      .first()
      .click()
  const check = async (s, t) => same((await at(s).innerText()).includes(t), true, s + ' missing ' + t)
  const picker = at('#rolePicker')
  const topic = (q) => at('.memoryMap .point[data-act^="recall:"]').and(page.getByTitle(q.text, { exact: true }))
  const network = async ({ role, qs }) => {
    await check('#graphInspector .inspectorHead', role)
    same(
      await at('.network .point[data-kind=roleQuestion]').evaluateAll((nodes) => nodes.map((n) => n.title)),
      qs.map((q) => q.text),
    )
  }
  const ratings = async () => {
    await check('#main', '周宁 · AI 产品版')
    await check('.memory', '4 题 · 1 题待复习')
    same(await at('#main .record').count(), 4)
    for (const [i, [kind, label]] of grades.entries()) {
      same(await topic(qs[i]).getAttribute('data-kind'), kind)
      same(await at('.memoryMap [data-legend="' + kind + '"]').innerText(), label)
    }
  }

  same(ai.length, 3)
  same(museum.length, 6)
  same(qs.length, 4)
  same(await picker.inputValue(), 'saved:0')
  same(await picker.locator('option').evaluateAll((opts) => opts.map((o) => o.value)), [
    ...ai.map((_, i) => 'saved:' + i),
    ...museum.map((_, i) => 'sample:' + i),
  ])
  same(await picker.locator('option:checked').innerText(), 'AI 产品经理 · 澄屿科技')
  await network(ai[0])
  await page.mouse.move(0, 0)
  await page.screenshot({ path: 'docs/images/network.png' })
  await act('nav:home')
  await act('note:2')
  await check('#note-2', '未测线上解决率')
  await page.mouse.move(0, 0)
  await page.screenshot({ path: 'docs/images/evidence.png' })
  await act('nav:practice')
  await act('map:role')

  // Enter each fictional answer through the form so history, hints and grades use the real workflow.
  for (const [i, q] of qs.entries()) {
    if (i) await act('map:role')
    await at('.network [data-act="map:d' + i + '"]').click()
    await act('roleTrain:d' + i)
    same(await at('#rolePractice h2').innerText(), q.text)
    await at('#rolePractice [name=answer]').fill(q.preview.answer)
    await at('#roleFollow summary').click()
    await check('#roleFollow', q.followUp)
    await at('#rolePractice [name=follow]').fill(q.preview.follow)
    await at('#rolePractice [type=submit]').click()
    await check('#graphInspector', q.preview.answer)
    await check('#graphInspector', q.preview.follow)
  }
  await act('nav:records')
  await check('.memory', '4 题 · 4 题待复习')
  for (const [i, [kind, label]] of grades.entries()) {
    if (kind === 'fresh') continue
    const q = qs[i]
    await topic(q).click()
    same(await at('.memory > h3').innerText(), q.text)
    await at('#recallAnswer summary').click()
    same(await at('#recallAnswer h3').innerText(), q.followUp)
    same(await at('#recallAnswer .quote:visible').allInnerTexts(), [q.preview.answer, q.preview.follow])
    await at('#recallAnswer').getByRole('button', { name: label, exact: true }).click()
  }
  await topic(qs[2]).click()
  await ratings()
  same(await topic(qs[2]).getAttribute('aria-pressed'), 'true')
  same(await at('.memory > h3').innerText(), qs[2].text)
  same(await at('#recallAnswer .quote').first().isVisible(), false)
  same(await at('.memCues button').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label'))), [
    '记忆点 200 条工单',
    '记忆点 前五条命中',
    '记忆点 线上解决率',
  ])
  await at('#toast').waitFor({ state: 'hidden' })
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: fileURLToPath(new URL('../docs/images/recall.png', import.meta.url)) })

  const switchRole = async (value, example) => {
    await act('nav:practice')
    await picker.selectOption(value)
    await network(example)
    await act('nav:records')
  }
  for (const [key, group] of [
    ['saved', ai],
    ['sample', museum],
  ]) {
    for (const [i, example] of group.entries()) {
      if (key === 'saved' && i === 0) continue
      await switchRole(key + ':' + i, example)
      await check('#main', key === 'saved' ? '周宁 · AI 产品版' : '沈砚秋 · 现场交付版')
      await check('.memory', '虚构预览 · 不计入记录')
      same(await at('#main .record').count(), 0)
      same(await at('.memory > h3').innerText(), example.qs[2].text)
    }
  }
  await switchRole('saved:0', ai[0])
  await ratings()
  same(await at('.memory > h3').innerText(), qs[2].text)
  await at('#recallAnswer summary').click()
  same(await at('#recallAnswer .quote:visible').allInnerTexts(), [qs[2].preview.answer, qs[2].preview.follow])
  same(errors, [])
  console.log('通过 ' + total + '，失败 0')
} catch (error) {
  console.error('通过 ' + total + '，失败 1')
  throw error
} finally {
  await browser.close()
}
