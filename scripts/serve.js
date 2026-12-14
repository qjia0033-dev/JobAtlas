import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const root = new URL('../', import.meta.url)
const html = await readFile(new URL('index.html', root), 'utf8')
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
const assets = new Set(['demo/JobAtlas.html'])
for (const match of html.matchAll(/(?:src|srcset|href)="(docs\/[^"]+)"/g)) assets.add(match[1])
const files = new Map([
  ['/index.html', Buffer.from(html)],
  ['/', Buffer.from(html)],
])
await Promise.all([...assets].map(async (path) => files.set('/' + path, await readFile(new URL(path, root)))))
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (!['GET', 'HEAD'].includes(req.method) || !files.has(path)) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': contentTypes[extname(path) || '.html'], 'Cache-Control': 'no-store' })
  res.end(req.method === 'HEAD' ? undefined : files.get(path))
})
server.listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'))
