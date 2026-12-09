import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, quoteInSource, tokens, coverage, proseOnly, parseTimestamp } from '../src/text.js'

test('归一化去掉标点与空白，全角半角视为相同', () => {
  assert.equal(normalize('用 uv，不用 poetry。'), '用uv不用poetry')
  assert.equal(normalize('a b\tc'), 'abc')
})

test('引用必须是连续子串', () => {
  const src = '这个仓库我打算用 pnpm，别用 npm，装依赖快。'
  assert.ok(quoteInSource('我打算用 pnpm，别用 npm', src))
  assert.ok(!quoteInSource('我打算用 pnpm……别用 npm', src), '省略号拼接不算引用')
  assert.ok(!quoteInSource('我打算用 pnpm', src.slice(0, 5)), '不在原文里就不算')
  assert.ok(!quoteInSource('短', src), '太短的引用不算')
})

test('中文按二元组切，英文按词切', () => {
  const t = tokens('用 uv 管理依赖')
  assert.ok(t.includes('uv'))
  assert.ok(t.includes('管理'))
  assert.ok(t.includes('依赖'))
})

test('引用支持：红苹果那句要被判不支持', () => {
  const { ratio } = coverage('红苹果是红色的', '我们又发现了一个红苹果')
  assert.ok(ratio < 0.5, `覆盖率应偏低，实际 ${ratio}`)
})

test('引用支持：正常提炼要通过', () => {
  const { ratio } = coverage('依赖安装用 pnpm，不用 npm', '我打算用 pnpm，别用 npm，装依赖快')
  assert.ok(ratio >= 0.6, `覆盖率应偏高，实际 ${ratio}`)
})

test('散文剔除代码后，反引号里的字面量不再命中', () => {
  const md = '搜索 `dsh://` 与 `/home/` 这两个模式，别写真实路径。'
  assert.ok(md.includes('dsh://'))
  assert.ok(!proseOnly(md).includes('dsh://'))
  assert.ok(proseOnly(md).includes('真实路径'))
})

test('时间只认 RFC3339，date-only 也认', () => {
  assert.ok(parseTimestamp('2026-12-07T18:00:00Z'))
  assert.ok(parseTimestamp('2026-12-07T18:00:00+08:00'))
  assert.ok(parseTimestamp('2026-12-07'))
  assert.equal(parseTimestamp('2026/12/07'), null)
  assert.equal(parseTimestamp('昨天'), null)
})

test('英文按词算覆盖：任意两句英文不能靠字母碰巧对上', () => {
  const quote = 'To provide a more comprehensive evaluation of long-context LMs, we create a new synthetic benchmark Ruler with flexible configurations.'
  const offTopic = 'All models exhibit large performance drops when the context length increases beyond 32K tokens.'
  assert.ok(coverage(offTopic, quote).ratio < 0.5, '无关的英文断言不该过覆盖闸')

  const onTopic = 'We create a new synthetic benchmark Ruler with flexible configurations for long-context LMs.'
  assert.ok(coverage(onTopic, quote).ratio >= 0.5, '同义复述要能过')

  // 中文仍按字符：改写过的中文句子不该因为二元组错位被判死
  assert.ok(coverage('依赖安装用 pnpm，不用 npm', '我打算用 pnpm，别用 npm，装依赖快').ratio >= 0.5)
})
