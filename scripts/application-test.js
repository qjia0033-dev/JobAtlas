import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const company = '海棠 <u>联运</u> & 物流'
const position = '仓储 & 配送产品经理'
const version = '林雨 · 仓配 <u>项目</u> & 产品版'
const needs = ['核对 <u>库存</u> & 到货记录', '梳理仓库交接流程']
const facts = [
  '仓配对账｜逐件核对 <u>库存</u> & 到货记录，登记破损原因。',
  '库区交接｜整理交接签单，记录晚到的货批。',
]
const answer = '我负责核对 <u>库存</u> & 到货记录，逐笔排查数量差异。'
const follow = '仓配对账时，我逐件登记破损原因。'
const browser = await chromium.launch()
let total = 0
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    offline: true,
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('remote')
  })
  page.setDefaultTimeout(4000)
  const at = (s) => page.locator(s)
  const nav = (id) => at('#workflow [data-act="nav:' + id + '"]').click()
  const same = (actual, expected, msg) => {
    assert.deepEqual(actual, expected, msg)
    total++
  }
  const literal = async () => same(await at('u').count(), 0, '用户文本被解析为 HTML')
  const clean = (text) => {
    assert.doesNotMatch(text, /周宁|沈砚秋|澄屿科技|客服知识库检索评估|青铜厅|退款例外/)
    total++
  }
  const check = async (s, t) => same((await at(s).innerText()).includes(t), true, s + ' missing ' + t)
  const ownBoard = async () => {
    same(await at('[data-act="scope:own"]').getAttribute('aria-pressed'), 'true')
    same(await at('#context h2 span').innerText(), '1')
    same(await at('.pinned .application').count(), 1)
    clean(await at('.pinned').innerText())
    same(await at('.metrics strong').allInnerTexts(), ['1', '0', '0', '0'])
    same(await at('#main .jobCard').count(), 1)
    same(await at('.jobCard b').innerText(), company)
    same(await at('.jobCard .titleButton').innerText(), position)
    await check('.jobCard', version)
    clean(await at('#main').innerText())
    await literal()
  }
  await page.goto(new URL('../demo/JobAtlas.html#preparation', import.meta.url).href)
  await at('.roleTools [data-act=add]').click()
  await at('#add [name=company]').fill(company)
  await at('#add [name=position]').fill(position)
  await at('#add [name=jdText]').fill(needs.join('\n'))
  await at('#add [data-act="resumeSource:new"]').click()
  same(await at('#savedVersion select').isDisabled(), true)
  same(await at('#newVersion #file').isEnabled(), true)
  const drop = at('#newVersion .dropTarget')
  const dataTransfer = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([text], '仓配经历.txt', { type: 'text/plain' }))
    return transfer
  }, facts.join('\n'))
  await drop.dispatchEvent('dragover', { dataTransfer })
  same(await drop.evaluate((el) => el.classList.contains('over')), true)
  await drop.dispatchEvent('drop', { dataTransfer })
  await dataTransfer.dispose()
  await at('#readStatus').getByText('已读出', { exact: false }).waitFor()
  same(await at('#add [name=facts]').inputValue(), facts.join('\n'))
  await at('#add [name=name]').fill(version)
  await at('#add button[type=submit]').click()
  same(await at('dialog[open]').count(), 0)
  same(await at('#rolePicker option:checked').textContent(), position + ' · ' + company)
  same(await at('.prepProgress b').innerText(), '0 / 2')
  same(await at('.prepTitle .exampleTag').count(), 0)
  await check('.prepTitle', version)
  await literal()
  await at('.prepTitle [data-act=detail]').click()
  const detail = await at('dialog[open]').innerText()
  clean(detail)
  for (const line of [...needs, ...facts.map((x) => x.split('｜')[1])]) same(detail.includes(line), true, line)
  await literal()
  await at('dialog[open] [data-act=close]').click()

  await at('#practiceNext').click()
  const question = await at('#rolePractice h2').innerText()
  same(question.includes(needs[0]), true)
  clean(question)
  await at('#rolePractice [name=answer]').fill(answer)
  await at('#roleFollow summary').click()
  const followUp = await at('#roleFollow label').innerText()
  await at('#roleFollow [name=follow]').fill(follow)
  await at('#rolePractice button[type=submit]').click()
  same(await at('.prepProgress b').innerText(), '1 / 2')
  await check('#graphInspector', answer)
  await literal()
  await nav('records')
  const verifyRecord = async () => {
    same(await at('#main .record').count(), 1)
    same(await at('.memory > h3').innerText(), question)
    await at('#recallAnswer summary').click()
    same(await at('#recallAnswer h3').innerText(), followUp)
    same(await at('#recallAnswer .quote:visible').allInnerTexts(), [answer, follow])
    clean(await at('#main').innerText())
    await literal()
  }
  await verifyRecord()
  const [download] = await Promise.all([page.waitForEvent('download'), at('[data-act=notes]').click()])
  same(download.suggestedFilename().endsWith('复习笔记.txt'), true)
  const notes = (await readFile(await download.path(), 'utf8')).replace(/^\uFEFF/, '')
  const cues = await at('.memCues button').allInnerTexts()
  same(
    notes,
    [
      [position, company, version].join(' · '),
      '',
      '1. ' + question,
      '练习 1 次',
      '记忆点　' + cues.join(' / '),
      '我的回答',
      answer,
      '追问　' + followUp,
      follow,
    ].join('\n'),
  )
  clean(notes)
  await nav('board')
  await ownBoard()
  await at('[data-act="scope:sample"]').click()
  same(await at('#context h2 span').innerText(), '3')
  same(await at('[data-act="scope:sample"]').getAttribute('aria-pressed'), 'true')
  same(await at('.metrics strong').allInnerTexts(), ['3', '2', '1', '0'])
  same(await at('.jobCard').count(), 3)
  await check('#main', '澄屿科技')
  same((await at('#main').innerText()).includes(company), false)
  await at('[data-act="scope:own"]').click()
  await ownBoard()
  await page.reload()
  same(await at('#rolePicker option:checked').textContent(), position + ' · ' + company)
  same(await at('.prepProgress b').innerText(), '1 / 2')
  await nav('records')
  await verifyRecord()
  await nav('board')
  await ownBoard()
  same(errors, [])
  console.log('通过 ' + total + '，失败 0')
} catch (error) {
  console.error('通过 ' + total + '，失败 1')
  throw error
} finally {
  await browser.close()
}
