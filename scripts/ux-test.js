// Exercise the exported file in a new, isolated browser context for each design rule.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = new URL('../demo/JobAtlas.html?example=museum', import.meta.url).href
const browser = await chromium.launch()
let passed = 0
let failed = 0
async function rule(number, label, run) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message.slice(0, 200)))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) errors.push('出现非本地请求')
  })
  page.setDefaultTimeout(3000)
  try {
    await page.goto(url)
    await run(page, page.locator('#assistantInput'), page.locator('#assistantSend'))
    assert.deepEqual(errors, [])
    passed++
  } catch (error) {
    failed++
    console.error(number, label, error.message.slice(0, 450), errors)
    console.error(error.stack?.split('\n').find((line) => line.includes('ux-test.js')))
  } finally {
    await page.close()
  }
}
async function freeze(page) {
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 60000))
}
async function search(input) {
  await input.fill('探头')
  await input.press('Enter')
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1, a + ' ≠ ' + b)
try {
  await rule(1, '输入框的鼠标与键盘焦点', async (page, input, send) => {
    const form = page.locator('#assistantForm')
    const ring = async () => {
      await page.waitForTimeout(200)
      const styles = await form.evaluate((n) => {
        const css = getComputedStyle(n)
        return [css.borderTopColor, css.boxShadow, getComputedStyle(n.querySelector('textarea')).boxShadow]
      })
      assert.equal(styles[0], 'rgb(34, 34, 31)')
      assert.match(styles[1], /0px 0px 0px 1px/)
      assert.match(styles[1], /0px 0px 0px 4px/)
      assert.equal(styles[2], 'none')
    }
    await input.click()
    await ring()
    await send.focus()
    await page.waitForTimeout(200)
    assert.equal(await form.evaluate((n) => getComputedStyle(n).boxShadow), 'none')
    for (let i = 0; i < 5 && !(await input.evaluate((n) => n.matches(':focus'))); i++) {
      await page.keyboard.press('Shift+Tab')
    }
    assert.ok(await input.evaluate((n) => n.matches(':focus')))
    await ring()
  })
  await rule(2, '亮暗对比度与字重', async (page) => {
    const sample = async () =>
      page.evaluate(() => {
        const luminance = (color) => {
          const [r, g, b] = color
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map((v) => {
              const n = Number(v) / 255
              return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
            })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const measure = (selector) => {
          const n = [...document.querySelectorAll(selector)].find((n) => n.getClientRects().length)
          if (!n) throw new Error('不可见 ' + selector)
          const style = getComputedStyle(n)
          let parent = n
          while (parent && getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)')
            parent = parent.parentElement
          if (!parent) throw new Error('未指定背景色 ' + selector)
          const bg = luminance(getComputedStyle(parent).backgroundColor)
          const fg = luminance(style.color)
          return {
            size: style.fontSize,
            weight: style.fontWeight,
            bg,
            ratio: (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05),
          }
        }
        return ['body', '#assistantPanel h2', 'h1', '.primary'].map(measure)
      })
    const light = await sample()
    await page.locator('[data-act="theme"]:visible').first().click()
    await page.waitForTimeout(300)
    const dark = await sample()
    assert.ok(light[0].bg > dark[0].bg, '外观没有切换')
    for (const colors of [light, dark]) {
      assert.deepEqual(
        colors.map((c) => c.weight),
        ['400', '500', '650', '600'],
      )
      assert.equal(colors[0].size, '14px')
      for (const item of colors) assert.ok(item.ratio >= 4.5, JSON.stringify(item))
    }
  })
  await rule(3, '新结果渐显、图标对齐与减少动效', async (page, input, send) => {
    await page.evaluate(() => {
      window.reveals = []
      document.addEventListener('animationstart', (event) => {
        if (event.animationName !== 'reveal' || !event.target.closest('.reply')) return
        const animation = event.target.getAnimations().find((a) => a.animationName === event.animationName)
        const [first] = animation.effect.getKeyframes()
        window.reveals.push([animation.effect.getTiming().duration, first.filter, Number(first.opacity)])
      })
    })
    await search(input)
    await page.waitForFunction(() => window.reveals.length > 0)
    assert.deepEqual(await page.evaluate(() => window.reveals[0]), [200, 'blur(4px)', 0])
    const centered = await send.evaluate((n) => {
      const center = (el) => {
        const box = el.getBoundingClientRect()
        return box.y + box.height / 2
      }
      return Math.abs(center(n.querySelector('svg')) - center(n))
    })
    assert.ok(centered <= 1)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.evaluate(() => {
      window.reveals.length = 0
    })
    await search(input)
    await page.waitForTimeout(250)
    assert.equal(await page.locator('.lookup').count(), 2)
    assert.equal(await page.evaluate(() => window.reveals.length), 0)
    assert.match(await page.locator('.lookup .reply').last().innerText(), /同点比对/)
  })
  await rule(4, '数字等宽、要求展开与移动端换行', async (page) => {
    const score = page.locator('.scoreNumber:visible').first()
    assert.match(await score.evaluate((n) => getComputedStyle(n).fontVariantNumeric), /tabular-nums/)
    const requirement = page.locator('.req').first()
    const height = async () => (await requirement.boundingBox()).height
    const h = await height()
    await requirement.locator('summary').click()
    await page.waitForTimeout(400)
    assert.ok(Math.abs(h - (await height())) > 5)
    await requirement.locator('summary').click()
    await page.waitForTimeout(400)
    close(h, await height())
    for (const width of [1440, 1024, 901, 900, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await page.waitForTimeout(80)
      assert.ok(await page.locator('#main').isVisible())
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '页面溢出 ' + width)
    }
  })
  await rule(5, '按压反馈、提示时长与错误确认', async (page, input, send) => {
    await input.fill('探头')
    await send.hover()
    await page.mouse.down()
    await page.waitForTimeout(150)
    const pressed = await send.evaluate((n) => {
      const css = getComputedStyle(n)
      return {
        transform: css.transform,
        ms: css.transitionDuration.split(',').map((t) => parseFloat(t) * (t.endsWith('ms') ? 1 : 1000)),
      }
    })
    await page.mouse.up()
    assert.ok(pressed.ms.every((v) => v <= 150))
    assert.notEqual(pressed.transform, 'none')
    await freeze(page)
    await page.locator('#assistantClear').click()
    assert.equal(await page.locator('.lookup').count(), 0)
    const toast = page.locator('#toast')
    await page.clock.runFor(2499)
    assert.ok(await toast.isVisible())
    await page.clock.runFor(2)
    assert.ok(await toast.isHidden())
    await input.fill(' ')
    await send.click()
    await page.clock.runFor(3500)
    assert.ok(await page.locator('#error').isVisible())
    await page.locator('#dismiss').click()
    assert.ok(await page.locator('#error').isHidden())
  })
  await rule(6, '中文输入法与回车边界', async (page, input, send) => {
    const count = () => page.locator('.lookup').count()
    await freeze(page)
    await input.fill('探头')
    await input.dispatchEvent('compositionstart')
    await input.press('Enter')
    await input.evaluate((n) => n.form.requestSubmit())
    assert.equal(await count(), 0)
    await input.dispatchEvent('compositionend')
    await page.clock.runFor(499)
    await input.press('Enter')
    assert.equal(await count(), 0)
    await page.clock.runFor(1)
    await input.press('Enter')
    assert.equal(await count(), 1)
    await input.fill('探头')
    await input.dispatchEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true })
    await input.press('Shift+Enter')
    assert.equal(await input.inputValue(), '探头\n')
    assert.equal(await count(), 1)
    await input.dispatchEvent('compositionend')
    await send.click()
    assert.equal(await count(), 2)
  })
  await rule(7, '近底跟随、上翻暂停与跳至最新', async (page, input) => {
    const log = page.locator('#assistantConversation')
    const jump = page.locator('#assistantJumpLatest')
    const gap = () => log.evaluate((n) => n.scrollHeight - n.clientHeight - n.scrollTop)
    for (let i = 0; i < 12; i++) await search(input)
    await page.waitForTimeout(250)
    close(await gap(), 0)
    const up = async (px) => {
      await log.evaluate((n, px) => {
        n.scrollTop = n.scrollHeight - n.clientHeight - px
      }, px)
      await page.waitForTimeout(100)
      close(await gap(), px)
    }
    await up(80)
    assert.ok(await jump.isHidden())
    await search(input)
    await page.waitForTimeout(250)
    close(await gap(), 0)
    await up(81)
    assert.ok(await jump.isVisible())
    const before = await log.evaluate((n) => n.scrollTop)
    await search(input)
    await page.waitForTimeout(250)
    close(await log.evaluate((n) => n.scrollTop), before)
    assert.ok((await gap()) > 81)
    await jump.press('Enter')
    await page.waitForTimeout(100)
    close(await gap(), 0)
    assert.ok(await jump.isHidden())
    assert.ok(await log.evaluate((n) => n.matches(':focus')))
  })
  await rule(8, '提示浮层和焦点不挤动布局', async (page, input, send) => {
    const bounds = () =>
      page.evaluate(() =>
        ['#assistantConversation', '#assistantForm', '#assistantInput'].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect()
          return [r.top, r.left, r.width, r.height]
        }),
      )
    const before = await bounds()
    await input.click()
    await page.waitForTimeout(200)
    assert.deepEqual(await bounds(), before)
    await send.hover()
    await page.waitForTimeout(250)
    const tip = await send.evaluate((n) => {
      const s = getComputedStyle(n, '::after')
      return [s.content, s.position, s.opacity]
    })
    assert.match(tip[0], /查找/)
    assert.deepEqual(tip.slice(1), ['absolute', '1'])
    assert.deepEqual(await bounds(), before)
    await send.click()
    assert.ok(await page.locator('#error').isVisible())
    assert.deepEqual(await bounds(), before)
  })
  await rule(9, '输入区内外圆角', async (page) => {
    const radii = await page.evaluate(() => {
      const style = (s) => getComputedStyle(document.querySelector(s))
      const host = style('#assistantForm')
      return [
        host.borderTopLeftRadius,
        host.paddingLeft,
        style('#assistantSend').borderTopLeftRadius,
        style('#assistantClear').borderTopLeftRadius,
      ]
    })
    assert.deepEqual(radii, ['16px', '10px', '6px', '6px'])
  })
  await rule(10, '分屏拖动、取消、阈值与还原', async (page, input) => {
    const root = await page.locator('#workspaceLayout').boundingBox()
    const handle = page.locator('.ws-split-handle')
    const overlay = page.locator('.ws-split-overlay')
    const products = page.locator('#workspaceProducts')
    const width = async () => (await page.locator('#assistantPanel').boundingBox()).width
    const drag = async (delta) => {
      const b = await handle.boundingBox()
      const x = b.x + b.width / 2,
        y = b.y + 80
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + delta, y)
    }
    await input.fill('未发送的简历关键词')
    close(await width(), 432)
    close((await handle.boundingBox()).width, 24)
    await drag(80)
    assert.equal(await overlay.count(), 1)
    assert.equal(await overlay.evaluate((n) => getComputedStyle(n).backgroundColor), 'rgba(0, 0, 0, 0)')
    close(await width(), 512)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    close(await width(), 432)
    assert.equal(await overlay.count(), 0)
    await drag(96)
    await page.mouse.up()
    close(await width(), 528)
    await page.waitForTimeout(400)
    close(await width(), 528)
    await handle.dblclick()
    const usable = root.width - 24
    close(await width(), usable / 2)
    await handle.press('ArrowLeft')
    close(await width(), usable / 2 - 16)
    await drag(usable - 221 - (await width()))
    assert.ok(await products.isVisible())
    close((await products.boundingBox()).width, 260)
    await page.mouse.move(root.x + usable - 220 + 12, root.y + 80)
    await page.mouse.up()
    assert.ok(await products.isHidden())
    assert.equal(await handle.getAttribute('aria-valuenow'), '100')
    await page.locator('.ws-preview-restore').click()
    assert.ok(await products.isVisible())
    assert.equal(await input.inputValue(), '未发送的简历关键词')
    const before = await width()
    for (const event of ['blur', 'pagehide']) {
      await drag(40)
      await page.evaluate((type) => window.dispatchEvent(new Event(type)), event)
      await page.mouse.up()
      close(await width(), before)
      assert.equal(await overlay.count(), 0)
    }
    await drag(40)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.mouse.up()
    await page.waitForTimeout(100)
    assert.equal(await overlay.count(), 0)
    assert.ok(await handle.isHidden())
    assert.ok(await products.isVisible())
  })
} finally {
  await browser.close()
}
console.log('通过 ' + passed + '，失败 ' + failed)
if (failed) process.exitCode = 1
