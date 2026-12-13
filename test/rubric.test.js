// 面试「模拟训练」评分契约单测：评价标准（rubric）与 interview-evaluate 请求/返回校验（不起浏览器）。
// 覆盖：6 个维度、1/3/5 锚定、tags→维度映射；请求体构造与服务器侧消息校验；返回校验拒绝各种非法输入，
// 尤其 evidence 必须是作答原文子串、维度数量/id/level 严格、追问/示范改写长度。
// 用法：npm test
import { DIMENSIONS, DIMENSION_IDS, dimensionById, dimensionsOf, TAG_DIMENSIONS } from '../src/core/interview-rubric.js';
import { EVALUATE_TASK, EVALUATE_SYSTEM_PROMPT, buildEvaluateRequest, validateEvaluateMessages, validateEvaluateResponse, EVALUATE_LIMITS } from '../src/core/interview-evaluate.js';

let fail = 0;
const check = (name, ok, extra = '') => { if (!ok) fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const throws = (fn, part, name) => {
  try { fn(); check(name, false, '没有抛错'); }
  catch (e) { check(name, e?.message?.includes(part), `抛错：${e?.message}`); }
};
const okCtx = () => {
  const request = buildEvaluateRequest({
    taskId: 'app-1', position: '数据分析师', industry: '互联网',
    question: { text: '讲一次你用数据解决问题的经历。', lookFor: '看拆解', frame: 'S→T→A→R', seconds: 90 },
    dimensions: [{ id: 'problem-solving', name: '解决问题', meaning: '会不会拆解', anchors: { 1: '不会', 3: '一般', 5: '很好' } }],
    answer: '我把问题拆成三步，最后转化率提升了。', history: [], facts: [],
  });
  return request;
};
const validResponse = (answer = '我把问题拆成三步，最后转化率提升了。') => ({
  dimensions: [{ dimensionId: 'problem-solving', level: 5, evidence: answer.slice(0, 8), improve: '补一个具体数字。' }],
  followUp: '具体拆成了哪三步？', rewrite: '我会先结论再拆解，最后用数字收尾。',
});

// ---------- 评价标准本身 ----------
check('rubric: exactly 6 dimensions with unique ids', DIMENSIONS.length === 6 && DIMENSION_IDS.size === 6, DIMENSIONS.map((d) => d.id).join());
check('rubric: every dimension has name / meaning / 1-3-5 anchors / non-empty types', DIMENSIONS.every((d) => d.name && d.meaning && [1, 3, 5].every((lv) => d.anchors[lv]) && d.types.length), '');
check('rubric: anchors are 1/3/5 observable behaviour in Chinese', DIMENSIONS.every((d) => ['1', '3', '5'].every((lv) => d.anchors[lv] && d.anchors[lv].length >= 4)));
check('rubric: dimensionById resolves and misses cleanly', dimensionById('communication')?.name === '沟通表达' && dimensionById('nope') === null);
check('rubric: TAG_DIMENSIONS maps only to known dimension ids', Object.values(TAG_DIMENSIONS).every((id) => DIMENSION_IDS.has(id)));
check('rubric: dimensionsOf takes explicit dimensions', dimensionsOf({ dimensions: ['communication', 'bad', 'problem-solving'] }).join() === 'communication,problem-solving');
check('rubric: dimensionsOf falls back to tags and drops unknowns', dimensionsOf({ tags: ['沟通说服', '未知标签', '成就'] }).join() === 'communication,initiative');
check('rubric: dimensionsOf empty for no match', dimensionsOf({}).length === 0);

// ---------- 请求构造 ----------
const request = okCtx();
check('request: two messages, system is the shared prompt, user is the data JSON', request.messages.length === 2 && request.messages[0].content === EVALUATE_SYSTEM_PROMPT && (() => { const u = JSON.parse(request.messages[1].content); return u.answer === '我把问题拆成三步，最后转化率提升了。' && u.taskId === 'app-1' && u.dimensions.length === 1; })());
check('request: ctx carries the exact answer and dimension ids', request.ctx.answer === '我把问题拆成三步，最后转化率提升了。' && request.ctx.dimensionIds.join() === 'problem-solving');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: '', lookFor: '', frame: '', seconds: 60 }, dimensions: [{ id: 'communication', name: '沟通表达', meaning: '', anchors: { 1: '', 3: '', 5: '' } }], answer: 'x', history: [], facts: [] }), '题目文字不能为空', 'request: empty question text rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 0 }, dimensions: [{ id: 'communication', name: '沟通表达', meaning: '', anchors: { 1: 'a', 3: 'a', 5: 'a' } }], answer: 'x', history: [], facts: [] }), '建议时长无效', 'request: seconds 0 rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 60 }, dimensions: [{ id: 'nope', name: 'x', meaning: 'x', anchors: { 1: 'a', 3: 'a', 5: 'a' } }], answer: 'x', history: [], facts: [] }), '评价维度不在标准里', 'request: unknown dimension rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 60 }, dimensions: [], answer: 'x', history: [], facts: [] }), '评价维度无效', 'request: no dimensions rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 60 }, dimensions: [{ id: 'communication', name: '沟通表达', meaning: '能不能讲清楚', anchors: { 1: 'a', 3: 'a', 5: 'a' } }], answer: 'x', history: 'not-an-array', facts: [] }), '追问历史必须是列表', 'request: non-array history rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 60 }, dimensions: [{ id: 'communication', name: '沟通表达', meaning: '能不能讲清楚', anchors: { 1: 'a', 3: 'a', 5: 'a' } }], answer: 'x', history: [], facts: {} }), '简历事实必须是列表', 'request: non-array facts rejected');
throws(() => buildEvaluateRequest({ taskId: null, position: '', industry: '', question: { text: 'q', lookFor: '', frame: '', seconds: 60, extra: 1 }, dimensions: [{ id: 'communication', name: '沟通表达', meaning: '', anchors: { 1: 'a', 3: 'a', 5: 'a' } }], answer: 'x', history: [], facts: [] }), '题目字段不完整或包含未知字段', 'request: unknown question field rejected');

// ---------- 服务器侧消息校验 ----------
check('messages: valid round-trips to the same ctx', (() => { const c = validateEvaluateMessages(request.messages); return c.answer === request.ctx.answer && c.dimensionIds.join() === request.ctx.dimensionIds.join(); })());
throws(() => validateEvaluateMessages([]), '评分请求必须包含两条消息', 'messages: wrong count rejected');
throws(() => validateEvaluateMessages([{ role: 'user', content: 'x' }, { role: 'system', content: 'y' }]), '评分消息顺序无效', 'messages: reversed roles rejected');
throws(() => validateEvaluateMessages([{ role: 'system', content: 'not the shared prompt' }, { role: 'user', content: '{}' }]), '评分系统规则不一致', 'messages: system mismatch rejected');
throws(() => validateEvaluateMessages([request.messages[0], { role: 'user', content: 'not json' }]), '评分数据必须是有效的 JSON', 'messages: non-JSON user rejected');

// ---------- 返回校验：合法与非法 ----------
const ctx = okCtx().ctx;
check('response: valid passes and normalizes', (() => { const r = validateEvaluateResponse(validResponse(), ctx); return r.dimensions.length === 1 && r.dimensions[0].level === 5 && r.followUp === '具体拆成了哪三步？'; })());
throws(() => validateEvaluateResponse(validResponse('换一段回答文字。'), ctx), '证据引用不是作答原文的片段', 'response: evidence not a substring rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), dimensions: [] }, ctx), '评分维度数量与题目适用的维度不一致', 'response: dimension count mismatch rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), dimensions: [{ dimensionId: 'communication', level: 5, evidence: 'a', improve: 'x' }] }, ctx), '评分维度不在题目适用的维度里', 'response: wrong dimension id rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), dimensions: [{ dimensionId: 'problem-solving', level: 6, evidence: 'a', improve: 'x' }] }, ctx), '评分等级必须是 1–5 的整数', 'response: level 6 rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), dimensions: [{ dimensionId: 'problem-solving', level: 2.5, evidence: 'a', improve: 'x' }] }, ctx), '评分等级必须是 1–5 的整数', 'response: non-integer level rejected');
throws(() => validateEvaluateResponse({ dimensions: validResponse().dimensions, followUp: '追问' }, ctx), '评分回答字段不完整或包含未知字段', 'response: missing rewrite rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), extra: 1 }, ctx), '评分回答字段不完整或包含未知字段', 'response: unknown top-level field rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), followUp: '' }, ctx), '追问不能为空', 'response: empty followUp rejected');
throws(() => validateEvaluateResponse({ ...validResponse(), rewrite: 'x'.repeat(EVALUATE_LIMITS.rewrite + 1) }, ctx), '示范改写过长', 'response: rewrite over limit rejected');
check('EVALUATE_TASK is the agreed task name', EVALUATE_TASK === 'interview-evaluate');

console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
