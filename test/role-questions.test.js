import test from 'node:test'
import assert from 'node:assert/strict'
import { addJob, matches, preparation, source } from '../src/workspace.js'
import { roleQuestion } from '../src/core/role-questions.js'

function fixture() {
  return addJob(
    { apps: [] },
    { company: '望川物流', position: '库存分析员', jdText: '库存周转分析\n管理运输预算' },
    {
      versionId: 'v1',
      versionName: '仓储版',
      facts: [
        { id: 'stock', title: '仓库盘点', bullets: ['核对库存周转记录和入库数量。'] },
        { id: 'reports', title: '月报项目', bullets: ['按品类汇总库存数量。'] },
      ],
    },
  )
}

test('待核对的检索结果不能直接当作已完成的工作', () => {
  const job = fixture()
  const need = matches(job).requirements[0]
  assert.equal(need.status, 'pending')
  assert.ok(need.sourceIds.length)
  const pending = roleQuestion(job, need, 0, source(job))
  assert.ok(pending.text.includes(need.text))
  assert.match(pending.text, /有相关经历吗/)
  assert.match(pending.followUp, /如果没有/)
  preparation(job).notes[0] = 'stock'
  const confirmed = roleQuestion(job, matches(job).requirements[0], 0, source(job))
  assert.notEqual(confirmed.key, pending.key)
  assert.match(confirmed.followUp, /由你负责/)
})

test('待补要求只问设想，部分匹配则核对实际做过的范围', () => {
  const job = fixture()
  preparation(job).notes[1] = 'gap'
  const [first, second] = matches(job).requirements
  const gap = roleQuestion(job, second, 1, source(job))
  assert.ok(gap.text.includes(second.text))
  assert.match(gap.text, /如果/)
  assert.doesNotMatch(gap.text + gap.followUp, /做过|做了|负责过|上次/)
  const partial = roleQuestion(job, { ...first, status: 'partial' }, 0, source(job))
  assert.ok(partial.text.includes(first.text))
  assert.match(partial.followUp, /没做过/)
  assert.notEqual(partial.label, gap.label)
})

test('按序号使用指定题面和追问，不接受残缺的预设', () => {
  const job = fixture()
  const need = matches(job).requirements[1]
  const preset = { text: '如果运费超支，你会先查什么？', followUp: '怎样排除单价的影响？', label: '运费拆解' }
  job.roleQuestions = { 1: preset }
  const { key, ...question } = roleQuestion(job, need, 1, source(job))
  assert.deepEqual(question, preset)
  job.roleQuestions[1].followUp = '怎样排除发货量的影响？'
  assert.notEqual(roleQuestion(job, need, 1, source(job)).key, key)
  delete job.roleQuestions[1].label
  assert.throws(() => roleQuestion(job, need, 1, source(job)), /主题/)
})

test('题目标识可重现，按岗位、要求、来源和简历版本隔离', () => {
  const job = fixture()
  preparation(job).notes[0] = 'stock'
  const need = matches(job).requirements[0]
  const current = source(job)
  const id = (jobPatch, needPatch, index = 0, versionPatch) =>
    roleQuestion({ ...job, ...jobPatch }, { ...need, ...needPatch }, index, { ...current, ...versionPatch }).key
  const key = id()
  assert.equal(roleQuestion(structuredClone(job), structuredClone(need), 0, structuredClone(current)).key, key)
  assert.ok(!key.includes(current.facts[0].bullets[0]))
  assert.notEqual(key, id({ company: '新城物流' }))
  assert.notEqual(key, id({ position: '物料计划员' }))
  assert.notEqual(key, id({}, { text: '核对库存' }))
  assert.notEqual(key, id({}, {}, 1))
  assert.notEqual(key, id({}, { sourceIds: ['reports'] }))
  assert.notEqual(key, id({}, {}, 0, { versionId: 'v2' }))
  assert.notEqual(key, id({}, {}, 0, { key: 'new-source' }))
  assert.throws(() => id({}, { sourceIds: ['missing'] }), /不在当前简历/)
  assert.throws(() => id({}, { status: 'unknown' }), /状态/)
})
