import { questions } from '../questions.js'
import { makeProbe, preparationGraph } from '../preparation.js'
import { canonical } from './training.js'
import { cleanCues } from './recall.js'
import { TAGS, QUESTIONNAIRE } from './library.js'
import { STATUSES, ROUNDS, END_REASONS } from './status.js'
import { TASK_VERSION } from './task.js'
import { hashText } from './resume.js'
import { postingUrl, validDay } from './personal.js'

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024
const FORMAT = 'JobAtlas'
const VERSION = 1
const bank = new Set(questions.map((q) => q.id))

function check(ok, field = '数据格式') {
  if (!ok) throw new Error('备份中的' + field + '无效，请检查文件。')
}
function record(obj) {
  check(obj && typeof obj === 'object' && Object.getPrototypeOf(obj) === Object.prototype)
  for (const key of Object.keys(obj)) check(!Object.hasOwn(Object.prototype, key))
  return obj
}
function shape(obj, required, optional = '') {
  record(obj)
  const names = required.split(' ')
  for (const key of names) check(Object.hasOwn(obj, key))
  const allowed = new Set([...names, ...optional.split(' ').filter(Boolean)])
  for (const key of Object.keys(obj)) check(allowed.has(key))
}
function text(value, max = 30000, empty = false) {
  check(
    typeof value === 'string' &&
      value.length <= max &&
      value.isWellFormed() &&
      !value.includes('\0') &&
      (empty || value.trim()),
    '文字',
  )
}
function id(value) {
  check(
    typeof value === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(value) &&
      !Object.hasOwn(Object.prototype, value),
    '编号',
  )
}
function time(value) {
  check(Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000, '时间')
}
function date(value) {
  check(validDay(value), '日期')
}
function list(values, min = 0, max = Infinity) {
  check(Array.isArray(values) && values.length >= min && values.length <= max, '列表')
  return values
}
function unique(rows, key) {
  const items = new Map()
  for (const row of list(rows)) {
    id(row?.[key])
    check(!items.has(row[key]), '重复编号')
    items.set(row[key], row)
  }
  return items
}
function validateResume(resume) {
  shape(resume, 'versionId versionName facts')
  id(resume.versionId)
  text(resume.versionName, 65)
  unique(list(resume.facts, 1, 30), 'id')
  for (const fact of resume.facts) {
    shape(fact, 'id title bullets', 'subtitle type')
    text(fact.title, 300)
    if ('subtitle' in fact) text(fact.subtitle, 300, true)
    if ('type' in fact) text(fact.type, 100, true)
    for (const line of list(fact.bullets, 1, 30)) text(line, 1000)
  }
}
function validateCard(card) {
  shape(card, 'grade ease interval reps lapses since due last first updated')
  check([1, 3, 5].includes(card.grade) && Number.isFinite(card.ease) && card.ease >= 1.3, '复习等级')
  for (const key of ['first', 'last', 'since', 'updated', 'reps', 'interval', 'lapses']) time(card[key])
  date(card.due)
}
function validateLibrary(lib) {
  shape(lib, 'v questionnaire stories answers cards practices tombstones updated')
  check(lib.v === 1, '答案库版本')
  list(lib.practices, 0, 0)
  time(lib.updated)
  for (const [key, answer] of Object.entries(record(lib.questionnaire))) {
    check(QUESTIONNAIRE.some((q) => q.id === key))
    shape(answer, 'text updated')
    text(answer.text, 30000, true)
    time(answer.updated)
  }
  unique(lib.stories, 'id')
  for (const story of lib.stories) {
    shape(story, 'id title situation task action result tags source missing updated', 'tag')
    for (const k of ['title', 'action', 'source']) text(story[k], 1000)
    for (const k of ['task', 'situation', 'result']) text(story[k], 1000, true)
    for (const t of list(story.tags, 0, 3)) check(TAGS.includes(t))
    if ('tag' in story) check(TAGS.includes(story.tag))
    for (const line of list(story.missing, 0, 3)) text(line)
    time(story.updated)
  }
  for (const [key, value] of Object.entries(record(lib.tombstones))) {
    id(key)
    time(value)
  }
  for (const [qid, answer] of Object.entries(record(lib.answers))) {
    check(bank.has(qid), '题库编号')
    shape(answer, 'text keyPoints storyIds gaps aiDraft updated')
    text(answer.text, 30000, true)
    for (const line of list(answer.keyPoints, 0, 3)) text(line)
    for (const line of list(answer.gaps, 0, 6)) text(line)
    list(answer.storyIds).forEach(id)
    check(typeof answer.aiDraft === 'boolean')
    time(answer.updated)
  }
  for (const [qid, card] of Object.entries(record(lib.cards))) {
    check(bank.has(qid), '复习题编号')
    validateCard(card)
  }
}
function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw Error('备份格式错误，请选择完整的 JobAtlas 备份文件。')
  }
}
// Old drafts may refer to a previous requirement or decision, but not to another resume.
function validateDrill(key, resume, historic = false) {
  text(key, 120000)
  // Older local versions used simple keys instead of structured identities.
  if (historic && !key.startsWith('[')) return id(key)
  const fields = list(parse(key), 10, 10)
  check(
    fields[6] === resume.versionId && Number.isSafeInteger(fields[2]) && fields[2] >= 0 && fields[2] < 30,
    '练习题关联',
  )
  for (const i of [0, 1, 3, 7, 8, 9]) text(fields[i])
  check(['pending', 'met', 'partial', 'gap'].includes(fields[4]))
  for (const k of list(fields[5], 0, 30))
    check(
      resume.facts.some((f) => f.id === k),
      '练习题依据',
    )
}
function validateProbe(probe, facts, key) {
  shape(probe, 'line anchor kind quote text intent', 'answer factId')
  if ('answer' in probe) text(probe.answer, 4000, true)
  if ('factId' in probe) check(key === probe.factId)
  check(Number.isInteger(probe.line) && probe.line >= 0, '原文行号')
  text(probe.anchor, 80)
  text(probe.quote, 240)
  text(probe.kind, 20)
  const fact =
    key === undefined
      ? facts.find((f) => f.bullets[probe.line]?.includes(probe.quote))
      : facts.find((_, i) => key === 'f' + i)
  check(fact, '原文关联')
  const original = makeProbe(fact, probe)
  check(
    ['text', 'quote', 'intent'].every((k) => original[k] === probe[k]),
    '摘录依据',
  )
}
function validatePrep(prep, resume, count) {
  shape(prep, 'notes library', 'confirmations practiceDrafts probes practiceLinks')
  validateLibrary(prep.library)
  const facts = resume.facts
  for (const [i, choice] of Object.entries(record(prep.notes))) {
    check(String(Number(i)) === i && Number.isInteger(+i) && +i >= 0 && +i < count, '要求编号')
    check(choice === 'gap' || facts.some((f) => f.id === choice), '已核对经历')
  }
  if ('practiceDrafts' in prep) {
    for (const [key, draft] of Object.entries(record(prep.practiceDrafts))) {
      validateDrill(key, resume)
      shape(draft, 'answer follow ts')
      text(draft.answer, 4000, true)
      text(draft.follow, 4000, true)
      check(draft.answer.trim() || draft.follow.trim(), '练习草稿')
      time(draft.ts)
    }
  }
  if ('confirmations' in prep) {
    for (const [key, value] of Object.entries(record(prep.confirmations))) {
      text(key, 30000)
      text(value, 1000)
    }
  }
  if ('probes' in prep) {
    for (const [key, probe] of Object.entries(record(prep.probes))) validateProbe(probe, facts, key)
  }
  if ('practiceLinks' in prep) {
    for (const [key, value] of Object.entries(record(prep.practiceLinks))) {
      check(
        facts.some((_, i) => key === 'f' + i) &&
          typeof value === 'string' &&
          value.startsWith('q-') &&
          bank.has(value.slice(2)),
        '关联练习',
      )
    }
  }
}
function validateApplication(job, resumes) {
  shape(
    job,
    'id company position status updated history jd prep task',
    'key url city type batch jobId date deadline note round endReason locked industry example',
  )
  text(job.company, 300)
  text(job.position, 300)
  for (const k of ['key', 'city', 'type', 'batch', 'jobId', 'note', 'industry'])
    if (k in job) text(job[k], 8000, true)
  if ('url' in job) {
    text(job.url, 2048, true)
    postingUrl(job.url)
  }
  if ('example' in job) check(typeof job.example === 'boolean')
  if ('locked' in job) list(job.locked, 0, 0)
  for (const k of ['date', 'deadline']) if (k in job && job[k] !== '') date(job[k])
  if ('round' in job) check(['', ...ROUNDS].includes(job.round))
  if ('endReason' in job) check(['', ...END_REASONS].includes(job.endReason))
  time(job.updated)
  check(STATUSES.includes(job.status), '投递状态')
  let previous
  for (const item of list(job.history, 1, 50)) {
    shape(item, 'ts from to source', 'round note prevDate prevEndReason')
    time(item.ts)
    check((item.from === null || STATUSES.includes(item.from)) && STATUSES.includes(item.to), '投递历史')
    if (previous) check(item.from === previous.to && item.ts > previous.ts, '投递历史顺序')
    previous = item
    text(item.source, 50)
    if ('round' in item) check(ROUNDS.includes(item.round))
    if ('note' in item) text(item.note, 8000, true)
    if ('prevDate' in item && item.prevDate !== '') date(item.prevDate)
    if ('prevEndReason' in item) check(['', ...END_REASONS].includes(item.prevEndReason))
  }
  check(job.history.at(-1).to === job.status, '最后一次投递状态')
  const { jd, task, prep } = job
  shape(jd, 'title city deadline requirements responsibilities rawText extractedAt source')
  for (const k of ['title', 'city', 'deadline', 'source']) text(jd[k], 1000, true)
  for (const k of ['requirements', 'responsibilities']) list(jd[k], 0, 0)
  time(jd.extractedAt)
  text(jd.rawText, 8000)
  const count = jd.rawText.split('\n').filter((s) => s.trim()).length
  check(count > 0 && count <= 30, '岗位要求数量')
  shape(task, 'v source prep createdAt resume', 'submitted')
  shape(task.source, 'kind')
  check(task.v === TASK_VERSION && task.source.kind === 'paste' && task.prep === 'preparing', '求职任务')
  time(task.createdAt)
  const bound = task.resume
  shape(bound, 'versionId versionName boundAt snapshot')
  time(bound.boundAt)
  const expected = resumes.get(bound.versionId)
  check(expected && bound.versionName === expected.versionName, '简历版本')
  validateResume(bound.snapshot)
  check(canonical(bound.snapshot) === canonical(expected), '绑定简历')
  if ('submitted' in task) {
    const frozen = task.submitted
    shape(frozen, 'at profileUpdated matched versionId versionName snapshot')
    time(frozen.at)
    validateResume(frozen.snapshot)
    check(
      frozen.matched === true &&
        frozen.profileUpdated === bound.boundAt &&
        frozen.versionId === bound.versionId &&
        frozen.versionName === bound.versionName &&
        canonical(frozen.snapshot) === canonical(expected),
      '投递副本',
    )
  } else
    check(
      job.history.every((item) => ['待投递', '已结束'].includes(item.to)),
      '投递副本',
    )
  for (const [version, data] of Object.entries(record(prep))) {
    check(resumes.has(version), '准备资料版本')
    validatePrep(data, resumes.get(version), count)
  }
  check(Object.hasOwn(prep, bound.versionId), '当前准备资料')
}
function validateSession(entry, jobs, resumes) {
  shape(
    entry,
    'key job version name question answer history ts',
    'roleKey topic hints probe qid stamp cues recallCard',
  )
  const job = jobs.get(entry.job)
  const resume = resumes.get(entry.version)
  check(
    job && resume && Object.hasOwn(job.prep, entry.version) && entry.name === resume.versionName,
    '作答归属',
  )
  text(entry.question)
  text(entry.answer, 4000)
  time(entry.ts)
  for (const turn of list(entry.history)) {
    shape(turn, 'question answer')
    text(turn.question)
    text(turn.answer, 4000)
  }
  check(['probe', 'roleKey', 'qid'].filter((k) => k in entry).length === 1, '作答类型')
  if ('roleKey' in entry) validateDrill(entry.roleKey, resume, true)
  else if ('probe' in entry) validateProbe(entry.probe, resume.facts, entry.probe?.factId)
  else check(bank.has(entry.qid), '练习题编号')
  if ('stamp' in entry) text(entry.stamp, 128)
  if ('topic' in entry) text(entry.topic)
  for (const k of ['hints', 'cues']) if (k in entry) cleanCues(list(entry[k], 0, 3))
  if ('recallCard' in entry) validateCard(entry.recallCard)
}
function validateState(state) {
  shape(state, 'apps resumes sessions current')
  const jobs = unique(state.apps, 'id')
  const resumes = unique(state.resumes, 'versionId')
  check(jobs.size ? jobs.has(state.current) : state.current === null, '当前岗位')
  for (const resume of resumes.values()) validateResume(resume)
  for (const job of jobs.values()) validateApplication(job, resumes)
  const sessions = unique(state.sessions, 'key')
  const byJob = new Map()
  for (const entry of sessions.values()) {
    validateSession(entry, jobs, resumes)
    if (!byJob.has(entry.job)) byJob.set(entry.job, [])
    byJob.get(entry.job).push(entry)
  }
  // Exercise the same links as the UI before the caller can replace existing data.
  for (const job of jobs.values()) preparationGraph(job, byJob.get(job.id))
  return state
}
function size(value) {
  if (
    typeof value !== 'string' ||
    value.length > MAX_BACKUP_BYTES ||
    new TextEncoder().encode(value).byteLength > MAX_BACKUP_BYTES
  ) {
    throw Error('请选择 20 MB 以内的 JobAtlas 备份文件。')
  }
}
export function exportBackup(state) {
  const data = JSON.stringify(validateState(state))
  // Detect accidental edits in transit. This is not a signature or encryption.
  const result = JSON.stringify({ format: FORMAT, version: VERSION, checksum: hashText(data), state })
  size(result)
  return result
}
export function readBackup(value) {
  size(value)
  const backup = parse(value)
  shape(backup, 'format version checksum state')
  if (backup.format !== FORMAT || backup.version !== VERSION) throw Error('请选择 JobAtlas 第 1 版备份文件。')
  check(backup.checksum === hashText(JSON.stringify(backup.state)), '校验值')
  return validateState(backup.state)
}
