import { findTask, jdText, setJD, taskFromJD } from './task.js'
import { nextApplicationUpdated } from './status.js'
import { isExample } from '../workspace.js'

export const emptyWorkspace = () => ({ apps: [], resumes: [], sessions: [], current: null })

export function postingUrl(value) {
  const address = (value ?? '').trim()
  if (!address) return ''
  if (!/^https?:\/\/[^/\\\s]/i.test(address) || /[\s\\]/.test(address) || !URL.canParse(address))
    throw Error('请填写包含 https:// 或 http:// 的完整岗位链接。')
  const url = new URL(address)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.href.length > 2048)
    throw Error('岗位链接只支持不含登录信息的 HTTP 或 HTTPS 地址。')
  return url.href
}

export function validDay(s) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !s.startsWith('0000') &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  )
}

export function validatePosting(fields) {
  if (fields.deadline && !validDay(fields.deadline)) throw Error('请填写有效的投递截止日。')
  const url = postingUrl(fields.url)
  const lines = fields.jdText
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!lines.length || lines.length > 30 || fields.jdText.length > 8000)
    throw Error('请填写 1 至 30 条岗位要求，每行一条，总长不超过 8000 字。')
  if (!fields.company.trim() || !fields.position.trim()) throw Error('请填写公司和岗位名称。')
  return { ...fields, url }
}

// Submitting freezes the target as well as the attached resume. Tracking fields remain editable.
export function editApplication(s, id, changes) {
  const job = s.apps.find((a) => a.id === id)
  if (!job || isExample(job)) throw Error('请选择个人申请。')
  const old = jdText(job)
  const fields = validatePosting({
    company: job.company,
    position: job.position,
    jdText: old,
    city: job.city,
    deadline: job.deadline,
    url: job.url,
    ...changes,
  })
  const now = Date.now()
  const updated = taskFromJD(fields, { now })
  const changed =
    updated.position !== job.position || updated.company !== job.company || fields.jdText !== old
  if (changed && job.task.submitted) throw Error('已投递的岗位保留原始要求。')
  if (
    findTask(
      s.apps.filter((x) => x !== job && !isExample(x)),
      { ...fields, kind: 'pos' },
    )
  )
    throw Error('该岗位已在看板中。')
  if (changed) {
    for (const prep of Object.values(job.prep)) {
      if (!changes.dropDrafts && Object.keys(prep.practiceDrafts ?? {}).length)
        throw Error('该申请还有练习草稿。请先完成练习或清空草稿，再修改岗位和要求。')
    }
    for (const prep of Object.values(job.prep)) {
      prep.notes = {}
      delete prep.practiceDrafts
      delete prep.practiceLinks
    }
    setJD(job, fields.jdText, { now })
  } else job.updated = nextApplicationUpdated(job.updated)
  for (const k of ['position', 'company', 'city', 'deadline', 'url', 'jobId']) job[k] = updated[k]
  job.note = (fields.note ?? job.note).trim()
}

export function removeApplication(s, id) {
  const job = s.apps.find((a) => a.id === id)
  if (!job || isExample(job)) throw Error('请选择个人申请。')
  s.apps = s.apps.filter((a) => a.id !== id)
  s.sessions = s.sessions.filter((entry) => entry.job !== id)
  if (s.current === id) s.current = (s.apps.find((a) => !isExample(a)) ?? s.apps[0])?.id ?? null
}

export function removeResume(s, id) {
  if (s.apps.some((a) => a.task.resume.versionId === id || a.task.submitted?.versionId === id || a.prep[id]))
    throw Error('这个版本仍与岗位或练习关联，请先处理相应申请。')
  if (!s.resumes.some((v) => v.versionId === id)) throw Error('简历版本不存在。')
  s.resumes = s.resumes.filter((v) => v.versionId !== id)
}
