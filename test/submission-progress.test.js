import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addJob, advance, initial, preparation, source } from '../src/workspace.js'
import { practiceProgress, updateDraft } from '../src/core/practice-progress.js'
import { recallItems } from '../src/core/recall.js'
import { preparationGraph } from '../src/preparation.js'

function personal() {
  return addJob(
    { apps: [] },
    { company: '景明物流', position: '仓库主管', jdText: '核对进货数量\n培训新员工' },
    {
      versionId: 'stock-v1',
      versionName: '仓储版',
      facts: [{ id: 'stock', title: '到货台账', bullets: ['我负责核对进货数量。'] }],
    },
  )
}
function attempt(job, item, ts) {
  return {
    key: 'attempt-' + ts,
    job: job.id,
    version: source(job).versionId,
    roleKey: item.drill.key,
    answer: '核对到货记录 ' + ts,
    history: [{ answer: '复查异常 ' + ts }],
    ts,
  }
}

test('首次投递或直接进入面试，都能继续原岗位作答和草稿', () => {
  for (const job of [personal(), initial().apps[0]]) {
    const [a, b] = practiceProgress(job).items
    const answer = attempt(job, a, 10)
    const draft = { answer: '第一行\n第二行', follow: '在原始记录里抽查。' }
    updateDraft(job, b.drill.key, draft, 20)
    advance(job, job.example ? '面试' : '已投递')
    const restored = JSON.parse(JSON.stringify(job))
    const before = structuredClone(restored)
    const progress = practiceProgress(restored, [answer])
    assert.equal(source(restored).kind, 'submitted')
    assert.equal(progress.done, 1)
    assert.equal(progress.items[0].entry, answer)
    assert.deepEqual(progress.next.draft, { ...draft, ts: 20 })
    assert.equal(progress.next.id, b.id)
    const node = preparationGraph(restored, [answer]).nodes.get(a.id)
    assert.equal(node.savedKey, answer.key)
    assert.equal(node.answer, answer.answer + '\n' + answer.history[0].answer)
    assert.deepEqual(restored, before)
    updateDraft(restored, progress.next.drill.key, { ...draft, follow: '更新追问' }, 30)
    assert.deepEqual(Object.keys(preparation(restored).practiceDrafts), [progress.next.drill.key])
    updateDraft(restored, progress.next.drill.key, { answer: '', follow: '' })
    assert.equal(practiceProgress(restored, [answer]).next.draft, null)
  }
})

test('两种旧标识按同一题计数，保留最近作答，已提交的旧草稿不再出现', () => {
  const job = personal()
  const [a] = practiceProgress(job).items
  const early = attempt(job, a, 10)
  updateDraft(job, a.drill.key, { answer: '第二轮草稿', follow: '' }, 20)
  advance(job, '已投递')
  const [sent] = practiceProgress(job).items
  const recent = attempt(job, sent, 30)
  const sessions = [early, recent]
  const progress = practiceProgress(job, sessions)
  assert.equal(progress.done, 1)
  assert.equal(progress.items[0].entry, recent)
  assert.equal(progress.items[0].draft, null)
  assert.equal(preparationGraph(job, sessions).nodes.get(a.id).savedKey, recent.key)
  const rows = recallItems(sessions, job)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].entry, recent)
  assert.equal(rows[0].count, 2)
  preparation(job).practiceDrafts[sent.drill.key] = { answer: '重练', follow: '', ts: 40 }
  assert.equal(practiceProgress(job, sessions).items[0].draft.answer, '重练')
  updateDraft(job, sent.drill.key, { answer: '', follow: '' })
  assert.deepEqual(preparation(job).practiceDrafts, {})
})

test('投递前后的核对状态和实际内容不同时，不能合并或误用旧草稿', () => {
  const job = personal()
  const [a, b] = practiceProgress(job).items
  const sessions = [attempt(job, a, 10)]
  updateDraft(job, b.drill.key, { answer: '原稿', follow: '' }, 20)
  advance(job, '已投递')
  preparation(job).notes[0] = 'gap'
  assert.equal(practiceProgress(job, sessions).done, 0)
  const revised = attempt(job, practiceProgress(job).items[0], 30)
  assert.equal(recallItems([...sessions, revised], job).length, 2)
  delete preparation(job).notes[0]
  job.task.submitted.snapshot.facts[0].bullets[0] = '另一批货物。'
  const progress = practiceProgress(job, sessions)
  assert.equal(progress.done, 0)
  assert.equal(progress.items[1].draft, null)
  assert.throws(() => updateDraft(job, b.drill.key, { answer: '误写', follow: '' }), /已变更/)
})
