import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyWorkspace,
  postingUrl,
  validatePosting,
  editApplication,
  removeApplication,
  removeResume,
} from '../src/core/personal.js'
import {
  addJob,
  advance,
  attach,
  getFixture,
  initial,
  isExample,
  matches,
  preparation,
  source,
} from '../src/workspace.js'
import { practiceProgress, updateDraft } from '../src/core/practice-progress.js'
import { recallItems } from '../src/core/recall.js'
import { jdText, taskFromJD } from '../src/core/task.js'

const posting = { company: '东桥物流', position: '调度员', jdText: '复核交接单\n安排车辆' }
function personal(state = emptyWorkspace()) {
  const version = {
    versionId: 'dispatch',
    versionName: '调度版',
    facts: [{ id: 'checks', title: '仓库交接', bullets: ['每周复核交接单。'] }],
  }
  state.resumes.push(version)
  return { state, job: addJob(state, posting, version), version }
}

function unchanged(state, action, reason) {
  const before = structuredClone(state)
  assert.throws(action, reason)
  assert.deepEqual(state, before)
}

test('新工作区没有示例，删除最后一个申请后可以用原简历重新建岗', () => {
  const { state, job, version } = personal()
  assert.deepEqual(emptyWorkspace(), { apps: [], resumes: [], sessions: [], current: null })
  removeApplication(state, job.id)
  assert.deepEqual(state, { ...emptyWorkspace(), resumes: [version] })
  const next = addJob(state, posting, version)
  assert.equal(state.current, next.id)
  assert.notEqual(next.id, job.id)
})

test('链接允许留空和公开 HTTP(S) 页面，拒绝缺少完整协议、夹带凭据和其他协议', () => {
  assert.equal(postingUrl(undefined), '')
  assert.equal(postingUrl('  '), '')
  assert.equal(postingUrl(' HTTPS://Jobs.Example.org:443/a?q=1#b '), 'https://jobs.example.org/a?q=1#b')
  assert.equal(postingUrl('http://example.org'), 'http://example.org/')
  for (const url of [
    'example.org/job',
    '//example.org/job',
    'https:abc',
    'https:/example.org/job',
    'https:////example.org/job',
    'ht\ntps://example.org/job',
    'https://name@example.org',
    'https://name:password@example.org',
    'javascript:alert(1)',
    'file:///private/job.txt',
  ])
    assert.throws(() => postingUrl(url), /链接|地址/)
})

test('链接长度按编码之后的最终地址检查', () => {
  const max = 'https://example.org/'.padEnd(2048, 'a')
  assert.equal(postingUrl(max), max)
  assert.throws(() => postingUrl(max + 'b'))
  assert.throws(() => postingUrl('https://example.org/' + '岗'.repeat(230)))
})

test('岗位描述保留原文，限制非空行数和总字数，名称不能只含空白', () => {
  const thirty = '  复核交接单  \r\n\r\n'.repeat(30)
  for (const jdText of [thirty, '甲'.repeat(8000)])
    assert.equal(validatePosting({ ...posting, jdText }).jdText, jdText)
  for (const patch of [
    { jdText: thirty + '检查车辆' },
    { jdText: '甲'.repeat(8001) },
    { jdText: '  \r\n  ' },
    { company: '   ' },
    { position: '\t' },
  ])
    assert.throws(() => validatePosting({ ...posting, ...patch }))
})

test('截止日期可选，必须是有效的四位年份日历日期', () => {
  for (const deadline of ['', '2028-02-29', '2026-12-31'])
    assert.equal(validatePosting({ ...posting, deadline }).deadline, deadline)
  for (const deadline of ['2026-02-29', '2026-02-30', '2026-13-01', '10000-01-01', '2026-12'])
    assert.throws(() => validatePosting({ ...posting, deadline }), /日期|截止/)
})

test('同公司同岗位的示例和个人申请各自独立，个人申请不能重复添加', () => {
  const { state, job, version } = personal(initial())
  const sample = state.apps[0]
  const before = structuredClone(sample)
  const fields = { company: sample.company, position: sample.position, jdText: jdText(sample) }
  const mine = addJob(state, fields, version)
  assert.equal(isExample(mine), false)
  assert.equal(getFixture(mine), undefined)
  assert.equal(matches(mine).summary, undefined)
  assert.equal(source(mine).versionId, version.versionId)
  assert.ok(getFixture(sample))
  unchanged(state, () => addJob(state, fields, version), /已在看板/)
  unchanged(state, () => editApplication(state, job.id, fields), /已在看板/)
  removeApplication(state, mine.id)
  editApplication(state, job.id, fields)
  assert.equal(isExample(job), false)
  assert.deepEqual(sample, before)
})

test('拒绝修改或删除示例和不存在的申请，兼容旧示例记录', () => {
  const state = initial()
  delete state.apps[0].example
  for (const id of [state.apps[0].id, state.apps[1].id, 'missing']) {
    unchanged(state, () => editApplication(state, id, { city: '深圳' }), /个人申请/)
    unchanged(state, () => removeApplication(state, id), /个人申请/)
  }
})

test('修改岗位要先检查输入与重复项，保留原申请、绑定版本和状态记录', () => {
  const { state, job, version } = personal()
  addJob(state, { ...posting, position: '计划专员' }, version)
  for (const fields of [
    { company: ' ' },
    { jdText: '' },
    { deadline: '2026-02-29' },
    { url: 'mailto:example@example.org' },
    { company: '东桥物流有限公司', position: '计划专员' },
  ])
    unchanged(state, () => editApplication(state, job.id, fields), /填写|地址|链接|已在看板/)
  const before = structuredClone(job)
  const fields = {
    company: '东渡贸易',
    position: '订单经理',
    jdText: '核对订单',
    url: 'https://example.org/order',
  }
  editApplication(state, job.id, fields)
  assert.equal(job.id, before.id)
  assert.equal(job.jobId, taskFromJD(fields, { now: 1 }).jobId)
  assert.equal(jdText(job), fields.jdText)
  assert.equal(job.company, fields.company)
  assert.equal(job.position, fields.position)
  assert.ok(job.updated > before.updated)
  assert.deepEqual(job.history, before.history)
  assert.deepEqual(job.task, before.task)
  assert.equal(state.current, state.apps[1].id)
})

test('更改要求前保护旧简历上的草稿，跟进备注不会清空任何草稿或核对信息', () => {
  const { state, job, version } = personal()
  const other = { ...version, versionId: 'v2', versionName: '修改版' }
  state.resumes.push(other)
  const first = preparation(job)
  first.notes[0] = 'checks'
  first.practiceLinks = { f0: 'q-data-solve' }
  const drill = practiceProgress(job).items[0].drill
  updateDraft(job, drill.key, { answer: '先复查', follow: '再比较' }, 1)
  attach(job, other)
  preparation(job).notes[1] = 'gap'
  const changed = { jdText: '物流排班' }
  unchanged(state, () => editApplication(state, job.id, changed), /草稿/)
  const before = structuredClone(job.prep)
  editApplication(state, job.id, { note: ' 周一跟进 ', dropDrafts: true })
  assert.equal(job.note, '周一跟进')
  assert.deepEqual(job.prep, before)
  editApplication(state, job.id, { ...changed, dropDrafts: 'on' })
  for (const prep of Object.values(job.prep)) {
    assert.deepEqual(prep.notes, {})
    assert.equal(prep.practiceDrafts, undefined)
    assert.equal(prep.practiceLinks, undefined)
  }
  assert.deepEqual(first.library, before[version.versionId].library)
  assert.equal(matches(job).requirements[0].status, 'pending')
  assert.throws(() => updateDraft(job, drill.key, { answer: '旧题', follow: '' }), /已变更/)
})

test('更改岗位后已完成的练习留在记录里，不计入新题进度', () => {
  const { state, job, version } = personal()
  const { drill } = practiceProgress(job).items[0]
  state.sessions.push({
    job: job.id,
    version: version.versionId,
    roleKey: drill.key,
    question: drill.text,
    answer: '核对交接单',
    ts: 1,
  })
  assert.equal(practiceProgress(job, state.sessions).done, 1)
  editApplication(state, job.id, { jdText: '跟进运费结算' })
  assert.equal(practiceProgress(job, state.sessions).done, 0)
  assert.equal(recallItems(state.sessions, job)[0].entry.question, drill.text)
})

test('投递及直接面试后锁定岗位和简历，仍可维护网址、城市、截止日和联系人', () => {
  for (const stage of ['已投递', '面试']) {
    const { state, job, version } = personal()
    advance(job, stage)
    const before = structuredClone(job)
    for (const patch of [{ company: '其他单位' }, { position: '经理' }, { jdText: '编写报告' }])
      unchanged(state, () => editApplication(state, job.id, { ...patch, dropDrafts: true }), /已投递/)
    unchanged(state, () => attach(job, { ...version, versionId: 'v2' }), /已投递/)
    const fields = {
      city: '广州',
      url: 'https://example.org/open',
      deadline: '2028-02-29',
      note: '联系王经理',
    }
    editApplication(state, job.id, fields)
    for (const [key, value] of Object.entries(fields)) assert.equal(job[key], value)
    assert.deepEqual(job.task, before.task)
    assert.deepEqual(job.history, before.history)
    assert.equal(source(job).kind, 'submitted')
  }
})

test('删除申请只清理这份申请的练习，当前岗位优先切换到另一份个人申请', () => {
  const { state, job, version } = personal(initial())
  const other = addJob(state, { ...posting, position: '计划专员' }, version)
  const another = addJob(state, { ...posting, company: '千里运输' }, version)
  const sample = state.apps[0]
  state.sessions = [job, other, another, sample].map((item) => ({ job: item.id }))
  removeApplication(state, other.id)
  assert.equal(state.current, another.id)
  removeApplication(state, another.id)
  assert.equal(state.current, job.id)
  assert.deepEqual(state.sessions, [{ job: job.id }, { job: sample.id }])
  removeApplication(state, job.id)
  assert.equal(state.current, sample.id)
  assert.ok(state.resumes.includes(version))
  assert.deepEqual(state.sessions, [{ job: sample.id }])
})

test('仍有绑定、旧版练习或投递记录的简历不能删除，移除关联后可单独删除', () => {
  const { state, job, version } = personal()
  const other = { ...version, versionId: 'v2', versionName: '修改版' }
  state.resumes.push(other)
  const remove = (v) => removeResume(state, v.versionId)
  unchanged(state, () => remove(version), /关联/)
  attach(job, other)
  unchanged(state, () => remove(version), /关联/)
  advance(job, '已投递')
  unchanged(state, () => remove(other), /关联/)
  removeApplication(state, job.id)
  remove(version)
  unchanged(state, () => remove(version), /不存在/)
  assert.deepEqual(state.resumes, [other])
  remove(other)
  assert.deepEqual(state, emptyWorkspace())
})
