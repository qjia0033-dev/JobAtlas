import { build } from 'esbuild'
import { initial } from '../src/workspace.js'
import { preparationGraph } from '../src/preparation.js'
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
const read = (file) => readFile(file, 'utf8')
// Embed only the four public questions, without loading the workspace on first paint.
async function exportLandingExample() {
  const { nodes } = preparationGraph(initial().apps[0])
  const topics = [...nodes.values()]
    .filter((item) => item.type === 'roleQuestion')
    .map(({ index, drill }) => {
      const { need } = nodes.get('r' + index)
      return {
        label: drill.label,
        question: drill.text,
        requirement: need.text,
        evidence: need.note,
        gap: need.sourceIds.length === 0,
        follow: drill.followUp,
      }
    })
  const html = await read('index.html')
  if (!topics.length || topics.length !== html.match(/data-topic="\d+"/g)?.length)
    throw Error('首页题图与示例岗位的题目数不一致。')
  const section = /(<script id="landingExample" type="application\/json">)[\s\S]*?(<\/script>)/g
  if ([...html.matchAll(section)].length !== 1) throw Error('首页缺少唯一的示例数据。')
  const data = JSON.stringify({ role: nodes.get('role').title, topics }, null, 2)
    .replaceAll('<', '\\u003c')
    .replaceAll('\n', '\n      ')
  const updated = html.replace(section, (_, start, end) => start + '\n      ' + data + '\n    ' + end)
  if (updated !== html) await writeFile('index.html', updated)
}

const base = 'node_modules/pdfjs-dist/'
const [pdfModule, workerModule, files, html, css, paper, graph, memory, license, cmapLicense, icons] =
  await Promise.all([
    read(base + 'build/pdf.min.mjs'),
    read(base + 'build/pdf.worker.min.mjs'),
    readdir(base + 'cmaps'),
    read('src/index.html'),
    read('src/style.css'),
    read('src/paper.css'),
    read('src/graph.css'),
    read('src/recall.css'),
    read(base + 'LICENSE'),
    read(base + 'cmaps/LICENSE'),
    read('node_modules/lucide/LICENSE'),
  ])
const forceLicenses = await Promise.all(
  ['d3-force', 'd3-timer', 'd3-quadtree', 'd3-dispatch'].map(
    async (name) => name + '\n' + (await read('node_modules/' + name + '/LICENSE')),
  ),
)
const entries = await Promise.all(
  files
    .filter((n) => n.endsWith('.bcmap'))
    .map(async (n) => [n.split('.')[0], (await readFile(base + 'cmaps/' + n)).toString('base64')]),
)
const embedded = { pdfModule, workerModule, maps: Object.fromEntries(entries) }
const bundle = await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  charset: 'utf8',
  minify: true,
  plugins: [
    {
      name: 'local-pdf',
      setup(b) {
        b.onResolve({ filter: /^embedded-pdf$/ }, (args) => ({ path: args.path, namespace: 'embedded' }))
        b.onLoad({ filter: /.*/, namespace: 'embedded' }, () => ({
          contents: JSON.stringify(embedded),
          loader: 'json',
        }))
      },
    },
  ],
})
const workspaceStyle = await read('src/workbench.css')
const page = html
  .replace('/*STYLE*/', () => paper + '\n' + css + '\n' + graph + '\n' + memory + '\n' + workspaceStyle)
  .replace('/*APP*/', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))

await exportLandingExample()
await mkdir('demo', { recursive: true })
await writeFile(
  'demo/JobAtlas.html',
  page.replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      (
        'PDF.js 4.10.38 · Mozilla\n' +
        license +
        '\n' +
        cmapLicense +
        '\nLucide\n' +
        icons +
        '\n' +
        forceLicenses.join('\n')
      )
        .replace(/[ \t]+$/gm, '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;') +
      '</template></body>',
  ),
)
