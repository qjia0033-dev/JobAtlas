import { taskFromJD, bindResume, freezeSubmission, jdText, findTask } from './core/task.js'
import { applyStatus } from './core/status.js'
import { resumeSource } from './core/resume.js'
import { validateResumeFitResponse, summarizeFit, FIT_GATES } from './core/fit.js'
import {
  canonical,
  validateTrainingReference,
  validateTrainingCoach,
  validateTrainingContext,
} from './core/training.js'
import { rankLexicalDocuments } from './core/search.js'
import { pickQuestions } from './core/questions-for-job.js'
import { emptyInterview } from './core/library.js'
import { redact } from './core/redact.js'
import { questions } from './questions.js'

const fact = (id, title, subtitle, ...bullets) => ({ id, title, subtitle, bullets })
export const cv = {
  versionId: 'campus-v1',
  versionName: '林夏 · 数据分析版',
  facts: [
    fact('school', '信息管理与信息系统', '南湖大学 · 本科', '预计 2027 年毕业，修读统计学和数据库课程。'),
    fact(
      'funnel',
      '校园活动报名页优化',
      '产品分析 · 项目负责人',
      '用 SQL 按设备拆分报名漏斗，定位到手机端上传附件时流失。',
      '邀请 5 位同学试填，建议报名后再补交材料。',
      '改版前后手机端报名完成率分别为 62% 和 76%，未做随机对照实验。',
    ),
    fact(
      'store',
      '门店经营周报',
      '零售运营实习生',
      '用 Python 清洗订单，统一 12 家门店的退款口径。',
      '用 Power BI 制作经营看板，每周向运营团队讲解异常。',
    ),
    fact(
      'research',
      '社团活动调研',
      '校园实践 · 小组成员',
      '访谈 8 位社团负责人，整理报名流程中的共性问题，参与制作原型。',
    ),
  ],
}
const row = (company, position, city, industry, needs, scores) => ({
  company,
  position,
  city,
  cities: [city],
  industry,
  kind: 'pos',
  type: '校招',
  needs,
  scores,
  jdText: needs.map((x) => x[0]).join('\n'),
})
export const jobs = [
  row(
    '澄海科技',
    '数据分析师',
    '上海',
    '互联网',
    [
      ['使用 SQL 拆解用户转化漏斗', 'funnel', 0, 'met'],
      ['用可视化看板跟踪业务指标', 'store', 1, 'met'],
      ['设计 A/B 实验并评估改版效果', 'funnel', 2, 'partial', 'data-solve'],
      ['有用户留存分析经验优先', null, 0, 'gap'],
    ],
    [85, 75, 90],
  ),
  row(
    '青禾网络',
    '产品经理',
    '杭州',
    '互联网',
    [
      ['独立完成用户访谈和需求分析', 'research', 0, 'partial', 'team-role'],
      ['依据数据推动体验优化', 'funnel', 1, 'met'],
      ['主导跨部门需求评审', null, 0, 'gap'],
    ],
    [75, 70, 90],
  ),
  row(
    '方格智能',
    'AI 解决方案工程师',
    '深圳',
    '人工智能',
    [
      ['梳理业务流程与客户需求', 'research', 0, 'partial', 'feature-priority'],
      ['使用 Python 清洗业务数据', 'store', 0, 'met'],
      ['有大模型生产部署经验', null, 0, 'gap'],
    ],
    [66, 55, 90],
  ),
  row(
    '云屿零售',
    '商业分析师',
    '上海',
    '快消零售',
    [
      ['统一经营指标口径', 'store', 0, 'met'],
      ['向业务团队讲解数据', 'store', 1, 'met'],
      ['制定渠道定价策略', null, 0, 'gap'],
    ],
    [82, 81, 90],
  ),
  row(
    '星屿设计',
    '用户研究员',
    '杭州',
    '互联网',
    [
      ['独立设计访谈提纲', 'research', 0, 'partial', 'team-role'],
      ['观察产品使用过程', 'funnel', 1, 'met'],
      ['有问卷抽样经验优先', null, 0, 'gap'],
    ],
    [71, 64, 90],
  ),
  row(
    '萤石云图',
    '数据产品经理',
    '北京',
    '互联网',
    [
      ['定义指标口径', 'store', 0, 'met'],
      ['独立搭建经营看板', 'store', 1, 'met'],
      ['平台权限管理经验', null, 0, 'gap'],
    ],
    [78, 73, 90],
  ),
]
export function source(job) {
  const r = resumeSource(job, null)
  if (job.task.submitted && r.kind !== 'submitted') throw Error('投递时的简历缺失，已停止。')
  if (!r.facts.length || r.kind === 'profile') throw Error('请先确认简历内容。')
  return r
}
export function attach(job, version) {
  if (job.task.submitted) throw Error('已投递的岗位保留投递时版本。')
  if (!version.facts.length || version.facts.length > 30) throw Error('每份简历需要 1 至 30 条确认过的经历。')
  bindResume(job, { ...version, now: Date.now() })
  job.task.resume.snapshot = structuredClone(version)
  job.prep ??= {}
  job.prep[version.versionId] ??= { notes: {}, library: emptyInterview() }
}
export function preparation(job) {
  return job.prep[source(job).versionId]
}
export function advance(job, to, options = {}) {
  applyStatus(job, to, options)
  if (to !== '待投递' && to !== '已结束' && !job.task.submitted)
    freezeSubmission(job, { now: Date.now(), profileUpdated: job.task.resume.boundAt })
}
export function addJob(state, item, version) {
  if (item.jdText.split(/\r?\n/).filter((s) => s.trim()).length > 30)
    throw Error('岗位描述最多 30 项，请每行填写一项。')
  if (!item.position.trim() || !item.company.trim()) throw Error('请填写公司和岗位名称。')
  if (findTask(state.apps, { ...item, kind: 'pos' })) throw Error('该岗位已在看板中。')
  const app = taskFromJD(item, { now: Date.now() })
  app.industry = item.industry || ''
  attach(app, version)
  state.apps.push(app)
  state.current = app.id
  return app
}
export function initial() {
  const data = { apps: [], resumes: [structuredClone(cv)], sessions: [] }
  const first = addJob(data, jobs[0], cv)
  advance(addJob(data, jobs[1], cv), '已投递')
  advance(addJob(data, jobs[2], cv), '面试')
  data.current = first.id
  return data
}
export function getFixture(job) {
  if (canonical((job.task.submitted ?? job.task.resume).snapshot) !== canonical(cv)) return undefined
  return jobs.find(
    (j) =>
      j.position === job.position &&
      j.company === job.company &&
      j.jdText === jdText(job) &&
      source(job).versionId === cv.versionId,
  )
}
export function matches(job) {
  const { facts } = source(job),
    fixture = getFixture(job)
  if (fixture) {
    const requirements = fixture.needs.map(([text, id, n, status]) => ({
      text,
      priority: text.includes('优先') ? 'plus' : 'must',
      status,
      note: id ? facts.find((f) => f.id === id).bullets[n] : '简历中没有这项经历的直接证据。',
      sourceIds: id ? [id] : [],
      fromSkills: false,
    }))
    const [skills, experience, education] = fixture.scores
    const fit = validateResumeFitResponse(
      {
        scores: { skills, experience, education },
        requirements,
        gates: FIT_GATES.map((kind) => ({
          kind,
          verdict: 'none',
          note: '岗位未列出此条件。',
          requirement: '',
          sourceIds: [],
          fromSkills: false,
        })),
        advice: '优先核对未覆盖的岗位要求。',
      },
      { sourceIds: facts.map((f) => f.id), hasSkills: false },
    )
    return { ...fit, summary: summarizeFit(fit) }
  }
  const docs = facts.map((f) => ({ id: f.id, text: f.title + '\n' + f.bullets.join('\n') }))
  return {
    requirements: jdText(job)
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text, i) => {
        const manual = preparation(job).notes[i]
        if (manual) {
          const f = facts.find((f) => f.id === manual)
          return {
            text,
            note: f ? f.bullets.join('\n') : '已标记为待补充。',
            sourceIds: f ? [f.id] : [],
            status: f ? 'met' : 'gap',
          }
        }
        const [hit] = rankLexicalDocuments(text, docs, 1)
        return {
          text,
          status: 'pending',
          note: hit ? hit.text : '没有找到相同词语，请自行核对。',
          sourceIds: hit ? [hit.id] : [],
        }
      }),
  }
}
export function suggested(job, library, exclude = new Set()) {
  return pickQuestions(
    { jd: jdText(job), position: job.position, company: job.company, industryKey: job.industry },
    exclude,
    library,
  )
}
export function context(job, q, history = []) {
  const r = source(job)
  return validateTrainingContext({
    target: { company: redact(job.company), role: redact(job.position), jd: redact(jdText(job)) },
    question: { id: q.id, text: q.text },
    source: {
      versionId: r.versionId,
      facts: r.facts.map((f) => ({
        id: f.id,
        title: redact(f.title),
        subtitle: redact(f.subtitle),
        bullets: f.bullets.map((x) => redact(x)),
      })),
    },
    history: history.map((t) => ({ question: t.question, answer: redact(t.answer) })),
  })
}
export const demoQuestion = questions.find((q) => q.id === 'data-solve')
export function replay(job) {
  if (getFixture(job) !== jobs[0]) throw Error('该示例仅适用于澄海科技的数据分析师和林夏的数据分析版简历。')
  const ctx = context(job, demoQuestion)
  const answer =
    '我用 SQL 拆分了报名漏斗，发现手机端上传附件时流失最多。我建议把上传移到报名后，完成率从 62% 升到 76%。通过 A/B 实验证明了这个改动有效。'
  const reference = validateTrainingReference(
    {
      answer:
        '我用 SQL 拆分报名漏斗，发现手机端流失集中在附件上传。我邀请 5 位同学试填，建议延后补交。改版前后完成率分别为 62% 和 76%，没有做随机对照。',
      points: [
        { id: 'p1', text: '按设备拆分漏斗', factId: 'funnel', quote: '用 SQL 按设备拆分报名漏斗' },
        { id: 'p2', text: '邀请同学试填验证问题', factId: 'funnel', quote: '邀请 5 位同学试填' },
        { id: 'p3', text: '说明前后对比的局限', factId: 'funnel', quote: '未做随机对照实验' },
      ],
    },
    ctx,
  )
  const result = validateTrainingCoach(
    {
      score: 72,
      good: [{ text: '用数据定位到了具体步骤。', evidence: '发现手机端上传附件时流失最多' }],
      missing: [{ pointId: 'p2', reason: '讲讲如何验证上传流程确实造成了阻力。' }],
      corrections: [
        {
          quote: '通过 A/B 实验证明了这个改动有效。',
          kind: 'conflict',
          reason: '前后对比无法单独证明因果。建议保留数字，说明比较方式。',
          factId: 'funnel',
          sourceQuote: '未做随机对照实验',
        },
      ],
      rewrite: reference.answer,
      followUp: '如果要验证因果关系，你会怎样划分实验组和对照组？',
    },
    { context: ctx, reference, answer },
  )
  return { answer, reference, result }
}
