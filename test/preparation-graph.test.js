import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeProbe, preparationGraph } from '../src/preparation.js'
import { addJob, advance, attach, cv, initial, preparation, source } from '../src/workspace.js'
import { setAnswer, upsertStory } from '../src/core/library.js'

const sample = () => initial().apps[0]
const version = (versionId, ...lines) => ({
  versionId,
  versionName: '测试简历 ' + versionId,
  facts: lines.map((line, i) => ({ id: 'fact' + i, title: '经历 ' + (i + 1), subtitle: '', bullets: [line] })),
})
const imported = (jdText, ...lines) =>
  addJob({ apps: [] }, { company: '南溪', position: '分析实习生', jdText }, version('first', ...lines))
const neighbors = (graph, id, type) => graph.neighbors(id).filter((row) => row.node.type === type)

test('按原文查找并双向核对来源，只展开直接相邻的节点', () => {
  const job = sample(),
    graph = preparationGraph(job)
  const hits = graph.search('SQL')
  assert.ok(hits.some((n) => n.type === 'requirement' && n.title.includes('SQL')))
  const row = hits.find((n) => n.type === 'experience')
  assert.equal(row.fact.id, 'funnel')
  assert.equal(graph.defaultId, row.id)
  const linked = neighbors(graph, row.id, 'requirement')
  const ab = linked.find((x) => x.node.title.includes('A/B'))
  assert.equal(ab.link.reason, source(job).facts[1].bullets[2])
  assert.equal(ab.link.status, 'unknown')
  assert.equal(ab.link.label, '部分匹配')
  assert.deepEqual(
    neighbors(graph, ab.node.id, 'experience').map((x) => x.node.id),
    [row.id],
  )
  const oneHop = graph.neighbors(ab.node.id).map((x) => x.node.id)
  assert.ok(oneHop.includes(graph.role))
  assert.ok(oneHop.includes('q-data-solve'))
  assert.ok(!oneHop.includes('p1'))
  assert.equal(neighbors(graph, row.id, 'probe')[0].node.probe.quote, ab.link.reason)
  assert.equal(neighbors(graph, graph.role, 'probe').length, 0)
  assert.throws(() => graph.neighbors('removed-source'), /没有这项材料/)
})

test('候选经历需经本人确认，另选原文后移除旧关联，标为缺口后两端均无关联', () => {
  const first = '用 SQL 清洗订单数据。',
    second = '用透视表汇总每周订单。'
  const job = imported('SQL', first, second)
  const links = () => neighbors(preparationGraph(job), 'r0', 'experience')
  const [candidate] = links()
  assert.equal(candidate.node.fact.id, 'fact0')
  assert.equal(candidate.link.status, 'unknown')
  assert.equal(candidate.node.fact.bullets[0], first)
  preparation(job).notes[0] = 'fact1'
  const [manual] = links()
  assert.equal(manual.node.fact.id, 'fact1')
  assert.equal(manual.link.status, 'asserted')
  assert.equal(manual.link.reason, second)
  assert.equal(neighbors(preparationGraph(job), 'f0', 'requirement').length, 0)
  preparation(job).notes[0] = 'gap'
  const graph = preparationGraph(job)
  assert.equal(graph.nodes.get('r0').need.status, 'gap')
  assert.deepEqual(neighbors(graph, 'r0', 'experience'), [])
  assert.deepEqual(neighbors(graph, 'f1', 'requirement'), [])
  assert.equal(graph.defaultId, graph.role)
})

test('练习、追问、答案和故事只属于当前公司与简历版本，不能成为简历证据', () => {
  const state = initial()
  const job = state.apps[0]
  const other = addJob(state, { company: '另一家公司', position: job.position, jdText: 'SQL' }, cv)
  const sameVersion = cv.versionId
  const sessions = [
    { job: other.id, version: sameVersion, qid: 'data-solve', answer: 'foreignCompanyToken' },
    { job: job.id, version: 'v2', qid: 'data-solve', answer: 'differentVersionToken' },
    {
      job: job.id,
      version: sameVersion,
      qid: 'data-solve',
      answer: 'practiceToken',
      history: [{ question: '具体如何核对？', answer: 'followupToken' }],
    },
  ]
  const prep = preparation(job)
  prep.library = setAnswer(prep.library, 'data-solve', { text: 'savedAnswerToken' })
  prep.library = upsertStory(prep.library, { title: '我的经历', action: 'storyToken' })
  const graph = preparationGraph(job, sessions)
  for (const token of ['practiceToken', 'followupToken', 'savedAnswerToken']) {
    assert.deepEqual(
      graph.search(token).map((n) => n.type),
      ['answer'],
    )
  }
  assert.deepEqual(
    graph.search('storyToken').map((n) => n.type),
    ['story'],
  )
  assert.deepEqual(graph.search('foreignCompanyToken differentVersionToken'), [])
  assert.deepEqual(
    neighbors(graph, 'a-data-solve', 'question').map((row) => row.node.id),
    ['q-data-solve'],
  )
  assert.equal(neighbors(graph, 'a-data-solve', 'experience').length, 0)
  const otherGraph = preparationGraph(other, sessions)
  assert.deepEqual(otherGraph.search('storyToken practiceToken savedAnswerToken'), [])
  assert.equal(otherGraph.search('foreignCompanyToken').length, 1)
  attach(job, version('v2', '独立核对每周汇总表。'))
  const changed = preparationGraph(job, sessions)
  assert.deepEqual(changed.search('storyToken practiceToken savedAnswerToken foreignCompanyToken'), [])
  assert.equal(changed.search('differentVersionToken').length, 1)
  attach(job, cv)
  assert.deepEqual(
    preparationGraph(job, sessions)
      .search('storyToken')
      .map((n) => n.type),
    ['story'],
  )
})

test('已投递申请使用投递时的副本，副本缺失时停止读取', () => {
  const job = sample()
  advance(job, '已投递')
  job.task.resume.snapshot.facts[1].bullets[0] = 'changedVersionToken'
  const graph = preparationGraph(job)
  assert.deepEqual(graph.search('changedVersionToken'), [])
  assert.equal(graph.nodes.get('f1').fact.bullets[0], cv.facts[1].bullets[0])
  delete job.task.submitted.snapshot
  assert.throws(() => preparationGraph(job), /投递时的简历缺失/)
})

test('本人确认保留原话，证据变化后即使疑点序号相同也不沿用', () => {
  const detail = '协助整理活动报名流程与原型。'
  const job = imported('用户调研', detail)
  const before = preparationGraph(job)
  const [gap] = before.gaps
  assert.equal(gap.quote, detail)
  assert.equal(before.nodes.get(gap.id).type, 'gap')
  const [edge] = neighbors(before, gap.id, 'experience')
  assert.equal(edge.link.status, 'unknown')
  assert.equal(edge.link.reason, detail)
  const answer = '我只画了报名页草图，未参与开发。'
  const confirmation = { [gap.key]: answer }
  preparation(job).confirmations = confirmation
  const after = preparationGraph(job)
  assert.equal(after.nodes.get(gap.id).type, 'note')
  assert.equal(after.nodes.get(gap.id).body, answer)
  assert.equal(neighbors(after, gap.id, 'experience')[0].link.label, '本人确认')
  assert.equal(after.nodes.get('f0').fact.bullets[0], detail)
  attach(job, version('revised', '协助整理社团活动的访谈记录。'))
  preparation(job).confirmations = confirmation
  const revised = preparationGraph(job)
  assert.equal(revised.gaps[0].id, gap.id)
  assert.notEqual(revised.gaps[0].key, gap.key)
  assert.deepEqual(revised.confirmed, [])
  assert.equal(revised.nodes.get(gap.id).type, 'gap')
  assert.ok(!revised.nodes.get(gap.id).text.includes(answer))
})

test('自行选定原句后生成追问，保留原始数字并拒绝跨行拼接与新增数字', () => {
  const job = imported('每周核对 50 家门店', '核对 12 家门店的退款口径。', '整理 50 家门店的入库数据。')
  const graph = preparationGraph(job)
  assert.equal(neighbors(graph, 'f0', 'probe').length, 0)
  const pick = { line: 0, kind: '数字', anchor: '12 家门店' }
  preparation(job).probes = { f0: { ...pick, answer: '检查了退款记录与订单编号。' } }
  const [choice] = neighbors(preparationGraph(job), 'f0', 'probe')
  assert.equal(choice.node.probe.intent, '验证')
  assert.equal(choice.node.answer, '检查了退款记录与订单编号。')
  assert.equal(choice.node.probe.quote, source(job).facts[0].bullets[0])
  assert.equal(choice.link.reason, choice.node.probe.quote)
  assert.match(choice.node.probe.text, /12 家门店/)
  assert.deepEqual(choice.node.probe.text.match(/\d+/g), ['12'])
  for (const change of [
    { anchor: '50 家门店' },
    { anchor: '退款口径。整理' },
    { line: 1 },
    { line: 0.5 },
    { kind: '猜测' },
  ]) {
    assert.throws(() => makeProbe(source(job).facts[0], { ...pick, ...change }))
  }
  preparation(job).probes.f0.anchor = '50 家门店'
  assert.throws(() => preparationGraph(job), /逐字/)
})

test('长文本和长标题只截取用户所选原文，保留完整字符边界', () => {
  const anchor = '使用 SQL 核对 12 家门店的退款数据'
  const line = '核对🧾'.repeat(180) + anchor + '，逐笔核查。'
  const job = imported('SQL', line)
  const long = version('long', line)
  long.facts[0].title = '🧾'.repeat(45) + '核对退款'
  attach(job, long)
  const pick = { line: 0, kind: '技术', anchor }
  preparation(job).probes = { f0: pick }
  const graph = preparationGraph(job)
  assert.equal(graph.nodes.get('f0').title, long.facts[0].title)
  assert.equal(graph.nodes.get('f0').body, line)
  assert.equal(graph.nodes.get('p0').probe.quote, anchor)
  assert.equal(graph.nodes.get('p0').probe.intent, '取舍')
  assert.throws(() => makeProbe(long.facts[0], { ...pick, anchor: 'SQL' }), /至少 8 个字符/)
  assert.throws(() => makeProbe(long.facts[0], { ...pick, anchor: line.slice(0, 84) }), /2 至 80/)
})

test('题库未召回时保留空分组，无关检索返回空结果', () => {
  const graph = preparationGraph(imported('unmatchedJobToken', 'unmatchedExperienceToken'))
  assert.equal(graph.groups.length, 5)
  assert.ok(graph.groups.every((group) => group.questions.length === 0))
  assert.deepEqual(
    graph.neighbors('bank').map((x) => x.node.id),
    [graph.role],
  )
  assert.deepEqual(graph.search('unmatchedQueryToken'), [])
  assert.throws(() => graph.search('   '), /检索/)
})

test('长段落逐字选择也不能截断原文中的整数或小数', () => {
  const text = '项目资料'.repeat(70) + '核查 12 家门店的退款口径，核对 3.5 万条订单记录。'
  const choose = (anchor) => makeProbe({ bullets: [text] }, { line: 0, kind: '数字', anchor })
  assert.equal(choose('12 家门店的退款口径').quote, '12 家门店的退款口径')
  assert.equal(choose('3.5 万条订单记录').quote, '3.5 万条订单记录')
  assert.throws(() => choose('2 家门店的退款口径'))
  assert.throws(() => choose('5 万条订单记录'))
  assert.throws(() => choose('门店的退款口径，核对 3'))
})

test('重叠日期连接两份来源，合并标题和副标题产生的疑点也能回到经历', () => {
  const job = sample()
  const resume = version('dates', '实习 2026.01 - 2026.06', '实习 2026.03 - 2026.08', '根据报名数据整理表格。')
  resume.facts[2].title = '校园项目'
  resume.facts[2].subtitle = '参与暑期报名页改版。'
  attach(job, resume)
  const graph = preparationGraph(job)
  const idsFor = (kind) => {
    const gap = graph.gaps.find((g) => g.kind === kind)
    assert.ok(gap)
    return neighbors(graph, gap.id, 'experience')
      .map((x) => x.node.fact.id)
      .sort()
  }
  assert.deepEqual(idsFor('date'), ['fact0', 'fact1'])
  assert.deepEqual(idsFor('role'), ['fact2'])
})

test('原文追问的历史回答可单独检索，只出现在答题记录中', () => {
  const job = imported('运营数据', '核对每周报名数与退款口径。')
  const attempt = {
    job: job.id,
    version: source(job).versionId,
    probe: true,
    question: '退款口径如何核查？',
    answer: 'UniqueProbeAnswer',
  }
  const prep = preparation(job)
  const choice = { line: 0, kind: '职责', anchor: '退款口径' }
  prep.probes = { f0: { ...choice, answer: attempt.answer } }
  const current = preparationGraph(job, [attempt])
  assert.deepEqual(
    current
      .search(attempt.answer)
      .map((n) => n.type)
      .sort(),
    ['answer', 'probe'],
  )
  assert.ok(!current.nodes.get('f0').text.includes(attempt.answer))
  prep.probes.f0 = { ...choice, anchor: '报名数' }
  const graph = preparationGraph(job, [attempt])
  assert.deepEqual(
    graph.search(attempt.answer).map((n) => n.type),
    ['answer'],
  )
  assert.ok(!graph.nodes.get('f0').text.includes(attempt.answer))
  attach(job, version('newer', '重新核查周报数据。'))
  assert.deepEqual(preparationGraph(job, [attempt]).search(attempt.answer), [])
})
