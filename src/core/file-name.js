// 长文件名只省略中间、保留后缀，例如「林小雨-数据分析-2026秋招-最终…pdf」不会把 .pdf 截掉。
// max 按字符数计（含后缀）；未超长时原样返回。
export function middleEllipsis(name, max = 28) {
  const text = String(name ?? '');
  const chars = [...text];
  if (chars.length <= max) return text;
  const dot = text.lastIndexOf('.');
  const ext = dot > 0 && text.length - dot <= 8 ? text.slice(dot) : '';
  const stem = [...(ext ? text.slice(0, dot) : text)];
  const keep = Math.max(1, max - [...ext].length - 1);
  return stem.slice(0, keep).join('') + '…' + ext;
}
