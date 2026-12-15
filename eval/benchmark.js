// Time one complete workspace match, including indexing, on public fixtures.
// File IO, building a job and the comparison algorithm are outside this window.
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { addJob, matches } from '../src/workspace.js'
import cases from './cases.json' with { type: 'json' }
import transfer from './transfer.json' with { type: 'json' }

const jobs = [...cases, ...transfer].map(({ position, facts, requirements }) => {
  const job = addJob({ apps: [] }, {
    company: '离线测试',
    position,
    jdText: requirements.map((r) => r.text).join('\n'),
  }, {
    versionId: 'test',
    versionName: position,
    facts: facts.map(({ id, title, text }) => ({ id, title, bullets: [text] })),
  })
  return { job, facts: facts.length, requirements: requirements.length }
})
const warmup = 10
const repetitions = 100
const ms = []
for (let i = -warmup; i < repetitions; i++) {
  for (const { job, requirements } of jobs) {
    const start = performance.now()
    const result = matches(job)
    const elapsed = performance.now() - start
    assert.equal(result.requirements.length, requirements)
    assert.ok(result.requirements.every((q) => q.status === 'pending'))
    if (i >= 0) ms.push(elapsed)
  }
}
ms.sort((a, b) => a-b)
const quantile = (p) => ms[Math.ceil(p * ms.length) - 1]
console.log(JSON.stringify({
  operation: 'matches(job)',
  node: process.versions.node,
  platform: process.platform,
  arch: process.arch,
  perJob: jobs.map(({job,facts,requirements}) => ({ position:job.position,facts,requirements })),
  warmup, repetitions,
  calls: ms.length,
  p50_ms: quantile(0.5), p95_ms: quantile(0.95),
},null,2))
