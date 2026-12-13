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

export function graphView({ graph, btn, e, pop, icon, formField, submit }) {
  let selected = graph.defaultId,
    page = 0,
    trail = [],
    overview = false,
    overviewEdges = []
  const label = (node) => (node.drill ? node.drill.label : node.type === 'probe' ? node.probe.anchor : node.title)
  const byId = (id) => graph.nodes.get(id)
  const related = () => graph.neighbors(selected)
  const $ = (s) => document.querySelector(s)
  function markup() {
    return `<div id="graphRoot">
  <div class="mapToolbar">
   <form id="mapSearch" role="search">${icon('Search', 17)}<input name="query" placeholder="检索原文、题目和回答" aria-label="检索准备图谱" required maxlength="200"><button type="submit">检索</button></form>
   ${btn('mapBack', '返回', 'text')}${btn('map:role', '岗位全貌', 'outline')}${btn('clarify', '核对资料' + (graph.gaps.length > graph.confirmed.length ? ' · ' + (graph.gaps.length - graph.confirmed.length) : ''), 'outline')}
  </div>
  <div id="mapHits" hidden></div>
  <div id="graphCanvas" role="group" aria-label="可交互的准备图谱"></div>
  <aside id="graphInspector" aria-live="polite"></aside>
  </div>`
  }
  function network() {
    const rows = graph.neighbors('role').filter((x) => x.node.type === 'requirement')
    const limit = 4
    const chunk = rows.slice(page * limit, (page + 1) * limit)
    const sources = new Map(),
      topics = [],
      paths = []
    for (const { node, link } of chunk) {
      paths.push(link)
      const topic = graph.neighbors(node.id).find((x) => x.node.type === 'roleQuestion')
      if (!topic) throw Error('岗位要求没有对应的练习题。')
      topics.push(topic.node)
      paths.push(topic.link)
      for (const fact of graph.neighbors(topic.node.id)) {
        if (fact.node.type !== 'experience') continue
        sources.set(fact.node.id, fact.node)
        paths.push(fact.link)
      }
    }
    const columns = [[byId('role')], chunk.map((x) => x.node), topics, [...sources.values()]]
    const points = new Map()
    const legend = ['应聘岗位', '岗位要求', '专属面试题', '简历依据']
    const headers = columns
      .map((column, index) => {
        const x = [10, 35, 62, 88][index]
        column.forEach((node, i) => points.set(node.id, { node, x, y: 45 + (i - (column.length - 1) / 2) * 22 }))
        return `<small class="level" style="left:${x}%">${legend[index]}</small>`
      })
      .join('')
    overviewEdges = paths
    const lines = paths.map((path, i) => {
      const a = points.get(path.a),
        b = points.get(path.b)
      const mx = (a.x + b.x) / 2
      return `<path data-act="overviewLink:${i}" class="${path.status === 'unknown' ? 'maybe' : ''}" d="M ${a.x} ${a.y} C ${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}" vector-effect="non-scaling-stroke"/>`
    })
    const buttons = [...points.values()].map(
      ({ node, x, y }) =>
        `<button type="button" class="point ${node.type === 'job' ? 'center' : ''}" style="left:${x}%;top:${y}%" data-kind="${node.type}" data-act="map:${node.id}" title="${e(node.title)}"><span class="orb"></span><span class="nodeLabel"><b>${e(short(label(node), 20))}</b>${node.need && !node.need.sourceIds.length ? '<small>待补充</small>' : node.drill && node.answer ? '<small>已练习</small>' : ''}</span></button>`,
    )
    return `<div class="overview"><div class="network"><svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">${lines.join('')}</svg>${headers}${buttons.join('')}<div class="mapFoot"><span>虚线表示待核对</span>${rows.length > limit ? btn('nextNetwork', '下一组要求 ' + (page + 1) + ' / ' + Math.ceil(rows.length / limit), 'text') : ''}</div></div></div>`
  }
  function draw() {
    $('#graphCanvas').hidden = false
    const focus = byId(selected)
    const links = related()
    const pages = Math.ceil(links.length / 6)
    const visible = links.slice(page * 6, page * 6 + 6)
    const positions = [
      [],
      [[83, 44]],
      [
        [15, 43],
        [85, 43],
      ],
      [
        [15, 23],
        [15, 68],
        [85, 44],
      ],
      [
        [18, 19],
        [18, 69],
        [82, 19],
        [82, 69],
      ],
      [
        [15, 16],
        [12, 44],
        [15, 73],
        [83, 23],
        [83, 66],
      ],
      [
        [15, 16],
        [12, 44],
        [15, 73],
        [85, 16],
        [88, 44],
        [85, 73],
      ],
    ][visible.length]
    const dot = (item, x, y, center = false) =>
      `<button type="button" class="point ${center ? 'center' : ''}" style="left:${x}%;top:${y}%" data-kind="${item.type}" data-act="${center ? 'mapOpen' : 'map:' + item.id}" title="${e(item.title)}"><span class="orb"></span><span class="nodeLabel"><small>${kinds[item.type]}</small><b>${e(short(label(item), center ? 19 : 21))}</b></span></button>`
    const edges = visible.map(({ link }, i) => {
      const [x, y] = positions[i]
      return `<line class="${link.status === 'unknown' ? 'maybe' : ''}" x1="50%" y1="44%" x2="${x}%" y2="${y}%" data-act="link:${page * 6 + i}"/>`
    })
    const labels = visible.map(({ link }, i) => {
      const [x, y] = positions[i]
      return `<button class="mapEdge" style="left:${(x + 50) / 2}%;top:${(y + 44) / 2}%" data-act="link:${page * 6 + i}" aria-label="查看关系 ${e(link.label)}">${e(link.label)}</button>`
    })
    $('#graphCanvas').innerHTML = overview
      ? network()
      : `<svg width="100%" height="100%" aria-hidden="true">${edges.join('')}</svg>
    ${labels.join('')}${dot(focus, 50, 44, true)}${visible.map(({ node }, i) => dot(node, ...positions[i])).join('')}
    <div class="mapFoot"><span>${links.length} 条关联</span>${pages > 1 ? btn('mapPage', '下一组　' + (page + 1) + ' / ' + pages, 'text') : ''}</div>`
    $('[data-act="mapBack"]').disabled = trail.length === 0
    const box = $('#graphInspector')
    box.innerHTML = `<div class="inspectorHead" data-kind="${focus.type}"><small>${kinds[focus.type]}</small><h2>${e(focus.title)}</h2></div>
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
  return { markup, draw, select, search, action, graph, focus: () => selected }
}
