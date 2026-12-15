// Present exact quotes and the terms the ranker actually used. A suggestion
// never becomes a confirmed source until the job owner submits the form.
import { matches, source } from './workspace.js'
import { practiceProgress } from './core/practice-progress.js'

import { resumeIndex } from './core/resume-search.js'

export function evidencePicker(job, index, escape, submit, pop) {
  const need = matches(job).requirements[index]
  if (!need?.candidates) throw Error('请在自己的申请里核对简历。')
  const facts = source(job).facts
  const byId = new Map(facts.map((f) => [f.id, f]))
  const selected = need.status === 'met' ? need.sourceIds[0] : null
  function option(fact, terms) {
    if (!fact) throw Error('找不到这段经历，请重新打开申请。')
    // Let readers see whole phrases instead of a list of overlapping pairs.
    const quote = (text) => {
      if (!terms) return escape(text)
      const hits = new Set(terms.map((t) => t.toLowerCase()))
      const marked = new Set()
      return text
        .split(/(\p{Script=Han}+)/u)
        .map((run, i) => {
          if (i % 2 === 0) {
            return run
              .split(/([\p{L}\p{N}][\p{L}\p{N}\p{M}_]*(?:\.[\p{L}\p{N}\p{M}_]+)*[+#]*)/gu)
              .map((word, k) =>
                k % 2 && hits.has(word.normalize('NFKC').toLowerCase())
                  ? '<mark class="terms">' + escape(word) + '</mark>'
                  : escape(word),
              )
              .join('')
          }
          const chars = Array.from(run)
          marked.clear()
          for (let n = 1; n < chars.length; n++) {
            if (hits.has((chars[n - 1] + chars[n]).normalize('NFKC'))) marked.add(n - 1).add(n)
          }
          return chars
            .map((ch, n) => {
              if (!marked.has(n)) return escape(ch)
              return (
                (marked.has(n - 1) ? '' : '<mark class="terms">') +
                escape(ch) +
                (marked.has(n + 1) ? '' : '</mark>')
              )
            })
            .join('')
        })
        .join('')
    }
    return `<label class="choice"><input type="radio" required name="fact" value="${escape(fact.id)}" ${fact.id === selected ? 'checked' : ''}><span><strong>${quote(fact.title)}</strong><small>${quote(fact.bullets.join('\n'))}</small></span></label>`
  }
  function choices(ranked) {
    const seen = new Set()
    for (const match of ranked) seen.add(match.id)
    const others = facts.filter((f) => !seen.has(f.id))
    const top = ranked.map((c) => option(byId.get(c.id), c.terms)).join('')
    const list = others.map((f) => option(f)).join('')
    const extra =
      others.length && top
        ? `<details ${selected && !seen.has(selected) ? 'open' : ''}><summary>其余经历 · ${others.length}</summary>${list}</details>`
        : list
    return `<p role="status">${ranked.length ? '找到 ' + ranked.length + ' 段经历。下划线标出了相同的字词。' : '没有找到相同的关键词。可以换个说法，或从下方直接选。'}</p>${top}${extra}`
  }
  const lookup = resumeIndex(facts)
  const body = `<form id="verify" data-id="${index}">
    <h3>${escape(need.text)}</h3>
    <input type="search" id="findExperience" maxlength="160" autocomplete="off" aria-label="在当前简历里查找" placeholder="输入简历里用过的词，重新查找">
    <div class="ranked">${choices(need.candidates)}</div>
    <label class="choice gapChoice"><input type="radio" name="fact" value="gap" ${need.status === 'gap' ? 'checked' : ''}>简历里还没写，标为待补充</label>
    ${submit('确认')}</form>`
  pop('核对经历', body, true)
  const form = document.querySelector('#verify')
  const input = form.querySelector('#findExperience')
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) event.preventDefault()
  })
  input.addEventListener('input', () => {
    const query = input.value.trim()
    const rows = query ? lookup(query, facts.length) : need.candidates
    form.querySelector('.ranked').innerHTML = choices(rows)
    form.querySelectorAll('[name=fact]').forEach((r) => {
      r.checked = false
    })
  })
}

const labels = { met: '已确认', gap: '待补充', pending: '待核对', partial: '部分符合' }
export function applicationSheet(job, sessions) {
  const cv = source(job)
  const fit = matches(job)
  const progress = practiceProgress(job, sessions)
  const sections = progress.items.map(({ index, requirement, drill, entry, draft }) => {
    const item = fit.requirements[index]
    const origin = cv.facts.find((f) => f.id === item.sourceIds[0])
    const lines = [`${index + 1}. ${requirement}　${labels[item.status]}`]
    if (origin) {
      lines.push(
        `${item.status === 'pending' ? '建议核对' : '简历原文'} · ${origin.title}`,
        item.status === 'pending' ? origin.bullets.join('\n') : item.note,
      )
    } else lines.push(item.status === 'pending' ? '未找到相同的关键词。' : '还需要补充相关经历。')
    lines.push('面试题　' + drill.text, '追问　' + drill.followUp)
    if (entry) {
      if (entry.question !== drill.text) lines.push('上次练习的题目　' + entry.question)
      lines.push('上次回答　' + entry.answer)
      for (const turn of entry.history) {
        if (turn.question !== drill.followUp) lines.push('上次追问　' + turn.question)
        lines.push('追问回答　' + turn.answer)
      }
    }
    if (draft) lines.push('未完成的草稿保存在工作区。')
    return lines.join('\n')
  })
  return [
    job.company + ' · ' + job.position,
    (cv.kind === 'submitted' ? '投递时的简历' : '准备中的简历') + ' · ' + cv.versionName,
    `已练 ${progress.done} / ${progress.total}　待核对 ${fit.requirements.filter((n) => n.status === 'pending').length}　待补充 ${fit.requirements.filter((n) => n.status === 'gap').length}`,
    '',
    sections.join('\n\n'),
  ].join('\n')
}

export function evaluationView(rows, samples, escape, icon) {
  const facts = new Map(samples.map((s) => [s.position, new Map(s.facts.map((f) => [f.id, f]))]))
  const correct = (r) => r.factId !== null && r.first === r.factId
  const known = rows.filter((r) => r.factId !== null)
  const missing = rows.filter((r) => r.factId === null)
  const before = known.filter((r) => r.baseline.first === r.factId).length
  const after = known.filter(correct).length
  const wrong = missing.filter((r) => r.first !== null).length
  const copy = (f) => (f ? escape(f.title + ' · ' + f.text) : '没有找到相关经历')
  const row = (r) => {
    const reference = facts.get(r.position).get(r.factId)
    const featured = r.candidate?.id === 'prototype' && r.factId === null
    const terms = r.ranked[0]?.terms
    const label =
      r.first === r.factId
        ? reference
          ? '选对了'
          : '没有推荐'
        : r.first === null
          ? '漏掉了'
          : reference
            ? '选错了'
            : '多推荐了'
    return `<details name="case" ${featured ? 'open' : ''}>
      <summary><span>${escape(r.text)}<small>${escape(r.position)} · ${label}</small></span>${icon('ChevronDown', 16)}</summary>
      <p>原来　${copy(r.baseline.candidate)}</p>
      <div class="quote">现在　${copy(r.candidate)}${terms ? '<small>相同的字词　' + escape(terms.join(' / ')) + '</small>' : ''}</div>
      <p>简历里最合适的一段　${reference ? copy(reference) : '没有写这项经历。'}</p>
      ${featured ? '<p>原型能说明交互设计经验，无法证明候选人写过前端代码。</p>' : ''}
    </details>`
  }
  const byError = [...rows].sort((a, b) => Number(a.first === a.factId) - Number(b.first === b.factId))
  return `<div class="evaluation">
    <h2>第一条推荐选对了吗？</h2>
    <p>用 ${samples.length} 份模拟简历，分别按新旧方法查找 ${rows.length} 条岗位要求。${known.length} 条能在简历里找到对应经历。</p>
    <dl><div><dt>原来选对</dt><dd>${before} / ${known.length}</dd></div><div><dt>现在选对</dt><dd>${after} / ${known.length}</dd></div><div><dt>无依据仍推荐</dt><dd>${wrong} / ${missing.length}</dd></div></dl>
    <p>过去只对上一个「的」字也会推荐。现在连续两个汉字相同才参与中文匹配。</p>
    <h3>逐条对照</h3>${byError.map(row).join('')}
  </div>`
}
