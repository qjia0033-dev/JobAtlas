// 投递状态机（纯函数，不引用 chrome.*，node 里可直接 import）
// 规则：状态只前进；Offer / 已结束 为终态（Offer 可转 已结束）；强制修改需 force 并记「手动强制」
export const STATUSES = ['待投递', '已投递', '测评', '笔试', '面试', 'Offer', '已结束'];
export const STATUS_RANK = { 待投递: 0, 已投递: 1, 测评: 2, 笔试: 2, 面试: 3, Offer: 4, 已结束: 4 };
export const FINAL = ['Offer', '已结束'];
export const ROUNDS = ['一面', '二面', '三面', '终面', 'HR面'];
export const END_REASONS = ['未通过', '岗位关闭', '自己放弃', '流程太慢', '薪资不匹配', '地点不合适'];
const HISTORY_MAX = 50;

// 本地日期（不用 toISOString 的 UTC 日期，避免东八区 00:00–08:00 把「今天截止」算成「剩 1 天」）
export const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const daysLeft = (d) => Math.ceil((Date.parse(d) - Date.parse(today())) / 864e5);

// 能否从 app 当前状态转到 to；返回 {ok, reason}
export function canTransition(app, to, { force = false, round } = {}) {
  if (!STATUSES.includes(to)) return { ok: false, reason: `未知状态：${to}` };
  if (force) return { ok: true };
  const from = app?.status && STATUSES.includes(app.status) ? app.status : '待投递';
  // 同状态（只记 note / 轮次）允许，终态也一样；面试轮次是否倒退在下面单独判断
  if (to === from && to !== '面试') return { ok: true };
  if (FINAL.includes(from)) {
    if (from === 'Offer' && to === '已结束') return { ok: true };
    return { ok: false, reason: `「${from}」已是最终状态，需要强制修改` };
  }
  if (to === '已结束') return { ok: true };
  if (STATUS_RANK[to] < STATUS_RANK[from]) return { ok: false, reason: `状态只能前进，不能从「${from}」回到「${to}」` };
  if (to === '面试' && from === '面试' && round && app.round &&
    ROUNDS.indexOf(round) >= 0 && ROUNDS.indexOf(round) < ROUNDS.indexOf(app.round)) {
    return { ok: false, reason: `面试轮次不能从「${app.round}」退回「${round}」` };
  }
  return { ok: true };
}

// 显式新修改必须晚于已经确认的记录时间；坏计数直接停止，不猜测或重置。
export function nextApplicationUpdated(...previous) {
  for (const value of previous) if (!Number.isSafeInteger(value) || value < 0 || value === Number.MAX_SAFE_INTEGER) throw new Error('投递记录更新时间无效，已停止保存');
  return Math.max(Date.now(), ...previous.map(value => value + 1));
}

// 唯一写入口：校验后修改 app 并写 history；不通过时 throw
export function applyStatus(app, to, { round, endReason, note, source = 'user', date, force = false } = {}) {
  const ts = nextApplicationUpdated(app.updated === undefined ? 0 : app.updated);
  normalizeApp(app);
  const r = canTransition(app, to, { force, round });
  if (!r.ok) throw new Error(r.reason);
  const from = app.status;
  const prevDate = app.date ?? '';
  const prevEndReason = app.endReason ?? '';
  app.status = to;
  if (round !== undefined) app.round = round;
  if (endReason !== undefined) app.endReason = endReason;
  if (date) app.date = date;
  else if (to === '已投递' && from !== '已投递') app.date = today();
  app.updated = ts;
  if (force && !note) note = '手动强制';
  const entry = { ts, from, to, source };
  if (app.round && to === '面试') entry.round = app.round;
  if (note) entry.note = note;
  // 记下被改掉的 date / endReason，撤销时一并恢复
  if ((app.date ?? '') !== prevDate) entry.prevDate = prevDate;
  if ((app.endReason ?? '') !== prevEndReason) entry.prevEndReason = prevEndReason;
  app.history.push(entry);
  if (app.history.length > HISTORY_MAX) app.history.splice(0, app.history.length - HISTORY_MAX);
  return app;
}

// 撤销最近一次状态变更：弹出 history 最后一条，把 status / round（以及被那次变更改掉的 date / endReason）恢复到 from
export function undoLast(app) {
  const updated = nextApplicationUpdated(app.updated === undefined ? 0 : app.updated);
  normalizeApp(app);
  const last = app.history.pop();
  if (!last) return app;
  if (last.from && STATUSES.includes(last.from)) app.status = last.from;
  const prev = app.history[app.history.length - 1];
  app.round = last.from === '面试' ? (prev?.round || '') : '';
  if ('prevDate' in last) app.date = last.prevDate || '';
  if ('prevEndReason' in last) app.endReason = last.prevEndReason || '';
  else if (last.to === '已结束') app.endReason = '';
  // 看板「筛选沟通」这类阶段标记（board.js 的 moveTo 记下 prevStage）也一并恢复
  if ('prevStage' in last) app.stage = last.prevStage || '';
  app.updated = updated;
  return app;
}

// 老记录零迁移：读出时补默认字段，不改已有字段，返回同一对象
export function normalizeApp(a) {
  if (!a || typeof a !== 'object') return a;
  if (!Array.isArray(a.history)) a.history = [];
  if (a.round === undefined || a.round === null) a.round = '';
  if (a.endReason === undefined || a.endReason === null) a.endReason = '';
  if (!Array.isArray(a.locked)) a.locked = [];
  if (!a.batch) a.batch = '秋招';
  if (!a.status) a.status = '待投递';
  return a;
}

// 表格 / 看板上的一句提示：待投递看截止，已投递看多久没动，面试显示轮次
// deadlineDays 内 danger，warnDays 内 warn（默认 7，且始终比 deadlineDays 大，避免 warn 档被吃掉）
export function computeHint(app, { deadlineDays = 3, followUpDays = 7, warnDays } = {}) {
  const warnBy = Math.max(warnDays ?? 7, deadlineDays + 4);
  const none = { text: '', level: null };
  if (!app) return none;
  if (app.status === '待投递') {
    if (!app.deadline) return none;
    const n = daysLeft(app.deadline);
    if (Number.isNaN(n)) return none;
    if (n < 0) return { text: '已截止', level: 'danger' };
    if (n <= deadlineDays) return { text: n === 0 ? '今天截止' : `剩 ${n} 天`, level: 'danger' };
    if (n <= warnBy) return { text: `剩 ${n} 天`, level: 'warn' };
    return { text: `剩 ${n} 天`, level: 'ok' };
  }
  if (app.status === '已投递') {
    const t = Number(app.updated) || Date.parse(app.date) || 0;
    if (!t) return none;
    const days = Math.floor((Date.now() - t) / 864e5);
    if (days >= followUpDays) return { text: `${days} 天未动`, level: 'warn' };
    return none;
  }
  if (app.status === '面试') return { text: app.round ? `面试 · ${app.round}` : '面试中', level: 'ok' };
  return none;
}

// 状态 → .badge 颜色类（面试按轮次分 indigo / violet / pink）
export function badgeClass(status, round = '') {
  switch (status) {
    case '待投递': return 'gray';
    case '已投递': return 'blue';
    case '测评': return 'cyan';
    case '笔试': return 'orange';
    case '面试':
      if (round === '二面' || round === '三面') return 'violet';
      if (round === '终面' || round === 'HR面') return 'pink';
      return 'indigo';
    case 'Offer': return 'ok';
    case '已结束': return 'danger';
    default: return 'gray';
  }
}

// FNV-1a 32 位 → base36，用作 jobId / uid / 缓存键
export const hash32 = (str) => {
  let h = 0x811c9dc5;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
};
