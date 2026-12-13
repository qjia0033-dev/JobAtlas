const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const pad = (n) => String(n).padStart(2, '0');

// 本地日期 YYYY-MM-DD
export const dayKey = (ts = Date.now()) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export function addDays(ts, n) { const d = new Date(ts); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return dayKey(d.getTime()); }
// ---------- 间隔重复：简化 SM-2 ----------
// 记得 5 / 有点忘 3 / 忘了 1。ease 按 SM-2 公式变化、不低于 1.3；忘了 → 明天再来；
// 记住时间隔 3 天 → 上次间隔 × ease。新卡（没练过的）当天就能练
export function review(card, grade, now = Date.now()) {
  const c = { ease: 2.5, interval: 0, reps: 0, lapses: 0, ...(isObj(card) ? card : {}) };
  if (![1,3,5].includes(grade)) throw new TypeError('复习等级无效');
  const q = grade;
  const ease = Math.max(1.3, Math.round((num(c.ease, 2.5) + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)) * 100) / 100);
  let reps = num(c.reps), interval = num(c.interval), lapses = num(c.lapses), since = num(c.since);
  if (q < 3) {
    reps = 0; lapses += 1; interval = 1; since = 0;
  } else {
    if (!reps) since = now;
    reps += 1;
    // 记得：第一次就隔 3 天，之后按 ease 拉长；有点忘：明天再来，之后每次只拉长一点（×1.2），三个按钮的间隔才有区别
    interval = q === 5
      ? (reps === 1 ? 3 : Math.max(interval + 1, Math.round(Math.max(interval, 1) * ease)))
      : (reps === 1 ? 1 : Math.max(interval + 1, Math.round(Math.max(interval, 1) * 1.2)));
  }
  return { ...c, ease, interval, reps, lapses, since, due: addDays(now, interval), last: now, first: num(c.first) || now, grade: q, updated: now };
}
export const isDue = (card, today = dayKey()) => !isObj(card) || !card.due || card.due <= today;
