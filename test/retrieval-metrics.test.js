import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../eval/metrics.js'

function example(factId, terms, ...ids) {
  return {
    factId,
    status: 'pending',
    first: ids[0] ?? null,
    ranked: ids.map((id) => ({ id, terms })),
    baseline: { first: null, ranked: [] },
  }
}

test('前三条和平均倒数排名按有经历的要求计算，无结果计零，误选和无经历推荐单独计数', () => {
  const samples = [
    example('a', ['API'], 'a'),
    example('b', ['客户'], 'a', 'b'),
    example('c', ['查询'], 'a', 'b', 'c'),
    example('d', ['的'], 'a', 'b', 'c', 'd'),
    example('m', []),
    example(null, ['在', '的'], 'a'),
    example(null, []),
  ]
  const current = summarize(samples)
  assert.deepEqual(current, {
    total: 7, positive: 5, negative: 2, top1: 1, top3: 3,
    mrr3: (1 + 1 / 2 + 1 / 3) / 5, wrong: 3, empty: 1, extra: 1, singleHan: 2, pending: 7,
  })
  const base = summarize(samples, { baseline: true })
  assert.equal(base.empty, 5)
  assert.equal(base.mrr3, 0)
  assert.equal(base.extra, 0)
})

test('只测试无依据项时排名无定义，漏标样本和空集合不能生成报告', () => {
  assert.equal(summarize([example(null, [])]).mrr3, null)
  assert.throws(() => summarize([]), TypeError)
  assert.throws(() => summarize([example(undefined, [])]), TypeError)
})
