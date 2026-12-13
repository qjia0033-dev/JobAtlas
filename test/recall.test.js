import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanCues, memoryNetwork, recallItems } from '../src/core/recall.js'
import { dayKey, review } from '../src/core/review.js'
import { initial, source, attach, cv, advance, jobs } from '../src/workspace.js'
import { questions } from '../src/questions.js'
import { preview } from '../src/recall-view.js'

const sample = () => initial('museum').apps[0]
const question = questions.find((q) => q.id === 'data-solve')
const entry = (job, overrides = {}) => ({
  job: job.id,
  version: source(job).versionId,
  ts: 100,
  question: question.text,
  qid: question.id,
  answer: '保密答案 SecretAnswer',
  history: [{ answer: 'SecretFollowup' }],
  ...overrides,
})

test('去除留白与重复，按 Unicode 字符计数，保留输入次序', () => {
  const unicode = '🧾'.repeat(24)
  const list = Object.freeze([' 同点比对 ', '', '同点比对', '  ', unicode, '试点范围'])
  assert.deepEqual(cleanCues(list), ['同点比对', unicode, '试点范围'])
  assert.deepEqual(cleanCues([]), [])
  assert.throws(() => cleanCues([unicode + '字']), /24/)
  assert.throws(() => cleanCues(['甲', '乙', '丙', '丁']), /3/)
  for (const bad of [null, '文字', [false], [null], ['\0'], ['\ud800']])
    assert.throws(() => cleanCues(bad), TypeError)
})

test('只收本次申请和简历版本下真正提交的主答', () => {
  const job = sample()
  const answered = entry(job)
  const sessions = [
    entry(job, { job: 'another', ts: 900 }),
    entry(job, { version: 'old', ts: 800 }),
    entry(job, { answer: '  ', ts: 700 }),
    entry(job, { answer: undefined, ts: 600 }),
    answered,
  ]
  const items = recallItems(sessions, job)
  assert.equal(items.length, 1)
  assert.equal(items[0].count, 1)
  assert.equal(items[0].entry, answered)
  attach(job, { ...cv, versionId: 'other-version' })
  assert.deepEqual(recallItems(sessions, job), [])
  attach(job, cv)
  advance(job, '已投递')
  job.task.resume.snapshot.versionId = 'changed'
  assert.equal(recallItems(sessions, job)[0].entry, answered)
  delete job.task.submitted.snapshot
  assert.throws(() => recallItems(sessions, job), /缺失/)
})

test('按题库编号取最后一次原始作答，旧卡片和旧提示不会覆盖新记录', () => {
  const job = sample()
  const old = entry(job, { ts: 10, cues: ['旧记忆点'], recallCard: review(null, 5) })
  const latest = Object.freeze(entry(job, { ts: 50, question: '更新后的题面' }))
  const [item] = recallItems(Object.freeze([old, latest, entry(job, { ts: 25 })]), job)
  assert.equal(item.count, 3)
  assert.equal(item.entry, latest)
  assert.equal(item.topic, question.category)
  assert.deepEqual(item.cues, question.tags)
  assert.equal(item.card, undefined)
  assert.equal(item.due, true)
})

test('岗位题用完整岗位题目标识归并，换了来源或题类就分开', () => {
  const job = sample()
  const role = { roleKey: question.id, topic: '试点验收范围', hints: ['范围', '依据', '范围'] }
  const latest = entry(job, { ...role, ts: 400 })
  const rows = recallItems([entry(job), entry(job, role), latest, entry(job, { ...role, roleKey: 'second' })], job)
  assert.equal(rows.length, 3)
  assert.equal(rows[0].entry, latest)
  assert.equal(rows[0].count, 2)
  assert.equal(rows[0].topic, role.topic)
  assert.deepEqual(rows[0].cues, ['范围', '依据'])
})

test('追问按原文与题面合并，区分不同经历，不展示引文或回答作为提示', () => {
  const job = sample()
  const probe = {
    factId: 'f1',
    line: 0,
    quote: '保密资料 SecretQuote，同点比对。',
    anchor: '同点比对',
    intent: '取舍',
  }
  const row = entry(job, { probe, question: '为什么这样选？', qid: undefined })
  const latest = { ...row, ts: 200, answer: '新的回答' }
  const rows = recallItems(
    [
      row,
      latest,
      { ...row, question: '复核的过程是什么？' },
      { ...row, probe: { ...probe, quote: '不同原句中的同点比对。' } },
      { ...row, probe: { ...probe, factId: 'f2' } },
    ],
    job,
  )
  assert.equal(rows.length, 4)
  assert.equal(rows[0].entry, latest)
  assert.equal(rows[0].count, 2)
  for (const item of rows) {
    assert.deepEqual(item.cues, ['同点比对'])
    assert.equal(item.topic, '原文追问')
  }
  const [long] = recallItems([{ ...row, probe: { ...probe, anchor: '保密'.repeat(20) } }], job)
  assert.deepEqual(long.cues, ['取舍'])
})

test('本人记忆点优先，清空后不能又显示默认提示', () => {
  const job = sample()
  const cues = [' 看记录 ', '确认范围', '看记录']
  const hints = ['核对依据']
  const get = (extra) => recallItems([entry(job, { hints, ...extra })], job)[0].cues
  assert.deepEqual(get({ cues }), ['看记录', '确认范围'])
  assert.deepEqual(get({ cues: [] }), [])
  assert.deepEqual(get({ cues: ['  '] }), [])
  assert.deepEqual(get({}), hints)
  assert.throws(() => get({ cues: ['超'.repeat(25)] }), /24/)
})

test('按本地复习日优先，再按最近作答时间降序，不改动练习记录', () => {
  const job = sample()
  const future = review(null, 5)
  const today = { ...review(null, 3), due: dayKey() }
  const sessions = [
    entry(job, { ts: 900, roleKey: 'later', recallCard: future }),
    entry(job, { ts: 100, roleKey: 'old' }),
    entry(job, { ts: 500, roleKey: 'today', recallCard: today }),
    entry(job, { ts: 700, roleKey: 'other', recallCard: review(null, 1) }),
  ]
  const before = structuredClone(sessions)
  const queue = recallItems(sessions, job)
  assert.deepEqual(
    queue.map((item) => [item.entry.roleKey, item.due]),
    [
      ['today', true],
      ['old', true],
      ['later', false],
      ['other', false],
    ],
  )
  assert.equal(queue[0].card, today)
  assert.equal(queue[2].card, future)
  assert.deepEqual(sessions, before)
})

test('旧版缺少提示的岗位题不会泄露私有题面、回答或追问内容', () => {
  const job = sample()
  const [item] = recallItems(
    [entry(job, { roleKey: 'SecretKey', qid: undefined, question: 'SecretQuestion' })],
    job,
  )
  assert.deepEqual(item.cues, ['岗位专题'])
  assert.equal(item.topic, '岗位专题')
  assert.throws(() => recallItems([entry(job, { qid: 'no-such-id' })], job), /编号/)
})

test('同名题保留各自节点，共用记忆点按关联题数计重，位置指向首次出现的原题', () => {
  const job = sample()
  const list = [
    {
      entry: entry(job, { question: '如何校验？' }),
      topic: '复核',
      count: 3,
      card: review(null, 5),
      cues: ['读数', '读数', '记录'],
    },
    {
      entry: entry(job, { question: '如何追溯？' }),
      topic: '复核',
      count: 1,
      card: review(null, 3),
      cues: ['记录'],
    },
    { entry: entry(job, { question: '如何验收？' }), topic: '验收', count: 2, card: review(null, 1), cues: [] },
  ]
  const before = structuredClone(list)
  assert.deepEqual(memoryNetwork(list), {
    nodes: [
      { id: 'q0', kind: 'known', label: '复核', title: '如何校验？', weight: 3, index: 0 },
      { id: 'q1', kind: 'fuzzy', label: '复核', title: '如何追溯？', weight: 1, index: 1 },
      { id: 'q2', kind: 'forgot', label: '验收', title: '如何验收？', weight: 2, index: 2 },
      { id: 'c0', kind: 'cue', label: '读数', title: '读数', weight: 1, index: 0, cueIndex: 0 },
      { id: 'c1', kind: 'cue', label: '记录', title: '记录', weight: 2, index: 0, cueIndex: 2 },
    ],
    edges: [
      { a: 'q0', b: 'c0' },
      { a: 'q0', b: 'c1' },
      { a: 'q1', b: 'c1' },
    ],
  })
  assert.deepEqual(list, before)
  assert.throws(() => memoryNetwork([{ ...list[0], card: { grade: 4 } }]), /复习等级/)
})

test('示例图不生成自评，不携带作答或追问回复', () => {
  assert.deepEqual(memoryNetwork([]), { nodes: [], edges: [] })
  for (const job of jobs) {
    const rows = preview(job)
    const graph = memoryNetwork(rows)
    const questions = graph.nodes.filter((node) => node.kind !== 'cue')
    assert.deepEqual(
      questions.map((node) => node.kind),
      rows.map(() => 'fresh'),
    )
    const serialized = JSON.stringify(graph)
    for (const { entry } of rows) {
      assert.equal(serialized.includes(entry.answer), false)
      assert.equal(serialized.includes(entry.history[0].answer), false)
    }
  }
})

test('保留全部题与记忆点，重复练习取最近一次自评与累计次数', () => {
  const job = sample()
  const sessions = Array.from({ length: 200 }, (_, i) =>
    entry(job, { roleKey: 'role' + i, ts: i + 1, cues: ['共同线索', '线索' + i] }),
  )
  sessions.push({ ...sessions[0], ts: 500, recallCard: review(null, 3) })
  const graph = memoryNetwork(recallItems(sessions, job))
  assert.equal(graph.nodes.length, 401)
  assert.equal(graph.edges.length, 400)
  assert.equal(graph.nodes.find((node) => node.label === '共同线索').weight, 200)
  assert.equal(graph.nodes.find((node) => node.kind === 'fuzzy').weight, 2)
  assert.equal(graph.nodes.filter((node) => node.kind === 'fresh').length, 199)
  assert.doesNotMatch(JSON.stringify(graph), /Secret/)
})
