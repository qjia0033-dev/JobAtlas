import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { readBackup } from '../src/core/backup.js'

const browser = await chromium.launch()
const base = process.argv[2] || new URL('../index.html', import.meta.url).href
const posting = ['按周汇总各仓退货率', '核对区域库存差异']
const answer = '我按仓库和周次拆开了退货订单。'
const facts =
  '退货工单｜整理各仓退货记录，按周汇总退货率并复核异常订单。\n仓库对账｜核对早晚班库存差异，记录差异原因。'
let n = 0
function check(value) {
  assert.ok(value)
  n++
}
async function processApplication(width) {
  const context = await browser.newContext({
    viewport: { width, height: width > 900 ? 920 : 844 },
    acceptDownloads: true,
    offline: base.startsWith('file:'),
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(base.startsWith('file:') ? 5000 : 20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.method() !== 'GET') errors.push(r.method())
  })
  const frame = page.frameLocator('#demo iframe')
  const el = (s) => frame.locator(s)
  const click = (sel) => el(sel).click()
  const act = (key) => click(`[data-act="${key}"]:visible`)
  const submit = (id) => click(`#${id} button[type=submit]`)
  const fill = (key, value) => el(`#add [name="${key}"]`).fill(value)
  const text = (s) => el(s).innerText()
  try {
    await page.goto(base + '#workspace')
    await el('#firstRun #add').waitFor()
    check(await el('#newVersion').isVisible())
    check(!/周宁|澄屿|沈砚秋/.test(await text('body')))
    check(await el('body').evaluate((e) => e.scrollWidth <= innerWidth))
    await page.screenshot({ path: 'dist/own-' + width + '.png' })
    await fill('company', '岸上物流')
    if (width > 900) {
      await act('sampleWorkspace')
      await el('.network').waitFor()
      await act('homepage')
      await page.locator('#enter').click()
      await el('#firstRun #add').waitFor()
      check((await el('#add [name=company]').inputValue()) === '岸上物流')
    }
    await fill('position', '仓储运营专员')
    await fill('jdText', posting.join('\n'))
    await click('#add .secondaryFields summary')
    await fill('url', 'https://example.org/jobs/1')
    await fill('city', '上海')
    await fill('note', '周四和仓库主管确认盘点时间。')
    await el('#file').setInputFiles({
      name: '个人简历.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(facts),
    })
    await el('#readStatus').getByText('已读出', { exact: false }).waitFor()
    check((await el('#add [name=facts]').inputValue()) === facts)
    let second
    if (width > 900) {
      second = await page.context().newPage()
      await second.goto(base + '#workspace')
      await second.frameLocator('#demo iframe').locator('#add [name=company]').fill('尚未保存的岗位')
    }
    await submit('add')
    await el('.network').waitFor()
    if (second) {
      const other = second.frameLocator('#demo iframe')
      await other.locator('#error').waitFor({ timeout: 5000 })
      check((await other.locator('#error').innerText()).includes('另一个页面'))
      check((await other.locator('#add [name=company]').inputValue()) === '尚未保存的岗位')
      await second.close()
    }
    check((await text('#rolePicker option:checked')).includes('仓储运营专员'))
    check((await text('.prepProgress b')) === '0 / 2')
    check((await el('#rolePicker optgroup[label="我的申请"] option').count()) === 1)
    if (width > 900) {
      await el('[data-act="nav:jobs"]:visible').first().click()
      check((await el('.ownPosting').count()) === 1)
      await el('#search input').fill('周四')
      await click('#search button')
      check((await text('.ownPosting')).includes('岸上物流'))
      await el('#search input').fill('澄屿')
      await click('#search button.primary')
      check((await el('.ownPosting').count()) === 0)
      await el('[data-act="nav:cv"]:visible').first().click()
      check((await el('#main .tiles section').count()) === 1)
    }
    await act('nav:board')
    check((await text('.postingInfo')).includes('周四'))
    check((await el('.postingInfo a').getAttribute('href')) === 'https://example.org/jobs/1')
    await click('.jobCard [data-act^="editPosting:"]')
    await el('#editPosting [name=city]').fill('杭州')
    await submit('editPosting')
    check((await text('.jobCard')).includes('杭州'))
    await act('nav:home')
    await act('verify:0')
    await click('#verify [value="fact0"]')
    await submit('verify')
    await act('nav:practice')
    await click('#practiceNext')
    check((await text('#rolePractice h2')).includes('退货工单'))
    await el('#rolePractice [name=answer]').fill(answer)
    await click('#roleFollow summary')
    await el('#rolePractice [name=follow]').fill('我还会核对退款日期和退货时间。')
    await submit('rolePractice')
    await click('#practiceNext')
    await el('#rolePractice [name=answer]').fill('我先查交接记录。')
    await click('dialog[open] [data-act=close]')
    await act('nav:home')
    await click('#note-1 summary')
    await act('verify:1')
    await click('#verify [value=gap]')
    await submit('verify')
    check((await text('dialog #err')).includes('草稿'))
    await click('dialog[open] [data-act=close]')
    await act('nav:board')
    await click('.jobCard [data-act^="stage:"]')
    await el('#stage [name=status]').selectOption('已投递')
    await submit('stage')
    await click('.jobCard [data-act^="editPosting:"]')
    check((await el('#editPosting [name=jdText]').count()) === 0)
    await click('dialog[open] [data-act=close]')
    await page.reload()
    await el('.network').waitFor()
    check((await text('.prepProgress b')) === '1 / 2')
    check((await text('#practiceNext')).includes('继续草稿'))
    await page.screenshot({ path: 'dist/personal-' + width + '.png' })
    await click('#practiceNext')
    check((await el('#rolePractice [name=answer]').inputValue()) === '我先查交接记录。')
    await click('dialog[open] [data-act=close]')
    await act('about')
    const [download] = await Promise.all([page.waitForEvent('download'), act('backup')])
    const bytes = await readFile(await download.path())
    const data = readBackup(bytes.toString())
    check(
      data.apps.filter((a) => !a.example).length === 1 &&
        data.sessions.length === 1 &&
        data.resumes.some((r) => r.versionName === '我的简历'),
    )
    check(data.sessions[0].answer === answer)
    await click('dialog[open] [data-act=close]')
    await act('nav:board')
    await click('.jobCard [data-act^="editPosting:"]')
    await click('[data-act^="removePosting:"]')
    await click('[data-act^="deletePosting:"]')
    await el('#firstRun #add').waitFor()
    check((await el('#savedVersion select option').count()) === 1)
    await act('resumeSource:new')
    check((await el('[data-act="resumeSource:new"]').getAttribute('aria-pressed')) === 'true')
    await act('resumeSource:saved')
    check(await el('#savedVersion select').isEnabled())
    await act('restore')
    await el('#backupFile').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"state":{}}'),
    })
    await el('dialog #err').waitFor()
    check(await el('[data-act=applyBackup]').isDisabled())
    await el('#backupFile').setInputFiles({ name: 'saved.json', mimeType: 'application/json', buffer: bytes })
    await act('applyBackup')
    await el('.network').waitFor()
    check((await text('.prepProgress b')) === '1 / 2')
    await act('nav:records')
    await click('#recallAnswer summary')
    check((await text('#recallAnswer')).includes(answer))
    check(await el('body').evaluate((e) => e.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    n++
  } catch (e) {
    console.error(width, errors, (await text('body')).slice(-500))
    await page.screenshot({ path: 'dist/own-error-' + width + '.png' })
    throw e
  } finally {
    await context.close()
  }
}
try {
  await mkdir('dist', { recursive: true })
  for (const width of [1440, 390]) await processApplication(width)
  console.log('通过 ' + n + '，失败 0')
} finally {
  await browser.close()
}
