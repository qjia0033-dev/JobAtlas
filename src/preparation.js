import { roleQuestion } from './core/role-questions.js'
import { latestRoleAnswers, practiceIdentity } from './core/practice-identity.js'
import { matches, preparation, source, getFixture } from './workspace.js'
import { jdText } from './core/task.js'
import { expandRelationships, validateRelationshipGraph } from './core/relationships.js'
import { rankLexicalDocuments } from './core/search.js'
import { groupQuestions } from './core/preparation-bank.js'
import { validatePreparationFacts, factQuestionInput, validateFactQuestion } from './core/fact-questions.js'
import { preparationGaps, confirmedDetails, stripContacts } from './core/prep-kit.js'
import { storyText } from './core/library.js'
import { questions } from './questions.js'

// Literal selections in the fictional fixture. Imported resumes have no preselected passage.
const samples = {
  kb: { kind: '数字', line: 0, anchor: '200 条历史工单' },
  discovery: { kind: '数字', line: 0, anchor: '8 位客服' },
  'refund-flow': { kind: '职责', line: 0, anchor: '反馈错误' },
  funnel: { kind: '数字', line: 2, anchor: '12 座展柜' },
  store: { kind: '职责', line: 0, anchor: '断电演练' },
  research: { kind: '项目', line: 0, anchor: '参与恒温库搬迁' },
}
const prompts = {
  职责: '你具体承担了哪些工作？',
  方法: '你是怎么做的，遇到了什么困难？',
  取舍: '为什么这样选？你还考虑过哪些方案？',
  验证: '你是怎么验证的？这些数据能说明什么？',
}
export function makeProbe(fact, { line, kind, anchor }) {
  if (!Number.isInteger(line) || !fact.bullets[line] || typeof anchor !== 'string' || !anchor.trim())
    throw Error('请从简历中选择原文。')
  const text = fact.bullets[line]
  if (!text.includes(anchor) || anchor.trim().length < 2 || anchor.length > 80)
    throw Error('请逐字选取原句中的 2 至 80 个字符。')
  // A literal substring can still drop a leading digit or part of a decimal.
  const numbers = [...text.matchAll(/[+-]?\d+(?:,\d{3})*(?:\.\d+)?%?/g)]
  const boundaryOk = (i) => numbers.every((n) => !(i > n.index && i < n.index + n[0].length))
  let offset = text.indexOf(anchor)
  while (offset >= 0 && (!boundaryOk(offset) || !boundaryOk(offset + anchor.length)))
    offset = text.indexOf(anchor, offset + 1)
  if (offset === -1) throw Error('请保留完整数字和单位，不要截取数字的一部分。')
  // Use a literal extract for a long line. Never change a source character or split a surrogate pair.
  if (text.length > 240) {
    if (anchor.length < 8) throw Error('长段落请选取至少 8 个字符作为引文。')
  }
  const quote = text.length > 240 ? anchor : text.trim()
  if (quote.length < 8) throw Error('原文太短，请选择至少 8 个字符的经历。')
  const [record] = validatePreparationFacts(
    { facts: [{ id: 'F1', kind, quote, anchor, sourceId: 'R1' }] },
    { resume: text },
    [{ id: 'R1', text }],
    {
      onDropped() {
        throw Error('引文与简历不一致，请重新选择。')
      },
    },
  )
  const input = factQuestionInput(record)
  const q = `你提到「${input.anchor}」，${prompts[input.intent]}`
  validateFactQuestion({ factId: input.factId, anchor: input.anchor, q }, input)
  return { text: q, line, kind, anchor, quote, intent: input.intent }
}

export function preparationGraph(job, sessions = []) {
  const resume = source(job),
    prep = preparation(job)
  const fit = matches(job),
    fixture = getFixture(job)
  const gaps = preparationGaps(resume.facts)
  const confirmed = confirmedDetails(gaps, prep.confirmations ?? {})
  const groups = groupQuestions({
    jd: jdText(job),
    quotes: resume.facts.flatMap((f) => f.bullets.map(stripContacts).filter(Boolean)),
  })
  const nodes = new Map(),
    entities = [],
    relations = [],
    links = new Map()
  function node(id, type, title, body = '', info = {}) {
    if (nodes.has(id) || !title.trim()) throw Error('准备材料的标题为空或编号重复。')
    const text = [title, body, info.answer].filter(Boolean).join('\n')
    const entity = 'E' + (entities.length + 1)
    entities.push({ id: entity, name: Array.from(title).slice(0, 72).join(''), type, mentions: [{ chunkId: id }] })
    nodes.set(id, { id, type, title, body, text, entity, ...info })
    return id
  }
  function edge(a, b, label, reason, status = 'asserted') {
    const source = nodes.get(a)?.entity,
      target = nodes.get(b)?.entity
    if (!source || !target || a === b || !reason.trim()) throw Error('连接缺少有效的来源。')
    const key = source + '-' + target
    if (links.has(key)) throw Error('重复的准备关系。')
    links.set(key, { a, b, label, reason, status })
    relations.push({ source, target, type: 'related_to', status, evidence: [{ chunkId: a }, { chunkId: b }] })
  }
  const role = node('role', 'job', job.position, job.company + ' · ' + resume.versionName)
  const factIds = new Map()
  for (const [i, f] of resume.facts.entries()) {
    const fid = node('f' + i, 'experience', f.title, [f.subtitle, ...f.bullets].filter(Boolean).join('\n'), {
      fact: f,
    })
    factIds.set(f.id, fid)
    const chosen = prep.probes?.[fid] ?? (fixture ? samples[f.id] : null)
    if (chosen) {
      const probe = makeProbe(f, chosen)
      const pid = node('p' + i, 'probe', probe.text, probe.quote, { probe, fid, answer: chosen.answer || '' })
      edge(fid, pid, '原文追问', probe.quote)
    }
  }
  const currentSessions = sessions.filter((x) => x.job === job.id && x.version === resume.versionId)
  const answers = latestRoleAnswers(currentSessions)
  const reqs = fit.requirements.map((need, i) => {
    const id = node('r' + i, 'requirement', need.text, '', { need, index: i })
    edge(role, id, '岗位要求', need.text)
    const fid = factIds.get(need.sourceIds[0])
    if (fid) {
      const label = { pending: '待核对', met: '已匹配', partial: '部分匹配' }[need.status]
      edge(id, fid, label, need.note, need.status === 'met' ? 'asserted' : 'unknown')
    }
    const drill = roleQuestion(fixture ?? job, need, i, resume)
    const last = answers.get(practiceIdentity(drill.key))
    const questionId = node('d' + i, 'roleQuestion', drill.text, drill.followUp, {
      drill,
      index: i,
      requirement: need.text,
      hints:
        fixture?.roleQuestions[i].cues ?? [drill.label, job.position].filter((s) => Array.from(s).length <= 24),
      savedKey: last?.key,
      answer: last ? [last.answer, last.history[0]?.answer].filter(Boolean).join('\n') : '',
    })
    edge(id, questionId, '岗位专题', need.text)
    if (fid)
      edge(
        questionId,
        fid,
        need.status === 'met' ? '简历依据' : need.status === 'partial' ? '部分匹配' : '待核对',
        need.note,
        need.status === 'met' ? 'asserted' : 'unknown',
      )
    return id
  })
  const used = new Set(fit.requirements.flatMap((x) => x.sourceIds))
  for (const [factId, fid] of factIds) {
    if (!used.has(factId)) edge(role, fid, '简历收录', resume.versionName)
  }
  const kit = node('bank', 'bank', '岗位练习题', job.position)
  edge(role, kit, '按岗位选题', '按本次岗位描述和简历原文检索五组练习题。')
  const selected = new Map()
  const addQuestion = (q) => {
    const id = 'q-' + q.id
    if (!selected.has(id)) {
      selected.set(id, q)
      node(id, 'question', q.text, q.lookFor, { q })
    }
    return id
  }
  for (const [i, group] of groups.entries()) {
    if (!group.questions.length) continue
    const id = node('g' + i, 'bank', group.label, group.questions.length + ' 道候选题')
    edge(kit, id, '练习方向', group.label)
    for (const q of group.questions)
      edge(id, addQuestion(q), '组内召回', q.category + ' · ' + q.lookFor, 'unknown')
  }
  if (fixture)
    fixture.needs.forEach((need, i) => {
      if (need[4]) edge(reqs[i], addQuestion(questions.find((q) => q.id === need[4])), '针对性练习', need[0])
    })
  const documents = [...selected].map(([id, q]) => ({ id, text: [q.text, q.lookFor, ...q.tags].join('\n') }))
  for (const fid of factIds.values()) {
    const item = nodes.get(fid)
    const pinned = prep.practiceLinks?.[fid]
    if (pinned) {
      if (!selected.has(pinned)) throw Error('已关联的题目不属于本次题组。')
      edge(fid, pinned, '本人关联', '你把这道题与本段经历关联在一起。')
      continue
    }
    for (const hit of rankLexicalDocuments(item.text, documents, 2)) {
      edge(fid, hit.id, '候选练习', '这段经历与题目有共同用词。请核对它是否适合作答。', 'unknown')
    }
  }
  for (const gap of gaps) {
    const info = confirmed.find((x) => x.id === gap.id)
    const id = node(gap.id, info ? 'note' : 'gap', gap.question, info?.answer || gap.quote, { gap })
    for (const from of gap.factIds)
      edge(factIds.get(from), id, info ? '本人确认' : '待澄清', gap.quote, info ? 'asserted' : 'unknown')
  }
  // Exercises and saved answers are separate from the resume corpus. Never rank them as personal evidence.
  const attempts = currentSessions.filter((x) => !x.roleKey)
  const ids = new Set([
    ...attempts.filter((x) => !x.probe).map((x) => x.qid),
    ...Object.keys(prep.library.answers),
  ])
  const archive = attempts.filter((x) => x.probe).map((x) => [x.question, x.answer].join('\n'))
  for (const qid of ids) {
    const q = questions.find((q) => q.id === qid)
    if (!q) throw Error('练习题编号无效。')
    const attempt = attempts.find((x) => x.qid === qid)
    const texts = [
      prep.library.answers[qid]?.text,
      attempt?.answer,
      ...(attempt?.history || []).map((x) => x.question + '\n' + x.answer),
    ].filter(Boolean)
    const body = [...new Set(texts)].join('\n')
    const id = 'q-' + qid
    if (selected.has(id)) {
      const answer = node('a-' + qid, 'answer', q.text, body, { q })
      edge(id, answer, '我的作答', '本岗位、本简历版本的已存答案与最近一次练习。')
    } else archive.push([q.text, body].join('\n'))
  }
  if (archive.length)
    edge(kit, node('archive', 'answer', '其他练习记录', archive.join('\n\n')), '练习记录', resume.versionName)
  if (archive.length)
    for (const n of nodes.values())
      if (
        n.type === 'probe' &&
        n.answer &&
        attempts.some((a) => a.probe && a.question === n.title && a.answer === n.answer)
      )
        edge(n.id, 'archive', '已作答', '本次追问的作答已保存在练习记录中。')
  if (prep.library.stories.length)
    edge(
      role,
      node('stories', 'story', '我的故事', prep.library.stories.map(storyText).join('\n\n')),
      '故事卡',
      resume.versionName,
    )
  const graph = validateRelationshipGraph({ entities, relations }, [...nodes.values()])
  function neighbors(id) {
    if (!nodes.has(id)) throw Error('当前简历没有这项材料。')
    const expanded = expandRelationships(graph, [id])
    return expanded.paths.map((rel) => {
      const link = links.get(rel.source + '-' + rel.target)
      return { link, node: nodes.get(link.a === id ? link.b : link.a) }
    })
  }
  function search(query) {
    return rankLexicalDocuments(query, [...nodes.values()], 12).map((hit) => nodes.get(hit.id))
  }
  return {
    nodes,
    neighbors,
    search,
    gaps,
    confirmed,
    groups,
    role,
    defaultId: factIds.get(fit.requirements[0]?.sourceIds[0]) ?? role,
  }
}
