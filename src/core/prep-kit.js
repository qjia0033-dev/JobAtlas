// 简历疑点与本人确认。日期、数字、职责规则与桌面端共用相同的判断条件。
export const KIT_MAX_CONFIRMATIONS = 3
export const KIT_MAX_GAPS = 3
const isText = (value, min = 1, max = Infinity) =>
  typeof value === 'string' &&
  value.isWellFormed() &&
  !value.includes('\0') &&
  value.trim().length >= min &&
  value.length <= max
const PLACEHOLDERS = [
  /【/,
  /】/,
  /\[\s*\]/,
  /(?<![A-Za-z])[XxＸｘ×]{2,}(?![A-Za-z])/,
  /待填/,
  /待补充/,
  /待确认/,
  /TODO/i,
  /某某/,
  /\{\{/,
  /（此处/,
  /\(此处/,
  /___/,
]
export function kitPlaceholder(value, allowedText = '') {
  for (const pattern of PLACEHOLDERS) {
    const match = value.match(pattern)
    if (match && !allowedText.includes(match[0])) return match[0]
  }
  return null
}

/** 用户确认的原话（U 编号）。只存原话，不改写。 */
export function kitConfirmationSources(confirmations) {
  return confirmations.map((row, index) => ({
    id: `U${index + 1}`,
    text: `问：${row.question}\n答：${row.answer}`,
  }))
}
export function kitConfirmationText(confirmations) {
  return kitConfirmationSources(confirmations)
    .map((row) => row.text)
    .join('\n\n')
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const PHONE = /(?:\+?86[\s-]?)?(?<!\d)1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g
// 先删号码和邮箱本身，再删空出来的标签；标签只在后面没有值、或值像微信号时才删，「微信：公众号运营」这类经历不动。
const CONTACT_LABEL = '(?:联系电话|电话|手机号码|手机号|手机|电子邮箱|邮箱|E-?mail|微信号?|WeChat)'
const EMPTY_LABEL = new RegExp(`${CONTACT_LABEL}\\s*[:：]\\s*(?=$|[|｜,，;；/])`, 'gi')
const WECHAT_ID = /(?:微信号?|WeChat)\s*[:：]\s*[A-Za-z][\w-]{5,19}(?![\w-])/gi
export function stripContacts(resume) {
  if (typeof resume !== 'string') throw new Error('简历格式无效')
  const lines = resume.replace(/\r\n?/g, '\n').split('\n')
  const out = []
  for (const line of lines) {
    const removed = line.replace(EMAIL, '').replace(PHONE, '').replace(WECHAT_ID, '').replace(EMPTY_LABEL, '')
    if (removed === line) {
      out.push(line)
      continue
    }
    // 只整理被删过的行：去掉空出来的分隔符，其他行逐字保留。
    const parts = removed
      .split(/\s*[|｜]\s*/)
      .map((part) => part.trim())
      .filter((part) => part && !/^[,，;；/、]+$/.test(part))
    const cleaned = parts.join(' | ').replace(/^[\s,，;；/、]+|[\s,，;；/、]+$/g, '')
    if (cleaned) out.push(cleaned)
  }
  return out.join('\n').trim()
}

const clip = (text, max = 40) => {
  const value = text
    .trim()
    .replace(/^[•·●▪◦*]\s*/, '')
    .replace(/\s+/g, ' ')
  const characters = [...value]
  return characters.length > max ? characters.slice(0, max - 1).join('') + '…' : value
}
const RANGE =
  /((?:19|20)\d{2})\s*(?:[.\-/]|年)\s*(\d{1,2})\s*月?\s*(?:[-–—~～至到]+)\s*(?:((?:19|20)\d{2})\s*(?:[.\-/]|年)\s*)?(\d{1,2}|至今|现在|今)\s*月?/g
const WORK_CONTEXT = /实习|公司|职位|工作|任职|岗位/
const SCHOOL_CONTEXT = /大学|学院|学历|学校|本科|硕士|博士|中学/
const CHANGE = /(提升|增长|提高|降低|下降|减少|增加|转化|优化)[^\n。；;,，]{0,10}?(\d+(?:\.\d+)?\s*%)/
const PARTIAL_ROLE = /参与|协助|配合|支持/

// 在每段经历内部清理、拆行。即使整行联系方式被删除，后面的经历编号也不会错位。
function sourceLines(resume, factId) {
  const text = stripContacts(resume)
  return text ? text.split('\n').map((line) => ({ line: line.trim(), factId })) : []
}

function detectGaps(rows) {
  const gaps = []
  const seen = new Set()
  const add = (kind, quote, question, origins) => {
    // 来源绑定到完整原行。重叠日期按来源排序生成稳定键，展示时仍沿用简历顺序。
    const factIds = [...new Set(origins.map((row) => row.factId))]
    const source = origins.map(({ factId, line, range }) => JSON.stringify([factId, line, range])).sort()
    const key = JSON.stringify([kind, ...source])
    const identity = JSON.stringify(source)
    if (seen.has(identity) || gaps.length >= KIT_MAX_GAPS) return
    seen.add(identity)
    gaps.push({ kind, quote: quote.trim(), question, key, factIds })
  }
  const work = []
  rows.forEach((row, index) => {
    const { line } = row
    const context = rows
      .slice(Math.max(0, index - 3), index + 1)
      .filter((entry) => entry.factId === row.factId)
      .map((entry) => entry.line)
      .join('\n')
    for (const match of line.matchAll(RANGE)) {
      const [whole, startYear, startMonth, endYear, endRaw] = match
      const origin = { ...row, range: whole.trim() }
      const start = Number(startYear) * 12 + Number(startMonth)
      if (/^(至今|现在|今)$/.test(endRaw)) {
        if (WORK_CONTEXT.test(context) && !SCHOOL_CONTEXT.test(line)) work.push({ start, end: Infinity, origin })
        continue
      }
      const endMonth = Number(endRaw)
      if (!endYear && !/年/.test(whole)) {
        // 「2026.06 - 07」：结束只写了月份，可能是同年 7 月，也可能写漏了年份。
        add(
          'date',
          whole,
          `「${clip(whole, 24)}」是 ${startYear} 年 ${Number(startMonth)} 月到 ${endMonth} 月吗？一共做了多久？`,
          [origin],
        )
      }
      const end = Number(endYear || startYear) * 12 + endMonth
      if (end < start)
        add('date', whole, `「${clip(whole, 24)}」结束早于开始，是不是写反了？实际起止时间是？`, [origin])
      else if (WORK_CONTEXT.test(context) && !SCHOOL_CONTEXT.test(line)) work.push({ start, end, origin })
    }
  })
  for (let i = 0; i < work.length && gaps.length < KIT_MAX_GAPS; i++)
    for (let j = i + 1; j < work.length && gaps.length < KIT_MAX_GAPS; j++) {
      const a = work[i],
        b = work[j]
      if (
        a.start < b.end &&
        b.start < a.end &&
        (a.origin.line !== b.origin.line || a.origin.factId !== b.origin.factId)
      )
        add(
          'date',
          `${a.origin.range}；${b.origin.range}`,
          `「${clip(a.origin.range, 20)}」和「${clip(b.origin.range, 20)}」时间重叠，是同时在做吗？各自每周投入多少？`,
          [a.origin, b.origin],
        )
    }
  for (const row of rows) {
    const { line } = row
    const match = line.match(CHANGE)
    if (match && !/从[^。；;]{0,20}(到|提升至|提高到)|由[^。；;]{0,20}(到|至)|基数|同比|环比/.test(line))
      add(
        'number',
        line,
        `「${clip(line, 30)}」的 ${match[2].replace(/\s/g, '')} 是和什么比、多长时间内的结果？是你个人负责部分的数据吗？`,
        [row],
      )
  }
  for (const row of rows) {
    const { line } = row
    if (PARTIAL_ROLE.test(line) && line.length >= 6)
      add('role', line, `「${clip(line, 30)}」里你具体负责哪一部分？最后的结果里哪些是你个人做的？`, [row])
  }
  // 三轮按日期、数字、职责的优先级依次收集。
  return gaps.map((gap, index) => ({ id: `gap-${index + 1}`, ...gap }))
}

/** 纯文本入口保留原有的短引文格式。 */
export function findResumeGaps(resume) {
  return detectGaps(sourceLines(resume)).map(({ id, kind, quote, question }) => ({
    id,
    kind,
    quote: clip(quote),
    question,
  }))
}

/** 结构化经历入口保留完整原句，便于核对两条开头相同的经历。 */
export function preparationGaps(facts) {
  if (!Array.isArray(facts)) throw new TypeError('简历经历必须是数组。')
  const ids = new Set()
  const rows = []
  for (const fact of facts) {
    if (!isText(fact?.id) || ids.has(fact.id)) throw new TypeError('经历编号缺失或重复。')
    if (!isText(fact.title) || !isText(fact.subtitle, 0) || !Array.isArray(fact.bullets))
      throw new TypeError('简历经历格式无效。')
    ids.add(fact.id)
    for (const line of fact.bullets) if (!isText(line)) throw new TypeError('经历原文无效。')
    const header = [fact.title.trim(), fact.subtitle.trim()].filter(Boolean).join(' ')
    const text = [header, ...fact.bullets].join('\n')
    for (const row of sourceLines(text, fact.id)) rows.push(row)
  }
  return detectGaps(rows)
}

/** 只收本轮疑点的本人回答。旧版本的键即使仍在存储中，也不参与确认。 */
export function confirmedDetails(gaps, answers) {
  if (!Array.isArray(gaps) || gaps.length > KIT_MAX_GAPS) throw new TypeError('简历疑点最多 3 条。')
  if (
    !answers ||
    typeof answers !== 'object' ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(answers))
  )
    throw new TypeError('疑点回答必须按疑点内容保存。')
  const ids = new Set(),
    keys = new Set(),
    confirmations = []
  for (const gap of gaps) {
    if (
      !isText(gap?.id, 1, 40) ||
      !isText(gap.question, 1, 200) ||
      !isText(gap.key) ||
      !isText(gap.quote) ||
      !['date', 'number', 'role'].includes(gap.kind)
    )
      throw new TypeError('疑点信息无效。')
    if (ids.has(gap.id) || keys.has(gap.key)) throw new TypeError('疑点编号或内容重复。')
    ids.add(gap.id)
    keys.add(gap.key)
    if (!Object.hasOwn(answers, gap.key)) continue
    const value = answers[gap.key]
    if (!isText(value, 0)) throw new TypeError('疑点回答必须是有效文字。')
    const answer = value.trim()
    if (!answer) continue
    if (answer.length > 1000) throw new RangeError('每条回答最多 1000 字。')
    if (kitPlaceholder(answer)) throw new Error('疑点回答里有待填内容，请写实际情况或跳过这一题。')
    confirmations.push({ id: gap.id, question: gap.question.trim(), answer })
  }
  return confirmations
}
