import { chromium } from 'playwright'
import { wordFixture } from './files.js'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch()
let count = 0
const errors = []
const p = await browser.newPage({ viewport: { width: 1440, height: 1020 } })
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
p.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push('Network request')
})
p.setDefaultTimeout(3500)
const at = (s) => p.locator(s).first()
const click = (s) => at(s).click()
const act = (a) => click(`[data-act="${a}"]:visible`)
const fill = (name, value) => at(`dialog[open] [name="${name}"]`).fill(value)
const submit = (id) => click('#' + id + ' button[type="submit"]')
const check = async (s, sub) => {
  assert.ok((await at(s).innerText()).includes(sub), s + ' missing ' + sub)
  count++
}
const snap = (name) => p.screenshot({ path: 'docs/images/' + name + '.png' })
const fits = async () => {
  const width = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.equal(width, 0, 'Horizontal overflow')
  count++
}
try {
  await mkdir('docs/images', { recursive: true })
  await p.goto(pathToFileURL('demo/Workshop.html').href)
  await check('.ring', '82')
  await fits()
  await snap('workspace')
  await act('replay')
  await check('dialog', '未做随机对照实验')
  await at('dialog').screenshot({ path: 'docs/images/review.png' })
  await act('train:data-solve')
  await fill('answer', '我用 SQL 对照设备类型，核对了手机端报名漏斗。')
  await submit('train')
  await fill('answer', '报名记录来自模拟数据。')
  await submit('follow')
  await check('dialog', '报名记录来自模拟数据')
  await click('[data-act^="remember:"]')
  await check('#main', '答案库 · 1')
  await act('tab:review')
  await click('.card summary')
  await act('grade:data-solve:5')
  await check('#main', '今日复习 · 0')
  await act('tab:stories')
  await act('story')
  await fill('title', '报名流程')
  await fill('action', '核对了转化数据')
  await submit('story')
  await check('.fact', '核对了转化数据')
  await act('tab:bank')
  await check('#main', '全部题库 · 100')
  await act('tab:main')
  await act('more')
  await click('.question summary')
  await check('#main', '常见误区')
  await act('nav:records')
  await check('#main', '1 次追问')
  await act('focus:1')
  await act('nav:practice')
  await act('tab:answers')
  await check('#main', '答案库 · 0')
  await act('focus:0')
  await act('tailor')
  await check('dialog', '2 条建议')
  await at('dialog').screenshot({ path: 'docs/images/tailor.png' })
  await click('.change[open] input')
  await submit('tailor')
  await check('.meta', '数据分析师版')
  await check('.match', '0 / 4')
  await act('nav:records')
  await check('#main', '还没有练习记录')
  await act('nav:home')
  await act('bind')
  await act('attach:0')
  await check('.ring', '82')
  await act('nav:board')
  await snap('board')
  await act('tabBoard:list')
  await at('#boardFilter').selectOption({ label: '面试' })
  assert.equal(await p.locator('.jobCard').count(), 1)
  count++
  await at('#boardFilter').selectOption('')
  await act('tabBoard:main')
  await act('stage:0')
  await at('#stage [name="status"]').selectOption({ label: '已投递' })
  await submit('stage')
  await act('focus:0')
  await check('.match', '查看投递版')
  await act('nav:jobs')
  await at('#search input').fill('数据')
  await click('#search button')
  assert.equal(await p.locator('.tiles>.card').count(), 2)
  count++
  await click('#main [data-act="nav:jobs"]')
  await act('take:3')
  await submit('take')
  await check('.hero', '商业分析师')
  await act('add')
  await fill('company', '示例 <社团>')
  await fill('position', '数据实习生')
  await fill('jdText', 'SQL 统计用户行为\n设计对照实验')
  await submit('add')
  await check('.hero', '示例 <社团>')
  const text = '项目经历｜使用 SQL 对照每周的用户流失记录，交付门店数据周报。'
  const tmp = await browser.newPage()
  await tmp.setContent('<p>' + text + '</p>')
  const pdf = await tmp.pdf()
  await tmp.close()
  await act('upload')
  for (const [name, buffer] of [
    ['resume.pdf', pdf],
    ['resume.docx', wordFixture(text)],
    ['resume.txt', Buffer.from(text)],
  ]) {
    await at('#file').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
    await p.waitForFunction(() => !document.querySelector('#import textarea').disabled, undefined, {
      timeout: 33000,
    })
    const raw = await at('#import textarea').inputValue()
    assert.ok(
      raw.includes('SQL') && raw.replace(/\s/g, '').includes('用户流失'),
      name + ' ' + raw.slice(0, 100) + ' ' + (await at('#err').textContent()),
    )
    count++
  }
  await submit('import')
  await click('dialog[open] [data-act="attach:2"]')
  await check('.match', '0 / 2')
  await click('.match [data-act="verify:0"]')
  await click('#verify input')
  await submit('verify')
  await check('.match', '1 / 2')
  await p.reload()
  await check('.match', '1 / 2')
  await act('nav:cv')
  const [download] = await Promise.all([p.waitForEvent('download'), act('download:2')])
  assert.equal(download.suggestedFilename(), '我的简历.txt')
  count++
  await act('nav:home')
  await at('#ask input').fill('SQL')
  await click('#ask button')
  await check('dialog', '门店数据周报')
  await act('close')
  await act('about')
  await act('tour')
  await check('dialog', '示例评分')
  await act('close')
  await act('reset')
  await act('clear')
  await check('.ring', '82')
  await p.setViewportSize({ width: 390, height: 844 })
  await snap('mobile')
  for (const width of [320, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 844 })
    for (const page of ['jobs', 'cv', 'practice', 'board', 'records', 'home']) {
      if (width <= 970) await act('menu')
      await act('nav:' + page)
      await fits()
    }
  }
  assert.deepEqual(errors, [])
  count++
  console.log('通过 ' + count + '，失败 0')
} catch (err) {
  console.error('通过 ' + count + '，失败 1', err.message.slice(0, 500), errors)
  console.error((await at('body').innerText()).slice(-320))
  process.exitCode = 1
} finally {
  await browser.close()
}
