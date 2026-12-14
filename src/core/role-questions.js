import { stripContacts } from './prep-kit.js'
import { redact } from './redact.js'

const hasText = (value) => typeof value === 'string' && value.trim().length > 0

// 旧版已把通用问法写进草稿和练习记录的主键。这里仅保留存储格式，
// 展示的题面可以引用原文，但不能因此改变同一条练习的身份。
function storedPrompt(need, position) {
  const requirement = '「' + need.text + '」'
  switch (need.status) {
    case 'met':
      return {
        text: `你选的这段经历，如何体现${requirement}这项要求？`,
        followUp: '其中哪一步由你负责？你怎么判断做得好不好？',
      }
    case 'partial':
      return {
        text: `对照${requirement}，你做过其中哪些部分？`,
        followUp: '还有哪部分没做过？你会怎样补上这段经验？',
      }
    case 'pending':
      return {
        text: `${position}岗位提到${requirement}，你有相关经历吗？`,
        followUp: '如果有，简历中哪句话能说明？如果没有，你会如何准备？',
      }
    case 'gap':
      return {
        text: `针对${requirement}，如果从头准备，你会先做什么？`,
        followUp: '你会用什么小任务检验自己是否掌握了这项能力？',
      }
    default:
      throw new TypeError('岗位要求的核对状态无效。')
  }
}

// 只引用完整、无联系方式的短原文。不截掉数字、否定词或限定条件。
function quotable(value, limit) {
  return (
    hasText(value) &&
    Array.from(value).length <= limit &&
    stripContacts(value) === value &&
    redact(value) === value
  )
}

function personalPrompt(need, position, facts, indices) {
  const requirement = '「' + need.text + '」'
  if (need.status === 'gap')
    return {
      text: `如果应聘${position}，你会设计一个什么样的小任务来验证自己能否达到${requirement}的要求？`,
      followUp: `你会交出什么成果？请为${requirement}定一条能实际检查的验收标准。`,
      label: '验证方法',
    }
  if (!indices.length) {
    if (need.status !== 'pending') throw new Error('已核对的岗位要求缺少对应经历。')
    return {
      text: `${position}岗位提到${requirement}，你有相关经历吗？能举一个具体例子吗？`,
      followUp: `如果没有直接经验，你会怎样为${requirement}做一次小规模尝试？用什么标准判断是否合格？`,
      label: '寻找依据',
    }
  }

  const fact = facts[indices[0]]
  const origin =
    indices.length === 1 && quotable(fact.title, 24)
      ? `「${fact.title}」`
      : `简历第 ${indices.map((i) => i + 1).join('、')} 条经历`
  if (need.status === 'pending')
    return {
      text: `${position}岗位提到${requirement}。对照待核对的${origin}，你有相关经历吗？`,
      followUp: `${origin}中有哪句话能直接说明${requirement}？如果没有，你会换一段经历还是补充材料？`,
      label: '核对依据',
    }

  const quote =
    indices.length === 1 && fact.bullets.length === 1 && quotable(fact.bullets[0], 56)
      ? `「${fact.bullets[0]}」`
      : origin
  if (need.status === 'partial')
    return {
      text: `对照岗位要求${requirement}，${quote}能说明你实际做过哪一部分？`,
      followUp: `在${origin}中，哪些环节你还没做过？你会怎样验证自己能独立完成这些环节？`,
      label: '经验边界',
    }
  return {
    text: `你选了${origin}来说明${requirement}。当时遇到的难点是什么，你是怎么处理的？`,
    followUp: `回到${quote}，其中哪一步由你负责？哪些结果有记录，哪些还没验证？`,
    label: '个人贡献',
  }
}

export function roleQuestion(job, need, index, source) {
  if (!Number.isSafeInteger(index) || index < 0 || ![job.company, job.position, need.text].every(hasText))
    throw new TypeError('岗位或要求编号无效。')
  if (!hasText(source.versionId) || !hasText(source.key) || !Array.isArray(need.sourceIds))
    throw new TypeError('缺少简历版本或来源。')
  const indices = need.sourceIds.map((id) => source.facts.findIndex((fact) => fact.id === id))
  if (indices.includes(-1)) throw new Error('岗位要求引用的经历不在当前简历中。')

  const preset = job.roleQuestions?.[index]
  const identity = preset ?? storedPrompt(need, job.position)
  const { text, followUp, label: topic } = preset ?? personalPrompt(need, job.position, source.facts, indices)
  const label = preset ? topic : topic + ' · ' + need.text
  if (![text, followUp, label].every(hasText)) throw new TypeError('岗位练习题缺少题面、追问或主题。')

  // 用有序字段区分同名要求、核对前后的结果及改过的题面，不把简历正文写入标识。
  const key = JSON.stringify([
    job.company,
    job.position,
    index,
    need.text,
    need.status,
    need.sourceIds,
    source.versionId,
    source.key,
    identity.text,
    identity.followUp,
  ])
  return { text, followUp, key, label }
}
