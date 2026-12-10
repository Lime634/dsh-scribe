import test from 'node:test'
import assert from 'node:assert/strict'
import { metrics, grouped, formatTable, evaluateCases, loadCases, CASES_FILE } from '../src/retrieval-eval.js'
import { buildIndex } from '../src/search.js'

const rows = [
  { phrasing: 'jargon', rank: 1 },
  { phrasing: 'jargon', rank: 4 },
  { phrasing: 'plain', rank: 2, holdout: undefined },
  { phrasing: 'plain', rank: null, holdout: true },
  { phrasing: 'plain', rank: 3, holdout: true },
]

test('metrics 算 Top1/Top3/Top5/MRR', () => {
  const m = metrics(rows.slice(0, 2))
  assert.equal(m.n, 2)
  assert.equal(m.top1, 1)
  assert.equal(m.top3, 1)
  assert.equal(m.top5, 2)
  assert.ok(Math.abs(m.mrr - (1 + 1 / 4) / 2) < 1e-9)
})

test('metrics 对空集合不产生 NaN', () => {
  const m = metrics([])
  assert.equal(m.n, 0)
  assert.equal(m.mrr, 0)
})

test('未命中（rank=null）计 0，不当作命中', () => {
  const m = metrics([{ rank: null }, { rank: null }])
  assert.equal(m.top1, 0)
  assert.equal(m.mrr, 0)
})

test('grouped 把 plain 拆成调参与留出，便于看过拟合', () => {
  const g = grouped(rows)
  const names = g.map(([n]) => n)
  assert.deepEqual(names, ['jargon', 'plain', 'plain(调参)', 'plain(留出)'])
  assert.equal(g.find(([n]) => n === 'plain(留出)')[1].length, 2)
})

test('formatTable 输出四组表格行', () => {
  const t = formatTable(rows)
  assert.ok(t.includes('| 组 | Top1'))
  assert.ok(t.includes('plain(留出)'))
})

test('evaluateCases 按用例顺序返回 rank，且未命中记为 null', () => {
  const docs = [
    { key: 'p/facts/甲.md', slug: 'p', rel: 'facts/甲.md', title: '裁判翻转率', desc: '', tags: [], type: 'Fact', prior: '' },
    { key: 'p/facts/乙.md', slug: 'p', rel: 'facts/乙.md', title: '预算控制', desc: '', tags: [], type: 'Fact', prior: '' },
  ]
  const cases = [
    { target: 'p/facts/甲.md', phrasing: 'plain', q: '裁判翻转率' },
    { target: 'p/facts/不存在.md', phrasing: 'plain', q: '裁判翻转率' },
  ]
  const rows2 = evaluateCases(buildIndex(docs), cases)
  assert.equal(rows2[0].rank, 1)
  assert.equal(rows2[1].rank, null)
})

test('失效题（目标已不在库里）单独计数，不进准确性指标', () => {
  const docs = [
    { key: 'p/facts/甲.md', slug: 'p', rel: 'facts/甲.md', title: '裁判翻转率', desc: '', tags: [], type: 'Fact', prior: '' },
  ]
  const cases = [
    { target: 'p/facts/甲.md', phrasing: 'plain', q: '裁判翻转率', holdout: true },
    { target: 'p/facts/已停用包里的.md', phrasing: 'plain', q: '裁判翻转率', holdout: true },
  ]
  const rows2 = evaluateCases(buildIndex(docs), cases)
  assert.equal(rows2[0].feasible, true)
  assert.equal(rows2[1].feasible, false)
  // 分母只剩 1 题：以前会把不可能命中的那题算进去，报出来的数字永远偏低
  const m = metrics(rows2)
  assert.equal(m.n, 1)
  assert.equal(m.dead, 1)
  assert.equal(m.top1, 1)
  // 失效题单独成组，不出现在留出集里
  const g = grouped(rows2)
  assert.equal(g.find(([n]) => n === 'plain(留出)')[1].length, 1)
  assert.equal(g.find(([n]) => n.startsWith('失效'))[1].length, 1)
  assert.ok(formatTable(rows2).includes('失效'))
})

test('metrics 对缺少 feasible 字段的老行按有效处理', () => {
  const m = metrics([{ rank: 1 }, { rank: null }])
  assert.equal(m.n, 2)
  assert.equal(m.dead, 0)
})

test('随插件发布的 36 题用例可读、含留出集', () => {
  const cases = loadCases(CASES_FILE)
  assert.ok(cases.length >= 36)
  assert.ok(cases.some((c) => c.phrasing === 'plain' && c.holdout))
  assert.ok(cases.some((c) => c.phrasing === 'jargon'))
})
