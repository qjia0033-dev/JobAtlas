// 岗位推荐（纯函数）：只按职位库已有字段筛选和解释，不用分数代替尚未做的 JD 匹配。
import { findTask } from './task.js';

const text = (value) => String(value ?? '').trim();
const words = (value) => [...new Set(text(value).split(/[\s,，、]+/).map((part) => part.trim()).filter(Boolean))];
const KIND_TYPE = { '校招全职': '校招', '实习': '转正实习' };
const DAY = 86400000;
const SUMMARY_LIMIT = 5;

// 新推荐的链接必须符合服务端读取契约；历史链接仍可按原记录展示。
export function supportsJobURL(value) {
  if (typeof value !== 'string' || value.length > 3000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443');
  } catch { return false; }
}


function dateMs(value) {
  const s = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(s + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s ? ms : null;
}

// 招聘汇总：一条记录的「岗位」其实是一长串岗位名（空格 / 顿号隔开 3 类以上），或只写「具体见公告」，不是某一个具体岗位。
// 括号里的内容算同一项；只数含中文的项，免得英文岗位名里的空格被当成分隔。
const CJK = /[\u4e00-\u9fff]/;
// 把「岗位」文字拆成一项一项（空格 / 顿号 / 分号隔开，括号里的不拆）
export function roleParts(title) {
  let depth = 0, current = '';
  const parts = [];
  for (const ch of text(title)) {
    if ('(（[【'.includes(ch)) depth++;
    if (')）]】'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[\s、；;]/.test(ch)) { if (current.trim()) parts.push(current.trim()); current = ''; } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
export function isRecruitmentSummary(row) {
  const title = text(row?.position);
  if (/具体见|见官方公告|见公告|各单位岗位|相关专业/.test(title)) return true;
  return roleParts(title).filter((part) => CJK.test(part)).length >= 3;
}

export function intentGaps(intent = {}) {
  const gaps = [];
  if (!text(intent.position)) gaps.push('意向岗位');
  if (!text(intent.city)) gaps.push('意向城市');
  if (!text(intent.jobKind)) gaps.push('求职类型');
  return gaps;
}

export function recommend(rows, intent = {}, { today, apps = [], limit = 20, confirmedSkills = [], requireJobDetails = false } = {}) {
  const keywords = words(intent.position);
  if (!keywords.length) return [];
  const kind = text(intent.jobKind);
  if (kind && kind !== '都看' && !Object.hasOwn(KIND_TYPE, kind)) throw new Error('求职类型无法识别');
  const todayMs = dateMs(today);
  if (todayMs === null) throw new Error('推荐日期必须是 YYYY-MM-DD');
  if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('推荐数量无效');
  const wantedCities = words(intent.city).map((city) => city.toLowerCase());
  const records = Array.isArray(apps) ? apps : [];
  const skills = [...new Set((Array.isArray(confirmedSkills) ? confirmedSkills : []).map(text).filter(Boolean))];

  const candidates = [];
  let hiddenCity = 0;
  let hiddenType = 0;
  let hiddenNonSpecific = 0, hiddenUnreadableLink = 0;
  for (const row of rows) {
    if (row.is_placeholder) continue;
    if (requireJobDetails && (row.kind !== 'pos' || row.generic || !text(row.position))) { hiddenNonSpecific++; continue; }
    // 招聘汇总不当成具体岗位：单独放进 summaries，只给官网入口，没有读取 JD 的链路
    const summary = requireJobDetails && isRecruitmentSummary(row);
    if (requireJobDetails && !summary && !supportsJobURL(row.url)) { hiddenUnreadableLink++; continue; }
    const deadline = dateMs(row.deadline);
    if (row.statusClosed || (deadline !== null && deadline < todayMs)) continue;

    const position = text(row.position);
    const industry = text(row.industry);
    const lowerPosition = position.toLowerCase();
    const lowerIndustry = industry.toLowerCase();
    const hits = keywords.filter((keyword) => {
      const key = keyword.toLowerCase();
      return lowerPosition.includes(key) || lowerIndustry.includes(key);
    });
    if (!hits.length) continue;
    if (kind !== '都看' && kind && row.type !== KIND_TYPE[kind]) { hiddenType++; continue; }

    const cities = Array.isArray(row.cities) ? row.cities.map(text).filter(Boolean) : [];
    const cityHits = cities.filter((city) => wantedCities.includes(city.toLowerCase()));
    if (wantedCities.length && cities.length && !cityHits.length) { hiddenCity++; continue; }

    const reasons = [];
    for (const keyword of hits) {
      const key = keyword.toLowerCase();
      if (lowerPosition.includes(key)) reasons.push(`岗位名含「${keyword}」`);
      if (lowerIndustry.includes(key)) reasons.push(`行业含「${keyword}」`);
    }
    if (cityHits.length) reasons.push(`城市：${cityHits.join('、')}`);
    if (text(row.type)) reasons.push(`类型：${text(row.type)}`);
    if (deadline !== null) {
      const days = Math.round((deadline - todayMs) / DAY);
      reasons.push(days === 0 ? '今天截止' : `还剩 ${days} 天截止`);
    }
    for (const skill of skills) {
      const key = skill.toLowerCase();
      if (lowerPosition.includes(key) || lowerIndustry.includes(key) || text(row.note).toLowerCase().includes(key)) {
        reasons.push(`你的资料里有「${skill}」`);
      }
    }
    const unknowns = [requireJobDetails ? '选定后自动读取岗位要求，再对照当前简历分析' : '没有 JD，岗位要求和你简历是否匹配还没评估'];
    if (deadline === null) unknowns.push('截止时间未知');
    if (!cities.length) unknowns.push('城市未知');
    if (row.kind === 'company') unknowns.push('具体岗位未知（只有公司招聘入口）');
    candidates.push({
      result: { row, reasons, unknowns, inTasks: !summary && !!findTask(records, row), ...(summary ? { summary: true } : {}) },
      hits: hits.length, city: cityHits.length > 0, deadline,
    });
  }

  candidates.sort((a, b) => b.hits - a.hits || Number(b.city) - Number(a.city)
    || (a.deadline === null ? Infinity : a.deadline) - (b.deadline === null ? Infinity : b.deadline));
  const out = candidates.filter((item) => !item.result.summary).slice(0, limit).map((item) => item.result);
  out.summaries = candidates.filter((item) => item.result.summary).slice(0, SUMMARY_LIMIT).map((item) => item.result);
  out.summaryTotal = candidates.filter((item) => item.result.summary).length;
  out.hiddenCity = hiddenCity;
  out.hiddenType = hiddenType;
  out.hiddenNonSpecific = hiddenNonSpecific;
  out.hiddenUnreadableLink = hiddenUnreadableLink;
  return out;
}
