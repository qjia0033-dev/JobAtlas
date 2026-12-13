export const FACT_QUESTION_VERSION = 'fact-question-1'
export const FACT_QUESTION_INTENTS = ['职责', '方法', '取舍', '验证']
const MAX_QUESTION_LENGTH = 160
const kinds = new Set(['项目', '职责', '数字', '技术', '结果'])
const intentForKind = { 项目: '职责', 职责: '方法', 数字: '验证', 技术: '取舍', 结果: '验证' }
const validString = (value, min, max) =>
  typeof value === 'string' &&
  value.length >= min &&
  value.length <= max &&
  value === value.trim() &&
  value.isWellFormed() &&
  !value.includes('\0')
const exactKeys = (value, keys) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key))

export function factQuestionIntent(kind) {
  if (!kinds.has(kind)) throw new Error('事实类型无效')
  return intentForKind[kind]
}

// 逐条验证原文和出处。拒绝的行不改写，回调只收到原因，清单中没有可用事实时抛错。
export function validatePreparationFacts(value, input, sources, options = {}) {
  const onDropped = typeof options.onDropped === 'function' ? options.onDropped : null
  if (
    !exactKeys(value, ['facts']) ||
    !Array.isArray(value.facts) ||
    !value.facts.length ||
    value.facts.length > 24
  )
    throw new Error('简历事实清单无效')
  const sourceMap = new Map(sources.filter((row) => row.id.startsWith('R')).map((row) => [row.id, row.text]))
  const quotes = new Set()
  const facts = []
  value.facts.forEach((row, index) => {
    // 每条事实按原位置编号，拒绝单条时不改变其他事实的编号。
    const reason = factProblem(row, index, kinds, sourceMap, input, quotes)
    if (reason) {
      onDropped?.(`facts[${index}]: ${reason}`)
      return
    }
    quotes.add(row.quote)
    facts.push({ ...row, text: row.quote })
  })
  if (!facts.length) throw new Error('简历事实的编号、原文或出处无效')
  return facts
}

function factProblem(row, index, kinds, sourceMap, input, quotes) {
  if (!exactKeys(row, ['id', 'kind', 'sourceId', 'quote', 'anchor']))
    return '字段集合不是 id/kind/sourceId/quote/anchor'
  if (row.id !== `F${index + 1}`) return '编号未按 F1、F2 顺序'
  if (!kinds.has(row.kind)) return 'kind 不在允许的类型里'
  if (!validString(row.quote, 8, 240)) return 'quote 不是 8-240 字的规整文字'
  if (!validString(row.anchor, 2, 80)) return 'anchor 不是 2-80 字的规整文字'
  if (!row.quote.includes(row.anchor)) return 'anchor 不在 quote 里'
  if (!sourceMap.get(row.sourceId)?.includes(row.quote)) return 'quote 不是所给 sourceId 原文块的逐字子串'
  if (!input.resume.includes(row.quote)) return 'quote 不是简历原文的逐字子串'
  if (quotes.has(row.quote)) return 'quote 与前面某条重复'
  return null
}

export function factQuestionInput(fact) {
  if (
    !fact ||
    !/^F[1-9]\d*$/.test(fact.id) ||
    !kinds.has(fact.kind) ||
    !validString(fact.quote, 8, 240) ||
    !validString(fact.anchor, 2, 80) ||
    !fact.quote.includes(fact.anchor)
  )
    throw new Error('出题事实无效')
  return { factId: fact.id, anchor: fact.anchor, fact: fact.quote, intent: factQuestionIntent(fact.kind) }
}

export function validateFactQuestion(value, input) {
  if (
    !exactKeys(value, ['factId', 'anchor', 'q']) ||
    value.factId !== input.factId ||
    value.anchor !== input.anchor ||
    !validString(value.q, 8, MAX_QUESTION_LENGTH) ||
    !value.q.includes(input.anchor) ||
    !/[？?]$/.test(value.q)
  )
    throw new Error('候选题未绑定指定事实或问题格式无效')
  const knownNumbers = new Set(input.fact.match(/\d+(?:\.\d+)?/g) || [])
  if ((value.q.match(/\d+(?:\.\d+)?/g) || []).some((number) => !knownNumbers.has(number)))
    throw new Error('候选题包含事实以外的数字')
  return { factId: value.factId, anchor: value.anchor, q: value.q }
}
