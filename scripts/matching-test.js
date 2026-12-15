import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
const root = process.argv[2] || new URL('../index.html', import.meta.url).href
const cases = JSON.parse(await readFile(new URL('../eval/cases.json', import.meta.url)))
const sample = cases.find((c) => c.position === '数据分析师')
let n = 0
async function test(width) {
  const page = await browser.newPage({
    viewport: { width, height: 880 },
    offline: root.startsWith('file:'),
    acceptDownloads: true,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(root.startsWith('file:') ? 6000 : 20000)
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('request', (r) => {
    if (r.method() !== 'GET') failures.push(r.method())
  })
  const f = page.frameLocator('#demo iframe')
  const el = (s) => f.locator(s).first()
  const act = (id) => el('[data-act="' + id + '"]:visible').click()
  const submit = (id) => el('#' + id + ' button[type=submit]').click()
  const form = (name, value) => el('#add [name=' + name + ']').fill(value)
  const check = (v) => {
    assert.ok(v)
    n++
  }
  try {
    await page.goto(root + '#workspace')
    await form('company', '纸舟商贸')
    await form('position', sample.position)
    await form('jdText', '排查账目中多记的款项\n按渠道统计成交金额\n部署 Kubernetes 集群')
    await form('facts', sample.facts.map((f) => f.title + '｜' + f.text).join('\n'))
    await submit('add')
    await el('.network').waitFor()
    await act('nav:home')
    await act('verify:0')
    check(!(await el('#verify .terms').count()))
    await el('#findExperience').fill('重复录入')
    check((await el('#verify .ranked .choice').innerText()).includes('数据质检'))
    check((await el('#verify .terms').innerText()) === '重复录入')
    await el('#verify .ranked .choice input').check()
    check(await el('html').evaluate((h) => h.scrollWidth <= innerWidth))
    check(await el('dialog').evaluate((h) => h.scrollWidth <= h.clientWidth + 1))
    if (width === 1440 && !process.argv[2])
      await el('dialog').screenshot({ path: 'docs/images/matching.png' })
    await submit('verify')
    check((await el('#note-0').innerText()).includes('逐条比对流水号'))
    await el('#note-1 summary').click()
    await act('verify:1')
    await el('#verify .ranked .choice input').check()
    await el('#findExperience').fill('不会出现的长词')
    check(!(await el('#verify input:checked').count()))
    await el('#findExperience').fill('')
    await el('#verify .ranked .choice input').check()
    await submit('verify')
    await el('#note-2 summary').click()
    await act('verify:2')
    await el('#verify [value=gap]').check()
    await submit('verify')
    await act('nav:practice')
    await el('#practiceNext').click()
    await el('#rolePractice [name=answer]').fill('用流水号核对重复交易。')
    await submit('rolePractice')
    await act('nav:home')
    const [download] = await Promise.all([page.waitForEvent('download'), act('sheet')])
    const data = await readFile(await download.path(), 'utf8')
    for (const word of [
      '纸舟商贸',
      '数据质检',
      '逐条比对流水号',
      '已练 1 / 3',
      '待补充 1',
      '用流水号核对重复交易',
      '追问',
    ])
      check(data.includes(word))
    check(!data.includes('周宁'))
    check(failures.length === 0)
  } finally {
    await page.close()
  }
}
try {
  await Promise.all([1440, 390, 320].map(test))
  console.log('pass', n, 'fail', 0)
} finally {
  await browser.close()
}
