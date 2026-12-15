// Each positive requirement has exactly one annotated source. Empty retrieval
// contributes zero to recall and reciprocal rank and is not an unrelated hit.
export function summarize(rows, { baseline = false } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw new TypeError('评测样本不能为空。')
  const m = {
    total: rows.length,
    positive: 0, negative: 0, top1: 0, top3: 0, mrr3: 0,
    wrong: 0, empty: 0, extra: 0, singleHan: 0, pending: 0,
  }
  let reciprocal = 0
  for (const row of rows) {
    const { first, ranked } = baseline ? row.baseline : row
    if (row.status === 'pending') m.pending++
    if (first !== null && ranked[0].terms.every((t) => /^\p{Script=Han}$/u.test(t))) m.singleHan++
    if (row.factId === null) {
      m.negative++
      if (first !== null) m.extra++
      continue
    }
    if (typeof row.factId !== 'string' || !row.factId.length) throw new TypeError('缺少参考经历编号。')
    m.positive++
    if (first === row.factId) m.top1++
    else if (first === null) m.empty++
    else m.wrong++
    const i = ranked.findIndex((x) => x.id === row.factId)
    if (i >= 0 && i < 3) {
      m.top3++
      reciprocal += 1 / (i + 1)
    }
  }
  m.mrr3 = m.positive === 0 ? null : reciprocal / m.positive
  return m
}
