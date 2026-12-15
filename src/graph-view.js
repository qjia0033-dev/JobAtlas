import { atlas, mountAtlas, nodeMark } from './atlas.js'
// Keep the original text in the inspector. The graph labels only identify each point.
const kinds = {
  job: '岗位',
  requirement: '岗位要求',
  experience: '简历经历',
  probe: '原文追问',
  question: '练习题',
  roleQuestion: '岗位专题',
  gap: '待澄清',
  note: '本人确认',
  answer: '我的回答',
  story: '我的故事',
  bank: '题组',
}
const short = (s, n) =>
  Array.from(s).length > n
    ? Array.from(s)
        .slice(0, n - 1)
        .join('') + '…'
    : s

export function graphView({ graph, overviewPanel, btn, e, pop, icon, formField, submit }) {
  let selected = graph.role,
    page = 0,
    trail = [],
    overview = true,
    overviewEdges = []
  const label = (node) => (node.drill ? node.drill.label : node.type === 'probe' ? node.probe.anchor : node.title)
  const byId = (id) => graph.nodes.get(id)
  const related = () => graph.neighbors(selected)
  const $ = (s) => document.querySelector(s)
  function markup() {
    return `<div id="graphRoot">
  <div class="mapToolbar">
   <form id="mapSearch" role="search">${icon('Search', 17)}<input name="query" placeholder="搜索题目、经历或回答" aria-label="检索准备图谱" required maxlength="200"><button type="submit">检索</button></form>
   ${btn('mapBack', '上一步', 'text', 'ChevronLeft')}${btn('map:role', '全图', 'text', 'ScanLine')}${btn('clarify', '核对资料' + (graph.gaps.length > graph.confirmed.length ? ' · ' + (graph.gaps.length - graph.confirmed.length) : ''), 'text', 'CheckCircle2')}
  </div>
  <div id="mapHits" hidden></div>
  <div id="graphCanvas" role="group" aria-label="可交互的准备图谱"></div>
  <aside id="graphInspector" aria-live="polite"></aside>
  </div>`
  }

  let dispose
  const point = (node, center = false) => ({
    id: node.id,
    kind: node.type,
    label: label(node),
    title: node.title,
    selected: center,
    action: center ? 'mapOpen' : 'map:' + node.id,
    subtitle: node.need && !node.need.sourceIds.length ? '待补充' : node.drill && node.answer ? '已练习' : '',
  })
  function network() {
    const rows = graph.neighbors('role').filter((x) => x.node.type === 'requirement')
    const limit = 4
    const chunk = rows.slice(page * limit, (page + 1) * limit)
    const visible = new Set(['role'])
    for (const { node } of chunk) {
      visible.add(node.id)
      const topic = graph.neighbors(node.id).find((x) => x.node.type === 'roleQuestion')
      if (!topic) throw Error('岗位要求没有对应的练习题。')
      visible.add(topic.node.id)
      for (const { node: source } of graph.neighbors(topic.node.id))
        if (source.type === 'experience') {
          visible.add(source.id)
          for (const { node: detail } of graph.neighbors(source.id)) {
            if (['probe', 'note', 'gap'].includes(detail.type)) visible.add(detail.id)
          }
        }
    }
    overviewEdges = []
    const material = [...visible].map(byId)
    for (const node of material)
      for (const { link } of graph.neighbors(node.id)) {
        if (node.id === link.a && visible.has(link.b)) overviewEdges.push(link)
      }
    const legend = [
      ['job', '岗位'],
      ['requirement', '岗位要求'],
      ['roleQuestion', '面试题'],
      ['experience', '简历'],
      ['probe', '追问'],
      ['gap', '待澄清'],
      ['note', '已确认'],
    ]
    return atlas(
      {
        nodes: material.map((n) => point(n, n.id === 'role')),
        edges: overviewEdges.map((p, i) => ({ ...p, action: 'overviewLink:' + i })),
        mode: 'network',
        legend: legend.filter(([key]) => material.some((n) => n.type === key)),
        foot: '点连线看依据 · 虚线待核对',
        actions:
          rows.length > limit
            ? btn('nextNetwork', '下一组要求 ' + (page + 1) + ' / ' + Math.ceil(rows.length / limit), 'text')
            : '',
      },
      e,
    )
  }
  function draw() {
    const canvas = $('#graphCanvas')
    canvas.hidden = false
    const focus = byId(selected),
      links = related()
    const pages = Math.ceil(links.length / 6)
    const visible = links.slice(page * 6, page * 6 + 6)
    dispose?.()
    canvas.innerHTML = overview
      ? network()
      : atlas(
          {
            mode: 'neighborhood',
            nodes: [point(focus, true), ...visible.map((x) => point(x.node))],
            edges: visible.map(({ link }, i) => ({ ...link, action: 'link:' + (page * 6 + i) })),
            legend: Array.from(new Set([focus.type, ...visible.map((x) => x.node.type)])).map((k) => [
              k,
              kinds[k],
            ]),
            foot: links.length + ' 条关联 · 拖动节点整理关系',
            actions: pages > 1 ? btn('mapPage', '下一组 ' + (page + 1) + ' / ' + pages, 'text') : '',
          },
          e,
        )
    dispose = mountAtlas(canvas.firstElementChild)
    $('[data-act="mapBack"]').disabled = trail.length === 0
    const box = $('#graphInspector')
    box.dataset.focus = focus.type
    if (overview && focus.type === 'job') {
      box.innerHTML = overviewPanel()
      if (box.parentElement.id === 'analysis') $('#assistantConversation').scrollTop = 0
      return
    }
    box.innerHTML = `<button type="button" class="returnMap text" data-act="returnMap">${icon('ChevronLeft', 14)}练习清单</button><div class="inspectorHead" data-kind="${focus.type}"><small>${nodeMark(focus.type)}${kinds[focus.type]}</small><h2>${e(focus.title)}</h2></div>
  ${focus.body ? `<p class="pre">${focus.drill ? '<small>追问　</small>' : ''}${e(focus.body)}</p>` : ''}
  ${focus.need ? `<p class="quote">${e(focus.need.note)}</p>` : ''}
  ${focus.answer ? `<p class="quote"><small>我的作答</small>${e(focus.answer)}</p>` : ''}
  <div class="actions">${controls(focus)}</div>
  <div class="relations">${links.map(({ node, link }, i) => `<div>${btn('link:' + i, e(link.label), 'text')}${btn('map:' + node.id, e(short(label(node), 30)) + icon('ChevronRight', 14), 'jumpNode')}</div>`).join('')}</div>`
    if (box.parentElement.id === 'analysis') $('#assistantConversation').scrollTop = 0
  }
  function controls(node) {
    if (node.drill)
      return (
        btn('roleTrain:' + node.id, node.answer ? '再练一次' : '回答这道题', 'primary') +
        (node.answer
          ? btn('reviewQuestion:' + node.savedKey, '查看记忆图谱', 'text')
          : btn('map:r' + node.index, '查看要求', 'text'))
      )
    if (node.type === 'job')
      return btn('roleTrain:d0', '练第一题', 'primary') + btn('detail', '查看岗位要求', 'text')
    if (node.type === 'experience')
      return btn('newProbe', '从原文出题', 'primary') + btn('pinQuestion', '关联练习题', 'outline')
    if (node.type === 'probe')
      return (
        btn('answerProbe', node.answer ? '修改作答' : '练这道追问', 'primary') +
        (node.answer ? btn('nav:records', '查看记忆图谱', 'text') : btn('map:' + node.fid, '回看原文', 'text'))
      )
    if (node.q)
      return (
        btn('train:' + node.q.id, '开始练习', 'primary', 'Play') +
        btn('editAnswer:' + node.q.id, '我的答案', 'outline')
      )
    if (node.need)
      return (
        btn('roleTrain:d' + node.index, '练习本题', 'primary') +
        btn('requirement:' + node.index, '核对岗位要求', 'outline')
      )
    if (node.gap) return btn('clarify', '核对资料', 'outline')
    if (node.type === 'story') return btn('tab:stories', '管理故事', 'outline')
    if (node.type === 'answer') return btn('nav:records', '查看记录', 'outline')
    if (node.type === 'bank') return btn('tab:bank', '搜索全部题库', 'outline')
    return btn('detail', '查看岗位要求', 'outline') + btn('map:bank', '按题组练习', 'text')
  }
  function select(id, all = false) {
    if (!byId(id)) throw Error('本次准备中找不到这项材料。')
    if (selected !== id || overview !== all) trail.push({ selected, page, overview })
    overview = all
    selected = id
    page = 0
    $('#mapHits').hidden = true
    draw()
    if (byId(id).drill && $('#graphInspector').parentElement.id === 'graphRoot')
      $('#graphInspector').scrollIntoView({ block: 'nearest' })
  }
  function search(query) {
    const hits = graph.search(query.trim())
    if (hits.length) select(hits[0].id)
    $('#graphCanvas').hidden = !hits.length
    const results = $('#mapHits')
    results.hidden = false
    results.innerHTML = `<div class="between"><small>${hits.length ? '检索结果 · ' + hits.length : '没有匹配内容，请更换关键词。'}</small>${btn('mapClear', '收起', 'text')}</div><div class="hitList">${hits.map((item) => btn('map:' + item.id, '<small>' + kinds[item.type] + '</small>' + e(short(label(item), 24)), item.id === selected ? 'selected' : '')).join('')}</div>`
  }
  function action(name, id) {
    const focus = byId(selected)
    switch (name) {
      case 'map':
        return select(id, id === 'role')
      case 'nextNetwork':
        page =
          (page + 1) % Math.ceil(graph.neighbors('role').filter((x) => x.node.type === 'requirement').length / 4)
        return draw()
      case 'mapBack': {
        if (!trail.length) return
        const prior = trail.pop()
        selected = prior.selected
        page = prior.page
        overview = prior.overview
        $('#mapHits').hidden = true
        return draw()
      }
      case 'mapClear':
        $('#mapHits').hidden = true
        $('#graphCanvas').hidden = false
        $('#mapSearch input').value = ''
        return
      case 'mapPage':
        page = (page + 1) % Math.ceil(related().length / 6)
        return draw()
      case 'mapOpen':
        return $('#graphInspector').scrollIntoView({ block: 'nearest' })
      case 'overviewLink': {
        const edge = overviewEdges[Number(id)]
        return pop(
          edge.label,
          `<h3>${e(byId(edge.a).title)}</h3><p class="quote pre">${e(edge.reason)}</p><h3>${e(byId(edge.b).title)}</h3>${btn('openRelated:' + edge.b, '查看关联内容', 'primary')}`,
        )
      }
      case 'pinQuestion': {
        const current = related().find((x) => x.link.label === '本人关联')?.node.id
        const choices = [...graph.nodes.values()].filter((n) => n.type === 'question')
        return pop(
          '关联练习题',
          `<form id="pinQuestion" data-id="${selected}"><h3>${e(focus.title)}</h3>
       <label>本岗位题组<select name="qid"><option value="">自动推荐</option>${choices.map((item) => `<option value="${e(item.id)}" ${item.id === current ? 'selected' : ''}>${e(item.title)}</option>`).join('')}</select></label>
       <p class="quote" id="pinText">${current ? e(byId(current).title) : '关联后，图谱会显示你亲自选的练习题。'}</p>${submit('保存关联')}</form>`,
        )
      }
      case 'link': {
        const { node, link } = related()[Number(id)]
        return pop(
          link.label,
          `<h3>${e(focus.title)}</h3><p class="quote pre">${e(link.reason)}</p><h3>${e(node.title)}</h3>${link.status === 'unknown' ? '<p>关联仅供核对，不代表已经满足岗位要求。</p>' : ''}${btn('openRelated:' + node.id, '查看关联内容', 'primary')}`,
        )
      }
      case 'openRelated':
        $('#modal').close()
        return select(id)
      case 'newProbe': {
        const f = focus.fact
        const last = graph.nodes.get('p' + selected.slice(1))?.probe
        return pop(
          '从简历原文出题',
          `<form id="probe" data-id="${selected}">
       <label>选择原句<select name="line">${f.bullets.map((b, i) => `<option value="${i}" ${last?.line === i ? 'selected' : ''}>${e(b)}</option>`).join('')}</select></label>
       <p class="quote pre" id="probeQuote">${e(f.bullets[last?.line ?? 0])}</p>
       ${formField('摘录要追问的关键词或短句', 'anchor', last?.anchor, 80)}
       <label>追问方向<select name="kind">${Object.entries({
         项目: '本人职责',
         职责: '具体方法',
         数字: '数据验证',
         技术: '技术取舍',
         结果: '结果验证',
       })
         .map(
           ([kind, name]) => `<option value="${kind}" ${last?.kind === kind ? 'selected' : ''}>${name}</option>`,
         )
         .join('')}</select></label>
       <small>每段经历保留一道当前追问。已作答的题目保存在练习记录里。</small>${submit('生成追问')}</form>`,
        )
      }
      case 'answerProbe':
        return pop(
          '练习追问',
          `<form id="probeAnswer" data-id="${selected}"><h3>${e(focus.title)}</h3><p class="quote">${e(focus.probe.quote)}</p>${formField('我的回答', 'answer', focus.answer, 4000, 5)}${submit('保存作答')}</form>`,
        )
    }
  }
  return { markup, draw, dispose: () => dispose?.(), select, search, action, graph, focus: () => selected }
}
