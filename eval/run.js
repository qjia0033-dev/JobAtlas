import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { retrieve } from './retrieve.js'
import { summarize } from './metrics.js'

async function load(file, name) {
  const input = await readFile(new URL(file, import.meta.url), 'utf8')
  const samples = JSON.parse(input)
  const rows = []
  for (const sample of samples) {
    const { facts, requirements } = sample
    const byId = new Map(facts.map((f) => [f.id, f]))
    assert.equal(byId.size, facts.length, '经历编号重复')
    assert.equal(new Set(requirements.map((r) => r.text)).size, requirements.length, '岗位要求重复')
    for (const { kind, factId } of requirements) {
      assert.ok(['直接术语', '中文改写', '无证据'].includes(kind))
      assert.ok(kind === '无证据' ? factId === null : byId.has(factId), '标注与简历不一致')
    }
    for (const result of retrieve(sample)) {
      rows.push({ ...result, expected: result.factId === null ? null : byId.get(result.factId) })
    }
  }
  return { name, file, jobs: samples.length, rows, sha256: createHash('sha256').update(input).digest('hex') }
}
const batches = await Promise.all([load('cases.json', '原有岗位'), load('transfer.json', '新增岗位')])
const rows = batches.flatMap((x) => x.rows)
assert.equal(new Set(rows.map((r) => r.text)).size, rows.length, '两批数据存在相同的岗位要求')
const pair = (items) => ({ before: summarize(items, { baseline: true }), now: summarize(items) })
const groups = batches.map((batch) => ({ ...batch, ...pair(batch.rows) }))
const overall = { name: '合计', ...pair(rows) }
const { before, now } = overall
assert.equal(now.pending, now.total)
assert.equal(now.singleHan, 0)
assert.equal(now.positive, now.top1 + now.wrong + now.empty)
const ratio = (a, b) => a + '/' + b
const row = (fields) => '| ' + fields.join(' | ') + ' |'
const table = (group) => [group.before, group.now].map((m, i) => row([
  group.name + (i ? ' · 连续双字' : ' · 原分词'),
  ratio(m.top1, m.positive), ratio(m.top3, m.positive), m.mrr3.toFixed(3),
  m.wrong, m.empty, ratio(m.extra, m.negative), m.singleHan,
]))
const byKind = ['直接术语', '中文改写'].map((kind) => {
  const {before,now} = pair(rows.filter((r) => r.kind === kind))
  return row([kind, ratio(before.top1, before.positive),ratio(now.top1,now.positive),ratio(before.top3,before.positive),ratio(now.top3,now.positive)])
})
const selected = (r) => r.candidate ? r.candidate.title + '（' + r.ranked[0].terms.join('、') + '）' : '空'
const differences = rows.filter((r) => r.first !== r.baseline.first || r.first !== r.factId)
const report = [
  '# 简历里有这段经历吗？',
  '',
  '「排查账目中多记的款项」这道题，旧版把「订单统计」排在最前面。它们只对上了一个「的」字。简历里真正有用的一句是「逐条比对流水号，找出同一笔交易被重复录入的情况」。',
  '',
  '我把汉字按连续两个字来检索。新版在这道题上留空，求职者可以改搜「流水号」找回原句，或从全部经历里直接选。英文技术名按整词查，C、C++ 和 C# 分开处理。',
  '',
  '## 两版各跑一次',
  '',
  '我用 ' + batches.reduce((n,x) => n+x.jobs,0) + ' 份模拟简历测了 ' + now.total + ' 项岗位要求。只靠单个汉字就推荐经历的情况从 ' + before.singleHan + ' 次降到 ' + now.singleHan + ' 次。'
    + '代价是有对应经历却没有结果的情况从 ' + before.empty + ' 次增至 ' + now.empty + ' 次。两处写法差别大时，仍然需要人来选。',
  '',
  '| 测试 | 第一条选对 | 前三条找到 | MRR@3 | 第一条选错 | 留空 | 无经历仍推荐 | 只对上单字 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...[...groups,overall].flatMap(table),
  '',
  '第一条选对（Recall@1）、前三条找到（Recall@3）、第一条选错和留空都只看简历有对应经历的要求。每项标注一段经历。MRR@3 按正确经历的排名分别计 1、1/2、1/3 分，前三条没有找到计 0，再取平均。',
  '',
  '「无经历仍推荐」只算简历里没写的要求。「只对上单字」检查第一条推荐与要求的共同词，全部是独立汉字就记一次。所有 ' + now.pending + ' 项均留给求职者核对。',
  '',
  '## 同一件事换个说法',
  '',
  '| 写法 | 原版第一条 | 新版第一条 | 原版前三条 | 新版前三条 |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...byKind,
  '',
  '新增岗位包括 AI 产品经理、客户现场开发工程师和连锁门店运营。两批岗位要求分开保存，运行时只把岗位原文和这份简历传给工作区。',
  '',
  '## 哪些经历还要人来判断',
  '',
  '- 「采购比价」提到了供应商，没交代是否参与谈判或签约。可以标记待补充。',
  '- 「搜索页面原型」有搜索页面的字样，写的是 Figma 交互设计。前端开发需要另一段经历。',
  '- 「交付视频教程和答疑文档」在简历里写成了录制操作演示和编写常见问题手册。搜「操作演示」才能直接找到这一句。',
  '',
  '下面列出第一条发生变化或新版仍未选对的要求。括号内是实际匹配到的字词。',
  '',
  '| 岗位 | 要求 | 对应经历 | 原版 | 新版 |',
  '| --- | --- | --- | --- | --- |',
  ...differences.map((r)=>row([r.position,r.text,r.expected?.title ?? '无',selected(r.baseline),selected(r)])),
  '',
  '## 复测',
  '',
  '在仓库根目录运行 `npm run evaluate`。结果写入本页和 [逐项记录](comparison.json)，包括每条要求、对应原文、两版前三条经历、匹配词和分数。运行 `node eval/benchmark.js` 可测本机检索用时。',
  '',
  '两版均按 BM25 排序。原版使用 [Intl.Segmenter 分词](../src/core/search.js)，新版为每份简历的标题和正文[建立双字索引](../src/core/resume-search.js)，由[工作区](../src/workspace.js)返回至多三条供选择。',
  '',
  ...batches.map((b) => '- ['+b.name+']('+b.file+') · '+b.rows.length+' 项 · SHA-256 `'+b.sha256+'`'),
  '- [调用入口](retrieve.js) · [计算方法](metrics.js) · Node '+process.versions.node+' · ICU '+process.versions.icu,
  '',
].join('\n')
const data = { node:process.versions.node, icu:process.versions.icu, overall, groups }
await Promise.all([
  writeFile(new URL('./README.md', import.meta.url), report),
  writeFile(new URL('./comparison.json', import.meta.url), JSON.stringify(data, null, 2)+'\n'),
])
console.log(JSON.stringify(overall,null,2))
