import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanCues, recallItems } from '../src/core/recall.js'
import { dayKey, review } from '../src/core/review.js'
import { initial, source, attach, cv, advance } from '../src/workspace.js'
import { questions } from '../src/questions.js'

const sample = () => initial().apps[0]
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
