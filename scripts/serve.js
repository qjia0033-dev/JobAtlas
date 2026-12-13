import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const page = await readFile(new URL('../demo/RoleTrace.html', import.meta.url))
const server = createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/') return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(page)
})
server.listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/'))
