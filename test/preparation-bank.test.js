import test from 'node:test'
import assert from 'node:assert/strict'
import { questions } from '../src/questions.js'
import { groupQuestions, searchBank } from '../src/core/preparation-bank.js'
import { rankLexicalDocuments } from '../src/core/search.js'

test('each group ranks its own candidate pool and returns complete bank entries', () => {
  const jd = '互联网公司招聘产品经理，需要处理客户投诉、协作沟通和业务指标分析。'
  const quotes = ['实习中整理团队需求，设计了测试方案并汇报结果。']
  const sets = groupQuestions({ jd, quotes })
  assert.deepEqual(sets.map((group) => group.label), [
    '岗位匹配与动机',
    '简历项目深挖',
    '技术与业务场景',
    '协作与行为问题',
    '深入追问与能力缺口',
  ])
  const pools = [['自我介绍', '动机'], ['实习深挖'], ['情境'], ['行为', '情境'], ['压力', '自我认知']]
  for (const [i, group] of sets.entries()) {
    const rows = questions.filter((q) => pools[i].includes(q.category))
    const docs = rows.map((q) => ({ id: q.id, text: [q.text, q.lookFor, ...q.tags, ...q.industries].join('\n') }))
    const expected = rankLexicalDocuments([jd, ...quotes].join('\n'), docs, 8)
    assert.deepEqual(group.questions, expected.map((hit) => rows.find((q) => q.id === hit.id)))
  }
  assert.ok(sets.some((group) => group.questions.length === 8))
})

test('quotes contribute to retrieval and a scenario may belong to both relevant groups', () => {
  const sets = groupQuestions({ jd: 'QZX9876', quotes: ['客户投诉'] })
  const complaint = questions.find((q) => q.id === 'complaint')
  assert.ok(sets[2].questions.includes(complaint))
  assert.ok(sets[3].questions.includes(complaint))
  assert.ok(sets[0].questions.length < 8)
})

test('empty and unmatched inputs never populate groups from the labels or unrelated questions', () => {
  for (const jd of ['  ', 'QZX9876']) {
    const sets = groupQuestions({ jd, quotes: [] })
    assert.equal(sets.length, 5)
    assert.ok(sets.every((group) => !group.questions.length))
    assert.deepEqual(searchBank(jd), [])
  }
})

test('whole-bank search includes other categories, respects the limit and keeps follow-ups', () => {
  assert.ok(searchBank('群面').some((q) => q.category === '群面'))
  assert.equal(searchBank('客户投诉')[0].id, 'complaint')
  const hits = searchBank('互联网 数据分析 团队协作 沟通 领导 结果')
  assert.equal(hits.length, 12)
  assert.equal(new Set(hits.map((q) => q.id)).size, hits.length)
  assert.ok(hits.every((q) => questions.includes(q) && q.followUps.length))
})

test('malformed input fails instead of becoming a query', () => {
  assert.throws(() => groupQuestions({ jd: 10, quotes: [] }), TypeError)
  assert.throws(() => groupQuestions({ jd: '设计', quotes: [null] }), TypeError)
  assert.throws(() => groupQuestions({ jd: '设计', quotes: '项目原文' }), TypeError)
  assert.throws(() => searchBank({}), TypeError)
})
