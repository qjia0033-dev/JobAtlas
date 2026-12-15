import { getFixture, matches, preparation, source } from '../workspace.js'
import { roleQuestion } from './role-questions.js'
import { latestRoleAnswers, practiceIdentity } from './practice-identity.js'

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
  const latest = latestRoleAnswers(
    sessions.filter(
      (x) => x.job === job.id && x.version === resume.versionId && Number.isFinite(x.ts) && x.ts >= 0,
    ),
  )
  const drafts = new Map()
  for (const [key, draft] of Object.entries(preparation(job).practiceDrafts ?? {})) {
    const id = practiceIdentity(key)
    const previous = drafts.get(id)
    if (!previous || draft.ts > previous.draft.ts) drafts.set(id, { key, draft })
  }

  const items = currentQuestions(job, resume).map((item) => {
    const id = practiceIdentity(item.drill.key)
    const entry = latest.get(id) ?? null
    const stored = drafts.get(id)
    // Older builds cleared only the submitted key, leaving the pre-submission draft behind.
    const draft = stored && (!entry || stored.draft.ts >= entry.ts) ? stored.draft : null
    // The only part of the canonical question identity removed apart from
    // the submission prefix is the unconfirmed recommendation.
    const draftSourceChanged = !!draft &&
      JSON.stringify(JSON.parse(stored.key)[5]) !== JSON.stringify(JSON.parse(item.drill.key)[5])
    return { ...item, entry, draft, draftSourceChanged }
  })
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
  const id = practiceIdentity(drillKey)
  const current = currentQuestions(job, source(job)).find(({ drill }) => practiceIdentity(drill.key) === id)
  if (!current) throw new Error('当前岗位或简历已变更，请重新打开练习题。')
  const prep = preparation(job)
  const clear = !answer.trim() && !follow.trim()
  if (!clear && (!Number.isFinite(ts) || ts < 0)) throw new Error('草稿保存时间无效。')
  for (const key of Object.keys(prep.practiceDrafts ?? {})) {
    if (practiceIdentity(key) === id) delete prep.practiceDrafts[key]
  }
  if (clear) return
  prep.practiceDrafts ??= {}
  prep.practiceDrafts[current.drill.key] = { answer, follow, ts }
}
