export const HIDDEN = '【已隐藏】';
// ---------- 脱敏 ----------
// 手机号（含 +86、空格 / 横线分隔）、座机（带区号横线）、邮箱、身份证号（18 / 15 位）→【已隐藏】；
// known：资料里的姓名、手机、邮箱、微信、QQ、证件号、地址等原值，正文里出现也一并替换
const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const RE_ID18 = /(?<![0-9A-Za-z])[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?![0-9A-Za-z])/g;
const RE_ID15 = /(?<!\d)[1-9]\d{7}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}(?!\d)/g;
const RE_MOBILE = /(?<![\d.])(?:(?:\+|00)?86[\s-]?)?1[3-9]\d(?:[\s-]?\d{4}){2}(?!\d)/g;
const RE_LANDLINE = /(?<!\d)0\d{2,3}-\d{7,8}(?!\d)/g;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function redact(text, known = []) {
  let s = String(text ?? '');
  s = s.replace(RE_EMAIL, HIDDEN).replace(RE_ID18, HIDDEN).replace(RE_ID15, HIDDEN).replace(RE_MOBILE, HIDDEN).replace(RE_LANDLINE, HIDDEN);
  const vals = [...new Set((known || []).map((v) => String(v ?? '').trim()).filter((v) => v.length >= 2 && !/^[\d\s]{1,4}$/.test(v)))].sort((a, b) => b.length - a.length);
  for (const v of vals) s = s.replace(new RegExp(escRe(v), /[a-z]/i.test(v) ? 'gi' : 'g'), HIDDEN);
  return s;
}
