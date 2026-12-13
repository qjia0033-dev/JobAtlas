import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeProbe, preparationGraph } from '../src/preparation.js'
import {
  addJob,
  advance,
  attach,
  cv,
  initial,
  catalog,
  sampleVersion,
  preparation,
  source,
} from '../src/workspace.js'
import { setAnswer, upsertStory } from '../src/core/library.js'

const sample = () => initial('museum').apps[0]
const version = (versionId, ...lines) => ({
  versionId,
  versionName: '测试简历 ' + versionId,
  facts: lines.map((line, i) => ({ id: 'fact' + i, title: '经历 ' + (i + 1), subtitle: '', bullets: [line] })),
})
const imported = (jdText, ...lines) =>
  addJob({ apps: [] }, { company: '南溪', position: '展陈实习生', jdText }, version('first', ...lines))
const neighbors = (graph, id, type) => graph.neighbors(id).filter((row) => row.node.type === type)

test('按原文查找并双向核对来源，只展开直接相邻的节点', () => {
  const job = sample(),
    graph = preparationGraph(job)
  const hits = graph.search('同点比对')
  assert.ok(graph.search('探头').some((n) => n.type === 'requirement' && n.title.includes('探头')))
  const row = hits.find((n) => n.type === 'experience' && n.title === '青铜厅展柜告警试点')
  assert.equal(row.fact.id, 'funnel')
  assert.equal(graph.defaultId, row.id)
  const linked = neighbors(graph, row.id, 'requirement')
  const coverage = linked.find((x) => x.node.index === 2)
  assert.equal(coverage.link.reason, '试点只覆盖青铜厅 12 座展柜，未在全馆 26 个展厅上线。')
  assert.equal(coverage.link.reason, source(job).facts[1].bullets[2])
  assert.equal(coverage.link.status, 'unknown')
  assert.equal(coverage.link.label, '部分匹配')
  assert.deepEqual(
    neighbors(graph, coverage.node.id, 'experience').map((x) => x.node.id),
    [row.id],
  )
  const oneHop = graph.neighbors(coverage.node.id).map((x) => x.node.id)
  assert.ok(oneHop.includes(graph.role))
  assert.ok(oneHop.includes('q-data-solve'))
  assert.ok(!oneHop.includes('p1'))
  assert.equal(neighbors(graph, row.id, 'probe')[0].node.probe.quote, coverage.link.reason)
  assert.equal(neighbors(graph, graph.role, 'probe').length, 0)
  assert.throws(() => graph.neighbors('removed-source'), /没有这项材料/)
})

test('九个示例岗位各自的要求、主问题和追问顺序相符', () => {
  const seen = new Set()
  assert.equal(catalog.length, 9)
  for (const role of catalog) {
    const job = addJob({ apps: [] }, role, sampleVersion(role))
    const graph = preparationGraph(job)
    const requirements = neighbors(graph, graph.role, 'requirement')
    assert.equal(requirements.length, role.needs.length)
    assert.equal(requirements.length, role.roleQuestions.length)
    for (const { node } of requirements) {
      const expected = role.roleQuestions[node.index]
      assert.equal(node.title, role.needs[node.index][0])
      const connected = neighbors(graph, node.id, 'roleQuestion')
      assert.equal(connected.length, 1)
      const question = connected[0].node
      assert.ok(question.text.includes(expected.text), role.position + ' ' + expected.label)
      assert.ok(question.text.includes(expected.followUp))
      const references = neighbors(graph, question.id, 'experience')
      assert.deepEqual(
        references.map(({ node }) => node.fact.id),
        node.need.sourceIds,
      )
      for (const { link } of references) {
        assert.equal(link.reason, node.need.note)
        assert.equal(link.status, node.need.status === 'met' ? 'asserted' : 'unknown')
      }
      assert.ok(!seen.has(expected.text))
      seen.add(expected.text)
    }
  }
})

test('候选经历需经本人确认，另选原文后移除旧关联，标为缺口后两端均无关联', () => {
  const first = '用探头复核展柜温度。',
    second = '用传感器记录铜器厅温度。'
  const job = imported('探头', first, second)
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

test('岗位题主答与追问按实际绑定的要求保存，重选原文后不复用旧答', () => {
  const job = imported('探头复核', '用探头复核展柜温度。', '整理湿度计台账。')
  const question = (sessions = []) => neighbors(preparationGraph(job, sessions), 'r0', 'roleQuestion')[0].node
  const initialQuestion = question()
  const sessions = [
    {
      job: job.id,
      version: source(job).versionId,
      roleKey: initialQuestion.drill.key,
      answer: '我先检查读数是否偏移。',
      history: [{ answer: '我本人记录了时间与测点。' }],
    },
  ]
  const answered = question(sessions)
  assert.ok(answered.answer.includes(sessions[0].answer))
  assert.ok(answered.answer.includes(sessions[0].history[0].answer))
  preparation(job).notes[0] = 'fact1'
  const revised = question(sessions)
  assert.notEqual(revised.drill.key, initialQuestion.drill.key)
  assert.equal(revised.answer, '')
  preparation(job).notes[0] = 'gap'
  assert.equal(question(sessions).answer, '')
})

test('练习、追问、答案和故事只属于当前公司与简历版本，不能成为简历证据', () => {
  const state = initial('museum')
  const job = state.apps[0]
  const other = addJob(state, { company: '另一家展馆', position: job.position, jdText: '探头同点比对' }, cv)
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
  const detail = '参与恒温库搬迁，负责传感器编号、拍照和交接签认。'
  const job = imported('展品交接', detail)
  const before = preparationGraph(job)
  const [gap] = before.gaps
  assert.equal(gap.quote, detail)
  assert.equal(before.nodes.get(gap.id).type, 'gap')
  const [edge] = neighbors(before, gap.id, 'experience')
  assert.equal(edge.link.status, 'unknown')
  assert.equal(edge.link.reason, detail)
  const answer = '我只记录传感器编号并签认，没有负责库房布置。'
  const confirmation = { [gap.key]: answer }
  preparation(job).confirmations = confirmation
  const after = preparationGraph(job)
  assert.equal(after.nodes.get(gap.id).type, 'note')
  assert.equal(after.nodes.get(gap.id).body, answer)
  assert.equal(neighbors(after, gap.id, 'experience')[0].link.label, '本人确认')
  assert.equal(after.nodes.get('f0').fact.bullets[0], detail)
  attach(job, version('revised', '协助整理展柜告警记录。'))
  preparation(job).confirmations = confirmation
  const revised = preparationGraph(job)
  assert.equal(revised.gaps[0].id, gap.id)
  assert.notEqual(revised.gaps[0].key, gap.key)
  assert.deepEqual(revised.confirmed, [])
  assert.equal(revised.nodes.get(gap.id).type, 'gap')
  assert.ok(!revised.nodes.get(gap.id).text.includes(answer))
})

test('自行选定原句后生成追问，保留原始数字并拒绝跨行拼接与新增数字', () => {
  const job = imported('逐一核对 50 座展柜', '核对 12 座展柜的温度记录。', '整理 50 座展柜的编号表。')
  const graph = preparationGraph(job)
  assert.equal(neighbors(graph, 'f0', 'probe').length, 0)
  const pick = { line: 0, kind: '数字', anchor: '12 座展柜' }
  preparation(job).probes = { f0: { ...pick, answer: '检查了测温记录与展柜编号。' } }
  const [choice] = neighbors(preparationGraph(job), 'f0', 'probe')
  assert.equal(choice.node.probe.intent, '验证')
  assert.equal(choice.node.answer, '检查了测温记录与展柜编号。')
  assert.equal(choice.node.probe.quote, source(job).facts[0].bullets[0])
  assert.equal(choice.link.reason, choice.node.probe.quote)
  assert.match(choice.node.probe.text, /12 座展柜/)
  assert.deepEqual(choice.node.probe.text.match(/\d+/g), ['12'])
  for (const change of [
    { anchor: '50 座展柜' },
    { anchor: '温度记录。整理' },
    { line: 1 },
    { line: 0.5 },
    { kind: '猜测' },
  ]) {
    assert.throws(() => makeProbe(source(job).facts[0], { ...pick, ...change }))
  }
  preparation(job).probes.f0.anchor = '50 座展柜'
  assert.throws(() => preparationGraph(job), /逐字/)
})

test('长文本和长标题只截取用户所选原文，保留完整字符边界', () => {
  const anchor = '使用 SQL 核对 12 座展柜的测温数据'
  const line = '核对🧾'.repeat(180) + anchor + '，逐柜核查。'
  const job = imported('SQL', line)
  const long = version('long', line)
  long.facts[0].title = '🧾'.repeat(45) + '核对测温记录'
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
  const text = '项目资料'.repeat(70) + '核查 12 座展柜的测温记录，核对 3.5 万条告警记录。'
  const choose = (anchor) => makeProbe({ bullets: [text] }, { line: 0, kind: '数字', anchor })
  assert.equal(choose('12 座展柜的测温记录').quote, '12 座展柜的测温记录')
  assert.equal(choose('3.5 万条告警记录').quote, '3.5 万条告警记录')
  assert.throws(() => choose('2 座展柜的测温记录'))
  assert.throws(() => choose('5 万条告警记录'))
  assert.throws(() => choose('展柜的测温记录，核对 3'))
})

test('重叠日期连接两份来源，合并标题和副标题产生的疑点也能回到经历', () => {
  const job = sample()
  const resume = version('dates', '实习 2026.01 - 2026.06', '实习 2026.03 - 2026.08', '根据展品编号整理表格。')
  resume.facts[2].title = '展厅项目'
  resume.facts[2].subtitle = '参与展签更新。'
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
  const job = imported('展柜数据', '核对每周展柜数与测温记录。')
  const attempt = {
    job: job.id,
    version: source(job).versionId,
    probe: true,
    question: '测温记录如何核查？',
    answer: 'UniqueProbeAnswer',
  }
  const prep = preparation(job)
  const choice = { line: 0, kind: '职责', anchor: '测温记录' }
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
  prep.probes.f0 = { ...choice, anchor: '展柜数' }
  const graph = preparationGraph(job, [attempt])
  assert.deepEqual(
    graph.search(attempt.answer).map((n) => n.type),
    ['answer'],
  )
  assert.ok(!graph.nodes.get('f0').text.includes(attempt.answer))
  attach(job, version('newer', '重新核查周报数据。'))
  assert.deepEqual(preparationGraph(job, [attempt]).search(attempt.answer), [])
})
