const hasText = (value) => typeof value === 'string' && value.trim().length > 0

function customQuestion(need, position) {
  const requirement = '「' + need.text + '」'
  switch (need.status) {
    case 'met':
      return {
        text: `你选的这段经历，如何体现${requirement}这项要求？`,
        followUp: '其中哪一步由你负责？你怎么判断做得好不好？',
        label: '个人贡献',
      }
    case 'partial':
      return {
        text: `对照${requirement}，你做过其中哪些部分？`,
        followUp: '还有哪部分没做过？你会怎样补上这段经验？',
        label: '经验边界',
      }
    case 'pending':
      return {
        text: `${position}岗位提到${requirement}，你有相关经历吗？`,
        followUp: '如果有，简历中哪句话能说明？如果没有，你会如何准备？',
        label: '核对依据',
      }
    case 'gap':
      return {
        text: `针对${requirement}，如果从头准备，你会先做什么？`,
        followUp: '你会用什么小任务检验自己是否掌握了这项能力？',
        label: '验证方法',
      }
    default:
      throw new TypeError('岗位要求的核对状态无效。')
  }
}

export function roleQuestion(job, need, index, source) {
  if (!Number.isSafeInteger(index) || index < 0 || ![job.company, job.position, need.text].every(hasText))
    throw new TypeError('岗位或要求编号无效。')
  if (!hasText(source.versionId) || !hasText(source.key) || !Array.isArray(need.sourceIds))
    throw new TypeError('缺少简历版本或来源。')
  if (need.sourceIds.some((id) => !source.facts.some((fact) => fact.id === id)))
    throw new Error('岗位要求引用的经历不在当前简历中。')

  const preset = job.roleQuestions?.[index]
  const { text, followUp, label: topic } = preset ?? customQuestion(need, job.position)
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
    text,
    followUp,
  ])
  return { text, followUp, key, label }
}
