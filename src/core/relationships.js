const string = (value) => typeof value === 'string' && !!value.trim()
const fail = (message) => {
  throw new TypeError(message)
}
const shape = (value, keys) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key))
const entityTypes = new Set([
  'person',
  'organization',
  'project',
  'event',
  'system',
  'tool',
  'job',
  'requirement',
  'experience',
  'bank',
  'question',
  'roleQuestion',
  'probe',
  'answer',
  'gap',
  'story',
  'note',
])
const relationTypes = new Set(['part_of', 'responsible_for', 'uses', 'depends_on', 'related_to'])
const statuses = new Set(['asserted', 'negated', 'planned', 'unknown'])

function evidence(rows, corpus) {
  if (!Array.isArray(rows) || !rows.length || rows.length > corpus.size) fail('关系索引缺少有效原文出处')
  const seen = new Set()
  for (const row of rows) {
    if (!shape(row, ['chunkId'])) fail('关系索引的出处结构无效')
    if (!corpus.has(row.chunkId)) fail('关系索引的出处编号不属于当前原文')
    if (seen.has(row.chunkId)) fail('关系索引的出处编号重复')
    seen.add(row.chunkId)
  }
}

export function validateRelationshipGraph(value, chunks) {
  const corpus = new Map(chunks.map((row) => [row.id, row]))
  if (
    !shape(value, ['entities', 'relations']) ||
    !Array.isArray(value.entities) ||
    !Array.isArray(value.relations) ||
    // Up to 30 requirement-specific practice nodes in addition to the original graph.
    value.entities.length > 230 ||
    value.relations.length > 400
  )
    fail('关系索引结构无效或超出容量')
  const entities = new Map()
  for (const row of value.entities) {
    if (
      !shape(row, ['id', 'name', 'type', 'mentions']) ||
      typeof row.id !== 'string' ||
      !/^E[1-9]\d{0,3}$/.test(row.id) ||
      entities.has(row.id) ||
      !string(row.name) ||
      row.name.length > 160 ||
      !entityTypes.has(row.type)
    )
      fail('关系索引实体无效')
    evidence(row.mentions, corpus)
    if (!row.mentions.some((mention) => corpus.get(mention.chunkId).text.includes(row.name)))
      fail('实体名称没有原文出处')
    entities.set(row.id, row)
  }
  const edges = new Set()
  for (const row of value.relations) {
    if (
      !shape(row, ['source', 'target', 'type', 'status', 'evidence']) ||
      !entities.has(row.source) ||
      !entities.has(row.target) ||
      row.source === row.target ||
      !relationTypes.has(row.type) ||
      !statuses.has(row.status)
    )
      fail('关系索引的关系或状态无效')
    evidence(row.evidence, corpus)
    const key = JSON.stringify([row.source, row.target, row.type, row.status])
    if (edges.has(key)) fail('关系索引包含重复关系')
    edges.add(key)
  }
  return structuredClone(value)
}

/** Undirected one-hop retrieval, retaining the edge's original direction/status in the trace. */
export function expandRelationships(graph, seedIds) {
  const seeds = new Set(seedIds)
  const initial = new Set(
    graph.entities.filter((entity) => entity.mentions.some((row) => seeds.has(row.chunkId))).map((row) => row.id),
  )
  const reached = new Set(initial),
    paths = []
  for (const edge of graph.relations) {
    if (!initial.has(edge.source) && !initial.has(edge.target)) continue
    reached.add(edge.source)
    reached.add(edge.target)
    paths.push(edge)
  }
  const ids = new Set(paths.flatMap((edge) => edge.evidence.map((row) => row.chunkId)))
  for (const entity of graph.entities)
    if (reached.has(entity.id)) for (const row of entity.mentions) ids.add(row.chunkId)
  return { ids: [...ids], paths }
}
