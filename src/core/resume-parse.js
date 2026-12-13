import { unzipEntry } from './zip.js';

// 简历文字 → 个人资料。按常见中文简历版式做启发式识别，结果给用户预览确认后再合并。
const HAN = '\\u4e00-\\u9fa5';
// 起止字段最终存年月；原文写到日时，先验证完整日期，再保留它明确给出的年月。
const DATE_TEXT = '\\d{4}\\s*(?:[.\\-/]\\s*\\d{1,2}(?:\\s*[.\\-/]\\s*\\d{1,2}|\\s*月)?|年\\s*\\d{1,2}(?:\\s*月(?:\\s*\\d{1,2}\\s*日)?)?)';
const PRESENT = '至今|今|现在|present|now';
const RANGE_SEPARATOR = '\\s*(?:-|‐|‑|‒|–|—|−|~|～|至|到)+\\s*';
// 完整 ISO 日期必须作为单个日期。简写终点的语法排除 YYYY-MM-DD，不能把日误认成结束月份。
const NOT_ISO_DATE = '(?!\\d{4}-\\d{1,2}-\\d{1,2}(?!\\d|[.\\-/]\\d|\\s*月))';
const RANGE = new RegExp(`(?<!\\d)(?:(${DATE_TEXT})${RANGE_SEPARATOR}(${DATE_TEXT}|(?:${PRESENT})(?![a-z]))|${NOT_ISO_DATE}(${DATE_TEXT})${RANGE_SEPARATOR}(\\d{1,2}\\s*月?))(?!\\d|[.\\-/]\\d)`, 'i');
const ONE_DATE = new RegExp(`(?<!\\d)(${DATE_TEXT})(?!\\d|[.\\-/]\\d)`);

const SECTIONS = [
  ['basic', /^(个人信息|基本信息|个人资料|联系方式)$/],
  ['edu', /^(教育(背景|经历|信息)|学历(背景|信息)?|education)$/i],
  ['intern', /^((实习|工作|职业)(经历|经验)|实习|work experience|internships?)$/i],
  ['project', /^(项目(经历|经验)|科研(经历|项目)|项目|projects?)$/i],
  ['campus', /^((校园|社团|学生工作|在校|社会)(经历|实践|活动)|学生干部|社会实践|课外活动)$/],
  ['award', /^(获奖(经历|情况)?|荣誉(奖项|称号)?|奖项|所获荣誉|奖励|awards?|honou?rs?)$/i],
  ['skills', /^((专业|个人|职业)?技能(特长|证书|清单)?|技能与证书|证书与技能|skills?)$/i],
  ['self', /^(自我(评价|介绍|描述)|个人(评价|总结|优势|简介)|about me|summary)$/i],
  ['intent', /^(求职意向|意向岗位|求职目标)$/],
];

const CITIES = /^(北京|上海|深圳|广州|杭州|成都|南京|武汉|西安|苏州|天津|重庆|长沙|合肥|厦门|青岛|济南|郑州|东莞|珠海|宁波|无锡|福州|大连|沈阳|香港|新加坡)(市)?$/;

const pad = (m) => String(m).padStart(2, '0');
const ym = (y, m) => (y ? `${y}-${pad(m)}` : '');

// Mac 导出的 PDF 常把汉字映射成长得一样的部首码位（⼤学、硕⼠、项⽬、部⻓），不换回来就认不出学校、学历和栏目标题。
// 康熙部首（U+2F00–2FD5）用 NFKC 就能还原；部首补充区里的简化字形 NFKC 不管，按表换。
const RADICALS = { '⻅': '见', '⻆': '角', '⻉': '贝', '⻋': '车', '⻓': '长', '⻔': '门', '⻙': '韦', '⻚': '页', '⻛': '风', '⻜': '飞', '⻢': '马', '⻥': '鱼', '⻦': '鸟', '⻧': '卤', '⻨': '麦', '⻩': '黄', '⻪': '黾', '⻬': '齐', '⻮': '齿', '⻰': '龙', '⻳': '龟' };
export function normalizeHan(text) {
  return String(text).replace(/[⼀-⿟]/g, (c) => c.normalize('NFKC')).replace(/[⺀-⻿]/g, (c) => RADICALS[c] || c);
}

function cleanLines(text) {
  return normalizeHan(text)
    .replace(/\r/g, '')
    .replace(/[　 \t]/g, ' ')
    .replace(/：/g, ':')
    .split('\n')
    .map((l) => l.replace(/^[\s•·▪■◆●○\-*>]+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function sectionOf(line) {
  const t = line.replace(/[\s:|｜]/g, '');
  if (t.length > 12) return null;
  for (const [key, re] of SECTIONS) if (re.test(t)) return key;
  return null;
}

// 从一行里取出起止时间，返回 {start, end, rest}
function entryDate(text, { allowPresent = false, year = '' } = {}) {
  const value = text.trim();
  if (allowPresent && new RegExp(`^(?:${PRESENT})$`, 'i').test(value)) return { month: '至今', day: '' };
  const numeric = value.match(/^(\d{4})\s*([.\-/])\s*(\d{1,2})(?:\s*\2\s*(\d{1,2})|\s*月)?$/);
  const chinese = value.match(/^(\d{4})\s*年\s*(\d{1,2})(?:\s*月(?:\s*(\d{1,2})\s*日)?)?$/);
  const short = year && value.match(/^(\d{1,2})\s*月?$/);
  const y = numeric?.[1] || chinese?.[1] || year;
  const m = numeric?.[3] || chinese?.[2] || short?.[1];
  const day = numeric?.[4] || chinese?.[3];
  if (!y || !m || Number(m) < 1 || Number(m) > 12) throw new Error(`无法识别日期“${value}”，请使用完整的年和月，例如 2026年6月。`);
  if (day) {
    const date = new Date(0);
    date.setUTCFullYear(Number(y), Number(m) - 1, Number(day));
    if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() + 1 !== Number(m) || date.getUTCDate() !== Number(day)) {
      throw new Error(`日期“${value}”不存在，请检查简历中的日期。`);
    }
  }
  const month = ym(y, m);
  return { month, day: day ? `${month}-${pad(day)}` : '' };
}

function validatePeriod(start, end, startDay = '', endDay = '') {
  if (startDay && endDay && endDay < startDay) throw new Error(`结束时间 ${endDay} 早于开始时间 ${startDay}，请检查简历中的日期。`);
  if (start && end && end !== '至今' && end < start) throw new Error(`结束时间 ${end} 早于开始时间 ${start}，请在简历中写明正确年份。`);
}

function takeRange(line) {
  const m = RANGE.exec(line);
  if (!m) return null;
  const start = entryDate(m[1] || m[3]);
  const end = entryDate(m[2] || m[4], { allowPresent: true, year: start.month.slice(0, 4) });
  validatePeriod(start.month, end.month, start.day, end.day);
  return {
    start: start.month,
    // 结束只写了月份（2025.03-06）时沿用开始年份
    end: end.month,
    startDay: start.day,
    endDay: end.day,
    rest: (line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length)).trim(),
  };
}

// 分词：先把括号内外的空格去掉，保证“蒙纳士大学（马来西亚校区）”是一个整体
const tokens = (s) => s
  .replace(/\s*([（(])\s*/g, '$1').replace(/\s*([）)])/g, '$1')
  .split(/\s*[|｜/·,，]\s*|\s{1,}/)
  .map((t) => t.replace(LABEL, '').replace(/^[（(](.*)[）)]$/, '$1').trim())
  .filter((t) => t && !/^[:：]$/.test(t));

// “标签: 内容”写法的简历（项目名称: xxx / 时间: xxx）
const LABELS = '项目名称|项目名|公司名称|实习单位|工作单位|单位名称|学校名称|毕业院校|就读院校|组织名称|社团名称|公司|单位|学校|院校|组织|社团|' +
  '职位名称|项目角色|担任角色|担任职务|职位|岗位|职务|角色|专业名称|专业|学历|学位|' +
  '开始时间|开始日期|起始时间|起始日期|入学时间|入学日期|结束时间|结束日期|毕业时间|毕业日期|' +
  '起止时间|项目时间|实习时间|工作时间|在校时间|时间|城市|地点|部门|' +
  '项目描述|项目介绍|项目内容|工作内容|工作描述|实习内容|主要职责|职责|描述|内容|项目成果|成果|技术栈|主修课程|核心课程|GPA|绩点|排名';
const LABEL = new RegExp(`^(?:${LABELS})\\s*:\\s*`, 'i');
const LABEL_ANY = new RegExp(`(?:^|[\\s|｜]+)(${LABELS})\\s*:\\s*`, 'gi');
const NAME_LABEL = /^(项目名称|项目名|公司名称|实习单位|工作单位|单位名称|学校名称|毕业院校|就读院校|组织名称|社团名称|公司|单位|学校|院校|组织|社团)$/;
const DESC_LABEL = /^(项目描述|项目介绍|项目内容|工作内容|工作描述|实习内容|主要职责|职责|描述|内容|项目成果|成果|技术栈)$/;
const HEAD_LABEL = /^(职位名称|项目角色|担任角色|担任职务|职位|岗位|职务|角色|专业名称|专业|学历|学位|城市|地点|部门)$/;
const START_LABEL = /^(开始|起始|入学)(时间|日期)$/;
const END_LABEL = /^(结束|毕业)(时间|日期)$/;
const RANGE_LABEL = /^(起止时间|项目时间|实习时间|工作时间|在校时间|时间)$/;

function labeled(line) {
  const kv = {};
  const hits = [...line.matchAll(LABEL_ANY)];
  hits.forEach((m, i) => {
    const from = m.index + m[0].length;
    const to = i + 1 < hits.length ? hits[i + 1].index : line.length;
    kv[m[1].toUpperCase() === 'GPA' ? 'GPA' : m[1]] = line.slice(from, to).trim();
  });
  return kv;
}

function assignPeriod(entry, period) {
  for (const field of ['start', 'end']) {
    if (!period[field]) continue;
    if (entry[field] && entry[field] !== period[field]) throw new Error(`同一段经历的${field === 'start' ? '开始' : '结束'}时间不一致，请检查简历。`);
    entry[field] = period[field];
    const dayKey = `${field}Day`;
    if (period[dayKey]) {
      if (entry[dayKey] && entry[dayKey] !== period[dayKey]) throw new Error(`同一段经历的${field === 'start' ? '开始' : '结束'}日期不一致，请检查简历。`);
      entry[dayKey] = period[dayKey];
    }
  }
  validatePeriod(entry.start, entry.end, entry.startDay, entry.endDay);
}

function assignDates(entry, kv) {
  let found = false;
  for (const [key, value] of Object.entries(kv)) {
    if (!value) continue;
    if (RANGE_LABEL.test(key)) {
      const range = takeRange(value);
      if (!range || range.rest) throw new Error(`无法识别时间“${value}”，请写明起止年份和月份，例如 2026年6月 - 2026年7月。`);
      assignPeriod(entry, range);
      found = true;
      continue;
    }
    if (!START_LABEL.test(key) && !END_LABEL.test(key)) continue;
    const field = START_LABEL.test(key) ? 'start' : 'end';
    const date = entryDate(value, { allowPresent: field === 'end' });
    assignPeriod(entry, { [field]: date.month, [`${field}Day`]: date.day });
    found = true;
  }
  return found;
}

// 标签写法：每遇到“项目名称 / 公司 / 学校”就开始新的一条
function labeledEntries(lines) {
  const list = [];
  let cur = null;
  const start = () => { cur = { start: '', end: '', head: [], body: [], kv: {} }; list.push(cur); };
  for (const line of lines) {
    const kv = labeled(line);
    const keys = Object.keys(kv);
    if (keys.some((k) => NAME_LABEL.test(k)) && (!cur || Object.keys(cur.kv).some((k) => NAME_LABEL.test(k)))) start();
    if (!cur) start();
    for (const key of keys) {
      if (!NAME_LABEL.test(key) && !HEAD_LABEL.test(key)) continue;
      const range = takeRange(kv[key]);
      if (range) { assignPeriod(cur, range); kv[key] = range.rest; }
    }
    const r = keys.length ? null : takeRange(line);
    if (r) assignPeriod(cur, r);
    assignDates(cur, kv);
    if (!keys.length) {
      if (!(r && !tokens(r.rest).length)) cur.body.push(line);
      continue;
    }
    for (const k of keys) {
      if (DESC_LABEL.test(k)) { if (kv[k]) cur.body.push(kv[k]); } else if (!cur.kv[k]) cur.kv[k] = kv[k];
    }
  }
  for (const e of list) {
    const name = Object.keys(e.kv).find((k) => NAME_LABEL.test(k));
    e.head = tokens([name ? e.kv[name] : '', ...Object.entries(e.kv).filter(([k]) => k !== name && !/时间|日期|GPA|绩点|排名|课程/.test(k)).map(([, v]) => v)].join(' | '));
  }
  return list;
}

const isLabeled = (lines) => {
  const keys = lines.flatMap((line) => Object.keys(labeled(line)));
  return keys.some((key) => NAME_LABEL.test(key)) && keys.length >= 2;
};
const kvOf = (e, re) => { const k = Object.keys(e.kv || {}).find((x) => re.test(x)); return k ? e.kv[k] : ''; };

// 把一个板块切成若干条经历：遇到带时间段的行就开始新的一条
function entries(lines) {
  if (isLabeled(lines)) return labeledEntries(lines);
  const list = [];
  let cur = null;
  lines.forEach((line, i) => {
    const kv = labeled(line);
    if (Object.keys(kv).some((key) => START_LABEL.test(key) || END_LABEL.test(key) || RANGE_LABEL.test(key))) {
      if (!cur) throw new Error('起止时间前缺少经历名称，请检查简历中的顺序。');
      assignDates(cur, kv);
      return;
    }
    const r = takeRange(line);
    if (r) {
      let head = tokens(r.rest);
      // 时间单独一行时，标题在上一行
      if (head.length < 1 && i > 0 && !takeRange(lines[i - 1])) {
        const prev = lines[i - 1];
        if (cur && cur.body[cur.body.length - 1] === prev) cur.body.pop();
        head = tokens(prev);
      }
      cur = { start: r.start, end: r.end, startDay: r.startDay, endDay: r.endDay, head, body: [] };
      list.push(cur);
    } else if (cur) {
      cur.body.push(line);
    } else if (i + 1 < lines.length && takeRange(lines[i + 1]) && !tokens(takeRange(lines[i + 1]).rest).length) {
      // 标题行，下一行才是时间：留给下一行处理
    } else {
      list.push((cur = { start: '', end: '', head: tokens(line), body: [] }));
    }
  });
  return list;
}

const DEGREE = /博士|硕士|研究生|本科|学士|大专|专科|master|bachelor|ph\.?d/i;
function degreeOf(text) {
  if (/博士|ph\.?d/i.test(text)) return ['博士研究生', '博士'];
  if (/硕士|研究生|master/i.test(text)) return ['硕士研究生', '硕士'];
  if (/本科|学士|bachelor/i.test(text)) return ['本科', '学士'];
  if (/大专|专科/.test(text)) return ['大专', ''];
  return ['', ''];
}

function parseEdu(e) {
  const all = [e.head.join(' '), ...e.body, ...Object.values(e.kv || {})].join(' ');
  const school = kvOf(e, /学校|院校/) || e.head.find((t) => /大学|学院|学校|university|college|institute/i.test(t)) || '';
  const degreeTok = kvOf(e, /学历|学位/) || e.head.find((t) => DEGREE.test(t)) || '';
  const [degree, degreeTitle] = degreeOf(degreeTok || all);
  const college = e.head.find((t) => t !== school && /学院$|系$/.test(t) && !/大学/.test(t)) || '';
  let major = kvOf(e, /专业/) ||
    e.head.find((t) => t !== school && t !== degreeTok && t !== college && !/gpa|绩点|排名|\d/i.test(t) && !DEGREE.test(t)) || '';
  // “数据科学硕士”这种专业和学历写在一起的
  if (!major && degreeTok && degreeTok !== school) {
    const rest = degreeTok.replace(/(博士|硕士|研究生|本科|学士|大专|专科)(学位|研究生)?|[()（）]/g, '').trim();
    if (rest.length >= 2) major = rest;
  }
  const gpa = kvOf(e, /GPA|绩点/) || (all.match(/(?:gpa|绩点)\s*:?\s*([\d.]+\s*\/\s*[\d.]+|[\d.]+)/i) || [])[1] || '';
  const rank = kvOf(e, /排名/) || (all.match(/排名\s*:?\s*(前?\s*\d+(?:\.\d+)?%|\d+\s*\/\s*\d+)/) || [])[1] || '';
  const courses = kvOf(e, /课程/) || (all.match(/(?:主修|核心|相关)课程\s*:?\s*([^。]+)/) || [])[1] || '';
  return { school, college, major, degree, degreeTitle, studyMode: '', start: e.start, end: e.end,
    gpa: gpa.replace(/\s/g, ''), rank: rank.replace(/\s/g, ''), advisor: '', research: '', courses: courses.trim() };
}

const ROLE = /实习生|实习|工程师|经理|助理|分析师|开发|运营|产品|研究员|设计师|顾问|专员|主管|intern|engineer|analyst|manager/i;
const ORG = /公司|科技|集团|银行|证券|基金|有限|研究院|事务所|中心|inc\.?|ltd\.?|corp/i;
const description = (e) => e.body.join('\n');

function parseIntern(e) {
  const company = kvOf(e, /公司|单位/) || e.head.find((t) => ORG.test(t)) || e.head[0] || '';
  const position = kvOf(e, /职位|岗位|职务|角色/) || e.head.find((t) => t !== company && ROLE.test(t)) ||
    e.head.find((t) => t !== company && !CITIES.test(t) && !/部$|部门/.test(t)) || '';
  const department = kvOf(e, /部门/) || e.head.find((t) => t !== company && t !== position && /部$|部门|事业群|团队|组$|中心$/.test(t)) || '';
  const city = kvOf(e, /城市|地点/) || e.head.find((t) => CITIES.test(t)) || '';
  return { company, department, position, city, start: e.start, end: e.end, description: description(e) };
}

function parseProject(e) {
  const labeledName = kvOf(e, /项目名|^项目$/);
  const role = kvOf(e, /角色|职务|职位/) || e.head.find((t, i) => i > 0 && /负责人|成员|组长|队长|核心|主要|开发|leader|member/i.test(t)) ||
    (labeledName ? '' : e.head[1]) || '';
  const name = labeledName || e.head.filter((t) => t !== role).join(' ');
  return { name, role, start: e.start, end: e.end, link: '', description: description(e) };
}

function parseCampus(e) {
  const org = kvOf(e, /组织|社团|单位/) || e.head[0] || '';
  const role = kvOf(e, /职务|角色|职位/) || e.head.filter((t) => t !== org).join(' ');
  return { org, role, start: e.start, end: e.end, description: description(e) };
}

function parseAwards(lines) {
  const out = [];
  for (const line of lines) {
    for (const part of line.split(/[;；]/).map((s) => s.trim()).filter(Boolean)) {
      const range = takeRange(part);
      if (range) throw new Error('奖项时间包含起止范围，无法确定获奖时间，请填写实际获奖年月。');
      const d = ONE_DATE.exec(part);
      const date = d ? entryDate(d[1]).month : '';
      const name = part.replace(ONE_DATE, '').replace(/^[\s,，:]+|[\s,，:]+$/g, '');
      if (!name) continue;
      out.push({ name, level: (name.match(/国际|国家级|省级|市级|校级|院级/) || [''])[0], date, description: '' });
    }
  }
  return out;
}

function parseBasic(text, headLines) {
  const get = (re) => (text.match(re) || [])[1] || '';
  const basic = {};
  basic.email = get(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/);
  basic.phone = get(/(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/).replace(/[\s-]/g, '');
  basic.name = get(new RegExp(`姓\\s*名\\s*:?\\s*([${HAN}]{2,4})`));
  if (!basic.name) {
    for (const l of headLines.slice(0, 3)) {
      const m = l.match(new RegExp(`^([${HAN}]{2,4})(?:\\s|$)`));
      if (m && !sectionOf(m[1]) && !/简历|求职|个人/.test(m[1])) { basic.name = m[1]; break; }
    }
  }
  basic.gender = get(/性\s*别\s*:?\s*(男|女)/) || get(/(?:^|[\s|｜])(男|女)(?=[\s|｜]|$)/m);
  const b = text.match(new RegExp(`出生(?:日期|年月)?\\s*:?\\s*(${DATE_TEXT})(?!\\d|[.\\-/]\\d)`));
  if (b) {
    const date = entryDate(b[1]);
    basic.birthday = date.day || date.month;
  }
  // 抬头里单独的“2002.05”一般是出生年月
  if (!basic.birthday) {
    for (const l of headLines.slice(0, 4)) {
      if (takeRange(l)) continue;
      const m = l.match(/(?:^|[\s|｜])((?:199|200)\d)\s*[.\-/年]\s*(\d{1,2})月?(?=[\s|｜]|$)/);
      if (m) { basic.birthday = entryDate(`${m[1]}-${m[2]}`).month; break; }
    }
  }
  basic.politics = get(/(中共预备党员|中共党员|预备党员|共青团员|群众)/);
  if (basic.politics === '预备党员') basic.politics = '中共预备党员';
  basic.hometown = get(new RegExp(`籍\\s*贯\\s*:?\\s*([${HAN}]{2,10})`));
  basic.nation = get(new RegExp(`民\\s*族\\s*:?\\s*([${HAN}]{1,5}族)`));
  basic.wechat = get(/微信(?:号)?\s*:?\s*([\w-]{5,30})/);
  basic.homepage = get(/((?:https?:\/\/)?(?:github\.com|gitee\.com)\/[\w.-]+)/i);
  basic.city = get(new RegExp(`(?:现居|现居住地|所在城市|现居地)\\s*:?\\s*([${HAN}]{2,8})`));
  return Object.fromEntries(Object.entries(basic).filter(([, v]) => v));
}

function parseSkills(lines) {
  const text = lines.join('\n');
  const skills = { computer: lines.filter((l) => !/证书|资格/.test(l)).join('\n') };
  const cet6 = text.match(/(?:cet-?6|六级)\s*:?\s*(\d{3})?/i);
  const cet4 = text.match(/(?:cet-?4|四级)\s*:?\s*(\d{3})?/i);
  const ielts = text.match(/(?:雅思|ielts)\s*:?\s*(\d(?:\.\d)?)?/i);
  const toefl = text.match(/(?:托福|toefl)\s*:?\s*(\d{2,3})?/i);
  if (cet6) { skills.english = 'CET-6'; if (cet6[1]) skills.englishScore = `六级 ${cet6[1]}`; }
  else if (cet4) { skills.english = 'CET-4'; if (cet4[1]) skills.englishScore = `四级 ${cet4[1]}`; }
  if (ielts) { skills.english = skills.english || '雅思'; if (ielts[1]) skills.englishScore = [skills.englishScore, `雅思 ${ielts[1]}`].filter(Boolean).join('，'); }
  if (toefl) { skills.english = skills.english || '托福'; if (toefl[1]) skills.englishScore = [skills.englishScore, `托福 ${toefl[1]}`].filter(Boolean).join('，'); }
  const certs = lines.filter((l) => /证书|资格|证$/.test(l));
  if (certs.length) skills.certificates = certs.join('\n');
  return Object.fromEntries(Object.entries(skills).filter(([, v]) => v));
}

export function parseResume(text) {
  const lines = cleanLines(text);
  const parts = { head: [] };
  let key = 'head';
  for (const line of lines) {
    const s = sectionOf(line);
    if (s) { key = s; parts[key] = parts[key] || []; continue; }
    (parts[key] = parts[key] || []).push(line);
  }
  const whole = lines.join('\n');
  const out = { basic: parseBasic(whole, parts.head), intent: {}, skills: {} };
  const intent = (whole.match(/(?:求职意向|意向岗位|应聘岗位|目标岗位)\s*:?\s*([^\n|｜]+)/) || [])[1];
  if (intent) out.intent.position = intent.trim().slice(0, 30);
  if (parts.intent?.length && !out.intent.position) out.intent.position = parts.intent[0].slice(0, 30);

  out.edu = parts.edu ? entries(parts.edu).map(parseEdu).filter((e) => e.school) : [];
  out.intern = parts.intern ? entries(parts.intern).map(parseIntern).filter((e) => e.company) : [];
  out.project = parts.project ? entries(parts.project).map(parseProject).filter((e) => e.name) : [];
  out.campus = parts.campus ? entries(parts.campus).map(parseCampus).filter((e) => e.org) : [];
  out.award = parts.award ? parseAwards(parts.award) : [];
  if (parts.skills) out.skills = parseSkills(parts.skills);
  if (parts.self) out.skills.selfIntro = parts.self.join('\n');
  // 没有“教育背景”标题时，在全文里找带学校名和时间段的行
  if (!out.edu.length) {
    out.edu = entries(lines.filter((l) => /大学|学院/.test(l) && takeRange(l))).map(parseEdu).filter((e) => e.school);
  }
  return out;
}

// 只填空白项；经历只有完整事实相同时才去重。同名公司、学校或项目不能证明是同一段经历。
export function mergeResume(profile, parsed) {
  const p = structuredClone(profile);
  let count = 0;
  for (const g of ['basic', 'intent', 'skills']) {
    for (const [k, v] of Object.entries(parsed[g] || {})) {
      if (v && !p[g][k]) { p[g][k] = v; count++; }
    }
  }
  const sameEntry = (a, b) => Object.keys({ ...a, ...b }).every(key => (a[key] ?? '') === (b[key] ?? ''));
  for (const list of ['edu', 'intern', 'project', 'campus', 'award']) {
    p[list] = (p[list] || []).filter((it) => Object.values(it).some(Boolean));
    for (const item of parsed[list] || []) {
      if (p[list].some(x => sameEntry(x, item))) continue;
      p[list].push(item);
      count++;
    }
  }
  return { profile: p, count };
}

// PDF → 文字：按坐标把文字块拼成行
export async function pdfToText(data, pdfjs, cMapUrl) {
  const doc = await pdfjs.getDocument({ data, CMapReaderFactory: cMapUrl, cMapPacked: true, useWorkerFetch:false, disableFontFace:true, isEvalSupported: false }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const rows = [];
    for (const it of content.items) {
      if (!it.str) continue;
      const [x, y] = [it.transform[4], it.transform[5]];
      const h = Math.abs(it.transform[3]) || 10;
      let row = rows.find((r) => Math.abs(r.y - y) < h * 0.5);
      if (!row) rows.push((row = { y, items: [] }));
      row.items.push({ x, w: it.width, h, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let line = '';
      let end = null;
      for (const it of r.items) {
        if (end !== null && it.x - end > it.h * 0.8) line += '  ';
        line += it.s;
        end = it.x + it.w;
      }
      out.push(line);
    }
  }
  await doc.destroy();
  return out.join('\n');
}

// ---------- Word（.docx）→ 文字 ----------
// .docx 是 zip 压缩包，正文在 word/document.xml
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// 按文档顺序输出行：段落一行；表格每行拼成一行；文本框里的段落单独成行
function wordLines(root) {
  const lines = [];
  const textOf = (p) => {
    let s = '';
    const walk = (node) => {
      for (const c of node.children) {
        if (c.localName === 'txbxContent' || c.localName === 'Fallback') continue; // 文本框单独处理；兼容内容只取一份
        if (c.namespaceURI === W_NS && c.localName === 't') s += c.textContent;
        else if (c.namespaceURI === W_NS && c.localName === 'tab') s += '  ';
        else if (c.namespaceURI === W_NS && (c.localName === 'br' || c.localName === 'cr')) s += '\n';
        else walk(c);
      }
    };
    walk(p);
    return s;
  };
  const block = (node) => {
    for (const c of node.children) {
      if (c.localName === 'Fallback') continue;
      if (c.namespaceURI === W_NS && c.localName === 'p') {
        // 先输出段落里嵌的文本框（很多简历模板用文本框排版）
        for (const box of c.getElementsByTagNameNS(W_NS, 'txbxContent')) {
          if (!box.parentElement.closest('Fallback')) block(box);
        }
        lines.push(...textOf(c).split('\n'));
      } else if (c.namespaceURI === W_NS && c.localName === 'tbl') {
        for (const tr of c.getElementsByTagNameNS(W_NS, 'tr')) {
          if (tr.closest('tbl') !== c) continue;
          const cells = [...tr.children].filter((x) => x.localName === 'tc')
            .map((tc) => [...tc.getElementsByTagNameNS(W_NS, 'p')].map(textOf).join(' ').trim())
            .filter(Boolean);
          if (cells.length) lines.push(cells.join('  '));
        }
      } else {
        block(c); // w:sdt / w:sdtContent / mc:AlternateContent 等容器
      }
    }
  };
  block(root);
  return lines;
}

export async function docxToText(buf) {
  const files = await unzipEntry(buf, /^word\/(document|header\d*)\.xml$/);
  if (!files['word/document.xml']) throw new Error('这个 Word 文件里没有正文');
  const parse = (xml) => new DOMParser().parseFromString(xml, 'application/xml');
  const lines = [];
  // 页眉里有时放姓名和联系方式
  for (const [name, xml] of Object.entries(files)) {
    if (name.includes('header')) lines.push(...wordLines(parse(xml).documentElement));
  }
  const doc = parse(files['word/document.xml']);
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0] || doc.documentElement;
  lines.push(...wordLines(body));
  return lines.map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim()).join('\n');
}
