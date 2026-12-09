import test from 'node:test'
import assert from 'node:assert/strict'
import { decideOps, slug } from '../src/reconcile.js'

const claim = (over = {}) => ({
  kind: 'preference',
  title: '依赖管理',
  statement: '依赖安装用 pnpm。',
  quote: '用 pnpm',
  speaker: 'user',
  certainty: 'certain',
  ...over,
})

const existing = [{ id: 'preferences/package-manager.md', title: '包管理', statement: '用 pnpm', status: 'draft' }]

test('duplicate → 不动', () => {
  const { ops } = decideOps({ claims: [claim()], decisions: [{ index: 1, relation: 'duplicate', target: 'preferences/package-manager.md' }], existing })
  assert.deepEqual(ops.map((o) => o.op), ['noop'])
})

test('unrelated / refinement / exception → 新增', () => {
  for (const relation of ['unrelated', 'refinement', 'exception']) {
    const { ops } = decideOps({ claims: [claim()], decisions: [{ index: 1, relation, target: null }], existing })
    assert.equal(ops.filter((o) => o.op === 'add').length, 1, relation)
    assert.equal(ops.filter((o) => o.op === 'retire').length, 0, relation)
  }
})

test('contradiction + 撤回语 → 新增并弃用旧的', () => {
  const { ops } = decideOps({
    claims: [claim({ statement: '依赖改用 npm。' })],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/package-manager.md', retractedBy: '算了，换成 npm 吧' }],
    existing,
    sourceText: '用 pnpm 吧。……算了，换成 npm 吧。',
  })
  assert.deepEqual(ops.map((o) => o.op), ['add', 'retire'])
  assert.equal(ops[1].target, 'preferences/package-manager.md')
  assert.equal(ops[1].by, ops[0].path)
})

test('contradiction 没有撤回语 → 两条并存，不弃用', () => {
  const { ops, todos } = decideOps({
    claims: [claim({ statement: '依赖改用 npm。' })],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/package-manager.md', discriminator: null }],
    existing,
  })
  assert.equal(ops.filter((o) => o.op === 'retire').length, 0)
  assert.equal(todos.length, 1)
  assert.match(todos[0].note, /未裁决/)
})

test('contradiction 有区分变量 → 记下来，仍不弃用', () => {
  const { ops, todos } = decideOps({
    claims: [claim()],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/package-manager.md', discriminator: '产地' }],
    existing,
  })
  assert.equal(ops.filter((o) => o.op === 'retire').length, 0)
  assert.match(todos[0].note, /产地/)
})

test('判定缺失 → 默认新增（安全方向）', () => {
  const { ops } = decideOps({ claims: [claim()], decisions: [], existing })
  assert.equal(ops[0].op, 'add')
})

test('路径按 kind 归档，重名自动加序号', () => {
  const { ops } = decideOps({ claims: [claim(), claim({ title: '依赖管理' })], decisions: [], existing })
  const add = ops.filter((o) => o.op === 'add')
  assert.equal(add[0].path, 'preferences/依赖管理.md')
  assert.equal(add[1].path, 'preferences/依赖管理-2.md')
})

test('来源写进 frontmatter 的 sources；描述里去掉方括号', () => {
  const { ops } = decideOps({
    claims: [claim({ kind: 'fact', statement: '对局里红方先手 [中国象棋]。' })],
    decisions: [],
    existing,
  })
  const op = ops[0]
  assert.equal(op.meta.type, 'Fact')
  assert.ok(!op.meta.description.includes('['), '描述里不留方括号')
  assert.equal(op.meta.sources[0].resource, 'conversation transcript', '材料是会话记录')
  assert.equal(op.meta.sources[0].author, 'human:owner', '作者是那个人')
  assert.ok(!op.body.includes('来源：'), '正文不再写来源')
})

test('助手条目的来源是它给的外部证据', () => {
  const { ops } = decideOps({
    claims: [claim({ kind: 'fact', speaker: 'assistant', statement: 'OKF 的 type 是唯一必填键。', resource: 'https://example.com/spec' })],
    decisions: [],
    existing,
    userName: 'lime',
  })
  assert.equal(ops[0].meta.sources[0].resource, 'https://example.com/spec')
})

test('userName 改了，human: 后面的名字跟着改', () => {
  const { ops } = decideOps({ claims: [claim()], decisions: [], existing: [], userName: 'lime' })
  assert.equal(ops[0].meta.sources[0].author, 'human:lime')
})

test('slug 保留中文与数字，去掉标点', () => {
  assert.equal(slug('依赖 用 pnpm！'), '依赖-用-pnpm')
  assert.equal(slug('！！！'), 'note')
})

test('同一次运行里重复的断言只留一条', async () => {
  const { dedupeClaims } = await import('../src/reconcile.js')
  const a = claim({ statement: '“哪次对话”只存在本地账本，永不进包。' })
  const b = claim({ title: '另一条', statement: '“哪次对话”只存在本地账本里，永不进包。' })
  const c = claim({ title: '无关', statement: '依赖安装用 pnpm，不用 npm。' })
  const kept = dedupeClaims([a, b, c])
  assert.equal(kept.length, 2)
  assert.equal(kept[0], a, '留第一条')
})

test('描述里去掉方括号后不留悬空空格', async () => {
  const { decideOps } = await import('../src/reconcile.js')
  const { ops } = decideOps({ claims: [claim({ statement: '目标不现实，不要了 [在某个项目里]。' })], decisions: [], existing: [] })
  assert.equal(ops[0].meta.description, '目标不现实，不要了。')
})

test('方括号在句中也清理干净', async () => {
  const { decideOps } = await import('../src/reconcile.js')
  const { ops } = decideOps({
    claims: [claim({ statement: '对话已经在存档，[在 dsh-scribe 里] 插件只读。' })],
    decisions: [],
    existing: [],
  })
  assert.equal(ops[0].meta.description, '对话已经在存档，插件只读。')
})

test('related：只留真实存在的 id、去重、最多 3 条，不回指自己', () => {
  const { ops } = decideOps({
    claims: [claim()],
    decisions: [
      {
        index: 1,
        relation: 'unrelated',
        target: null,
        related: ['preferences/package-manager.md', 'preferences/package-manager.md', 'facts/不存在.md', 'a.md', 'b.md', 'c.md'],
      },
    ],
    existing: [...existing, { id: 'a.md', title: 'A', statement: 'a', status: 'draft' }],
  })
  const add = ops.find((o) => o.op === 'add')
  assert.deepEqual(add.related, ['preferences/package-manager.md', 'a.md'])
})
