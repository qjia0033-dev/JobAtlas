// A suggestion is not a decision. Reindexing the same resume may change the
// suggested passage, never the user's answer. Confirmed IDs stay in the key.
export function practiceIdentity(key) {
  if (!key.startsWith('["')) return key // Earlier records used opaque question IDs.
  const tuple = JSON.parse(key)
  if (tuple.length !== 10 || typeof tuple[7] !== 'string') return key
  if (tuple[4] === 'pending') tuple[5] = []
  if (tuple[7].startsWith('submitted|' + tuple[6] + '|'))
    tuple[7] = 'bound' + tuple[7].slice('submitted'.length)
  return JSON.stringify(tuple)
}

// Only call with sessions from one application and one resume version.
export function latestRoleAnswers(sessions) {
  const answers = new Map()
  for (const entry of sessions) {
    if (!entry.roleKey || typeof entry.answer !== 'string' || !entry.answer.trim()) continue
    const key = practiceIdentity(entry.roleKey)
    const previous = answers.get(key)
    if (!previous || entry.ts > previous.ts) answers.set(key, entry)
  }
  return answers
}
