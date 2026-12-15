import { bm25, bm25Index } from './library.js'

// Keep Han bigrams inside a single run. A line break, punctuation, or a change
// of script separates runs. Other words retain technical suffixes (C++, C#).
export function resumeTerms(text) {
  if (typeof text !== 'string') throw new TypeError('检索内容必须是文字。')
  const terms = []
  const runs = text.normalize('NFKC').split(/(\p{Script=Han}+)/u)
  for (const [i, run] of runs.entries()) {
    if (i % 2 === 1) {
      const chars = Array.from(run)
      for (let j = 1; j < chars.length; j++) terms.push(chars[j - 1] + chars[j])
    } else {
      for (const [word] of run.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}_]*(?:\.[\p{L}\p{N}\p{M}_]+)*[+#]*/gu)) {
        if (/\p{L}/u.test(word)) terms.push(word)
      }
    }
  }
  return terms
}

// A single index per resume snapshot. No labels, practice answers, other jobs
// or feedback enter the index. Keep the original spelling for the interface.
export function resumeIndex(facts) {
  if (!Array.isArray(facts) || !facts.length || facts.length > 30)
    throw new TypeError('检索需要一份含 1 至 30 段经历的简历。')
  const ids = new Set()
  const valid = (value) => typeof value === 'string' && value.trim().length
  const rows = facts.map(({ id, title, bullets }) => {
    if (!valid(id) || ids.has(id) || !valid(title) || !Array.isArray(bullets) || !bullets.length || !bullets.every(valid))
      throw new TypeError('经历编号重复或原文缺失。')
    ids.add(id)
    const text = bullets.join('\n')
    const terms = resumeTerms(title + '\n' + text)
    return { id, title, text, terms }
  })
  const lower = (word) => word.toLowerCase()
  const index = bm25Index(rows.map(({ terms }) => terms.map(lower)))
  return (query, limit = 3) => {
    if (!valid(query) || !Number.isSafeInteger(limit) || limit < 1 || limit > 30)
      throw new TypeError('请提供检索词和有效的结果数量。')
    const queryTerms = new Set(resumeTerms(query).map(lower))
    const ranked = []
    for (const [i, row] of rows.entries()) {
      const score = bm25(index, i, queryTerms)
      if (!score) continue
      const shared = new Map()
      for (const term of row.terms) {
        const key = lower(term)
        if (queryTerms.has(key) && !shared.has(key)) shared.set(key, term)
      }
      ranked.push({ ...row, score, terms: [...shared.values()] })
    }
    // Stable sort preserves the order of the facts when scores tie.
    return ranked.sort((a, b) => b.score - a.score).slice(0, limit)
  }
}
