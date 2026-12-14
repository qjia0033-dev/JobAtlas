import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { chromium } from 'playwright'

const root = new URL('../', import.meta.url)
const formats = new Map([
  ['.png', 'image/png'],
  ['.gif', 'image/gif'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
  ['.avif', 'image/avif'],
  ['.pdf', 'application/pdf'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
])
const downloads = ['docs/JobAtlas.pdf', 'docs/JobAtlas.pptx']

async function base64(path) {
  const bytes = await readFile(new URL(path, root))
  if (!bytes.length) throw Error('文件为空 ' + path)
  return bytes.toString('base64')
}

const [html, payload] = await Promise.all([
  readFile(new URL('index.html', root), 'utf8'),
  base64('demo/JobAtlas.html'),
])

// Parse the page without running its scripts or loading its resources.
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ offline: true })
  const doc = await page.evaluateHandle((source) => new DOMParser().parseFromString(source, 'text/html'), html)
  const images = await doc.evaluate((document, paths) => {
    const templates = document.querySelectorAll('template#payload')
    if (templates.length !== 1 || templates[0].innerHTML.trim()) throw Error('需要唯一且空白的 payload 模板')
    for (const path of paths) {
      const links = document.querySelectorAll('a[href="' + path + '"]')
      if (!links.length || [...links].some((link) => !link.hasAttribute('download')))
        throw Error('缺少下载链接或 download 属性 ' + path)
    }
    return [
      ...[...document.querySelectorAll('img[src^="docs/images/"]')].map((img) => img.getAttribute('src')),
      ...[...document.querySelectorAll('picture source[srcset^="docs/images/"]')].map((el) =>
        el.getAttribute('srcset'),
      ),
    ]
  }, downloads)

  const assets = await Promise.all(
    [...new Set([...images, ...downloads])].map(async (path) => {
      const type = formats.get(extname(path).toLowerCase())
      if (!type || (!downloads.includes(path) && !type.startsWith('image/'))) throw Error('未知文件格式 ' + path)
      const url = new URL(path, root)
      if (!downloads.includes(path) && !url.href.startsWith(new URL('docs/images/', root).href))
        throw Error('图片不在 docs/images 目录 ' + path)
      return [path, 'data:' + type + ';base64,' + (await base64(path))]
    }),
  )
  // Both public hosts use the same homepage. The portable file is self-contained.
  const deployable = await doc.evaluate((document) => '<!doctype html>\n' + document.documentElement.outerHTML)
  const site = new URL('dist/site/', root)
  await mkdir(site, { recursive: true })
  await Promise.all(
    [...new Set([...images, ...downloads, 'demo/JobAtlas.html'])].map(async (file) => {
      const dest = new URL(file, site)
      await mkdir(new URL('.', dest), { recursive: true })
      await copyFile(new URL(file, root), dest)
    }),
  )
  await writeFile(new URL('index.html', site), deployable)
  const output = await doc.evaluate(
    (document, { assets, payload }) => {
      document.querySelectorAll('a[data-repository]').forEach((link) => link.remove())
      const data = new Map(assets)
      for (const source of document.querySelectorAll('picture source[srcset^="docs/images/"]')) {
        source.setAttribute('srcset', data.get(source.getAttribute('srcset')))
      }
      for (const img of document.querySelectorAll('img[src^="docs/images/"]')) {
        img.setAttribute('src', data.get(img.getAttribute('src')))
      }
      for (const link of document.querySelectorAll('a[download]')) {
        const path = link.getAttribute('href')
        if (!data.has(path)) continue
        if (!link.download) link.download = path.split('/').at(-1)
        link.setAttribute('href', data.get(path))
      }
      document.querySelector('template#payload').content.textContent = payload
      return '<!doctype html>\n' + document.documentElement.outerHTML + '\n'
    },
    { assets, payload },
  )
  await mkdir(new URL('dist/', root), { recursive: true })
  await writeFile(new URL('dist/JobAtlas-Portfolio.html', root), output)
} finally {
  await browser.close()
}
