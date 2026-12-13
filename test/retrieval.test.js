import test from 'node:test'
import assert from 'node:assert/strict'
import { retrieve } from '../eval/retrieve.js'
import samples from '../eval/cases.json' with { type: 'json' }
import { addJob, initial, matches, preparation } from '../src/workspace.js'

test('labels never enter the ranking input', () => {
  for (const sample of samples) {
    const masked = { ...sample, requirements: sample.requirements.map(({ text }) => ({ text })) }
    assert.deepEqual(
      retrieve(sample).map((x) => x.first),
      retrieve(masked).map((x) => x.first),
    )
  }
})
test('a user can reject a lexical match without changing other requirements', () => {
  const state = initial()
  const job = addJob(
    state,
    { company: '小组', position: '工程师', jdText: '搜索页面的前端开发\n其他要求' },
    {
      versionName: '测试',
      versionId: 'v',
      facts: [{ id: 'proto', title: '搜索页面原型', subtitle: '', bullets: ['使用 Figma 设计原型。'] }],
    },
  )
  const before = matches(job)
  assert.equal(before.requirements[0].status, 'pending')
  assert.deepEqual(before.requirements[0].sourceIds, ['proto'])
  preparation(job).notes[0] = 'gap'
  const after = matches(job)
  assert.deepEqual(after.requirements[0].sourceIds, [])
  assert.equal(after.requirements[0].status, 'gap')
  assert.deepEqual(before.requirements[1], after.requirements[1])
})
