import test from 'node:test'
import assert from 'node:assert/strict'
import { valueReason, partitionByValue } from '../src/value.js'
import { clip } from '../src/reconcile.js'

// 这几条都是真实抽出来过的废条目。它们"忠实、有引用、能脱离上下文"，
// 唯一的问题是：它们记录的是对话，不是世界。
test('"谁说了什么"不是知识', () => {
  for (const s of [
    '用户决定完全重写插件，并先给它取名。',
    '用户计划重启插件，将其定位为后台总结。',
    '用户提出可以构建读写闭环。',
    '我们决定放弃训练集原料这个目标。',
    '助手认为应该先修 P0。',
  ]) {
    assert.ok(valueReason({ statement: s }), `应当拒绝：${s}`)
  }
})

test('把"谁说的"去掉、直接写结论：留下', () => {
  const ok = [
    '放弃训练集原料这个目标：它不现实。',
    '依赖管理用 pnpm。',
    '锁文件必须提交。',
    'OKF 的 bundle 是分发单位，跨包引用没有定义。',
  ]
  for (const s of ok) assert.equal(valueReason({ statement: s }), null, `不该拒绝：${s}`)
})

test('计划与设想还没成为事实', () => {
  assert.ok(valueReason({ statement: '下一步接入向量检索。' }))
  assert.ok(valueReason({ statement: '打算把笔记投影删掉。' }))
})

test('以指代词开头的断言读者读不懂', () => {
  assert.ok(valueReason({ statement: '它的默认值是 10。' }))
  assert.ok(valueReason({ statement: '那个方案更便宜。' }))
})

test('partitionByValue 分开计数，并给出原因', () => {
  const { kept, dropped } = partitionByValue([
    { title: '甲', statement: '依赖用 pnpm' },
    { title: '乙', statement: '用户决定重写插件' },
  ])
  assert.equal(kept.length, 1)
  assert.equal(dropped.length, 1)
  assert.equal(dropped[0].code, 'D_LOW_VALUE')
  assert.ok(dropped[0].message)
})

test('描述截断：在标点处断，并带省略号', () => {
  const long = '第一句话说明背景；第二句话补充细节，还有更多细节需要写进来才能超过长度限制，继续写继续写继续写继续写继续写'
  const out = clip(long, 40)
  assert.ok(out.endsWith('…'))
  assert.ok(out.length <= 41)
  assert.equal(clip('短的', 40), '短的')
})
