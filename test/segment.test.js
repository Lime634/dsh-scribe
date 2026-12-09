import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { estimateTokens, filterTurns, planSegments, MAX_ASSISTANT_CHARS } from '../src/segment.js'

const han = (n) => '字'.repeat(n)

test('估 token 对着真实分词器校准过（误差 ±12%）', () => {
  const base = new URL('../../research/pilot/', import.meta.url)
  const cases = [
    ['transcript-a.md', 429],
    ['transcript-b.md', 163],
  ]
  for (const [file, actual] of cases) {
    const p = new URL(file, base)
    if (!fs.existsSync(p)) continue
    const est = estimateTokens(fs.readFileSync(p, 'utf8'))
    const err = Math.abs(est - actual) / actual
    assert.ok(err <= 0.12, `${file} 误差过大：估 ${est} 实测 ${actual}`)
  }
})

test('工具输出默认丢弃，报错保留', () => {
  const turns = [
    { seq: 1, role: 'user', text: '跑一下测试' },
    { seq: 2, role: 'tool', kind: 'tool', text: 'PASS 12 tests' },
    { seq: 3, role: 'tool', kind: 'tool', text: 'Error: cannot find module yaml' },
    { seq: 4, role: 'assistant', text: '好的' },
  ]
  const out = filterTurns(turns)
  assert.deepEqual(out.map((t) => t.seq), [1, 3, 4])
})

test('助手长文被截断并标记', () => {
  const out = filterTurns([{ seq: 1, role: 'assistant', text: han(MAX_ASSISTANT_CHARS + 50) }])
  assert.ok(out[0].truncated)
  assert.ok(out[0].text.length <= MAX_ASSISTANT_CHARS + 1)
})

test('按预算切段：不超预算、不切开一轮、seq 全覆盖', () => {
  const turns = Array.from({ length: 10 }, (_, i) => ({ seq: i + 1, role: 'user', text: han(50) }))
  // han(50) ≈ 60 token
  const segs = planSegments(turns, { maxTokens: 150, contextTurns: 1 })
  for (const s of segs) assert.ok(s.tokens <= 150, `段超预算：${s.tokens}`)
  const all = segs.flatMap((s) => s.turns.map((t) => t.seq))
  assert.deepEqual(all, turns.map((t) => t.seq))
  assert.equal(segs[0].turns.length, 2)
})

test('段前上下文只用于消歧，不进 turns', () => {
  const turns = Array.from({ length: 4 }, (_, i) => ({ seq: i + 1, role: 'user', text: han(50) }))
  const segs = planSegments(turns, { maxTokens: 150, contextTurns: 1 })
  assert.equal(segs[1].context.length, 1)
  assert.equal(segs[1].context[0].seq, 2)
  assert.ok(!segs[1].turns.some((t) => t.seq === 2))
})

test('单轮就超预算：截断这一轮并标记', () => {
  const turns = [{ seq: 1, role: 'user', text: han(500) }]
  const segs = planSegments(turns, { maxTokens: 100 })
  assert.equal(segs.length, 1)
  assert.ok(segs[0].turns[0].truncated)
  assert.ok(segs[0].tokens <= 100)
})

test('标记了 isError 的工具结果即使文字不含关键词也保留', () => {
  const out = filterTurns([
    { seq: 1, role: 'tool', kind: 'tool', isError: true, text: 'exit code 1' },
    { seq: 2, role: 'tool', kind: 'tool', text: 'PASS' },
  ])
  assert.deepEqual(out.map((t) => t.seq), [1])
})

test('粘一段代码不再低估 2–3 倍（词数口径会漏掉符号与缩进）', () => {
  const code = 'const x = 1; // comment\n'.repeat(300)
  const est = estimateTokens(code)
  // 真实约 7200/3.2 ≈ 2250；旧公式给 1350（低估 40%）
  assert.ok(est > 1700, `估得太低：${est}`)
  assert.ok(est < 3000, `估得太高：${est}`)
})

test('空串估 0，纯标点也有基本量', () => {
  assert.equal(estimateTokens(''), 0)
  assert.ok(estimateTokens(';;;;') > 0)
})

test('上下文有硬上限：长轮次不会无限堆在段前（以前不计预算）', async () => {
  const { planSegments, CONTEXT_TOKENS, estimateTokens } = await import('../src/segment.js')
  const turns = []
  for (let i = 0; i < 6; i++) turns.push({ seq: i + 1, role: 'user', text: '背景'.repeat(400) })
  turns.push({ seq: 7, role: 'user', text: '新的一轮。' })
  const segs = planSegments(turns, { maxTokens: 400, contextTurns: 2 })
  for (const s of segs) {
    const total = s.context.reduce((n, t) => n + estimateTokens(t.text), 0)
    assert.ok(total <= CONTEXT_TOKENS, `上下文 ${total} 超过上限 ${CONTEXT_TOKENS}`)
  }
})
