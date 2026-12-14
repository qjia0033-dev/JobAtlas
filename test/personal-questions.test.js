import test from 'node:test'
import assert from 'node:assert/strict'
import { addJob, matches, preparation, source } from '../src/workspace.js'
import { preparationGraph } from '../src/preparation.js'
import { practiceProgress } from '../src/core/practice-progress.js'
import { roleQuestion } from '../src/core/role-questions.js'

const task = '供应商谈判'
const quote = '对比三家供应商的报价，未参加谈判。'
function application() {
  return addJob(
    { apps: [] },
    { company: '海风商贸', position: '采购专员', jdText: task + '\n控制运输成本' },
    {
      versionId: 'cv-1',
      versionName: '采购申请版',
      facts: [
        { id: 'prices', title: '采购比价', bullets: [quote] },
        { id: 'terms', title: '合同谈判', bullets: ['协助谈判，记录双方确认的交期。'] },
      ],
    },
  )
}

test('候选经历只用于核对，不能替本人确认，也不能把整段经历写入题目', () => {
  const job = application()
  const candidate = { text: task, status: 'pending', sourceIds: ['prices'] }
  const drill = roleQuestion(job, candidate, 0, source(job))
  assert.match(drill.text, /待核对的「采购比价」/)
  assert.match(drill.followUp, /如果没有/)
  assert.ok(!JSON.stringify(drill).includes(quote))
  const missing = roleQuestion(job, { ...candidate, sourceIds: [] }, 0, source(job))
  assert.match(missing.text, /有相关经历吗/)
  assert.match(missing.followUp, /如果没有直接经验/)
  assert.doesNotMatch(missing.text + missing.followUp, /采购比价|合同谈判/)
})

test('题图和练习清单采用同一段本人选定的原文，保留否定句，重选后更新', () => {
  const job = application()
  const prep = preparation(job)
  prep.notes[0] = 'prices'
  const before = preparationGraph(job).nodes.get('d0').drill
  assert.deepEqual(practiceProgress(job).items[0].drill, before)
  assert.ok(before.followUp.includes(quote))
  assert.ok(!before.key.includes(quote))
  prep.notes[0] = 'terms'
  const after = preparationGraph(job).nodes.get('d0').drill
  assert.match(after.text, /合同谈判/)
  assert.match(after.followUp, /协助谈判，记录双方确认的交期。/)
  assert.doesNotMatch(after.text + after.followUp, /采购比价|未参加谈判/)
  assert.notEqual(before.key, after.key)
})

test('部分匹配问经历边界，明确缺口仅问计划与验收，不引用其他经历', () => {
  const job = application()
  const part = roleQuestion(job, { status: 'partial', text: task, sourceIds: ['prices'] }, 0, source(job))
  assert.ok(part.text.includes(quote))
  assert.match(part.followUp, /没做过/)
  preparation(job).notes[0] = 'gap'
  const gap = practiceProgress(job).items[0].drill
  assert.match(gap.text, /如果.*采购专员.*供应商谈判/)
  assert.match(gap.followUp, /验收标准/)
  assert.doesNotMatch(gap.text + gap.followUp, /采购比价|合同谈判|参加过/)
})

test('长段、多个要点和含联系方式的文字不摘半句，不擅自挑某个要点', () => {
  const job = application()
  preparation(job).notes[0] = 'prices'
  const resume = source(job)
  const need = matches(job).requirements[0]
  for (const bullets of [
    ['采购计划'.repeat(20) + '尚未执行。'],
    ['采购计划已讨论。', '尚未执行。'],
    ['采购计划，邮箱 abc@example.com'],
    ['采购计划，电话 13812345678'],
  ]) {
    resume.facts[0].bullets = bullets
    const drill = roleQuestion(job, need, 0, resume)
    assert.match(drill.followUp, /采购比价/)
    assert.doesNotMatch(JSON.stringify(drill), /采购计划|尚未执行|example.com|13812345678/)
  }
  resume.facts[0].title = 'abc@example.com'
  const privateTitle = roleQuestion(job, need, 0, resume)
  assert.match(privateTitle.text, /简历第 1 条经历/)
  assert.doesNotMatch(privateTitle.text + privateTitle.followUp, /example.com/)
  assert.throws(() => roleQuestion(job, { ...need, sourceIds: [] }, 0, resume), /缺少对应经历/)
})

test('升级题面后，旧版个人题的草稿和作答仍能在原题打开', () => {
  const job = application()
  const prep = preparation(job)
  const resume = source(job)
  prep.notes[0] = 'prices'
  const key = JSON.stringify([
    job.company,
    job.position,
    0,
    task,
    'met',
    ['prices'],
    resume.versionId,
    resume.key,
    '你选的这段经历，如何体现「供应商谈判」这项要求？',
    '其中哪一步由你负责？你怎么判断做得好不好？',
  ])
  const draft = { answer: '我整理了报价。', follow: '', ts: 20 }
  prep.practiceDrafts = { [key]: draft }
  const old = {
    job: job.id,
    version: resume.versionId,
    roleKey: key,
    answer: '我核对过报价。',
    history: [],
    ts: 10,
  }
  const { items, done } = practiceProgress(job, [old])
  assert.equal(items[0].drill.key, key)
  assert.equal(items[0].draft, draft)
  assert.equal(done, 1)
  assert.equal(preparationGraph(job, [old]).nodes.get('d0').answer, old.answer)
})
