import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import samples from '../eval/cases.json' with { type: 'json' }
import { retrieve } from '../eval/retrieve.js'

const rows = samples.flatMap(retrieve)
const counts = ['直接术语', '中文改写', '无证据'].map((kind) => {
  const group = rows.filter((x) => x.kind === kind)
  return [group.filter((x) => (kind === '无证据' ? x.first !== null : x.first === x.factId)).length, group.length]
})
// Do not publish the editorial interpretation against a different test result.
assert.deepEqual(counts, [
  [12, 12],
  [4, 12],
  [4, 8],
])
assert.ok(rows.some((x) => x.factId === null && x.first === 'prototype'))
const browser = await chromium.launch()
try {
  for (const lang of ['zh', 'en']) {
    const page = await browser.newPage()
    const source = new URL('../docs/' + lang + '.html', import.meta.url)
    await readFile(source)
    await page.goto(source.href)
    await page.emulateMedia({ media: 'print' })
    const fits = await page.evaluate(async () => {
      await document.fonts.ready
      if (![...document.images].every((i) => i.complete && i.naturalWidth)) throw Error('Missing portfolio image')
      return [...document.querySelectorAll('.page')].map((el) => {
        const footer = el.querySelector('footer')
        return Math.floor(
          footer.getBoundingClientRect().top - footer.previousElementSibling.getBoundingClientRect().bottom,
        )
      })
    })
    console.log(lang, fits)
    assert.ok(fits.length === 2 && fits.every((x) => x > 12), 'Text too close to footer')
    await page.pdf({
      path: 'docs/RoleTrace-' + lang + '.pdf',
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
    })
    await page.close()
  }
} finally {
  await browser.close()
}
