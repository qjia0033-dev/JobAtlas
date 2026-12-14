import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import interviews from '../src/role-examples.json' with { type: 'json' }
import { addDays } from '../src/core/review.js'

const questions = interviews[0].qs.slice(0, 3)
const answers = [
  ['我让两台仪器在同一位置稳定后，再同步比对湿度读数。', '我会先交换点位复测，判断偏移是否随设备变化。'],
  ['我按藏品编号登记展签和导览差异，核对英文别名与年代。', '我会请档案负责人核对原始记录，再更新导览。'],
  ['不能直接签收，试点只覆盖青铜厅的 12 座展柜。', '先按展厅补采湿度基线，记录开柜时间与告警结果。'],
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
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('remote')
  })
  page.setDefaultTimeout(3500)
  await page.goto(new URL('../demo/JobAtlas.html?example=museum', import.meta.url).href)
  const at = (s) => page.locator(s).first()
  const act = (id) => at('[data-act="' + id + '"]:visible').click()
  const submit = (id) => at('#' + id + ' [type=submit]').click()
  const same = (actual, expected, msg) => {
    assert.deepEqual(actual, expected, msg)
    total++
  }
  const check = async (s, t) => same((await at(s).innerText()).includes(t), true, s + ' missing ' + t)
  const topic = (index) =>
    page.locator('.memTopics').getByRole('button', { name: questions[index].label, exact: true }).click()
  const cues = async (list) =>
    same(
      await page
        .locator('.memCues button')
        .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))),
      list.map((c) => '记忆点 ' + c),
    )
  const selected = async (index) => {
    same(await at('.memTopics [aria-pressed=true]').innerText(), questions[index].label)
    same(await at('.memory > h3').innerText(), questions[index].text)
    same(await at('#recallAnswer .quote').isVisible(), false)
  }
  const reveal = async (index) => {
    await at('#recallAnswer summary').click()
    same(await at('#recallAnswer h3').innerText(), questions[index].followUp)
    same(await page.locator('#recallAnswer .quote:visible').allInnerTexts(), answers[index])
  }
  const edit = async (list) => {
    await at('.memStatus [data-act^="editCues:"]').click()
    for (const [i, cue] of list.entries()) await at('#editMemory [name=cue' + i + ']').fill(cue)
    await submit('editMemory')
  }
  const preview = async ({ role, qs }) => {
    await check('#main', role)
    await check('.memory', '虚构预览 · 不计入记录')
    same(
      await page
        .locator('.memory [data-act^="editCues:"], .memory [data-act^="recallGrade:"], #main .record')
        .count(),
      0,
    )
    for (const index of [2, 0, 1, 3]) {
      const q = qs[index]
      same(await at('.memTopics [aria-pressed=true]').innerText(), q.label)
      same(await at('.memory > h3').innerText(), q.text)
      await cues(q.cues)
      same(await at('#recallAnswer .quote').isVisible(), false)
      if (index === 2) {
        await act('clue:0')
        await check('dialog', q.text)
        await act('close')
      }
      await at('#recallAnswer summary').click()
      same(await at('#recallAnswer h3').innerText(), q.followUp)
      same(await page.locator('#recallAnswer .quote:visible').allInnerTexts(), [
        q.preview.answer,
        q.preview.follow,
      ])
      if (index !== 3) await at('.memStatus button').click()
    }
  }
  same(interviews.length, 6)
  await act('nav:records')
  await preview(interviews[0])

  // Build all three records through the same form used by visitors.
  await act('nav:practice')
  for (const [i, q] of questions.entries()) {
    await act('map:role')
    await at('.network [data-act="map:d' + i + '"]').click()
    await act('roleTrain:d' + i)
    await check('#rolePractice', q.text)
    await at('#rolePractice [name=answer]').fill(answers[i][0])
    await at('#roleFollow summary').click()
    await check('#roleFollow', q.followUp)
    await at('#rolePractice [name=follow]').fill(answers[i][1])
    await submit('rolePractice')
    await check('#graphInspector', answers[i][0])
  }
  await at('#graphInspector [data-act^="reviewQuestion:"]').click()
  await selected(2)
  await check('.memory', '3 题 · 3 题待复习')
  same(await page.locator('#main .record').count(), 3)
  await topic(2)
  await selected(2)
  await cues(questions[2].cues)
  same((await at('#main').innerText()).includes(answers[2][0]), false)
  await at('#toast').waitFor({ state: 'hidden' })
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.fonts.ready)

  await reveal(2)
  await edit(['试点范围', '同点比对', '试点范围'])
  await cues(['试点范围', '同点比对'])
  await at('#findRecall').fill('同点比对')
  same(await page.locator('.recallIndex button:visible').count(), 2)
  await at('#findRecall').fill('不存在的提示')
  await check('.recallIndex p', '没有找到相关题目')
  await at('#findRecall').fill('')
  await check('.memCues small', '2 题')
  await act('clue:1')
  await check('dialog', '同一条线索关联了 2 道题')
  await page.locator('dialog').getByText(questions[0].text, { exact: true }).click()
  await selected(0)
  await reveal(0)
  await topic(2)
  await reveal(2)
  const next = addDays(Date.now(), 3)
  await at('#recallAnswer [data-act$=":5"]').click()
  await check('.memory', '3 题 · 2 题待复习')
  await selected(1)
  await topic(2)
  await check('.memStatus', '下次复习 ' + next)

  await page.reload()
  await act('nav:records')
  await selected(1)
  await topic(2)
  await cues(['试点范围', '同点比对'])
  await check('.memStatus', '下次复习 ' + next)
  await act('focus:1')
  await preview(interviews[1])
  same((await at('#main').textContent()).includes(answers[2][0]), false)
  await act('focus:2')
  await preview(interviews[2])
  for (let i = 3; i < interviews.length; i++) {
    await act('nav:practice')
    await at('#rolePicker').selectOption('sample:' + i)
    await act('nav:records')
    await preview(interviews[i])
  }

  await act('add')
  await at('#add [name=company]').fill('东岭展馆')
  await at('#add [name=position]').fill('展厅设备巡检员')
  await at('#add [name=jdText]').fill('核对探头记录\n安排夜间巡检')
  if (await at('#newVersion').isVisible()) await at('#add [data-act="resumeSource:saved"]').click()
  await submit('add')
  await act('nav:records')
  await check('#main', '展厅设备巡检员')
  await check('.memory', '这个岗位还没有练习记录')
  same(await page.locator('#main .memoryMap, #main #recallAnswer, #main .record').count(), 0)
  same((await at('#main').textContent()).includes('虚构预览'), false)
  await at('#context [data-act=switch]').click()
  await at('dialog [data-act="focus:0"]').click()
  await topic(2)
  await selected(2)
  await check('.memStatus', '下次复习 ' + next)

  for (const width of [1024, 901, 900, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    same(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      'page overflow ' + width,
    )
    same(
      await at('.memoryMap').evaluate(async (el) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const viewport = el.querySelector('.atlasPan').getBoundingClientRect()
        const markers = [...el.querySelectorAll('.pointLabel,.orb')].map((b) => b.getBoundingClientRect())
        return (
          el.scrollWidth <= el.clientWidth &&
          markers.every(
            (b, i) =>
              b.left >= viewport.left &&
              b.right <= viewport.right &&
              b.top >= viewport.top &&
              b.bottom <= viewport.bottom &&
              markers
                .slice(i + 1)
                .every((m) => m.left >= b.right || b.left >= m.right || m.top >= b.bottom || b.top >= m.bottom),
          )
        )
      }),
      true,
      'map overflow ' + width,
    )
  }
  await topic(1)
  await selected(1)
  await reveal(1)
  await edit(['核准版本', '同点比对', ''])
  await cues(['核准版本', '同点比对'])
  await act('clue:1')
  await check('dialog', '同一条线索关联了 3 道题')
  await page.locator('dialog').getByText(questions[0].text, { exact: true }).click()
  await selected(0)
  await reveal(0)
  const tomorrow = addDays(Date.now(), 1)
  await at('#recallAnswer [data-act$=":1"]').click()
  await check('.memory', '3 题 · 1 题待复习')
  await topic(0)
  await check('.memStatus', '下次复习 ' + tomorrow)
  // Capture the submitted version with the same four topics as the read-only preview.
  await page.setViewportSize({ width: 1440, height: 980 })
  for (const i of [1, 2]) {
    await topic(i)
    await edit(questions[i].cues)
  }
  await topic(1)
  await at('#recallAnswer summary').click()
  await at('#recallAnswer [data-act$=":3"]').click()
  await act('nav:practice')
  await act('map:role')
  await at('.network [data-act="map:d3"]').click()
  await act('roleTrain:d3')
  const fourth = interviews[0].qs[3].preview
  await at('#rolePractice [name=answer]').fill(fourth.answer)
  await at('#roleFollow summary').click()
  await at('#rolePractice [name=follow]').fill(fourth.follow)
  await submit('rolePractice')
  await act('nav:records')
  await topic(2)
  for (const state of ['known', 'fuzzy', 'forgot', 'fresh'])
    same(await page.locator('.memoryMap .point[data-kind="' + state + '"]').count(), 1)
  same(await page.locator('.memoryMap .point[data-kind="shared"]').count(), 3)
  await page.mouse.move(0, 0)
  await at('#toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: 'dist/museum-recall.png' })
  same(errors, [])
  console.log('通过 ' + total + '，失败 0')
} catch (error) {
  console.error('通过 ' + total + '，失败 1')
  throw error
} finally {
  await browser.close()
}
