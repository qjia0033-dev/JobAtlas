import { addJob, matches } from '../src/workspace.js'
import { ragTokens, rankLexicalDocuments } from '../src/core/search.js'

// The previous release searched each requirement against one title and its
// bullet points. Keep this replay isolated from the workspace.
function previousSearch(text, documents) {
  const terms = new Set(ragTokens(text))
  return rankLexicalDocuments(text, documents, 3).map(({ id, text, score }) => ({
    id,
    score,
    terms: [...new Set(ragTokens(text).filter((word) => terms.has(word)))],
  }))
}

// Only the resume text, identifiers and the requirement text enter either
// ranking. Apply reference labels after both runs, on a fresh workspace.
export function retrieve({ position, facts, requirements }, { baseline = false } = {}) {
  const resume = {
    versionId: 'offline-eval',
    versionName: position + ' · 虚构简历',
    facts: facts.map(({ id, title, text }) => ({ id: 'eval-' + id, title, subtitle: '', bullets: [text] })),
  }
  const sources = new Map(resume.facts.map((f, i) => [f.id, facts[i]]))
  const documents = resume.facts.map((f) => ({ id: f.id, text: [f.title, ...f.bullets].join('\n') }))
  const jdText = requirements.map((r) => r.text).join('\n')
  const job = addJob({ apps: [] }, { company: '评估样本', position, jdText }, resume)
  const result = matches(job)
  if (result.summary || result.requirements.length !== requirements.length)
    throw Error('样本被错误计分或缺少要求。')
  const ranking = (hits) => {
    const ranked = hits.map(({ id, score, terms }) => {
      const fact = sources.get(id)
      if (!fact || !(score > 0) || !terms.length) throw Error('检索结果缺少原文、得分或匹配词。')
      return { ...fact, score, terms }
    })
    const candidate = hits.length ? sources.get(hits[0].id) : null
    return { first: candidate?.id ?? null, candidate, ranked }
  }
  return result.requirements.map((item, i) => {
    if (
      item.text !== requirements[i].text ||
      item.status !== 'pending' ||
      item.sourceIds.length !== Math.min(1, item.candidates.length) ||
      item.sourceIds[0] !== item.candidates[0]?.id
    )
      throw Error('出现要求错位、引用不一致或未经核对的结论。')
    const previous = ranking(previousSearch(item.text, documents))
    const current = ranking(item.candidates)
    return { position, ...requirements[i], ...(baseline ? previous : current), baseline: previous, status: item.status }
  })
}
