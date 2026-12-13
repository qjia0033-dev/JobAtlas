// 确定性规则检查：纯函数，网页与后端共用（构建时逐字复制为 assets/resume/rules.js）。
// 输入 { facts:[{id,type,title,subtitle,start,end,bullets}], basics?, selectedSections?, versions?, activeVersionId? }；
// 版本相关检查只在传入 versions 时进行。照片、年龄等因岗位而异的字段不检查。
// 返回 findings：type 'error'（规则硬错误）、'confirm'（待确认）或 'style'（可选表达建议）。
const DATE = /^(\d{4})[-.](\d{2})(?:[-.](\d{2}))?$/;
const OPEN_END = '至今';
const OVERLAP_TYPES = new Set(['experience', 'project', 'other']);
const SECTION_LABELS = Object.freeze({ education: '教育经历', experience: '工作与实习', project: '项目经历', other: '其他经历', skills: '技能', summary: '个人简介' });
export const DESCRIPTION_HAN_WARNING_LIMIT = 90;
// 只使用列出的词和句式；“复盘”作动词（如“复盘活动数据”）不因这个词本身被提醒。
export const CLICHE_GROUPS = Object.freeze([
  Object.freeze({ name: '互联网黑话', words: Object.freeze(['赋能', '抓手', '闭环', '打通', '链路', '颗粒度', '沉淀', '对齐', '复盘', '底层逻辑', '组合拳', '生态']), example: '把“赋能业务”换成真实动作和对象，例如“整理客服问题清单”。' }),
  Object.freeze({ name: '空泛拔高', words: Object.freeze(['全方位', '多维度', '深度参与', '高效', '显著提升', '大幅提升', '极大地', '充分', '有力', '积极', '良好']), example: '把“高效完成”换成实际交付，例如“整理订单表并交给运营同事”。' }),
  Object.freeze({ name: '公文腔', words: Object.freeze(['进行了……的工作', '开展……工作', '做好……工作', '起到……作用', '在……方面']), example: '直接写动作和对象，例如把“开展数据整理工作”换成“整理订单数据”。' }),
  Object.freeze({ name: 'AI 腔', words: Object.freeze(['不仅……而且……', '不是……而是……', '三个以上并列的四字词']), example: '删掉转折套式和堆叠排比，例如把“优化流程、提升效率、创造价值”换成真实做过的一项工作。' }),
]);
const NOUN_REVIEW = /(?:进行|开展|完成)(?:了)?(?:一次|一场)?复盘|复盘(?:工作|报告|机制|体系|闭环|流程|材料)/u;
const CLICHE_PATTERNS = Object.freeze([
  { group: 2, label: '进行了……的工作', pattern: /进行了[^，。！？；\n]*的工作/u },
  { group: 2, label: '开展……工作', pattern: /开展[^，。！？；\n]*工作/u },
  { group: 2, label: '做好……工作', pattern: /做好[^，。！？；\n]*工作/u },
  { group: 2, label: '起到……作用', pattern: /起到[^，。！？；\n]*作用/u },
  { group: 2, label: '在……方面', pattern: /在[^，。！？；\n]*方面/u },
  { group: 3, label: '不仅……而且……', pattern: /不仅[^。！？\n]*而且/u },
  { group: 3, label: '不是……而是……', pattern: /不是[^。！？\n]*而是/u },
  // “通过”是明确的句式前缀；其余位置仍要求完整四字项，不截取长词的末四字。
  { group: 3, label: '三个以上并列的四字词', pattern: /(?<!\p{Script=Han})(?:通过)?\p{Script=Han}{4}(?:[、，,]\s*\p{Script=Han}{4}){2,}(?!\p{Script=Han})/u },
]);

function parseDate(value) {
  if (typeof value !== 'string' || !value) return { time: null };
  const match = DATE.exec(value);
  if (!match) return { bad: 'format' };
  const month = Number(match[2]);
  const day = match[3] === undefined ? 1 : Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return { bad: 'invalid' };
  const text = `${match[1]}-${match[2]}-${String(day).padStart(2, '0')}`;
  const time = Date.parse(`${text}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) return { bad: 'invalid' };
  return { time };
}

const finding = (ruleId, type, factId, message, quote, action, details = {}) => ({ ruleId, type, factId, message, quote, action, ...details });
const error = (ruleId, factId, message, quote, action, details) => finding(ruleId, 'error', factId, message, quote, action, details);
const confirm = (ruleId, factId, message, quote, action, details) => finding(ruleId, 'confirm', factId, message, quote, action, details);
const titleOf = fact => fact.title?.trim() || '未命名经历';
const periodOf = fact => `“${titleOf(fact)}”${fact.start || '未填写'} 至 ${fact.end || '未填写'}`;

function clicheMatches(text) {
  const matches = [];
  for (let group = 0; group < 2; group += 1) {
    for (const word of CLICHE_GROUPS[group].words) {
      if (text.includes(word) && (word !== '复盘' || NOUN_REVIEW.test(text))) matches.push({ word, group });
    }
  }
  for (const { group, label, pattern } of CLICHE_PATTERNS) {
    if (pattern.test(text)) matches.push({ word: label, group });
  }
  return matches;
}

function checkExpression(fact, out) {
  let clicheCount = 0, longCount = 0, sentenceIndex = -1;
  const seenSentences = new Set();
  for (const bullet of Array.isArray(fact.bullets) ? fact.bullets : []) {
    if (typeof bullet !== 'string' || !bullet.trim()) continue;
    sentenceIndex += 1;
    const hanCount = [...bullet.matchAll(/\p{Script=Han}/gu)].length;
    if (hanCount > DESCRIPTION_HAN_WARNING_LIMIT && longCount < 2) {
      out.push(finding('expression.too-long', 'style', fact.id, '这条超过三行，建议拆成两条或删掉次要信息。', bullet,
        `这条描述有 ${hanCount} 个汉字，超过 ${DESCRIPTION_HAN_WARNING_LIMIT} 个汉字。建议拆成两条或删掉次要信息，每条保留一个主要动作和对象。`, { sentenceIndex }));
      longCount += 1;
    }
    if (clicheCount >= 2) continue;
    for (const part of bullet.matchAll(/[^。！？\n]+[。！？]?/gu)) {
      const sentence = part[0].trim();
      if (!sentence || seenSentences.has(sentence)) continue;
      seenSentences.add(sentence);
      const matches = clicheMatches(sentence);
      if (!matches.length) continue;
      const groups = [...new Set(matches.map(item => item.group))];
      out.push(finding('expression.cliche', 'style', fact.id, '用具体动作和对象代替套话。', sentence,
        `命中${matches.map(item => `“${item.word}”`).join('、')}。${groups.map(group => CLICHE_GROUPS[group].example).join('')}`, { sentenceIndex }));
      clicheCount += 1;
      if (clicheCount >= 2) break;
    }
  }
}

function validEmail(value) {
  const match = /^([^\s@]+)@([^\s@]+)$/u.exec(value);
  if (!match) return false;
  const labels = match[2].split('.');
  // 域名按完整标签核对，允许国际域名和子域名，不接受空标签或首尾横线。
  return labels.length >= 2 && labels.every(label => /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?$/u.test(label));
}

function checkBasics(basics, out) {
  for (const field of ['name', 'email', 'phone']) {
    if (typeof basics[field] !== 'string') throw new TypeError(`基本信息 ${field}必须是文字。`);
  }
  const name = basics.name.trim(), email = basics.email.trim(), phone = basics.phone.trim();
  if (!name) out.push(error('basics.name', null, '姓名不能为空。', '',
    '当前姓名为“（空）”。请在基本信息中填写真实姓名。', { targetField: 'name' }));
  if (!email) out.push(confirm('basics.email', null, '邮箱未填写，请确认是否补充联系方式。', '',
    '当前邮箱为“（空）”。可以在基本信息中补充常用邮箱，方便招聘方联系。', { targetField: 'email' }));
  else if (!validEmail(email)) out.push(error('basics.email', null, '邮箱格式不正确。', '',
    `邮箱“${basics.email}”格式不正确。请核对邮箱名、@ 和域名，例如 name@example.com。`, { targetField: 'email' }));
  if (!phone) out.push(confirm('basics.phone', null, '电话未填写，请确认是否补充联系方式。', '',
    '当前电话为“（空）”。可以在基本信息中补充常用电话，方便招聘方联系。', { targetField: 'phone' }));
  else {
    const stripped = phone.replace(/[\s\-()（）+]/gu, ''), digits = stripped.replace(/\D/gu, '');
    if (!/^\d{7,15}$/u.test(stripped)) out.push(error('basics.phone', null, '电话格式不正确。', '',
      `电话“${basics.phone}”有 ${digits.length} 位数字${/\D/u.test(stripped) ? '，并含有空格、横线、括号、加号以外的非数字字符' : ''}。请核对真实号码；去掉空格、横线、括号和加号后，应为 7–15 位数字。`, { targetField: 'phone' }));
    else if (stripped.length === 11 && !stripped.startsWith('1')) out.push(confirm('basics.phone', null, '这个 11 位电话不以 1 开头，请确认是否填错。', '',
      `电话“${basics.phone}”有 11 位数字，但不以 1 开头。中国大陆手机号应为 11 位且以 1 开头；如果这是其他地区的有效号码，可以确认无误。`, { targetField: 'phone' }));
  }
}

function checkSections(facts, basics, selectedSections, out) {
  if (selectedSections !== undefined && (!Array.isArray(selectedSections) || selectedSections.some(section => !Object.hasOwn(SECTION_LABELS, section)))) {
    throw new TypeError('已选栏目必须是受支持的栏目名称列表。');
  }
  const sections = new Set(selectedSections === undefined ? facts.map(fact => fact.type).filter(type => Object.hasOwn(SECTION_LABELS, type)) : selectedSections);
  for (const section of sections) {
    let hasContent;
    if (section === 'skills' || section === 'summary') {
      if (typeof basics?.[section] !== 'string') throw new TypeError(`检查${SECTION_LABELS[section]}栏目需要对应的基本信息。`);
      hasContent = !!basics[section].trim();
    } else {
      hasContent = facts.filter(fact => fact.type === section).some(fact =>
        [fact.title, fact.subtitle, fact.start, fact.end, ...(Array.isArray(fact.bullets) ? fact.bullets : [])].some(value => typeof value === 'string' && value.trim()));
    }
    if (!hasContent) out.push(confirm('section.empty', null, `已选中的“${SECTION_LABELS[section]}”栏目没有内容。`, '',
      `当前版本的“${SECTION_LABELS[section]}”栏目内容为“（空）”。请补充真实内容，或取消选择这个栏目${section === 'skills' || section === 'summary' ? '' : '中的空白经历'}。`, { targetField: `section:${section}` }));
  }
}

// 只转换年份、月份和日期含义明确的写法；不猜测月/日顺序，也不修补不存在的日期。
function dateRewrite(value) {
  if (typeof value !== 'string') return null;
  let year, month, day;
  const yearFirst = /^(\d{4})[-./](\d{1,2})(?:[-./](\d{1,2}))?$/.exec(value);
  const monthFirst = /^(\d{1,2})\/(\d{4})$/.exec(value);
  const chinese = /^(\d{4})年(\d{1,2})月(?:(\d{1,2})日)?$/.exec(value);
  if (yearFirst) [, year, month, day] = yearFirst;
  else if (monthFirst) [, month, year] = monthFirst;
  else if (chinese) [, year, month, day] = chinese;
  else return null;
  const rewritten = `${year}-${month.padStart(2, '0')}${day === undefined ? '' : '-' + day.padStart(2, '0')}`;
  return parseDate(rewritten).bad ? null : rewritten;
}

function checkFact(fact, out) {
  if (typeof fact.title !== 'string' || !fact.title.trim()) out.push(error('completeness.required-fields', fact.id, '经历标题不能为空。', '',
    '在这段经历的“标题”里填写真实的公司、项目或学校名称，不能留空。', { targetField: 'title' }));
  if (!Array.isArray(fact.bullets) || !fact.bullets.length || fact.bullets.some((line) => typeof line !== 'string' || !line.trim())) {
    out.push(error('completeness.required-fields', fact.id, '经历描述不能为空。', typeof fact.title === 'string' ? fact.title : '',
      `在“${titleOf(fact)}”的“经历描述”里补上至少一条真实工作，写清你做了什么、交付了什么；删除空白条目。`, { targetField: 'bullets' }));
  }
  const dates = {};
  for (const field of ['start', 'end']) {
    if (field === 'end' && fact.end === OPEN_END) { dates.end = { time: null, open: true }; continue; }
    dates[field] = parseDate(fact[field]);
    const label = field === 'start' ? '开始时间' : '结束时间';
    if (dates[field].bad === 'format') {
      const rewrite = dateRewrite(fact[field]);
      const action = rewrite
        ? `把“${titleOf(fact)}”的${label}从“${fact[field]}”改成“${rewrite}”（${rewrite.length === 7 ? 'YYYY-MM' : 'YYYY-MM-DD'}）。`
        : `把“${titleOf(fact)}”的${label}“${fact[field]}”按真实时间写成 YYYY-MM 或 YYYY-MM-DD；月份和日期用两位数字，结束时间仍在进行时可填“至今”。`;
      out.push(error('completeness.date-format', fact.id, '经历日期格式应为 YYYY-MM、YYYY-MM-DD 或对应的点分格式。', fact[field], action,
        { targetField: field, ...(rewrite ? { rewrite } : {}) }));
    }
    if (dates[field].bad === 'invalid') out.push(error('completeness.date-format', fact.id, '经历日期无效。', fact[field],
      `“${titleOf(fact)}”的${label}“${fact[field]}”不是有效日期；核对真实年月日后重填，月份须为 01–12，日期须在当月存在。`, { targetField: field }));
  }
  const { start, end } = dates;
  if (Number.isFinite(start.time) && Number.isFinite(end.time) && end.time < start.time) {
    out.push(error('completeness.date-order', fact.id, '经历结束时间不能早于开始时间。', fact.end,
      `${periodOf(fact)}，结束早于开始。核对这段经历的起止时间，把写错的一项改为真实日期；不要直接交换两个日期。`, { targetField: 'end' }));
  }
}

function intervalOf(fact) {
  const start = parseDate(fact.start);
  if (start.time === null || start.time === undefined || start.bad) return null;
  if (fact.end === OPEN_END) return { start: start.time, end: Infinity };
  const end = parseDate(fact.end);
  if (end.time === null || end.time === undefined || end.bad || end.time < start.time) return null;
  return { start: start.time, end: end.time };
}

export function checkResumeRules({ facts, basics, selectedSections, versions, activeVersionId }) {
  const out = [];
  const seen = new Set();
  for (const fact of facts) {
    if (seen.has(fact.id)) out.push(error('completeness.unique-fact-id', fact.id, '经历编号重复。', '',
      `“${titleOf(fact)}”与另一段经历共用了编号“${fact.id}”，无法准确定位。请先导出保存内容，再联系支持修复重复编号；修复前不要采纳针对这两段的自动修改。`));
    seen.add(fact.id);
    checkFact(fact, out);
    checkExpression(fact, out);
  }
  if (basics !== undefined) checkBasics(basics, out);
  checkSections(facts, basics, selectedSections, out);
  if (versions !== undefined) {
    for (const version of versions) {
      for (const factId of version.selectedIds) {
        if (!seen.has(factId)) out.push(error('completeness.dangling-ref', null, `版本“${version.id}”引用了不存在的经历。`, '',
          `打开版本“${version.id}”的经历选择，取消已不存在的经历“${factId}”；若要保留，先在“我的简历”重新添加真实内容，再为版本选中它。`));
      }
    }
    if (!versions.some((version) => version.id === activeVersionId)) {
      out.push(error('completeness.current-version', null, '当前简历版本不存在。', '',
        `在简历版本列表中重新选择一个仍存在的版本，替换已失效的当前版本“${activeVersionId ?? '未设置'}”；没有可选版本时，先创建简历版本再选择。`));
    }
  }
  const timed = facts.filter((fact) => OVERLAP_TYPES.has(fact.type)).map((fact) => ({ fact, span: intervalOf(fact) })).filter((item) => item.span);
  for (let i = 0; i < timed.length; i += 1) {
    for (let j = i + 1; j < timed.length; j += 1) {
      const a = timed[i];
      const b = timed[j];
      if (a.fact.id === b.fact.id) continue;
      if (a.span.start < b.span.end && b.span.start < a.span.end) {
        out.push(confirm('fact.date-overlap', a.fact.id,
          `“${a.fact.title}”与“${b.fact.title}”的时间有重叠，请确认是否为并行经历。`, a.fact.start,
          `${periodOf(a.fact)}，和${periodOf(b.fact)}重叠。如果两段是同时做的，点“确认无误”；如果写错了，改其中一段的起止时间。`,
          { targetField: 'start', relatedFactIds: [b.fact.id] }));
      }
    }
  }
  return out;
}
