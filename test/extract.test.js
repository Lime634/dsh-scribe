import test from 'node:test'
import assert from 'node:assert/strict'
import { extractSegment, parseJsonLoose } from '../src/extract.js'

const TURNS = [
  { seq: 1, role: 'user', text: '这个仓库我打算用 pnpm，别用 npm，装依赖快。' },
  { seq: 2, role: 'assistant', text: '好。' },
  { seq: 3, role: 'user', text: '锁文件必须提交，这个没得商量。' },
]

const good = {
  claims: [
    {
      kind: 'preference',
      title: '依赖管理',
      statement: '依赖安装用 pnpm，不用 npm。',
      quote: '我打算用 pnpm，别用 npm，装依赖快',
      speaker: 'user',
      certainty: 'certain',
    },
    {
      kind: 'constraint',
      title: '锁文件提交',
      statement: '锁文件必须提交进仓库。',
      quote: '锁文件必须提交，这个没得商量',
      speaker: 'user',
      certainty: 'certain',
    },
  ],
}

test('能从围栏和前言里挖出 JSON', () => {
  const parsed = parseJsonLoose('好的，结果如下：\n```json\n{"claims":[]}\n```\n完毕')
  assert.deepEqual(parsed, { claims: [] })
})

test('一次通过：两条都收', async () => {
  const r = await extractSegment({ callModel: async () => JSON.stringify(good), turns: TURNS })
  assert.equal(r.ok, true)
  assert.equal(r.claims.length, 2)
  assert.equal(r.attempts, 1)
})

test('空数组是成功，不是失败', async () => {
  const r = await extractSegment({ callModel: async () => '{"claims":[]}', turns: TURNS })
  assert.equal(r.ok, true)
  assert.deepEqual(r.claims, [])
})

test('引用对不上：重试一次，仍不行就整体失败', async () => {
  const bad = { claims: [{ ...good.claims[0], quote: '我打算用 cargo' }] }
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      return JSON.stringify(bad)
    },
    turns: TURNS,
    maxRepairs: 1,
  })
  assert.equal(calls, 2, '第一次 + 一次重试')
  assert.equal(r.ok, false)
  assert.ok(r.errors.some((e) => e.code === 'E_QUOTE_MISS'))
})

test('第一次坏、重试好：接受', async () => {
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      return calls === 1 ? 'not json at all' : JSON.stringify(good)
    },
    turns: TURNS,
    maxRepairs: 2,
  })
  assert.equal(r.ok, true)
  assert.equal(r.attempts, 2)
})

test('自足闸：写成"该仓库"会被打回', async () => {
  const bad = { claims: [{ ...good.claims[0], statement: '该仓库依赖安装用 pnpm。' }] }
  const r = await extractSegment({ callModel: async () => JSON.stringify(bad), turns: TURNS, maxRepairs: 0 })
  assert.equal(r.ok, false)
  assert.ok(r.errors.some((e) => e.code === 'E_SELF_REF'))
})

test('方括号补充不算断言的负担', async () => {
  const withBracket = {
    claims: [{ ...good.claims[0], statement: '依赖安装用 pnpm [在某个前端仓库里]，不用 npm。' }],
  }
  const r = await extractSegment({ callModel: async () => JSON.stringify(withBracket), turns: TURNS })
  assert.equal(r.ok, true)
  assert.ok(r.warned.length === 1, '应给一条"含补充内容"的提醒')
})

test('模型调用抛错：不重试，直接失败（别烧钱）', async () => {
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      throw new Error('429')
    },
    turns: TURNS,
  })
  assert.equal(calls, 1)
  assert.equal(r.ok, false)
  assert.equal(r.errors[0].code, 'E_CALL')
})

// ---- 可交付性闸门：读者拿不到证据的断言不发货 ----
const TURNS2 = [
  { seq: 1, role: 'user', text: 'type 是唯一必填键，别的一律可选。' },
  { seq: 2, role: 'assistant', text: '对，规范里写的是 type 必填，其余字段都可以不给。见 https://example.com/okf。' },
]

const userClaim = {
  kind: 'constraint',
  title: 'type 必填',
  statement: 'type 是唯一必填键。',
  quote: 'type 是唯一必填键',
  speaker: 'user',
  certainty: 'certain',
}

const assistantClaim = (resource) => ({
  kind: 'fact',
  title: '其余字段可选',
  statement: 'type 必填，其余字段都可以不给。',
  quote: 'type 必填，其余字段都可以不给',
  speaker: 'assistant',
  certainty: 'certain',
  provenance: 'document',
  resource,
})

test('助手条目只给仓库路径：给一次改的机会，仍不改就按条丢弃', async () => {
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      return JSON.stringify({ claims: [userClaim, assistantClaim('dsh-scribe/docs/architecture.png')] })
    },
    turns: TURNS2,
    allowAssistant: true,
    maxRepairs: 1,
  })
  assert.equal(calls, 2, '第一次 + 一次重试')
  assert.equal(r.ok, true, '这不是真假问题，不该整段作废')
  assert.deepEqual(r.claims.map((c) => c.title), ['type 必填'])
  assert.equal(r.dropped.length, 1)
  assert.equal(r.dropped[0].code, 'D_UNPORTABLE')
  assert.equal(r.dropped[0].resource, 'dsh-scribe/docs/architecture.png')
})

test('重试时改成公开 URL：两条都收', async () => {
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      const res = calls === 1 ? 'docs/spec.md' : 'https://example.com/okf'
      return JSON.stringify({ claims: [assistantClaim(res)] })
    },
    turns: TURNS2,
    allowAssistant: true,
    maxRepairs: 1,
  })
  assert.equal(r.ok, true)
  assert.equal(r.claims.length, 1)
  assert.equal(r.dropped.length, 0)
})

test('allowAssistant: false：不收助手条目，也不做无用的重试', async () => {
  let calls = 0
  const r = await extractSegment({
    callModel: async () => {
      calls++
      return JSON.stringify({ claims: [userClaim, assistantClaim('https://example.com/okf')] })
    },
    turns: TURNS2,
    allowAssistant: false,
    maxRepairs: 1,
  })
  assert.equal(calls, 1, '策略性丢弃不是模型写错，不该再问一遍')
  assert.equal(r.ok, true)
  assert.deepEqual(r.claims.map((c) => c.title), ['type 必填'])
  assert.equal(r.dropped.length, 1)
  assert.equal(r.dropped[0].code, 'D_ASSISTANT')
})

test('包内已有的文件可以当证据', async () => {
  const r = await extractSegment({
    callModel: async () => JSON.stringify({ claims: [assistantClaim('facts/typerule.md')] }),
    turns: TURNS2,
    bundleFiles: new Set(['facts/typerule.md']),
    maxRepairs: 0,
  })
  assert.equal(r.ok, true)
  assert.equal(r.claims.length, 1)
})

test('助手条目完全没有出处：也按条丢弃，不作废整段', async () => {
  const r = await extractSegment({
    callModel: async () => JSON.stringify({ claims: [userClaim, assistantClaim(null)] }),
    turns: TURNS2,
    maxRepairs: 1,
  })
  assert.equal(r.ok, true)
  assert.deepEqual(r.claims.map((c) => c.title), ['type 必填'])
  assert.equal(r.dropped.length, 1)
  assert.equal(r.dropped[0].resource, '')
})

test('一条断言引用不支持：丢掉它，留住别的（不整段作废）', async () => {
  const bad = {
    kind: 'preference',
    title: '项目偏好',
    statement: '在 kinetic 项目里用户偏好用 pnpm 管理依赖。',
    quote: '我打算用 pnpm',
    speaker: 'user',
    certainty: 'certain',
  }
  const callModel = async () => JSON.stringify({ claims: [good.claims[1], bad] })
  const r = await extractSegment({ callModel, turns: TURNS, maxRepairs: 1 })
  assert.equal(r.ok, true, '不该整段失败')
  assert.equal(r.claims.length, 1)
  assert.equal(r.claims[0].title, '锁文件提交')
  assert.ok(r.dropped.some((d) => d.code === 'E_QUOTE_UNSUPPORTED'))
})

test('一段里全部不合格：仍然算失败', async () => {
  const callModel = async () =>
    JSON.stringify({ claims: [{ kind: 'preference', title: '甲', statement: '在某个项目里用户偏好用 pnpm 管理依赖。', quote: '我打算用 pnpm', speaker: 'user', certainty: 'certain' }] })
  const r = await extractSegment({ callModel, turns: TURNS, maxRepairs: 1 })
  assert.equal(r.ok, false)
})
