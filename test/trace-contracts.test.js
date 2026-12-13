import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRelationshipGraph, expandRelationships } from '../src/core/relationships.js'
import {
  validatePreparationFacts,
  factQuestionInput,
  factQuestionIntent,
  validateFactQuestion,
} from '../src/core/fact-questions.js'

const first = '用 SQL 整理了 12 家门店的退款数据。'
const second = '清洗后核对了 3.5 万笔订单。'
const resume = first + '\n' + second
const sources = [
  { id: 'R1', text: first },
  { id: 'R2', text: second },
  { id: 'J1', text: first },
]
const raw = { id: 'F1', kind: '技术', sourceId: 'R1', quote: first, anchor: 'SQL' }
const facts = (rows) => validatePreparationFacts({ facts: rows }, { resume }, sources)

test('an excerpt must be verbatim in both the specified résumé source and the complete résumé', () => {
  assert.deepEqual(facts([raw]), [{ ...raw, text: first }])
  for (const change of [
    { sourceId: 'J1' },
    { sourceId: 'R2' },
    { quote: first.replace('12', '13') },
    { anchor: 'Python' },
    { id: 'F9' },
    { kind: '观点' },
    { text: '改写后的事实' },
  ])
    assert.throws(() => facts([{ ...raw, ...change }]), /编号、原文或出处/)
  assert.throws(() => validatePreparationFacts({ facts: [raw] }, { resume: second }, sources), /编号、原文或出处/)
  assert.throws(() => facts([]), /清单无效/)
})

test('rejected facts do not leak source text or renumber surviving facts', () => {
  const third = { id: 'F3', kind: '数字', sourceId: 'R2', quote: second, anchor: '3.5 万' }
  const dropped = []
  const verified = validatePreparationFacts({ facts: [raw, { ...raw, id: 'F2' }, third] }, { resume }, sources, {
    onDropped: (reason) => dropped.push(reason),
  })
  assert.deepEqual(
    verified.map((row) => row.id),
    ['F1', 'F3'],
  )
  assert.deepEqual(dropped, ['facts[1]: quote 与前面某条重复'])
  assert.equal(factQuestionInput(verified[1]).factId, 'F3')
})

test('each kind maps to the original intent and question input contains only the chosen excerpt', () => {
  assert.deepEqual(['项目', '职责', '数字', '技术', '结果'].map(factQuestionIntent), [
    '职责',
    '方法',
    '验证',
    '取舍',
    '验证',
  ])
  assert.throws(() => factQuestionIntent('猜测'))
  assert.deepEqual(factQuestionInput(facts([raw])[0]), {
    factId: 'F1',
    anchor: 'SQL',
    fact: first,
    intent: '取舍',
  })
  for (const change of [{ id: 'F0' }, { anchor: 'Excel' }, { quote: 'SQL' }])
    assert.throws(() => factQuestionInput({ ...raw, ...change }))
})

test('questions retain the exact fact ID and anchor, and cannot borrow numbers from other facts', () => {
  const input = factQuestionInput(facts([raw])[0])
  const question = { factId: 'F1', anchor: 'SQL', q: '用 SQL 核对 12 家门店的退款时遇到了什么问题？' }
  assert.deepEqual(validateFactQuestion(question, input), question)
  for (const bad of [
    { factId: 'F2' },
    { anchor: '门店' },
    { q: '你是怎么核对退款数据的？' },
    { q: '你是怎么用 SQL 的。' },
    { q: 'SQL' + '问'.repeat(157) + '？' },
    { extra: '' },
  ]) {
    assert.throws(() => validateFactQuestion({ ...question, ...bad }, input), /未绑定/)
  }
  for (const n of ['3.5', '12.1', '2'])
    assert.throws(() => validateFactQuestion({ ...question, q: 'SQL 核对了 ' + n + ' 家门店吗？' }, input), /数字/)
})

const chunks = [
  { id: 'pilot', text: '校园项目仍在试点。' },
  { id: 'dashboard', text: '统计看板仅供运营组查看。' },
  { id: 'orders', text: '订单库使用统一口径。' },
  { id: 'notLive', text: '校园项目尚未使用统计看板。' },
  { id: 'plan', text: '统计看板计划接入订单库。' },
]
const ref = (chunkId) => [{ chunkId }]
const graph = () => ({
  entities: [
    { id: 'E1', name: '校园项目', type: 'project', mentions: ref('pilot') },
    { id: 'E2', name: '统计看板', type: 'system', mentions: ref('dashboard') },
    { id: 'E3', name: '订单库', type: 'system', mentions: ref('orders') },
  ],
  relations: [
    { source: 'E1', target: 'E2', type: 'uses', status: 'negated', evidence: ref('notLive') },
    { source: 'E2', target: 'E3', type: 'depends_on', status: 'planned', evidence: ref('plan') },
  ],
})

test('one hop reaches a neighbour and its evidence, never the next edge', () => {
  const original = graph()
  const verified = validateRelationshipGraph(original, chunks)
  const out = expandRelationships(verified, ['pilot', 'pilot'])
  assert.deepEqual(new Set(out.ids), new Set(['pilot', 'dashboard', 'notLive']))
  assert.equal(out.ids.length, 3)
  assert.deepEqual(out.paths, [original.relations[0]])
  assert.deepEqual(expandRelationships(verified, ['unrelated']), { ids: [], paths: [] })
  original.relations[0].status = 'asserted'
  assert.equal(verified.relations[0].status, 'negated')
})

test('reverse lookup keeps direction, negation, plans and evidence pointers intact', () => {
  const verified = validateRelationshipGraph(graph(), chunks)
  const out = expandRelationships(verified, ['dashboard'])
  assert.deepEqual(out.paths, graph().relations)
  assert.deepEqual(new Set(out.ids), new Set(chunks.map((c) => c.id)))
  const reverse = expandRelationships(verified, ['orders'])
  assert.deepEqual(reverse.paths, [graph().relations[1]])
  assert.deepEqual(new Set(reverse.ids), new Set(['orders', 'dashboard', 'plan']))
})

test('invalid graph rows and stale source references are rejected without repair', () => {
  for (const change of [
    (g) => (g.entities[0].name = '其他项目'),
    (g) => (g.entities[0].mentions = ref('missing')),
    (g) => (g.entities[1].id = 'E1'),
    (g) => (g.relations[0].target = 'E4'),
    (g) => (g.relations[0].status = 'certain'),
    (g) => (g.relations[0].evidence = []),
    (g) => (g.relations[0].evidence = ref('stale')),
    (g) => g.relations[0].evidence.push({ chunkId: 'notLive' }),
    (g) => g.relations.push(g.relations[1]),
  ]) {
    const candidate = graph()
    change(candidate)
    assert.throws(() => validateRelationshipGraph(candidate, chunks), TypeError)
  }
})
