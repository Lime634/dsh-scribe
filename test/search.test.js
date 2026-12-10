import test from 'node:test'
import assert from 'node:assert/strict'
import { expandQuery, buildIndex, search, SYNONYMS, askHint } from '../src/search.js'

const doc = (key, title, desc = '', tags = []) => ({ key, slug: key.split('/')[0], rel: key.split('/').slice(1).join('/'), title, desc, tags, type: 'Fact', prior: '' })

test('expandQuery 命中组内任意词就把整组加进来', () => {
  const out = expandQuery(['省钱'])
  assert.ok(out.includes('省钱'))
  assert.ok(out.includes('成本'))
  assert.ok(out.includes('开销'))
  // 不相干的词不会带出别的组
  assert.ok(!out.includes('评审'))
})

test('expandQuery 对没命中的查询原样返回', () => {
  assert.deepEqual(expandQuery(['zzz']), ['zzz'])
})

test('同义表里没有空组、没有重复词', () => {
  for (const g of SYNONYMS) {
    assert.ok(g.length >= 2)
    assert.equal(new Set(g).size, g.length)
  }
  const all = SYNONYMS.flat()
  assert.equal(new Set(all).size, all.length)
})

test('search 把标题精确命中的排第一', () => {
  const docs = [doc('p/facts/甲.md', '裁判翻转率', '同一配置跑两遍'), doc('p/facts/乙.md', '预算控制', '切段到底能多大')]
  const { hits } = search(buildIndex(docs), '裁判翻转率', { top: 5 })
  assert.equal(hits[0].doc.key, 'p/facts/甲.md')
})

test('覆盖率：命中多个查询词的文档压过只命中一个稀有词的文档', () => {
  const docs = [
    doc('p/facts/甲.md', '检索评测', '检索 评测 口径'),
    doc('p/facts/乙.md', '无关条目', '评测'),
  ]
  const { hits } = search(buildIndex(docs), '检索评测', { top: 5 })
  assert.equal(hits[0].doc.key, 'p/facts/甲.md')
})

test('baseline 关掉覆盖率与同义扩展', () => {
  const docs = [doc('p/facts/甲.md', '成本'), doc('p/facts/乙.md', '无关')]
  const now = search(buildIndex(docs), '省钱', { top: 5 })
  const old = search(buildIndex(docs), '省钱', { top: 5, baseline: true })
  // 关掉同义扩展后，"省钱" 与 "成本" 不再命中
  assert.equal(old.hits.length, 0)
  assert.ok(now.hits.length >= 1)
})

test('空查询返回空结果，不抛错', () => {
  const { hits, qs } = search(buildIndex([doc('p/facts/甲.md', 'x')]), '   ', { top: 5 })
  assert.deepEqual(qs, [])
  assert.deepEqual(hits, [])
})

// 语义层生效时不再甩"换词"提示：结果本来就不是靠词面命中的
test('askHint：语义生效时不提示，零重叠/无实词命中时才提示', () => {
  const bad = { oov: ['一千', '拉到'], oovShare: 0.6, bestMatchedRare: 2 }
  assert.equal(askHint(bad, { dense: false }).oovCount, 2)
  assert.equal(askHint(bad, { dense: true }), null)
  const ok = { oov: ['X'], oovShare: 0.1, bestMatchedRare: 4 }
  assert.equal(askHint(ok, { dense: false }), null)
  const weak = { oov: [], oovShare: 0.2, bestMatchedRare: 0 }
  assert.ok(askHint(weak, { dense: false }))
})
