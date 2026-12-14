import { questions } from '../questions.js'
import { source } from '../workspace.js'
import { dayKey, isDue } from './review.js'
import { practiceIdentity } from './practice-identity.js'

const bank = new Map(questions.map((q) => [q.id, q]))
const hasText = (s) => typeof s === 'string' && s.trim().length > 0

export function cleanCues(list) {
  if (!Array.isArray(list)) throw new TypeError('记忆点必须是列表。')
  const unique = new Set()
  for (const value of list) {
    if (typeof value !== 'string' || !value.isWellFormed() || value.includes('\0'))
      throw new TypeError('记忆点必须是有效文字。')
    const cue = value.trim()
    if (!cue) continue
    if (Array.from(cue).length > 24) throw new RangeError('每个记忆点最多 24 个字符。')
    unique.add(cue)
    if (unique.size > 3) throw new RangeError('每道题最多保留 3 个记忆点。')
  }
  return [...unique]
}

function questionKey(entry) {
  if (hasText(entry.roleKey)) return JSON.stringify(['role', practiceIdentity(entry.roleKey)])
  if (entry.probe) {
    const { factId, line, quote } = entry.probe
    if (!hasText(quote) || !hasText(entry.question)) throw new Error('追问记录缺少引文或题面。')
    // 早期记录只有原句、行号和题面。新记录还用经历编号区分引用相同原句的两个项目。
    return JSON.stringify(['probe', factId, line, quote, entry.question])
  }
  if (!bank.has(entry.qid)) throw new Error('练习题编号无效。')
  return JSON.stringify(['bank', entry.qid])
}

function recallHints(entry, question, topic) {
  // 本人主动清空后不再展示默认提示。答案、追问回复和简历正文均不用于生成提示。
  if (entry.cues !== undefined) return cleanCues(entry.cues)
  if (entry.hints !== undefined) {
    const hints = cleanCues(entry.hints)
    if (hints.length) return hints
  }
  if (entry.probe) {
    const { anchor, intent } = entry.probe
    if (hasText(anchor) && Array.from(anchor.trim()).length <= 24) return cleanCues([anchor])
    return cleanCues([hasText(intent) ? intent : '原文追问'])
  }
  if (question) return cleanCues(question.tags)
  return cleanCues([Array.from(topic).length <= 24 ? topic : '岗位专题'])
}

export function recallItems(sessions, job) {
  const { versionId } = source(job)
  const today = dayKey()
  const grouped = new Map()
  for (const entry of sessions) {
    if (entry.job !== job.id || entry.version !== versionId || !hasText(entry.answer)) continue
    if (!Number.isFinite(entry.ts)) throw new Error('练习记录缺少有效的作答时间。')
    const key = questionKey(entry)
    const current = grouped.get(key)
    if (!current) grouped.set(key, { entry, count: 1 })
    else {
      current.count++
      if (entry.ts > current.entry.ts) current.entry = entry
    }
  }
  return [...grouped.values()]
    .map(({ entry, count }) => {
      const question = entry.roleKey || entry.probe ? undefined : bank.get(entry.qid)
      const topic = hasText(entry.topic)
        ? entry.topic.trim()
        : (question?.category ?? (entry.probe ? '原文追问' : '岗位专题'))
      const card = entry.recallCard
      return { entry, count, cues: recallHints(entry, question, topic), card, due: isDue(card, today), topic }
    })
    .sort((a, b) => Number(b.due) - Number(a.due) || b.entry.ts - a.entry.ts)
}

const grades = new Map([
  [5, 'known'],
  [3, 'fuzzy'],
  [1, 'forgot'],
])

export function memoryNetwork(list) {
  const points = new Map()
  const edges = []
  const nodes = list.map(({ entry, topic, count, card, cues }, index) => {
    const id = 'q' + index
    const kind = card?.grade == null ? 'fresh' : grades.get(card.grade)
    if (!kind) throw new TypeError('复习等级无效。')
    const seen = new Set()
    for (const [cueIndex, text] of cues.entries()) {
      if (seen.has(text)) continue
      seen.add(text)
      // 同一记忆点只保留首次出现的位置，方便点击后定位回原题。
      let point = points.get(text)
      if (!point) {
        point = { id: 'c' + points.size, kind: 'cue', label: text, title: text, weight: 0, index, cueIndex }
        points.set(text, point)
      }
      point.weight++
      edges.push({ a: id, b: point.id })
    }
    return { id, kind, label: topic, title: entry.question, weight: count, index }
  })
  return { nodes: [...nodes, ...points.values()], edges }
}
