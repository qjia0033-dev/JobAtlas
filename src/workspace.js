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
import { resumeIndex } from './core/resume-search.js'
import { pickQuestions } from './core/questions-for-job.js'
import { emptyInterview } from './core/library.js'
import { redact } from './core/redact.js'
import { questions } from './questions.js'

import { cv, jobs, aiCv, productJobs, catalog, sampleVersion } from './demo-case.js'
export { cv, jobs, aiCv, productJobs, catalog, sampleVersion }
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
  if (
    findTask(
      state.apps.filter((a) => isExample(a) === catalog.includes(item)),
      { ...item, kind: 'pos' },
    )
  )
    throw Error('该岗位已在看板中。')
  const app = taskFromJD(item, { now: Date.now() })
  app.industry = item.industry || ''
  app.example = catalog.includes(item)
  app.note = item.note?.trim() ?? ''
  attach(app, version)
  state.apps.push(app)
  state.current = app.id
  return app
}
export function initial(scenario = 'product') {
  const roles = scenario === 'museum' ? jobs : productJobs
  const resume = sampleVersion(roles[0])
  const data = { apps: [], resumes: [structuredClone(resume)], sessions: [] }
  const first = addJob(data, roles[0], resume)
  advance(addJob(data, roles[1], resume), '已投递')
  advance(addJob(data, roles[2], resume), '面试')
  data.current = first.id
  return data
}
export function addExample(s, role) {
  const version = sampleVersion(role)
  if (!s.resumes.some((v) => v.versionId === version.versionId)) s.resumes.push(structuredClone(version))
  return addJob(s, role, version)
}
export function isExample(job) {
  if (typeof job.example === 'boolean') return job.example
  // Existing workspaces predate the origin field. Recognize only an exact built-in posting.
  return catalog.some(
    (j) => j.position === job.position && j.company === job.company && j.jdText === jdText(job),
  )
}
export function getFixture(job) {
  if (!isExample(job)) return
  const fixture = catalog.find(
    (j) => j.position === job.position && j.company === job.company && j.jdText === jdText(job),
  )
  if (!fixture) return
  const version = sampleVersion(fixture)
  if (
    source(job).versionId === version.versionId &&
    canonical((job.task.submitted ?? job.task.resume).snapshot) === canonical(version)
  )
    return fixture
}
export function searchResume(job, query, limit = 3) {
  return resumeIndex(source(job).facts)(query, limit)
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
  const search = resumeIndex(facts)
  const { notes } = preparation(job)
  return {
    requirements: jdText(job)
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text, i) => {
        const candidates = search(text)
        const manual = notes[i]
        if (manual) {
          const f = facts.find((f) => f.id === manual)
          return {
            text,
            candidates,
            note: f ? f.bullets.join('\n') : '已标记为待补充。',
            sourceIds: f ? [f.id] : [],
            status: f ? 'met' : 'gap',
          }
        }
        const [hit] = candidates
        return {
          text,
          candidates,
          status: 'pending',
          note: hit ? hit.title + '\n' + hit.text : '没有找到相同的字词。你可以自己选一段经历，或标记为待补充。',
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
export function supportsReplay(job) {
  return [jobs[0], productJobs[0]].includes(getFixture(job))
}
export function replay(job) {
  if (getFixture(job) === productJobs[0]) {
    const ctx = context(job, demoQuestion)
    const answer = '我用 200 条历史工单评估检索效果。上线后客服解决率从 71% 升至 84%。'
    const reference = validateTrainingReference(
      {
        answer:
          '我用 200 条历史工单做离线评估，按制度生效日期过滤过期条款。前五条命中率从 71% 升至 84%，没有评估线上解决率。',
        points: [
          { id: 'p1', text: '评估样本', factId: 'kb', quote: '200 条历史工单' },
          { id: 'p2', text: '检索改动', factId: 'kb', quote: '按制度生效日期过滤过期条款' },
          { id: 'p3', text: '指标边界', factId: 'kb', quote: '仅做离线评估，未测线上解决率' },
        ],
      },
      ctx,
    )
    const result = validateTrainingCoach(
      {
        score: 72,
        good: [{ text: '交代了样本数量。', evidence: '200 条历史工单' }],
        missing: [{ pointId: 'p2', reason: '补充检索规则是怎样调整的。' }],
        corrections: [
          {
            quote: '上线后客服解决率从 71% 升至 84%。',
            kind: 'conflict',
            reason: '这两个数字衡量前五条结果能否找到正确依据。是否解决了用户问题，还要看真实服务记录。',
            factId: 'kb',
            sourceQuote: '仅做离线评估，未测线上解决率',
          },
        ],
        rewrite: reference.answer,
        followUp: '如果要验证线上解决率，你会怎样定义一次解决？',
      },
      { context: ctx, reference, answer },
    )
    return { answer, reference, result }
  }

  if (getFixture(job) !== jobs[0])
    throw Error('该示例仅适用于栖光展陈的现场交付工程师和沈砚秋的现场交付版简历。')
  const ctx = context(job, demoQuestion)
  const answer =
    '我用便携温湿度计与柜内探头做同点比对，发现三处湿度读数偏移。后来我把告警系统上线到了全馆 26 个展厅。'
  const reference = validateTrainingReference(
    {
      answer:
        '我在青铜厅用便携温湿度计和柜内探头做同点比对，发现三处湿度读数偏移。我还对照两周告警日志、开柜记录和空调启停时间逐条复核。交付范围是 12 座展柜的试点，未在全馆 26 个展厅上线。',
      points: [
        { id: 'p1', text: '同点比对', factId: 'funnel', quote: '用便携温湿度计与柜内探头做同点比对' },
        {
          id: 'p2',
          text: '说明如何复核告警',
          factId: 'funnel',
          quote: '对照两周告警日志、开柜记录和空调启停时间',
        },
        { id: 'p3', text: '说明交付范围', factId: 'funnel', quote: '未在全馆 26 个展厅上线' },
      ],
    },
    ctx,
  )
  const result = validateTrainingCoach(
    {
      score: 72,
      good: [{ text: '说清了测量方法和异常点。', evidence: '发现三处湿度读数偏移' }],
      missing: [{ pointId: 'p2', reason: '交代你如何复核每条告警。' }],
      corrections: [
        {
          quote: '后来我把告警系统上线到了全馆 26 个展厅。',
          kind: 'conflict',
          reason: '简历记录的是青铜厅 12 座展柜的试点。需要把试点范围说清楚。',
          factId: 'funnel',
          sourceQuote: '未在全馆 26 个展厅上线',
        },
      ],
      rewrite: reference.answer,
      followUp: '从青铜厅扩到全馆，哪些现场条件要重新测量？',
    },
    { context: ctx, reference, answer },
  )
  return { answer, reference, result }
}
