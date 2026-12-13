// This read-only example is only available for the exact demo role and resume.
export function preview(fixture) {
  if (!fixture) return []
  return [2, 0, 1].map((index, i) => {
    const q = fixture.roleQuestions[index]
    const { answer, follow } = q.preview
    return {
      entry: { key: 'example' + i, question: q.text, answer, history: [{ question: q.followUp, answer: follow }] },
      topic: q.label,
      cues: q.cues,
      count: 1,
    }
  })
}
const compact = (v, n) =>
  Array.from(v).length > n
    ? Array.from(v)
        .slice(0, n - 1)
        .join('') + '…'
    : v
export function recallIndex(items, selected, { e }) {
  if (!items.length) return ''
  const picked = items.find((v) => v.entry.key === selected) ?? items[0]
  return `<section class="recallIndex"><div class="between"><h2>复习目录</h2><small>${items.length} 题</small></div>
 <input type="search" id="findRecall" aria-label="搜索题目或记忆点" placeholder="搜索题目或记忆点" maxlength="160"/>
 <div>${items.map((row) => `<button type="button" data-act="recall:${e(row.entry.key)}" aria-current="${row === picked}" data-terms="${e([row.topic, row.entry.question, ...row.cues].join(' ').toLowerCase())}"><span>${e(compact(row.topic, 20))}</span><small>${row.due ? '待复习' : e(row.card.due)}</small><div>${e(row.entry.question)}</div></button>`).join('')}</div>
 <p hidden>没有找到相关题目。</p></section>`
}
export function recallView(items, selected, { e, btn, icon, fixture }) {
  const example = !items.length
  const list = example ? preview(fixture) : items
  if (!list.length)
    return (
      '<section class="memory"><h2>记忆图谱</h2><p>这个岗位还没有练习记录。完成一道题，就能用记忆点回想自己的回答。</p>' +
      btn('nav:practice', '去选题', 'outline') +
      '</section>'
    )
  const idx = Math.max(
    0,
    list.findIndex((x) => x.entry.key === selected),
  )
  const { entry, topic, cues, count, card } = list[idx]
  const slot = Math.floor(idx / 3) * 3
  const visible = list.slice(slot, slot + 3)
  const d = entry.key
  const cueLabel = (c) => list.filter((item) => item.cues.includes(c)).length
  const lines = (len, left) =>
    Array.from({ length: len }, (_, i) => {
      const y = 50 + (i - (len - 1) / 2) * 31
      return `<path d="M ${left ? 25 : 75} ${y} C ${left ? 35 : 65} ${y}, ${left ? 32 : 68} 50, 50 50" class="${left && i + slot !== idx ? 'dim' : ''}" vector-effect="non-scaling-stroke"/>`
    }).join('')
  return `<section class="memory">
 <div class="between"><h2>记忆图谱</h2>${example ? '<small>虚构预览 · 不计入记录</small>' : `<small>${list.length} 题 · ${list.filter((v) => v.due).length} 题待复习</small>`}</div>
 ${example ? '<p>这个岗位还没有练习记录。先试试这组示例，完成练习后会换成你自己的题。</p>' : ''}
 <div class="memoryMap">
 <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines(visible.length, true)}${lines(cues.length, false)}</svg>
 <div class="memTopics">${visible.map(({ entry, topic }, i) => `<button type="button" data-act="recall:${e(entry.key)}" aria-pressed="${i + slot === idx}">${e(compact(topic, 17))}</button>`).join('')}</div>
 <div class="memHub"><span></span>${example ? '示例回忆' : '回忆这题'}</div>
 <div class="memCues">${cues.map((c, i) => `<button type="button" data-act="clue:${i}" aria-label="记忆点 ${e(c)}">${e(c)}${cueLabel(c) > 1 ? `<small>${cueLabel(c)} 题</small>` : ''}</button>`).join('') || '<small>还没有记忆点</small>'}</div>
 </div>
 <div class="between memStatus"><small>${example ? '选一道题，先看提示回想' : `练过 ${count} 次　${card ? '下次复习 ' + card.due : '首次复习'}`}</small><div class="row">${example ? '' : btn('editCues:' + d, '编辑记忆点', 'text')}${list.length > 1 ? btn('recall:' + list[(idx + 1) % list.length].entry.key, '下一题', 'outline') : ''}</div></div>
 <h3>${e(entry.question)}</h3>
 <details id="recallAnswer"><summary>${example ? '展开示例回答' : '展开我的回答'}${entry.history.length ? '与追问' : ''} ${icon('ChevronDown', 15)}</summary>
 <p class="quote pre">${e(entry.answer)}</p>
 ${entry.history.map((x) => `<h3>${e(x.question)}</h3><p class="quote pre">${e(x.answer)}</p>`).join('')}
 ${example ? '' : `<div class="actions">${[5, 3, 1].map((g, i) => btn('recallGrade:' + d + ':' + g, ['记得', '有点忘', '忘了'][i], 'outline')).join('')}</div>`}
 </details></section>`
}
