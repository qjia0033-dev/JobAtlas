import { getFixture, matches, preparation, source } from '../workspace.js'
import { roleQuestion } from './role-questions.js'

function currentQuestions(job, resume) {
  const role = getFixture(job) ?? job
  return matches(job).requirements.map((need, index) => ({
    id: 'd' + index,
    index,
    requirement: need.text,
    drill: roleQuestion(role, need, index, resume),
  }))
}

export function practiceProgress(job, sessions = []) {
  const resume = source(job)
  const drafts = preparation(job).practiceDrafts
  const latest = new Map()
  for (const entry of sessions) {
    if (entry.job !== job.id || entry.version !== resume.versionId || !entry.roleKey) continue
    if (typeof entry.answer !== 'string' || !entry.answer.trim() || !Number.isFinite(entry.ts) || entry.ts < 0)
      continue
    const previous = latest.get(entry.roleKey)
    if (!previous || entry.ts > previous.ts) latest.set(entry.roleKey, entry)
  }

  const items = currentQuestions(job, resume).map((item) => ({
    ...item,
    entry: latest.get(item.drill.key) ?? null,
    draft: drafts?.[item.drill.key] ?? null,
  }))
  let done = 0
  let recent = null
  for (const item of items) {
    if (item.entry) done++
    if (item.draft && (!recent || item.draft.ts > recent.draft.ts)) recent = item
  }
  const total = items.length
  const next = done === total ? null : (recent ?? items.find((item) => !item.entry))
  return { items, done, total, next }
}

export function updateDraft(job, drillKey, { answer, follow }, ts = Date.now()) {
  if (!currentQuestions(job, source(job)).some(({ drill }) => drill.key === drillKey))
    throw new Error('当前岗位或简历已变更，请重新打开练习题。')
  const prep = preparation(job)
  if (!answer.trim() && !follow.trim()) {
    delete prep.practiceDrafts?.[drillKey]
    return
  }
  if (!Number.isFinite(ts) || ts < 0) throw new Error('草稿保存时间无效。')
  prep.practiceDrafts ??= {}
  prep.practiceDrafts[drillKey] = { answer, follow, ts }
}
