import { memoryNetwork } from './core/recall.js'
import { atlas } from './atlas.js'
// This read-only example is only available for the exact demo role and resume.
export function preview(fixture) {
  if (!fixture) return []
  return [2, 0, 1, 3].map((index, i) => {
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
export function recallIndex(items, selected, { e, preview }) {
  if (!items.length) return ''
  const picked = items.find((v) => v.entry.key === selected) ?? items[0]
  return `<section class="recallIndex"><div class="between"><h2>${preview ? '示例题目' : '复习目录'}</h2><small>${items.length} 题</small></div>
 <input type="search" id="findRecall" aria-label="搜索题目或记忆点" placeholder="搜索题目或记忆点" maxlength="160"/>
 <div>${items.map((row) => `<button type="button" data-act="recall:${e(row.entry.key)}" aria-current="${row === picked}" data-terms="${e([row.topic, row.entry.question, ...row.cues].join(' ').toLowerCase())}"><span>${e(compact(row.topic, 20))}</span><small>${preview ? '示例' : row.due ? '待复习' : e(row.card.due)}</small><div>${e(row.entry.question)}</div></button>`).join('')}</div>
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

  const d = entry.key
  const cueLabel = (c) => list.filter((item) => item.cues.includes(c)).length
  // Keep graph positions stable when grading changes the order of the review queue.
  const order = list.map((_, i) => i)
  if (!example) order.sort((a, b) => list[a].entry.ts - list[b].entry.ts)
  const { nodes, edges } = memoryNetwork(order.map((i) => list[i]))
  const total = nodes.length - list.length
  const points = nodes.map((n) =>
    n.kind === 'cue'
      ? {
          ...n,
          action: 'memoryCue:' + order[n.index] + ':' + n.cueIndex,
          title: n.label + ' · 关联 ' + n.weight + ' 题',
        }
      : {
          ...n,
          question: true,
          selected: order[n.index] === idx,
          action: 'recall:' + list[order[n.index]].entry.key,
        },
  )
  const legend = [
    ['fresh', example ? '练习题' : '未自评'],
    ['known', '记得'],
    ['fuzzy', '有点忘'],
    ['forgot', '忘了'],
    ['cue', '记忆点'],
    ['shared', '多题共用'],
  ].filter(([k]) =>
    nodes.some((n) =>
      k === 'shared'
        ? n.kind === 'cue' && n.weight > 1
        : k === 'cue'
          ? n.kind === 'cue' && n.weight === 1
          : n.kind === k,
    ),
  )
  const diagram = atlas(
    {
      mode: 'memoryMap',
      nodes: points,
      edges,
      legend,
      foot: list.length + ' 道题 · ' + total + ' 个记忆点',
      actions: '<span>点记忆点找关联题</span>',
    },
    e,
  )
  return `<section class="memory">
 <div class="between"><h2>记忆图谱</h2>${example ? '<small>虚构预览 · 不计入记录</small>' : `<small>${list.length} 题 · ${list.filter((v) => v.due).length} 题待复习</small>`}</div>
 ${diagram}
 <div class="memCues">${cues.map((c, i) => `<button type="button" data-act="clue:${i}" aria-label="记忆点 ${e(c)}">${e(c)}${cueLabel(c) > 1 ? `<small>${cueLabel(c)} 题</small>` : ''}</button>`).join('') || '<small>还没有记忆点</small>'}</div>
 <div class="between memStatus"><small>${example ? '选一道题，先看提示回想' : `练过 ${count} 次　${card ? '下次复习 ' + card.due : '首次复习'}`}</small><div class="row">${example ? '' : btn('editCues:' + d, '编辑记忆点', 'text')}${list.length > 1 ? btn('recall:' + list[(idx + 1) % list.length].entry.key, '下一题', 'outline') : ''}</div></div>
 <h3>${e(entry.question)}</h3>
 <details id="recallAnswer"><summary>${example ? '展开示例回答' : '展开我的回答'}${entry.history.length ? '与追问' : ''} ${icon('ChevronDown', 15)}</summary>
 <p class="quote pre">${e(entry.answer)}</p>
 ${entry.history.map((x) => `<h3>${e(x.question)}</h3><p class="quote pre">${e(x.answer)}</p>`).join('')}
 ${example ? '' : `<div class="actions">${[5, 3, 1].map((g, i) => btn('recallGrade:' + d + ':' + g, ['记得', '有点忘', '忘了'][i], 'outline')).join('')}</div>`}
 </details></section>`
}
