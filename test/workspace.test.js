import test from 'node:test'
import assert from 'node:assert/strict'
import * as W from '../src/workspace.js'
import { buildDraft, suggestions } from '../src/tailor.js'
import { summarizeFit } from '../src/core/fit.js'
import { validateTrainingReference, validateTrainingCoach, trainingContextKey } from '../src/core/training.js'
import { questions } from '../src/questions.js'
import { setAnswer, rateCard, practiceQueue } from '../src/core/library.js'
import { dimensionsOf } from '../src/core/interview-rubric.js'

const first = () => W.initial('museum').apps[0]
test('the museum case uses the same source record for role matching, diagnosis and review', () => {
  const job = first()
  assert.equal(job.company, '栖光展陈')
  assert.equal(job.position, '博物馆现场交付工程师')
  const resume = W.source(job)
  assert.equal(resume.versionName, '沈砚秋 · 现场交付版')
  const trial = resume.facts.find((fact) => fact.id === 'funnel')
  assert.equal(trial.title, '青铜厅展柜告警试点')
  assert.ok(trial.bullets[0].includes('同点比对') && trial.bullets[0].includes('探头'))
  const scope = '试点只覆盖青铜厅 12 座展柜，未在全馆 26 个展厅上线。'
  assert.equal(trial.bullets[2], scope)
  const need = W.matches(job).requirements[2]
  assert.equal(need.note, scope)
  assert.deepEqual(need.sourceIds, ['funnel'])
  assert.equal(need.status, 'partial')
  const edit = suggestions(job).find((row) => row.factId === trial.id && row.index === 2)
  assert.equal(edit.original, scope)
  assert.ok(edit.rewrite)
  const { answer, result } = W.replay(job)
  const [correction] = result.corrections
  assert.equal(correction.kind, 'conflict')
  assert.equal(correction.factId, trial.id)
  assert.ok(answer.includes(correction.quote))
  assert.ok(scope.includes(correction.sourceQuote))
})
test('weighted fit, must vs preferred and gate override', () => {
  const fit = W.matches(first())
  assert.equal(fit.summary.total, 82)
  assert.equal(fit.summary.plus.gap, 1)
  assert.equal(fit.summary.must.partial, 1)
  assert.equal(summarizeFit({ ...fit, gates: [{ verdict: 'fail' }] }).level, '硬性条件不符')
})
test('no duplicate applications', () => {
  const s = W.initial('museum')
  assert.throws(() => W.addJob(s, W.jobs[0], W.cv), /已在看板/)
  assert.throws(() => W.addJob(s, { ...W.jobs[4], jdText: '  ' }, W.cv))
  assert.equal(s.apps.length, 3)
})
test('preserve snapshot throughout the interview process', () => {
  const j = first()
  W.advance(j, '已投递')
  j.task.resume.snapshot.facts[0].title = 'changed'
  assert.equal(W.source(j).facts[0].title, W.cv.facts[0].title)
  assert.throws(() => W.attach(j, W.cv))
  W.advance(j, '面试', { round: '二面' })
  assert.throws(() => W.advance(j, '面试', { round: '一面' }))
  assert.throws(() => W.advance(j, '待投递'))
  W.advance(j, 'Offer')
  assert.throws(() => W.advance(j, '笔试'))
  assert.equal(j.history.length, 4)
  assert.equal(W.source(j).kind, 'submitted')
})
test('missing submission facts are an explicit error', () => {
  const j = W.initial('museum').apps[1]
  delete j.task.submitted.snapshot
  assert.throws(() => W.source(j), /缺失/)
})
test('edited examples have no fixture scores or replay', () => {
  const j = first()
  j.task.resume.snapshot.facts[1].bullets[0] = '改过'
  assert.equal(W.matches(j).summary, undefined)
  assert.throws(() => W.replay(j))
})
test('only selected wording changes, old source used for stale detection', () => {
  const j = first()
  const row = suggestions(j).find((r) => r.example)
  const next = buildDraft(j, '第二版', [{ ...row, value: row.rewrite }])
  assert.deepEqual(j.task.resume.snapshot, W.cv)
  assert.equal(next.facts[1].bullets[2], row.rewrite)
  assert.deepEqual(next.facts[2], W.cv.facts[2])
  W.attach(j, next)
  assert.throws(() => buildDraft(j, '第三版', [{ ...row, value: '其他' }]), /已变/)
  assert.equal(W.matches(j).summary, undefined)
})
test('personal job has real retrieval, separate evidence and no demo verdict', () => {
  const j = W.addJob(
    W.initial('museum'),
    { company: '青墟展馆', position: '展陈助理', jdText: '探头同点比对\n编目' },
    W.cv,
  )
  const result = W.matches(j)
  assert.equal(result.summary, undefined)
  assert.deepEqual(result.requirements[0].sourceIds, ['funnel'])
  assert.equal(result.requirements[0].status, 'pending')
  W.preparation(j).notes[0] = 'funnel'
  assert.equal(W.matches(j).requirements[0].status, 'met')
  W.attach(j, { ...W.cv, versionId: 'b' })
  assert.equal(W.matches(j).requirements[0].status, 'pending')
  W.attach(j, W.cv)
  assert.equal(W.matches(j).requirements[0].status, 'met')
})
test('question selection depends on the job and rotates', () => {
  const [a, b] = W.initial('museum').apps
  const ids = W.suggested(a).map((q) => q.id)
  assert.notDeepEqual(
    ids,
    W.suggested(b).map((q) => q.id),
  )
  assert.ok(W.suggested(a, undefined, new Set(ids)).every((q) => !ids.includes(q.id)))
  assert.equal(new Set(questions.map((q) => q.id)).size, 100)
  assert.ok(questions.every((q) => dimensionsOf(q).length && q.followUps.length))
  for (const j of W.jobs)
    for (const [, , , status, id] of j.needs)
      if (status === 'partial') assert.ok(questions.some((q) => q.id === id))
})
test('source and answer citations must be literal', () => {
  const j = first()
  const { answer, result, reference } = W.replay(j)
  const context = W.context(j, W.demoQuestion)
  assert.throws(() => validateTrainingCoach(result, { context, reference, answer: '短句' }))
  result.corrections[0].sourceQuote = '完成全馆所有展柜的上线'
  assert.throws(() => validateTrainingCoach(result, { context, reference, answer }))
  reference.points[0].factId = 'not-in-resume'
  assert.throws(() => validateTrainingReference(reference, context))
})
test('context identity changes with target and excludes contact details', async () => {
  const j = first()
  const a = W.context(j, W.demoQuestion)
  j.company = 'sample@example.org'
  const b = W.context(j, W.demoQuestion)
  assert.ok(!b.target.company.includes('@'))
  assert.notEqual(await trainingContextKey(a), await trainingContextKey(b))
})
test('review schedule and answers belong to that job and version', () => {
  const [a, b] = W.initial('museum').apps
  const prep = W.preparation(a)
  prep.library = setAnswer(prep.library, W.demoQuestion.id, { text: 'test' })
  assert.equal(practiceQueue(prep.library, questions).total, 1)
  prep.library = rateCard(prep.library, W.demoQuestion.id, 5)
  assert.equal(practiceQueue(prep.library, questions).total, 0)
  assert.deepEqual(W.preparation(b).library.answers, {})
  W.attach(a, { ...W.cv, versionId: 'c' })
  assert.deepEqual(W.preparation(a).library.answers, {})
  W.attach(a, W.cv)
  assert.equal(W.preparation(a).library.answers[W.demoQuestion.id].text, 'test')
})

test('AI 产品经理用虚构工单区分离线命中率和实际解决率', () => {
  const state = W.initial()
  const job = state.apps[0]
  assert.equal(job.position, 'AI 产品经理')
  const { result, answer } = W.replay(job)
  assert.match(answer, /解决率从 71%/)
  assert.equal(result.corrections[0].sourceQuote, '仅做离线评估，未测线上解决率')
  const museum = W.addExample(state, W.jobs[0])
  assert.equal(W.getFixture(museum), W.jobs[0])
  assert.notEqual(W.source(museum).versionId, W.source(job).versionId)
  W.attach(job, W.cv)
  assert.equal(W.getFixture(job), undefined)
  assert.equal(W.supportsReplay(job), false)
})
