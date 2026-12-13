export const FIT_GATES = ['graduation', 'education', 'language'];
export const FIT_SCORES = ['skills', 'experience', 'education'];
const FORBIDDEN_IDS = new Set(['__proto__', 'prototype', 'constructor']);
const GATE_VERDICTS = new Set(['pass', 'flag', 'fail', 'unverified', 'none']);
const REQUIREMENT_STATUS = new Set(['met', 'partial', 'gap']);
const MAX_REQUIREMENTS = 30;
function fail(message) { throw new TypeError(message); }
function exactKeys(value, expected, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(`${label}必须是对象。`);
  const actual = Object.keys(value);
  if (actual.length !== expected.length || expected.some((key) => !Object.hasOwn(value, key))) {
    fail(`${label}字段不完整或包含未知字段。`);
  }
}
function text(value, label) {
  if (typeof value !== 'string') fail(`${label}必须是文字。`);
}
function filled(value, label) {
  text(value, label);
  if (!value.trim()) fail(`${label}不能为空。`);
}
function texts(value, label) {
  if (!Array.isArray(value)) fail(`${label}必须是文字列表。`);
  for (const item of value) if (typeof item !== 'string') fail(`${label}必须是文字列表。`);
}
function sourceId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(value) || FORBIDDEN_IDS.has(value)) {
    fail('AI 原经历编号无效。');
  }
}
function selectedIds(ids) {
  texts(ids, '已选经历编号');
  if (!ids.length) fail('请先选择至少一段经历。');
  const selected = new Set();
  for (const id of ids) {
    sourceId(id);
    if (selected.has(id)) fail('已选经历编号重复。');
    selected.add(id);
  }
  return selected;
}
function evidence(item, selected, hasSkills, label) {
  if (!Array.isArray(item.sourceIds)) fail(`${label}证据必须是列表。`);
  const seen = new Set();
  for (const id of item.sourceIds) {
    sourceId(id);
    if (!selected.has(id) || seen.has(id)) fail(`${label}引用了未选择或重复的经历。`);
    seen.add(id);
  }
  if (typeof item.fromSkills !== 'boolean') fail(`${label}技能来源必须是是否值。`);
  if (item.fromSkills && !hasSkills) fail(`${label}引用了空的技能栏。`);
  return item.sourceIds.length > 0 || item.fromSkills;
}
export function validateResumeFitResponse(input, meta) {
  const response = input;
  const selected = selectedIds(meta.sourceIds);
  exactKeys(response, ['gates', 'scores', 'requirements', 'advice'], 'AI 匹配评估');
  if (!Array.isArray(response.gates) || response.gates.length !== FIT_GATES.length) fail('AI 硬性条件不完整。');
  const gates = {};
  for (const gate of response.gates) {
    exactKeys(gate, ['kind', 'verdict', 'requirement', 'note', 'sourceIds', 'fromSkills'], 'AI 硬性条件');
    if (!FIT_GATES.includes(gate.kind) || Object.hasOwn(gates, gate.kind)) fail('AI 硬性条件类型无效或重复。');
    if (!GATE_VERDICTS.has(gate.verdict)) fail('AI 硬性条件结论无效。');
    text(gate.requirement, 'AI 硬性条件要求');
    filled(gate.note, 'AI 硬性条件说明');
    const proven = evidence(gate, selected, meta.hasSkills, 'AI 硬性条件');
    if ((gate.verdict === 'none') !== !gate.requirement.trim()) fail('AI 硬性条件要求与结论不一致。');
    if (['pass', 'flag', 'fail'].includes(gate.verdict) && !proven) fail('AI 硬性条件结论缺少经历证据。');
    if (gate.verdict === 'unverified' && proven) fail('AI 待核实条件不应引用证据。');
    gates[gate.kind] = { verdict: gate.verdict, requirement: gate.requirement, note: gate.note,
      sourceIds: [...gate.sourceIds], fromSkills: gate.fromSkills };
  }
  exactKeys(response.scores, FIT_SCORES, 'AI 匹配分数');
  for (const key of FIT_SCORES) {
    const score = response.scores[key];
    if (!Number.isInteger(score) || score < 0 || score > 100) fail('AI 匹配分数必须是 0-100 的整数。');
  }
  if (!Array.isArray(response.requirements) || !response.requirements.length || response.requirements.length > MAX_REQUIREMENTS) fail('AI 岗位要求清单数量无效。');
  const requirements = response.requirements.map((item) => {
    exactKeys(item, ['text', 'priority', 'status', 'note', 'sourceIds', 'fromSkills'], 'AI 岗位要求');
    filled(item.text, 'AI 岗位要求');
    if (!['must', 'plus'].includes(item.priority)) fail('AI 岗位要求类型无效。');
    if (!REQUIREMENT_STATUS.has(item.status)) fail('AI 岗位要求结论无效。');
    filled(item.note, 'AI 岗位要求说明');
    const proven = evidence(item, selected, meta.hasSkills, 'AI 岗位要求');
    if ((item.status === 'gap') === proven) fail('AI 岗位要求结论与证据不一致。');
    return { text: item.text, priority: item.priority, status: item.status, note: item.note,
      sourceIds: [...item.sourceIds], fromSkills: item.fromSkills };
  });
  filled(response.advice, 'AI 投递建议');
  return { gates, scores: { ...response.scores }, requirements, advice: response.advice };
}
export const FIT_WEIGHTS = Object.freeze({ skills: 40, experience: 40, education: 20 });
const FIT_LEVELS = [[75, '高度匹配'], [60, '较为匹配'], [45, '一般匹配'], [30, '匹配较弱'], [0, '不太匹配']];
export function summarizeFit(result) {
  const total = Math.round(FIT_SCORES.reduce((sum, key) => sum + result.scores[key] * FIT_WEIGHTS[key], 0) / 100);
  const blocked = Object.values(result.gates).some((gate) => gate.verdict === 'fail');
  const count = (priority, status) => result.requirements.filter((item) => item.priority === priority && item.status === status).length;
  return {
    total,
    blocked,
    level: blocked ? '硬性条件不符' : FIT_LEVELS.find(([min]) => total >= min)[1],
    must: { met: count('must', 'met'), partial: count('must', 'partial'), gap: count('must', 'gap') },
    plus: { met: count('plus', 'met'), partial: count('plus', 'partial'), gap: count('plus', 'gap') },
  };
}
