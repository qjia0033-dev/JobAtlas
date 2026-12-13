import {hash32,nextApplicationUpdated} from './status.js'
const SUFFIX_FULL = /(股份|有限|责任|公司|集团|控股|科技|中国)$/;
export function normalizeCompany(name) {
  const raw = String(name || '').trim();
  let s = raw.replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, '');
  for (let i = 0; i < 6; i++) {
    const next = s.replace(SUFFIX_FULL, '');
    if (next === s) break;
    s = next;
  }
  return (s || raw.replace(/\s+/g, '')).toLowerCase();
}
export const TASK_VERSION = 1;

// 和插件 jobs.js 的 GENERIC_POS 同一条规则：通用岗位（「…类岗位」「（多个）」）不当作具体岗位名
const GENERIC_POS = /类岗位|（多个）/;
const text = (v) => String(v ?? '').trim();

// 新记录的 id：和插件 addFromRow 同一写法
const newId = (now) => now.toString(36) + Math.random().toString(36).slice(2, 7);

// 职位库一行的 id：和插件 jobs.js toRow 同一公式（公司 / 岗位 / 链接各自去空白），插件才能按 jobId 认出这条记录
const rowId = (row) => hash32(`${text(row.company)}|${text(row.position)}|${text(row.url)}`);
export function taskFromJD({ company, position, city, url, deadline, jdText: raw } = {}, { now } = {}) {
  const body = text(raw);
  if (!body) throw new Error('请先粘贴完整岗位描述');
  if (!Number.isSafeInteger(now)) throw new Error('缺少创建时间，无法建立求职任务');
  const f = { company: text(company), position: text(position), city: text(city), url: text(url), deadline: text(deadline) };
  return {
    id: newId(now), key: '', url: f.url, company: f.company, position: f.position, city: f.city, type: '', batch: '',
    jobId: f.company ? hash32(`${f.company}|${f.position}|${f.url}`) : '',
    status: '待投递', date: '', deadline: f.deadline, note: '', updated: now,
    round: '', endReason: '', locked: [],
    history: [{ ts: now, from: null, to: '待投递', source: 'task' }],
    jd: { title: '', city: '', deadline: '', requirements: [], responsibilities: [], rawText: raw, extractedAt: now, source: 'paste' },
    task: { v: TASK_VERSION, source: { kind: 'paste' }, prep: 'selected', createdAt: now },
  };
}
export function findTask(apps, row) {
  if (!row) return undefined;
  const key = text(row.companyKey) || normalizeCompany(text(row.company));
  const keyOf = (a) => a.companyKey || normalizeCompany(a.company);
  const id = text(row.id) || rowId(row);
  if (row.kind === 'pos') {
    const pos = GENERIC_POS.test(text(row.position)) ? '' : text(row.position);
    return apps.find((a) => a && ((id && a.jobId === id) || (keyOf(a) === key && (a.position || '') === pos)));
  }
  return apps.find((a) => a && (keyOf(a) === key || (text(row.url) && a.url && a.url === text(row.url))));
}

// JD 原文：优先 rawText；没有就用插件抽取的要求 + 职责拼起来；都没有返回 ''
export function jdText(app) {
  const jd = app?.jd;
  if (!jd || typeof jd !== 'object') return '';
  if (text(jd.rawText)) return jd.rawText;
  const lines = [...(Array.isArray(jd.requirements) ? jd.requirements : []), ...(Array.isArray(jd.responsibilities) ? jd.responsibilities : [])];
  return lines.map(text).filter(Boolean).join('\n');
}

// 保存 JD：原有的结构化字段留着，rawText 换成新的；老记录没有 task 就补一个（来源记「手动」，不猜它从哪来）
export function setJD(app, raw, { now } = {}) {
  if (!text(raw)) throw new Error('请填写岗位描述');
  if (!Number.isSafeInteger(now)) throw new Error('缺少保存时间');
  const updated = nextApplicationUpdated(app.updated === undefined ? 0 : app.updated);
  const jd = app.jd && typeof app.jd === 'object' ? app.jd : { title: '', city: '', deadline: '', requirements: [], responsibilities: [] };
  app.jd = { ...jd, rawText: raw, extractedAt: now, source: jd.source || 'paste' };
  ensureTask(app, now);
  app.updated = updated;
  return app;
}

// 老记录没有 task 就补一个（来源记「手动」，不猜它从哪来）
function ensureTask(app, now) {
  if (!app.task || typeof app.task !== 'object') app.task = { v: TASK_VERSION, source: { kind: 'manual' }, prep: 'selected', createdAt: now };
  return app.task;
}
export function bindResume(app, { versionId, versionName, now } = {}) {
  if (!text(versionId)) throw new Error('缺少简历版本编号，无法绑定');
  if (typeof versionName !== 'string') throw new Error('缺少简历版本名称，无法绑定');
  if (!Number.isSafeInteger(now)) throw new Error('缺少绑定时间');
  const updated = nextApplicationUpdated(app.updated === undefined ? 0 : app.updated);
  const task = ensureTask(app, now);
  task.resume = { versionId, versionName, boundAt: now };
  if (task.prep !== 'filled') task.prep = 'preparing';
  app.updated = updated;
  return app;
}
export function freezeSubmission(app, { now, profileUpdated } = {}) {
  if (!app?.task || typeof app.task !== 'object' || app.task.submitted) return app;
  if (!Number.isSafeInteger(now)) throw new Error('缺少提交时间，无法记录提交时用的简历');
  const updated = nextApplicationUpdated(app.updated === undefined ? 0 : app.updated);
  const resume = app.task.resume;
  const matched = Boolean(resume?.snapshot && resume.versionId===resume.snapshot.versionId && resume.boundAt===profileUpdated);
  if(!matched)throw Error('简历版本不一致，无法冻结投递记录。')
  app.task.submitted = {
    at: now, profileUpdated, matched,
    versionId: resume?.versionId ?? null, versionName: resume?.versionName ?? null,
    snapshot: matched && resume.snapshot ? structuredClone(resume.snapshot) : null,
  };
  app.updated = updated;
  return app;
}
