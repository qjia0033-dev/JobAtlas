import test from 'node:test'
import assert from 'node:assert/strict'
import * as W from '../src/workspace.js'
import {
  KIT_MAX_GAPS,
  confirmedDetails,
  findResumeGaps,
  kitConfirmationSources,
  kitConfirmationText,
  preparationGaps,
  stripContacts,
} from '../src/core/prep-kit.js'

const project = (...bullets) => ({ id: 'project', title: '报名页改版', subtitle: '', bullets })

test('示例简历只追问社团调研中的个人职责，保留完整原话', () => {
  const gaps = preparationGaps(W.cv.facts)
  assert.equal(gaps.length, 1)
  const [gap] = gaps
  assert.equal(gap.kind, 'role')
  assert.equal(gap.quote, W.cv.facts.find((fact) => fact.id === 'research').bullets[0])
  assert.match(gap.question, /具体负责/)
  assert.deepEqual(preparationGaps([]), [])
})

test('疑点按日期、数字、职责排序，重复原句只问一次，总数最多三条', () => {
  const text = '参与报名页改版。\n报名率增长30%\n报名率增长30%\n协助撰写文档。\n2025.06 - 07'
  const gaps = findResumeGaps(text)
  assert.equal(KIT_MAX_GAPS, 3)
  assert.deepEqual(
    gaps.map((g) => g.kind),
    ['date', 'number', 'role'],
  )
  assert.match(gaps[0].question, /2025 年 6 月到 7 月/)
  assert.match(gaps[1].question, /30% 是和什么比/)
  assert.equal(gaps[2].quote, '参与报名页改版。')
})

test('明确的年月和比较基数无需补充，反向日期需要确认', () => {
  assert.deepEqual(findResumeGaps('2025年3月-6月\n报名率从 16% 提高到 20%。\n月收入环比增长 10%'), [])
  assert.match(findResumeGaps('甲公司 2026.01—2025.07')[0].question, /结束早于开始/)
})

test('只核对两段重叠的工作，经历顺序变化不会丢失确认', () => {
  const school = { id: 'school', title: '江城大学 本科', subtitle: '2022.09 - 2026.06', bullets: [] }
  const a = { id: 'a', title: '甲公司 实习', subtitle: '2024.03 - 2024.08', bullets: [] }
  const b = { id: 'b', title: '乙公司 实习', subtitle: '2024.06 - 2024.10', bullets: [] }
  const gaps = preparationGaps([school, a, b])
  assert.equal(gaps.length, 1)
  assert.match(gaps[0].question, /时间重叠/)
  assert.equal(gaps[0].key, preparationGaps([b, a, school])[0].key)
  assert.notEqual(gaps[0].key, preparationGaps([a, { ...b, title: '丙公司 实习' }])[0].key)
})

test('删除联系信息并保留微信运营经历，引用和保存键不带联系方式', () => {
  const line = '微信：公众号运营，粉丝增长 30%'
  const raw = '林夏 | 电话：+86 138 0000 0000 | 邮箱：example@example.com | 微信：hello678\r\n' + line
  assert.equal(stripContacts(raw), '林夏\n' + line)
  assert.deepEqual(preparationGaps([project(raw)]), preparationGaps([project(line)]))
})

test('按完整原文匹配回答，不能因为序号相同或截短后的内容相同而错配', () => {
  const prefix = '参与' + '项目资料整理'.repeat(8)
  const a = prefix + '甲'
  const b = prefix + '乙'
  const [first, second] = preparationGaps([project(a, b)])
  assert.equal(first.question, second.question)
  assert.notEqual(first.key, second.key)
  const answers = { [first.key]: '我负责访谈。' }
  const reordered = preparationGaps([project(b, a)])
  assert.equal(reordered[1].key, first.key)
  assert.deepEqual(confirmedDetails(reordered, answers), [
    { id: 'gap-2', question: first.question, answer: '我负责访谈。' },
  ])
  assert.deepEqual(confirmedDetails(preparationGaps([project(b)]), answers), [])
})

test('本人确认略去留白与旧答案，保留原话并依次编号', () => {
  const gaps = preparationGaps([project('参与报名页改版。', '协助整理问卷。', '配合开发测试。')])
  const answers = {
    [gaps[0].key]: '  我画了线框图。  ',
    [gaps[1].key]: '  ',
    [gaps[2].key]: '我做了回归测试。',
    stale: '不应出现',
  }
  const result = confirmedDetails(gaps, answers)
  assert.deepEqual(
    result.map((row) => row.id),
    ['gap-1', 'gap-3'],
  )
  const sources = [
    { id: 'U1', text: '问：' + gaps[0].question + '\n答：我画了线框图。' },
    { id: 'U2', text: '问：' + gaps[2].question + '\n答：我做了回归测试。' },
  ]
  assert.deepEqual(kitConfirmationSources(result), sources)
  assert.equal(kitConfirmationText(result), sources.map((row) => row.text).join('\n\n'))
})

test('无效经历、重复疑点或输入格式错误直接报错', () => {
  assert.throws(() => findResumeGaps(null), /格式无效/)
  assert.throws(() => preparationGaps(null), /数组/)
  assert.throws(() => preparationGaps([project('')]), /原文无效/)
  assert.throws(() => preparationGaps([project(), project()]), /重复/)
  const [gap] = preparationGaps(W.cv.facts)
  assert.throws(() => confirmedDetails([gap], null), /按疑点内容保存/)
  assert.throws(() => confirmedDetails([gap, { ...gap, id: 'other' }], {}), /重复/)
  assert.throws(() => confirmedDetails([gap], { [gap.key]: 1 }), /有效文字/)
})

test('本人确认不收占位符，每条最多一千字', () => {
  const gaps = preparationGaps(W.cv.facts)
  const confirm = (answer) => confirmedDetails(gaps, { [gaps[0].key]: answer })
  assert.throws(() => confirm('我负责【待补充】。'), /待填内容/)
  assert.throws(() => confirm('字'.repeat(1001)), /1000/)
  assert.equal(confirm('字'.repeat(1000))[0].answer.length, 1000)
})

test('标题、副标题和清理过的多行正文各自指向原经历', () => {
  const entries = [
    { id: 'intro', title: ' 林夏 | 电话：138 0000 0000 ', subtitle: '', bullets: ['邮箱：example@example.com'] },
    { id: 'date', title: ' 研发实习 ', subtitle: ' 2025.07 - 09 ', bullets: [] },
    { id: 'number', title: ' 项目业绩 ', subtitle: ' 报名率提高 32% ', bullets: [] },
    {
      id: 'task',
      title: '社团实践',
      subtitle: '',
      bullets: ['微信：hello678\r\n  参与  原型制作 | 手机：13800000000 '],
    },
  ]
  assert.deepEqual(
    preparationGaps(entries).map(({ quote, factIds }) => [quote, factIds]),
    [
      ['2025.07 - 09', ['date']],
      ['项目业绩 报名率提高 32%', ['number']],
      ['参与  原型制作', ['task']],
    ],
  )
  assert.deepEqual(preparationGaps(W.cv.facts)[0].factIds, ['research'])
})

test('同名、相同原话的不同经历各有来源，回答不会跟着排列顺序移动', () => {
  const first = { ...project('  协助整理访谈记录。  '), id: 'a' }
  const other = { ...project('协助整理访谈记录。 | 邮箱：contact@example.com'), id: 'b' }
  const [a, b] = preparationGaps([first, other])
  assert.equal(a.quote, b.quote)
  assert.deepEqual(a.factIds, ['a'])
  assert.deepEqual(b.factIds, ['b'])
  assert.notEqual(a.key, b.key)
  const reversed = preparationGaps([other, first])
  assert.equal(reversed[0].key, b.key)
  assert.deepEqual(confirmedDetails(reversed, { [a.key]: '我完成了转录。' }), [
    { id: 'gap-2', question: a.question, answer: '我完成了转录。' },
  ])
})

test('日期重叠精确关联两段工作，同一经历内重叠时只关联一次', () => {
  const school = { id: 'study', title: '大学本科', subtitle: '2025.01-2025.06', bullets: [] }
  const work = { id: 'job', title: '甲公司', subtitle: '2025.01-2025.06', bullets: [] }
  const internship = { id: 'internship', title: '乙公司实习', subtitle: '', bullets: ['2025.04-至今'] }
  assert.deepEqual(preparationGaps([school, work, internship])[0].factIds, ['job', 'internship'])
  const merged = { ...work, bullets: ['协作岗位 2025.04-至今'] }
  assert.deepEqual(preparationGaps([merged])[0].factIds, ['job'])
  const club = { id: 'club', title: '校园社团', subtitle: '', bullets: ['2025.04-至今'] }
  assert.deepEqual(preparationGaps([work, club]), [])
})
