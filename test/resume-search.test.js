import test from 'node:test'
import assert from 'node:assert/strict'
import { addJob, advance, matches, preparation, searchResume, source } from '../src/workspace.js'
import { resumeIndex, resumeTerms } from '../src/core/resume-search.js'
import { exportBackup, readBackup } from '../src/core/backup.js'
import { practiceProgress, updateDraft } from '../src/core/practice-progress.js'
import { practiceIdentity } from '../src/core/practice-identity.js'
import { roleQuestion } from '../src/core/role-questions.js'
import { recallItems } from '../src/core/recall.js'
import { preparationGraph } from '../src/preparation.js'
import { retrieve } from '../eval/retrieve.js'
import samples from '../eval/cases.json' with { type: 'json' }
import transfer from '../eval/transfer.json' with { type: 'json' }

const fact = (id, title, ...bullets) => ({ id, title, subtitle: '', bullets })
const stateWith = (jdText, facts) => {
  const resume = { versionName: '求职版', versionId: 'r1', facts }
  const state = { apps: [], resumes: [resume], current: null, sessions: [] }
  addJob(state, { company: '金溪', position: '财务', jdText }, resume)
  return state
}

test('单个汉字、断句两侧的汉字以及只碰巧相同的数字都不推荐经历', () => {
  const search = resumeIndex([fact('x', '展', '柜的编号为 12。', '查看；文件。')])
  for (const text of ['展柜', '会计的技能', '的', '看文', '12 天']) assert.deepEqual(search(text), [])
  assert.deepEqual(search('文件')[0].terms, ['文件'])
  assert.deepEqual(resumeTerms('𠀀学费，测\n试'), ['𠀀学', '学费'])
})

test('C++、C#、C 和 SQL、API 按整词区分，兼容全角、大小写，不在 MySQL 中命中 SQL', () => {
  const names = ['C++', 'C#', 'C', 'SQL', 'API', 'MySQL', 'FastAPI', 'R', 'Node.js']
  const search = resumeIndex(names.map((name, i) => fact('f' + i, '项目', '用' + name + '交付')))
  for (const [i, name] of names.entries()) {
    const hits = search('掌握' + name.toLowerCase())
    assert.deepEqual(hits.map((x) => x.id), ['f' + i])
    assert.deepEqual(hits[0].terms, [name])
  }
  assert.deepEqual(search('Ｃ＋＋')[0].terms, ['C++'])
  assert.deepEqual(search('Ｃ＃')[0].terms, ['C#'])
  assert.deepEqual(search('ＡＰＩ')[0].terms, ['API'])
  assert.deepEqual(search('js'), [])
})

test('复用同一版简历的索引，保留原句和标题，同分时按经历顺序展示', () => {
  const facts = ['z', 'b', 'a', 'd'].map((id) => fact(id, '工单', '查明细。', '关闭工单。'))
  const { apps: [job] } = stateWith('处理工单', facts)
  const before = structuredClone(job)
  const [need] = matches(job).requirements
  assert.deepEqual(need.candidates.map(({ id }) => id), ['z', 'b', 'a'])
  assert.deepEqual(searchResume(job, '处理工单', 4).map(({ id }) => id), ['z', 'b', 'a', 'd'])
  assert.deepEqual(need.candidates[0].terms, ['工单'])
  assert.equal(need.candidates[0].text, '查明细。\n关闭工单。')
  assert.ok(need.candidates.every((c) => c.score === need.candidates[0].score && c.score > 0))
  assert.equal(need.note, '工单\n查明细。\n关闭工单。')
  assert.deepEqual(need.sourceIds, ['z'])
  assert.equal(need.status, 'pending')
  assert.deepEqual(job, before)
  for (const choice of ['d', 'gap']) {
    preparation(job).notes[0] = choice
    const [updated] = matches(job).requirements
    assert.deepEqual(updated.sourceIds, choice === 'gap' ? [] : [choice])
    assert.deepEqual(updated.candidates, need.candidates)
  }
})

test('重复编号、无原文、空查询与非法条数均直接报错', () => {
  const row = fact('x', '工作', '写测试。')
  for (const rows of [[], [row, row], [fact('x', '记录')], [fact('', '单位', '工作')]])
    assert.throws(() => resumeIndex(rows), TypeError)
  const search = resumeIndex([row])
  for (const x of ['', null, 1]) assert.throws(() => search(x), TypeError)
  for (const k of [0, 31, NaN, 1.5]) assert.throws(() => search('测试', k), TypeError)
})

test('两个测试集的参考答案和类别不会影响排序，旧版能独立复现', () => {
  for (const sample of [...samples, ...transfer]) {
    const masked = { ...sample, requirements: sample.requirements.map(({ text }) => ({ text })) }
    const list = retrieve(sample)
    assert.deepEqual(list.map((r) => r.ranked), retrieve(masked).map((r) => r.ranked))
    assert.deepEqual(list.map((r) => r.baseline.ranked), retrieve(sample, { baseline: true }).map((r) => r.ranked))
    assert.ok(list.every((r) => r.status === 'pending' && r.ranked.length <= 3))
  }
  const oldError = retrieve(samples[0]).find((r) => r.factId === 'quality')
  assert.deepEqual(oldError.baseline.ranked[0].terms, ['的'])
  assert.equal(oldError.first, null)
})

test('恢复旧备份时，待核对的推荐消失也能继续原草稿、已练题和记忆图谱', () => {
  const state = stateWith('查询重复的款项\n排查错误的账目', [fact('order', '采购', '记录物料的价格。')])
  const [job] = state.apps
  const resume = source(job)
  const [a, b] = matches(job).requirements.map((r, i) => {
    assert.deepEqual(r.sourceIds, [])
    return roleQuestion(job, { ...r, sourceIds: ['order'] }, i, resume)
  })
  const attempt = {
    job: job.id, name: resume.versionName, version: resume.versionId, key: 'a1',
    roleKey: a.key, question: a.text, answer: '先查流水号。', ts: 100, history: [],
  }
  state.sessions.push(attempt)
  const draft = { answer: '统计错账', follow: '核对原始凭证', ts: 120 }
  preparation(job).practiceDrafts = { [b.key]: draft }
  advance(job, '已投递')
  const saved = exportBackup(state)
  const { apps: [restored], sessions } = readBackup(saved)
  const current = practiceProgress(restored, sessions)
  assert.equal(current.done, 1)
  assert.deepEqual(current.items[0].entry, attempt)
  assert.equal(current.next.draftSourceChanged, true)
  assert.deepEqual(current.next.draft, draft)
  assert.equal(preparationGraph(restored, sessions).nodes.get('d0').savedKey, 'a1')
  const next = { ...attempt, key: 'a2', roleKey: current.items[0].drill.key, ts: 130 }
  const review = recallItems([...sessions, next], restored)
  assert.equal(review.length, 1)
  assert.equal(review[0].count, 2)
  assert.equal(review[0].entry, next)
  updateDraft(restored, current.next.drill.key, { answer: '写完了。', follow: '' }, 140)
  assert.deepEqual(Object.keys(preparation(restored).practiceDrafts), [current.next.drill.key])
  assert.equal(practiceProgress(restored, sessions).next.draftSourceChanged, false)
  assert.equal(preparation(job).practiceDrafts[b.key], draft)
})

test('仅待核对的推荐变化不改题号，确认内容、确认状态、题目和简历签名仍须完全一致', () => {
  const identity = (status, ids, key = 'bound|r1|abc', prompt = '你做过吗？') =>
    practiceIdentity(JSON.stringify(['公司', '岗位', 0, '要求', status, ids, 'r1', key, prompt, '请举例。']))
  assert.equal(identity('pending', ['old']), identity('pending', ['other'], 'submitted|r1|abc'))
  assert.notEqual(identity('pending', ['old']), identity('pending', [], 'bound|r1|def'))
  assert.notEqual(identity('pending', ['old']), identity('pending', [], 'bound|r1|abc', '新版问题'))
  for (const status of ['met', 'partial', 'gap']) {
    assert.notEqual(identity('pending', ['old']), identity(status, ['old']))
    assert.notEqual(identity(status, ['old']), identity(status, ['other']))
  }
})
