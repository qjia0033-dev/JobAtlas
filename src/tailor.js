import { getFixture, jobs, source } from './workspace.js'
import { checkResumeRules } from './core/resume-rules.js'

const examples = [
  [
    'funnel',
    2,
    '把结果和验证方法写在一起，保留实验限制。',
    '手机端报名完成率从 62% 升至 76%。数据来自改版前后对比，未做随机对照实验。',
  ],
  [
    'store',
    0,
    '把数据范围放在前面，读者能更快理解项目规模。',
    '清洗 12 家门店的订单数据，使用 Python 统一退款口径。',
  ],
]
export function suggestions(job) {
  const r = source(job)
  if (job.task.submitted) throw Error('已投递版本不能修改。')
  const checks = checkResumeRules(r)
  const drafts = getFixture(job) === jobs[0] ? examples : []
  return r.facts.flatMap((f) =>
    f.bullets.map((original, index) => {
      const example = drafts.find(([id, n]) => f.id === id && index === n)
      const notes = checks
        .filter((note) => note.factId === f.id && note.sentenceIndex === index)
        .map((x) => x.action)
      return { factId: f.id, title: f.title, index, original, notes, example: example?.[2], rewrite: example?.[3] }
    }),
  )
}
export function buildDraft(job, versionName, changes) {
  if (!versionName.trim() || versionName.length > 65) throw Error('请填写不超过 65 字的版本名称。')
  if (job.task.submitted) throw Error('已投递版本不能修改。')
  if (!changes.length) throw Error('请至少修改一条经历，或保留原版直接返回。')
  const facts = structuredClone(job.task.resume.snapshot.facts)
  for (const { factId, index, original, value } of changes) {
    const fact = facts.find((f) => f.id === factId)
    if (!fact || fact.bullets[index] !== original) throw Error('经历内容已变，请重新诊断。')
    if (!value.trim() || value.trim() === original || value.length > 1000)
      throw Error('选中的修改需要有新内容，且不能超过 1000 字。')
    fact.bullets[index] = value.trim()
  }
  return { versionId: crypto.randomUUID(), versionName: versionName.trim(), facts }
}
