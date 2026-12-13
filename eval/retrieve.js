import { addJob, matches } from '../src/workspace.js'

// Keep reference labels outside the search input. Each run uses an empty workspace.
export function retrieve({ position, facts, requirements }) {
  const resume = {
    versionId: 'offline-eval',
    versionName: position + ' · 虚构简历',
    facts: facts.map(({ id, title, text }) => ({ id: 'eval-' + id, title, subtitle: '', bullets: [text] })),
  }
  const jdText = requirements.map((r) => r.text).join('\n')
  const job = addJob({ apps: [] }, { company: '评估样本', position, jdText }, resume)
  const result = matches(job)
  if (result.summary || result.requirements.length !== requirements.length)
    throw Error('样本被错误计分或缺少要求。')
  return result.requirements.map((item, i) => {
    const id = item.sourceIds[0]
    const first = id === undefined ? null : facts.find((f) => 'eval-' + f.id === id)
    if (first === undefined || item.text !== requirements[i].text || item.status !== 'pending')
      throw Error('出现未知引用、要求错位或未经核对的结论。')
    return { position, ...requirements[i], first: first?.id ?? null, candidate: first, status: item.status }
  })
}
