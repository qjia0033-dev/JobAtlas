import * as C from './library.js'
import { dimensionsOf } from './interview-rubric.js'
import { questions } from '../questions.js'
export function pickQuestions(
  { jd, position, company, industryKey, n = 5 },
  excluded = new Set(),
  library = C.emptyInterview(),
) {
  const all = questions.filter((q) => q && q.id && q.text)
  const query = C.tokenize([jd, position, company].filter(Boolean).join('\n'))
  const index = C.bm25Index(all.map((q) => C.tokenize(C.queryText(q))))
  const scored = all.map((q, i) => {
    const dims = dimensionsOf(q)
    const lex = C.bm25(index, i, query)
    const ind = industryKey && (q.industries || []).includes(industryKey) ? 2 : 0
    const hasAnswer = C.hasAnswer(library, q.id)
    return { q, dims, score: ind + lex - (hasAnswer ? 0.25 : 0) }
  })
  const byDim = new Set()
  const out = []
  // 先按分数取，同时保证尽量覆盖不同维度；题目不足就按分数补
  const sorted = scored.filter((item) => !excluded.has(item.q.id)).sort((a, b) => b.score - a.score)
  for (const item of sorted) {
    if (out.length >= n) break
    if (item.dims.some((d) => !byDim.has(d))) {
      out.push(item)
      for (const dimension of item.dims) byDim.add(dimension)
    }
  }
  for (const item of sorted) {
    if (out.length >= n) break
    if (!out.includes(item)) out.push(item)
  }
  return out.slice(0, n).map((item) => item.q)
}
