import {review,dayKey,isDue} from './review.js'
// ---------- 词表 / 常量 ----------
export const TAGS = ['成就', '失败复盘', '冲突处理', '团队协作', '领导力', '抗压', '主动性', '学习能力', '分析解决', '沟通说服', '时间管理', '动机匹配', '自我认知', '行业理解'];
export const CATEGORIES = ['自我介绍', '动机', '实习深挖', '行为', '自我认知', '压力', '情境', '群面', '收尾'];
export const REUSE_CAP = 4; // 同一个故事最多用在 4 道题，再多就降权
export const REUSE_PENALTY = 10;
export const NEW_PER_DAY = 5; // 练习：每天最多新上手几题（到期复习的不限），一键生成几十题后不会一下子全冒出来
export const GRADES = { remember: 5, fuzzy: 3, forgot: 1 };
const DAY = 864e5;

// 问卷 10 题：一句引导 + 一个短示例 + 对应的能力标签。可以分几次填，列要点也行
export const QUESTIONNAIRE = [
  { id: 'proud', title: '最骄傲的一件事', tags: ['成就', '主动性'],
    prompt: '讲一件你最骄傲的事：当时什么情况、你做了什么、结果怎样（有数字更好）。',
    example: '大三在电商公司实习，负责商品详情页改版。我拉了三个月的点击数据，发现很多人卡在选规格这一步，改完后转化率从 2.1% 提到 2.8%。' },
  { id: 'failure', title: '搞砸过的一件事', tags: ['失败复盘', '自我认知'],
    prompt: '讲一次搞砸了或没做成的事：当时怎么了、你自己的原因是什么、后来改了什么。',
    example: '社团招新我估错了人数，现场排了 40 分钟队，走了一半人。后来办活动我都先发报名表，按报名数的 1.5 倍准备。' },
  { id: 'conflict', title: '和人意见不合', tags: ['冲突处理', '沟通说服', '团队协作'],
    prompt: '讲一次和队友、同学或上级意见不合：分歧是什么、你怎么做的、最后怎样。',
    example: '课程项目里组长想做 App，我觉得两周做不完，建议先做小程序。我把两种方案的工作量列给他看，最后先上了小程序。' },
  { id: 'lead', title: '带人做成一件事', tags: ['领导力', '团队协作'],
    prompt: '讲一次你牵头、带几个人把事做成：几个人、怎么分工、有人掉链子怎么办、结果如何。',
    example: '带三个人参加数学建模，72 小时。我按建模、编程、写作分工，有个队友中途生病，我接了他的部分，最后拿了省一等奖。' },
  { id: 'pressure', title: '最忙最累的一段', tags: ['抗压', '时间管理'],
    prompt: '讲一段你最忙、压力最大的时候：手上同时有哪些事、你怎么排的、结果怎样。',
    example: '期末周同时赶实习周报和开题报告。我每天按上午实习、下午论文排，周报申请晚交两天，开题按时交了。' },
  { id: 'initiative', title: '没人要求，你主动做的事', tags: ['主动性', '分析解决'],
    prompt: '讲一次没人要求、你主动去做的事：发现了什么问题、做了什么、后来怎样。',
    example: '实习时发现组里每周手工整理报表要半天，我自学写了个脚本，每周省 3 小时，后来全组都在用。' },
  { id: 'learn', title: '很快学会的东西', tags: ['学习能力'],
    prompt: '讲一次你在很短时间里学会一样东西并用上：学什么、多久、怎么学的、做出了什么。',
    example: '实习第一周要做数据看板，我没用过 Tableau，两天里照着官方教程做了三个练习，周五交了第一版。' },
  { id: 'data', title: '用数据把问题弄清楚', tags: ['分析解决', '沟通说服'],
    prompt: '讲一次你用数据或分析把问题弄清楚：问题是什么、看了哪些数、结论是什么、带来了什么改变。',
    example: '食堂排队太长，我统计了一周各窗口的出餐时间，建议高峰期加开一个窗口，排队从 15 分钟降到 8 分钟。' },
  { id: 'why', title: '为什么想做这一行', tags: ['动机匹配', '行业理解'],
    prompt: '你为什么想做现在投的这个方向？说一个具体的契机，再说说你做过哪些准备。',
    example: '想做产品经理。大二运营学校二手群，从 50 人做到 2000 人，发现自己喜欢琢磨用户为什么用，之后去做了产品实习。' },
  { id: 'self', title: '你是个什么样的人', tags: ['自我认知'],
    prompt: '用三个词形容自己，每个词配一件小事；再说一个你正在改的缺点。',
    example: '靠谱：实习时导师把周报交给我负责。缺点：容易把事情都揽在自己身上，现在会先拆好再分出去。' },
];

// ---------- 小工具 ----------
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clip = (s, n) => [...String(s || '').trim()].slice(0, n).join('');
const round3 = (x) => Math.round(x * 1000) / 1000;
export const newId = (prefix = 's') => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// 字符串 / 数组 → 字符串数组（AI 有时把列表写成一段话：「1. a\n2. b」「a；b」）。
// 句子按换行 / 分号拆；词（标签、id）还按顿号、逗号、空格拆
export function toList(v, { words = false } = {}) {
  if (Array.isArray(v)) return v.map((x) => (isObj(x) ? str(x.text || x.title || x.value || x.id || '') : str(x))).map(stripBullet).filter(Boolean);
  if (typeof v === 'string') return v.split(words ? /[\n；;、，,/\s]+/ : /[\n；;]+/).map(stripBullet).filter(Boolean);
  return [];
}
const stripBullet = (s) => String(s || '').replace(/^\s*(?:[-*•·]|\d+[.、)）]|[（(]\d+[)）])\s*/, '').trim();
// ---------- 数据模型 ----------
export function emptyInterview() {
  return { v: 1, questionnaire: {}, stories: [], answers: {}, cards: {}, practices: [], tombstones: {}, updated: 0 };
}

export function normStory(s) {
  const o = isObj(s) ? s : {};
  return {
    ...o,
    id: str(o.id) || newId(),
    title: clip(str(o.title), 16),
    situation: str(o.situation), task: str(o.task), action: str(o.action), result: str(o.result),
    tags: [...new Set(toList(o.tags, { words: true }).filter((t) => TAGS.includes(t)))].slice(0, 3),
    source: str(o.source) || 'manual',
    missing: toList(o.missing).slice(0, 3),
    updated: num(o.updated),
  };
}

const normAnswer = (a) => ({
  ...a, text: str(a.text), keyPoints: toList(a.keyPoints).slice(0, 3), storyIds: toList(a.storyIds, { words: true }), gaps: toList(a.gaps).slice(0, 6),
  aiDraft: !!a.aiDraft, updated: num(a.updated),
});
export const hasAnswer = (iv, qid) => !!str(iv?.answers?.[qid]?.text);
export const answeredIds = (iv, questions) => (questions || []).filter((q) => hasAnswer(iv, q.id)).map((q) => q.id);
export const filledQuestionnaire = (iv) => QUESTIONNAIRE.filter((q) => str(iv?.questionnaire?.[q.id]?.text));
// 有没有任何自己的东西（用来决定页面默认显示什么、工作台要不要出提示）
export const hasData = (iv) => !!iv && (filledQuestionnaire(iv).length > 0 || iv.stories.length > 0 || Object.values(iv.answers).some((a) => str(a?.text)));

// ---------- 修改（返回新对象，updated 一并更新）----------
const touch = (iv, now, patch) => ({ ...iv, ...patch, updated: Math.max(now, num(iv.updated)) });

export function setQuestionnaire(iv, qid, text, now = Date.now()) {
  return touch(iv, now, { questionnaire: { ...iv.questionnaire, [qid]: { ...(iv.questionnaire[qid] || {}), text: String(text || ''), updated: now } } });
}
export function upsertStory(iv, story, now = Date.now()) {
  const s = normStory({ ...story, updated: now });
  const list = iv.stories.some((x) => x.id === s.id) ? iv.stories.map((x) => (x.id === s.id ? s : x)) : [s, ...iv.stories];
  return touch(iv, now, { stories: list });
}
export function deleteStory(iv, id, now = Date.now()) {
  return touch(iv, now, { stories: iv.stories.filter((x) => x.id !== id), tombstones: { ...iv.tombstones, [id]: now } });
}
// 写答案：清空就是 text 为空（合并时也按 updated 取新，不用墓碑）；AI 重写时 resetCard 让这题重新开始记
export function setAnswer(iv, qid, patch, now = Date.now(), { resetCard = false } = {}) {
  const cur = iv.answers[qid] || {};
  const next = normAnswer({ ...cur, ...patch, updated: now });
  let cards = iv.cards;
  if (resetCard && cards[qid]?.last) cards = { ...cards, [qid]: { ...cards[qid], reps: 0, interval: 0, due: dayKey(now), since: 0, updated: now } };
  return touch(iv, now, { answers: { ...iv.answers, [qid]: next }, cards });
}
// ---------- 检索：能力标签 + 中文二元组 BM25 ----------
// 分词：中文连续段切成相邻二字组（去掉少量虚词组合），英文按词（小写），纯数字不要
const STOP = new Set('我们 你们 他们 她们 一个 一次 一件 件事 这个 那个 这些 那些 什么 怎么 怎样 然后 因为 所以 但是 不过 可以 就是 还是 没有 时候 已经 如果 以及 进行 一些 这样 那样 我的 你的 他的 的话 一下 讲一 次你 讲讲 说说 觉得 自己 而且 或者 的事 了一 是一 有一 我在 我也 我就 也是 都是 不是'.split(' '));
export function tokenize(text) {
  const out = [];
  for (const m of String(text || '').toLowerCase().matchAll(/[一-鿿]+|[a-z][a-z0-9+#]*/g)) {
    const w = m[0];
    if (/^[a-z]/.test(w)) { if (w.length > 1) out.push(w); continue; }
    for (let i = 0; i + 1 < w.length; i++) { const b = w.slice(i, i + 2); if (!STOP.has(b)) out.push(b); }
  }
  return out;
}

export const storyText = (s) => [s.title, s.situation, s.task, s.action, s.result].filter(Boolean).join('\n');
export const queryText = (q) => [q.text, q.lookFor].filter(Boolean).join('\n');

// BM25（k1=1.2, b=0.75）。docs：每篇文档的词列表
export function bm25Index(docs) {
  const df = new Map();
  const tfs = docs.map((terms) => {
    const tf = new Map();
    for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { tf, len: terms.length };
  });
  const N = docs.length;
  const avgdl = N ? tfs.reduce((a, d) => a + d.len, 0) / N || 1 : 1;
  return { N, avgdl, df, docs: tfs };
}
export function bm25(index, i, queryTerms, k1 = 1.2, b = 0.75) {
  const d = index.docs[i];
  if (!d || !d.len) return 0;
  let s = 0;
  for (const t of new Set(queryTerms)) {
    const f = d.tf.get(t);
    if (!f) continue;
    const n = index.df.get(t) || 0;
    const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
    s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / index.avgdl));
  }
  return s;
}

// 有没有量化结果：数字 + 单位 / 百分比 / 倍数 / 名次 /「提升了 3 …」
const QUANT = /\d+(?:\.\d+)?\s*(?:%|％|倍|万|千|百|亿|k\b|w\b|人|个|元|块|天|周|小时|分钟|秒|次|名|份|篇|家|条|单|项|分|位|台|件|场|门|届|级|ms\b|毫秒)|[一二两三四五六七八九十百千万几]+\s*(?:倍|成)\b|翻了?[一两三]?番|第[一二三四五六七八九十\d]+名|前\s*\d+\s*%|top\s*\d+|(?:提升|提高|增长|增加|降低|下降|减少|缩短|节省|省下|压缩)了?\s*(?:约|近|超过)?\s*[\d一二两三四五六七八九十]/i;
export function hasQuant(story) {
  const r = str(story?.result);
  return QUANT.test(r || storyText(story || {}));
}

// 每个故事已经用在几道题的答案里（不算 exclude 这道）
export function storyUses(answers = {}, exclude = '') {
  const m = new Map();
  for (const [qid, a] of Object.entries(answers || {})) {
    if (qid === exclude || !str(a?.text)) continue;
    for (const id of new Set(toList(a.storyIds, { words: true }))) m.set(id, (m.get(id) || 0) + 1);
  }
  return m;
}

// score = 3 × 标签重合 + BM25(故事全文, 题目 + lookFor) + 0.5 × 有量化结果；已经用满 cap 道题的故事再扣 REUSE_PENALTY。
// 同分时按 BM25、再按更新时间。v2 换向量检索时只换这个函数，返回结构不变
export function scoreStories(question, stories, { answers = {}, cap = REUSE_CAP } = {}) {
  const list = (stories || []).filter((s) => isObj(s) && s.id);
  if (!question || !list.length) return [];
  const index = bm25Index(list.map((s) => tokenize(storyText(s))));
  const terms = tokenize(queryText(question));
  const uses = storyUses(answers, question.id);
  const qtags = new Set(question.tags || []);
  return list.map((s, i) => {
    const tagHits = (s.tags || []).filter((t) => qtags.has(t)).length;
    const lex = bm25(index, i, terms);
    const quant = hasQuant(s);
    const n = uses.get(s.id) || 0;
    const over = Math.max(0, n - cap + 1);
    return { id: s.id, story: s, score: round3(3 * tagHits + lex + (quant ? 0.5 : 0) - REUSE_PENALTY * over), tagHits, bm25: round3(lex), quant, uses: n, capped: over > 0 };
  }).sort((x, y) => y.score - x.score || y.bm25 - x.bm25 || num(y.story.updated) - num(x.story.updated) || (x.id < y.id ? -1 : 1));
}

// 给答案用的故事：Top-2（至少沾边：有标签重合或词面相关），其余的只给标题
export function pickStories(question, stories, answers = {}, { top = 2 } = {}) {
  const ranked = scoreStories(question, stories, { answers });
  const picked = ranked.filter((r) => r.tagHits > 0 || r.bm25 >= 0.8).slice(0, top).map((r) => r.story);
  const ids = new Set(picked.map((s) => s.id));
  return { picked, others: ranked.filter((r) => !ids.has(r.id)).map((r) => r.story), ranked };
}
const practiced = (c) => isObj(c) && num(c.last) > 0;
// 评一次分写回卡片
export function rateCard(iv, qid, grade, now = Date.now()) {
  return touch(iv, now, { cards: { ...iv.cards, [qid]: review(iv.cards?.[qid], grade, now) } });
}
// 按钮上的提示：「明天」/「3 天后」
export const nextText = (card, grade, now = Date.now()) => { const n = review(card, grade, now).interval; return n <= 1 ? '明天' : `${n} 天后`; };

// 今天要练的：到期的复习（最早到期、忘得多的在前）+ 新题（每天最多 newLimit 道，按题库顺序）
export function practiceQueue(iv, questions, { today = dayKey(), newLimit = NEW_PER_DAY } = {}) {
  const due = [], fresh = [];
  for (const q of questions || []) {
    if (!hasAnswer(iv, q.id)) continue;
    const c = iv.cards?.[q.id];
    if (!practiced(c)) fresh.push(q.id);
    else if (isDue(c, today)) due.push(q.id);
  }
  due.sort((a, b) => String(iv.cards[a].due || '').localeCompare(String(iv.cards[b].due || '')) || num(iv.cards[b].lapses) - num(iv.cards[a].lapses));
  const introduced = Object.values(iv.cards || {}).filter((c) => practiced(c) && c.first && dayKey(c.first) === today).length;
  const room = Math.max(0, newLimit - introduced);
  return { due, fresh: fresh.slice(0, room), waiting: Math.max(0, fresh.length - room), total: due.length + Math.min(room, fresh.length) };
}

// 「已经能讲 18 题，比上周多 5 题」：最近一次评的是记得 / 有点忘的题算能讲；since 早于 7 天前的算上周就会了
// questions：只算题库里还在的题（题目合并 / 删除后，旧卡片不再计数）
export function progress(iv, now = Date.now(), questions = null) {
  let n = 0, before = 0;
  const ids = questions ? new Set(questions.map((q) => q.id)) : null;
  for (const [qid, c] of Object.entries(iv.cards || {})) {
    if ((ids && !ids.has(qid)) || !practiced(c) || num(c.reps) < 1 || !hasAnswer(iv, qid)) continue;
    n++;
    if (num(c.since) && num(c.since) <= now - 7 * DAY) before++;
  }
  return { n, delta: n - before };
}
export const progressText = ({ n, delta }) => (n ? `已经能讲 ${n} 题${delta > 0 && delta < n ? `，比上周多 ${delta} 题` : ''}` : '');
export {isDue} from './review.js'
