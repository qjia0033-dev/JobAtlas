import { questions } from '../questions.js'
import { rankLexicalDocuments } from './search.js'

const groups = [
  ['岗位匹配与动机', ['自我介绍', '动机']],
  ['简历项目深挖', ['实习深挖']],
  ['技术与业务场景', ['情境']],
  ['协作与行为问题', ['行为', '情境']],
  ['深入追问与能力缺口', ['压力', '自我认知']],
]

const bank = questions.map((question) => ({
  id: question.id,
  text: [question.text, question.lookFor, ...question.tags, ...question.industries].join('\n'),
  question,
}))

function select(query, rows, limit) {
  if (typeof query !== 'string') throw new TypeError('检索内容必须是文字。')
  if (!query.trim()) return []
  return rankLexicalDocuments(query, rows, limit).map((hit) => hit.question)
}

export function searchBank(query) {
  return select(query, bank, 12)
}

export function groupQuestions({ jd, quotes }) {
  if (typeof jd !== 'string' || !Array.isArray(quotes) || quotes.some((quote) => typeof quote !== 'string'))
    throw new TypeError('请提供岗位描述和已核实的简历原文列表。')
  // 分组只限定检索范围。组名本身不能让与岗位和经历无关的题入选。
  const query = [jd, ...quotes].join('\n')
  return groups.map(([label, categories]) => ({
    label,
    questions: select(query, bank.filter(({ question }) => categories.includes(question.category)), 8),
  }))
}
