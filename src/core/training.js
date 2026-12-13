export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + canonical(value[key]))
        .join(',') +
      '}'
    )
  return JSON.stringify(value)
}
const encoder = new TextEncoder()

export async function digest(text) {
  const bytes = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(text)))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
import contract from './interview-training-contract.json' with { type: 'json' }
export const TRAINING_VERSION = contract.version
export const TRAINING_PROMPTS = {
  reference: contract.referenceSystem,
  coach: contract.coachSystem,
}
const L = contract.limits
const fail = (message) => {
  throw new TypeError(message)
}
function keys(value, expected) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== [...expected].sort().join(',')
  )
    fail('训练数据字段无效。')
}
function string(value, max, { empty = false } = {}) {
  if (typeof value !== 'string' || !value.isWellFormed() || value.length > max || (!empty && !value.trim()))
    fail('训练文字为空、过长或无效。')
  return value
}
function list(value, max, min = 0) {
  if (!Array.isArray(value) || value.length < min || value.length > max) fail('训练列表数量无效。')
  return value
}
export function validateTrainingContext(value) {
  keys(value, ['question', 'target', 'source', 'history'])
  keys(value.question, ['id', 'text'])
  string(value.question.id, 100)
  string(value.question.text, L.question)
  keys(value.target, ['company', 'role', 'jd'])
  string(value.target.company, 300, { empty: true })
  string(value.target.role, 300, { empty: true })
  string(value.target.jd, L.jd, { empty: true })
  keys(value.source, ['versionId', 'facts'])
  string(value.source.versionId, 100)
  const ids = new Set()
  for (const fact of list(value.source.facts, L.facts, 1)) {
    keys(fact, ['id', 'title', 'subtitle', 'bullets'])
    string(fact.id, 100)
    if (ids.has(fact.id)) fail('训练事实编号重复。')
    ids.add(fact.id)
    string(fact.title, 300)
    string(fact.subtitle, 300, { empty: true })
    for (const bullet of list(fact.bullets, L.bullets)) string(bullet, L.bullet, { empty: true })
  }
  for (const turn of list(value.history, L.history)) {
    keys(turn, ['question', 'answer'])
    string(turn.question, L.question)
    string(turn.answer, L.userAnswer)
  }
  return value
}
export async function trainingContextKey(value) {
  validateTrainingContext(value)
  return digest(canonical({ version: TRAINING_VERSION, context: value }))
}
function evidence(context, factId, quote) {
  const fact = context.source.facts.find((row) => row.id === factId)
  string(quote, 1000)
  if (!fact || ![fact.title, fact.subtitle, ...fact.bullets].some((text) => text.includes(quote)))
    fail('训练模型引用了不存在的简历原文。')
}
function shortAnswer(text) {
  string(text, L.answerMax)
  if ([...text].length < L.answerMin) fail('参考回答过短。')
}
export function validateTrainingReference(value, context) {
  validateTrainingContext(context)
  keys(value, ['answer', 'points'])
  shortAnswer(value.answer)
  const ids = new Set()
  for (const point of list(value.points, L.items, 1)) {
    keys(point, ['id', 'text', 'factId', 'quote'])
    string(point.id, 20)
    if (ids.has(point.id)) fail('训练关键点编号重复。')
    ids.add(point.id)
    string(point.text, 300)
    evidence(context, point.factId, point.quote)
  }
  return value
}
export function validateTrainingCoach(value, { context, reference, answer }) {
  validateTrainingReference(reference, context)
  string(answer, L.userAnswer)
  keys(value, ['score', 'good', 'missing', 'corrections', 'rewrite', 'followUp'])
  if (!Number.isInteger(value.score) || value.score < 0 || value.score > 100) fail('训练评分无效。')
  for (const good of list(value.good, L.items)) {
    keys(good, ['text', 'evidence'])
    string(good.text, 300)
    string(good.evidence, 1000)
    if (!answer.includes(good.evidence)) fail('优点没有引用本次作答。')
  }
  const points = new Set(reference.points.map((row) => row.id)),
    missing = new Set()
  for (const item of list(value.missing, L.items)) {
    keys(item, ['pointId', 'reason'])
    if (!points.has(item.pointId) || missing.has(item.pointId)) fail('遗漏点不属于当前参考答案或重复。')
    missing.add(item.pointId)
    string(item.reason, 300)
  }
  for (const item of list(value.corrections, L.items)) {
    keys(item, ['quote', 'kind', 'reason', 'factId', 'sourceQuote'])
    string(item.quote, 1000)
    string(item.reason, 500)
    if (!answer.includes(item.quote) || !['conflict', 'unverified', 'expression'].includes(item.kind))
      fail('纠正内容没有引用当前作答或类型无效。')
    if (item.factId === null) {
      if (item.kind === 'conflict' || item.sourceQuote !== '') fail('确定冲突必须引用简历事实。')
    } else evidence(context, item.factId, item.sourceQuote)
  }
  shortAnswer(value.rewrite)
  string(value.followUp, 160)
  return value
}
