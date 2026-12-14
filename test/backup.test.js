import test from 'node:test'
import assert from 'node:assert/strict'
import { exportBackup, readBackup, MAX_BACKUP_BYTES } from '../src/core/backup.js'
import { addJob, advance, attach, initial, preparation } from '../src/workspace.js'
import { practiceProgress, updateDraft } from '../src/core/practice-progress.js'
import { makeProbe, preparationGraph } from '../src/preparation.js'
import { hashText } from '../src/core/resume.js'
import { recallItems } from '../src/core/recall.js'
import { upsertStory, setAnswer, rateCard } from '../src/core/library.js'
import { review } from '../src/core/review.js'
import { questions } from '../src/questions.js'

const empty = () => ({ apps: [], resumes: [], sessions: [], current: null })
const resume = () => ({
  versionId: 'cv-1',
  versionName: '物流版',
  facts: [{ id: 'fact0', title: '物流记录', subtitle: '', bullets: ['参与核对 20 笔订单，记录异常状态。'] }],
})
function personal() {
  const state = empty()
  const v = resume()
  state.resumes.push(v)
  const job = addJob(
    state,
    {
      company: '海棠 & 联运',
      position: '运营专员',
      url: 'https://example.org/jobs',
      deadline: '2027-01-20',
      jdText: '处理物流记录\n整理月度报表',
    },
    v,
  )
  job.note = '跟进对账流程。'
  const prep = preparation(job)
  prep.notes = { 0: 'fact0', 1: 'gap' }
  const graph = preparationGraph(job)
  const probe = makeProbe(v.facts[0], { line: 0, kind: '数字', anchor: '20 笔订单' })
  prep.probes = { f0: { ...probe, answer: '由财务复核。' } }
  prep.practiceLinks = { f0: [...graph.nodes.values()].find((x) => x.type === 'question').id }
  prep.confirmations = { [graph.gaps[0].key]: '我负责对照付款记录。' }
  const q = questions[0]
  const lib = upsertStory(prep.library, {
    id: 'story-1',
    title: '对账',
    action: '对照付款记录',
    tags: ['沟通说服'],
    tag: '沟通说服',
  })
  prep.library = rateCard(setAnswer(lib, q.id, { text: '核对付款', keyPoints: ['举例'] }), q.id, 5)
  const [one, two] = practiceProgress(job).items.map((x) => x.drill)
  updateDraft(job, two.key, { answer: ' 稍后再写。\n', follow: ' ' })
  const base = {
    job: job.id,
    version: v.versionId,
    name: v.versionName,
    ts: Date.now(),
    history: [],
    answer: '<b>按原文保存</b>',
  }
  state.sessions = [
    {
      ...base,
      key: 's1',
      question: one.text,
      topic: one.label,
      roleKey: one.key,
      hints: ['举例'],
      cues: ['物流'],
      recallCard: review(null, 3),
      history: [{ question: one.followUp, answer: '先向财务核对。' }],
    },
    { ...base, key: 's2', question: probe.text, probe: { ...probe, factId: 'f0' } },
    { ...base, key: 's3', question: q.text, qid: q.id, stamp: 'stamp' },
  ]
  advance(job, '已投递')
  advance(job, '面试', { round: '一面', note: '周三' })
  return state
}
function roundTrip(state) {
  const before = structuredClone(state)
  const restored = readBackup(exportBackup(state))
  assert.deepEqual(state, before)
  assert.deepEqual(restored, before)
  assert.notEqual(restored, state)
  return restored
}
test('空工作区、独立简历、两套示例与旧版来源标志均可往返', () => {
  roundTrip(empty())
  roundTrip({ ...empty(), resumes: [resume()] })
  roundTrip(initial())
  const legacy = initial('museum')
  legacy.apps.forEach((j) => delete j.example)
  roundTrip(legacy)
})
test('保留投递快照、作答与草稿、原文追问、答案库和记忆点', () => {
  const {
    apps: [job],
    sessions,
  } = roundTrip(personal())
  assert.equal(job.task.submitted.snapshot.versionName, '物流版')
  assert.equal(preparation(job).library.stories[0].title, '对账')
  assert.equal(preparationGraph(job, sessions).nodes.get('p0').answer, '由财务复核。')
  assert.equal(recallItems(sessions, job).length, 3)
  assert.equal(practiceProgress(job, sessions).done, 1)
  assert.equal(practiceProgress(job, sessions).next.draft.answer, ' 稍后再写。\n')
})
test('切换简历后原版本的草稿仍可恢复', () => {
  const state = initial()
  const job = state.apps[0]
  updateDraft(job, practiceProgress(job).next.drill.key, { answer: '旧版本', follow: '' })
  state.resumes.push(resume())
  attach(job, state.resumes[1])
  const copy = roundTrip(state)
  assert.equal(practiceProgress(copy.apps[0]).next.draft, null)
  attach(copy.apps[0], copy.resumes[0])
  assert.equal(practiceProgress(copy.apps[0]).next.draft.answer, '旧版本')
})
test('无效文件、损坏内容、未支持的版本和超大文件均被拒绝', () => {
  const file = exportBackup(personal())
  for (const input of [
    null,
    '',
    '{}',
    file.slice(0, -2),
    file.replace('对账流程', '结算流程'),
    JSON.stringify({ ...JSON.parse(file), version: 2 }),
    ' '.repeat(MAX_BACKUP_BYTES + 1),
  ])
    assert.throws(() => readBackup(input), /备份/)
})
test('即使更新校验值，也拒绝无效关联、未知属性、脚本链接与可能进入页面属性的非法编号', () => {
  const file = exportBackup(personal())
  for (const change of [
    (s) => (s.current = 'missing'),
    (s) => s.resumes.push(s.resumes[0]),
    (s) => (s.apps[0].url = 'javascript:void(0)'),
    (s) => (s.apps[0].url = 'https://reader:pass@example.org'),
    (s) => (s.apps[0].task.submitted.snapshot.facts[0].bullets[0] = '被更换的简历'),
    (s) => delete s.apps[0].task.submitted,
    (s) => (s.apps[0].prep['cv-1'].notes[1] = 'not-a-fact'),
    (s) => (s.apps[0].prep['cv-1'].practiceLinks.f0 = 'q-no-such-question'),
    (s) => (s.apps[0].prep['cv-1'].probes.f0.quote = '不存在的摘录'),
    (s) => (s.apps[0].prep['cv-1'].practiceDrafts.bad = { answer: 1, follow: 2 }),
    (s) => (s.apps[0].prep['cv-1'].library.stories[0].tags = ['无效']),
    (s) => (s.apps[0].prep['cv-1'].library.cards['intro-1min'].due = '2026-02-30'),
    (s) => (s.apps[0].prep['cv-1'].library.answers = JSON.parse('{"__proto__":{"bad":true}}')),
    (s) => (s.apps[0].extra = '多余内容'),
    (s) => (s.sessions[0].answer = {}),
    (s) => (s.sessions[0].key = '"><b>非法编号</b>'),
    (s) => (s.sessions[0].recallCard.due = '<b>日期</b>'),
    (s) => (s.sessions[1].job = 'missing'),
    (s) => (s.sessions[2].qid = 'not-in-bank'),
    (s) => (s.sessions[2].version = 'missing'),
  ]) {
    const input = JSON.parse(file)
    change(input.state)
    input.checksum = hashText(JSON.stringify(input.state))
    assert.throws(() => readBackup(JSON.stringify(input)), undefined, String(change))
  }
})
