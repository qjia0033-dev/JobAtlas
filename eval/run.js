import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { retrieve } from './retrieve.js'

const input = await readFile(new URL('./cases.json', import.meta.url), 'utf8')
const samples = JSON.parse(input)
const rows = []

for (const { position, facts, requirements } of samples) {
  const titles = new Map(facts.map((f) => [f.id, f.title]))
  assert.equal(titles.size, facts.length, '经历编号重复')
  assert.equal(new Set(requirements.map((r) => r.text)).size, requirements.length, '岗位要求重复')
  for (const { kind, factId } of requirements) {
    assert.ok(['直接术语', '中文改写', '无证据'].includes(kind))
    assert.ok(kind === '无证据' ? factId === null : titles.has(factId), '标注与简历不一致')
  }

  for (const result of retrieve({ position, facts, requirements })) rows.push({ ...result, titles })
}

const positives = rows.filter((r) => r.factId !== null)
const negatives = rows.filter((r) => r.factId === null)
const misses = positives.filter((r) => r.first !== r.factId)
const extra = negatives.filter((r) => r.first !== null)
const ratio = (count, total) => {
  assert.ok(total > 0, '评估分组不能为空')
  return count + '/' + total + '（' + ((100 * count) / total).toFixed(1) + '%）'
}
const hitRate = (group) => ratio(group.filter((r) => r.first === r.factId).length, group.length)
const results = [
  '有证据时，首条候选命中 ' + hitRate(positives) + '。',
  '无证据时，仍返回候选 ' + ratio(extra.length, negatives.length) + '。',
  '保持待核对 ' + rows.length + '/' + rows.length + '，自动确认 0 条。',
]
const mistakes = [...misses, ...extra].map(
  ({ position, text, factId, first, titles }) =>
    '| ' +
    [
      position,
      text,
      factId === null ? '无证据' : titles.get(factId),
      first === null ? '未返回' : titles.get(first),
    ].join(' | ') +
    ' |',
)

const markdown = [
  '# 工作区会找到哪条简历经历？',
  '',
  ...results.map((result) => '- ' + result),
  '',
  '## 分组结果',
  '',
  '每条有证据的要求只标一段经历。首条召回率（Recall@1）等于首条命中数除以有证据的要求数。未返回也计为未命中。无证据的要求单独计算，返回候选不代表工作区已确认匹配。',
  '',
  '| 岗位 | 直接术语 | 中文改写 | 无证据仍有候选 |',
  '| --- | --- | --- | --- |',
  ...[...samples.map((s) => s.position), '合计'].map((name) => {
    const group = name === '合计' ? rows : rows.filter((r) => r.position === name)
    const byKind = (kind) => group.filter((r) => r.kind === kind)
    const empty = byKind('无证据')
    return (
      '| ' +
      [
        name,
        hitRate(byKind('直接术语')),
        hitRate(byKind('中文改写')),
        ratio(empty.filter((r) => r.first !== null).length, empty.length),
      ].join(' | ') +
      ' |'
    )
  }),
  '',
  '## 未命中与多余候选',
  '',
  '| 岗位 | 岗位要求 | 预先标注的经历 | 实际首条 |',
  '| --- | --- | --- | --- |',
  ...mistakes,
  '',
  '## 范围与复现',
  '',
  '使用 ' +
    samples.length +
    ' 份虚构简历，每个岗位只检索其对应简历。' +
    '[样本](cases.json)中的 factId 在运行前标注，null 表示无证据。' +
    '[脚本](run.js)经[同一个入口](retrieve.js)调用[工作区](../src/workspace.js)的 addJob 和 matches，' +
    '测量未经过人工核对的[本机词语检索](../src/core/search.js)。' +
    '样本量有限，结果仅描述这组输入。未调用模型，也未测试文件解析或真实求职效果。',
  '',
  '在仓库根目录运行 `node eval/run.js` 即可重新生成本页。中文分词可能随运行环境变化。',
  '',
  'Node ' +
    process.versions.node +
    ' · ICU ' +
    process.versions.icu +
    ' · 样本 SHA-256 `' +
    createHash('sha256').update(input).digest('hex') +
    '`',
  '',
].join('\n')
await writeFile(new URL('./README.md', import.meta.url), markdown)
console.log(results.join('\n'))
