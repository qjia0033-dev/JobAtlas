import { getFixture, jobs, productJobs, source } from './workspace.js'
import { checkResumeRules } from './core/resume-rules.js'

const examples = [
  [
    'funnel',
    2,
    '写清交付范围，区分展柜试点与全馆验收。',
    '在青铜厅 12 座展柜完成告警试点，未在全馆 26 个展厅上线。',
  ],
  [
    'store',
    0,
    '把交付的文件放在句首，方便值班人员理解用途。',
    '整理值班处置卡，记录断电演练中门禁、补光灯与新风的恢复顺序。',
  ],
]
export function suggestions(job) {
  const r = source(job)
  if (job.task.submitted) throw Error('已投递版本不能修改。')
  const checks = checkResumeRules(r)
  const fixture = getFixture(job)
  const drafts =
    fixture === productJobs[0]
      ? [
          [
            'kb',
            2,
            '说明分母和评估场景，避免把检索命中率写成客服解决率。',
            '在 200 条历史工单上，前五条命中率从 71% 升至 84%。仅做离线评估，未测线上解决率。',
          ],
          [
            'discovery',
            0,
            '先说明客服遇到的具体问题，再交代访谈范围。',
            '针对退款例外处理时查找依据耗时的问题，访谈 8 位客服并梳理例外规则。',
          ],
        ]
      : fixture === jobs[0]
        ? examples
        : []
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
