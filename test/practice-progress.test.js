import test from 'node:test'
import assert from 'node:assert/strict'
import { addJob, attach, initial, matches, preparation, source } from '../src/workspace.js'
import { preparationGraph } from '../src/preparation.js'
import { practiceProgress, updateDraft } from '../src/core/practice-progress.js'

const resume = (versionId) => ({
  versionId,
  versionName: '仓储版',
  facts: [
    { id: 'stock', title: '库存分析', bullets: ['每周核对库存周转记录。'] },
    { id: 'report', title: '仓储月报', bullets: ['按品类汇总库存。'] },
  ],
})
const fixture = () =>
  addJob(
    { apps: [] },
    { company: '望川物流', position: '库存分析员', jdText: '核对库存周转记录并分析变化原因\n管理运输预算' },
    resume('v1'),
  )
const attempt = (job, item, ts) => ({
  job: job.id,
  version: source(job).versionId,
  roleKey: item.drill.key,
  answer: '我先核对了库存台账。',
  ts,
})

test('示例与自建岗位的题面、顺序和标识与题图一致，读取不改动岗位', () => {
  for (const job of [initial().apps[0], fixture()]) {
    const before = structuredClone(job)
    const { items, done, total, next } = practiceProgress(job)
    assert.equal(done, 0)
    assert.equal(total, matches(job).requirements.length)
    assert.equal(next, items[0])
    assert.deepEqual(job, before)
    const graph = preparationGraph(job)
    for (const [index, need] of matches(job).requirements.entries()) {
      const id = 'd' + index
      assert.deepEqual(items[index], {
        id,
        index,
        requirement: need.text,
        drill: graph.nodes.get(id).drill,
        entry: null,
        draft: null,
        draftSourceChanged: false,
      })
    }
  }
})

test('同题只计一次，使用最近有效作答，忽略其他岗位、版本、题目和空答案', () => {
  const job = fixture()
  const [first, second] = practiceProgress(job).items
  const latest = attempt(job, first, 30)
  const invalid = attempt(job, first, 40)
  const sessions = [
    attempt(job, first, 10),
    { ...invalid, job: 'other' },
    { ...invalid, version: 'v2' },
    { ...invalid, roleKey: undefined },
    { ...invalid, answer: '  ' },
    { ...invalid, ts: Infinity },
    latest,
    attempt(job, first, 20),
  ]
  const before = structuredClone(sessions)
  const progress = practiceProgress(job, sessions)
  assert.equal(progress.items[0].entry, latest)
  assert.equal(progress.done, 1)
  assert.equal(progress.next, progress.items[1])
  assert.deepEqual(sessions, before)
  sessions.push(attempt(job, second, 50))
  const finished = practiceProgress(job, sessions)
  assert.equal(finished.done, finished.total)
  assert.equal(finished.next, null)
})

test('优先继续最近的草稿，保留换行、空格和单独的追问，清空只删除对应草稿', () => {
  const job = fixture()
  const [a, b] = practiceProgress(job).items.map((item) => item.drill.key)
  updateDraft(job, a, { answer: '第一题', follow: '' }, 10)
  updateDraft(job, b, { answer: '', follow: '核对运费' }, 20)
  const progress = practiceProgress(job)
  assert.equal(progress.next, progress.items[1])
  assert.deepEqual(progress.next.draft, { answer: '', follow: '核对运费', ts: 20 })
  assert.equal(progress.done, 0)
  const edited = { answer: ' 分两步。\n 先核对台账。 ', follow: '' }
  updateDraft(job, a, edited, 30)
  assert.deepEqual(practiceProgress(job).next.draft, { ...edited, ts: 30 })
  updateDraft(job, a, { answer: '\n', follow: ' ' })
  assert.ok(!Object.hasOwn(preparation(job).practiceDrafts, a))
  assert.equal(practiceProgress(job).next.id, 'd1')
  updateDraft(job, b, { answer: '', follow: '' })
  assert.deepEqual(preparation(job).practiceDrafts, {})
  assert.equal(practiceProgress(job).next.id, 'd0')
})

test('无效时间和非本岗位题目标识不能写入草稿', () => {
  const job = fixture()
  const { drill } = practiceProgress(job).items[0]
  const fields = { answer: '先核对台账', follow: '' }
  assert.throws(() => updateDraft(job, drill.key, fields, NaN), /时间/)
  assert.throws(() => updateDraft(job, '__proto__', fields), /重新打开/)
  assert.equal(preparation(job).practiceDrafts, undefined)
})

test('同名岗位和不同简历的进度相互独立，切回原版本可继续练习', () => {
  const job = fixture()
  const [first, second] = practiceProgress(job).items
  const sessions = [attempt(job, first, 10)]
  updateDraft(job, second.drill.key, { answer: '先按路线分组', follow: '' }, 20)
  attach(job, resume('v2'))
  for (const other of [job, fixture()]) {
    const { done, items } = practiceProgress(other, sessions)
    assert.equal(done, 0)
    assert.ok(items.every((item) => item.draft === null))
  }
  attach(job, resume('v1'))
  const restored = practiceProgress(job, sessions)
  assert.equal(restored.done, 1)
  assert.equal(restored.next.draft.answer, '先按路线分组')
})

test('核对状态或依据改变后，旧题的作答和草稿不会带入，也不能再写入旧题', () => {
  const job = fixture()
  for (const note of ['stock', 'report', 'gap']) {
    const item = practiceProgress(job).items[0]
    const sessions = [attempt(job, item, 10)]
    const fields = { answer: '重练', follow: '' }
    updateDraft(job, item.drill.key, fields, 20)
    preparation(job).notes[0] = note
    const progress = practiceProgress(job, sessions)
    assert.equal(progress.done, 0)
    assert.equal(progress.next.draft, null)
    assert.notEqual(progress.next.drill.key, item.drill.key)
    assert.throws(() => updateDraft(job, item.drill.key, fields), /重新打开/)
  }
})
