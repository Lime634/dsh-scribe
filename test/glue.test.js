import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, inject, readConfig } from '../index.js'

// blueprint lint 的最小合法案例：不依赖本机 ~/okf-lib，CI 里也能跑
const CASE_FIXTURE = `---
type: Case
title: 案例 a
family: f
status: draft
source: { kind: paper, resource: https://example.org/a, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: p
    role: source-inventory
    impl: { human: 1 }
    implements:
      - { kind: data, item: 清单 a, at: inventory/a.md, contract: "收 源码 → 给 清单", swap: "可替换: 人工 / 脚本" }
failures:
  - { where: p, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: x, criterion: "n >= 1", how: manual }
sources: [ { id: s1, resource: https://example.org/a } ]
---

正文[^s1]

[^s1]: https://example.org/a
`

// 这一层不测蒸馏质量，只测"接线接上了没有"：注册一次、子命令分发、错误不外抛。
function fakeCtx({ text = '{"claims":[]}', withTools = false } = {}) {
  const registered = []
  const tools = []
  const sections = []
  const ctx = {
    ...(withTools ? { tools: { register: (t) => tools.push(t) } } : {}),
    effect: (fn) => {
      fn()
    },
    commands: {
      register: (def) => {
        registered.push(def)
        return () => {}
      },
    },
    // 假的提示词服务：记录注册了哪些段，便于断言"关着就不贡献"
    systemPrompt: {
      section: (def) => {
        sections.push(def)
        return () => {}
      },
    },
    llm: {
      async *stream() {
        yield { type: 'text-delta', index: 0, text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  return { ctx, registered, tools, sections }
}

test('声明依赖的命令与模型服务', () => {
  // tools 是后加的：模型要能发现和调用只读工具组（docs/tool-contracts.md）
  assert.deepEqual(inject, ['commands', 'llm', 'systemPrompt', 'tools'])
})

test('注册十三个工具：读 6 + 写 7，一动词一工具（不是 action 大工具）', () => {
  const { ctx, tools } = fakeCtx({ withTools: true })
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    'scribe_ask',
    'scribe_build',
    'scribe_case',
    'scribe_check',
    'scribe_confirm',
    'scribe_fill',
    'scribe_lint',
    'scribe_list',
    'scribe_plan',
    'scribe_project',
    'scribe_report',
    'scribe_show',
    'scribe_verify',
  ])
  for (const t of tools) {
    assert.equal(t.parameters.type, 'object')
    assert.equal(typeof t.execute, 'function')
    assert.equal(typeof t.output.render, 'function')
  }
})

test('注册两个命令：scribe 与 blueprint', () => {
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  assert.deepEqual(
    registered.map((r) => r.name),
    ['scribe', 'blueprint'],
  )
})

test('blueprint 命令：未知子命令给错误，lint 能跑', async () => {
  // 给一份临时库，别落到本机 ~/okf-lib：CI 上没有这个目录
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-lib-'))
  fs.mkdirSync(path.join(lib, 'packs', 'demo', 'cases'), { recursive: true })
  fs.writeFileSync(path.join(lib, 'packs', 'demo', 'cases', 'case-a.md'), CASE_FIXTURE)
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')), libraryDir: lib })
  const bp = registered.find((r) => r.name === 'blueprint')
  const bad = await bp.handler({ agent: {}, rawInput: 'nonsense' })
  assert.equal(bad.kind, 'error')
  const ok = await bp.handler({ agent: {}, rawInput: 'lint' })
  assert.equal(ok.kind, 'success', ok.text)
  assert.match(ok.text, /通过|0 FAIL/)
})

test('未知子命令给错误，不抛', async () => {
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  const r = await registered[0].handler({ agent: {}, rawInput: 'nonsense' })
  assert.equal(r.kind, 'error')
  assert.match(r.text, /未知子命令/)
})

test('status 在空包上也能回答', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-'))
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: dir })
  const r = await registered[0].handler({ agent: {}, rawInput: 'status' })
  assert.equal(r.kind, 'success')
  assert.match(r.text, /0 个概念/)
})

test('没有消息的会话：报错而不是空跑', async () => {
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  const r = await registered[0].handler({ agent: { session: { events: [] } }, rawInput: 'run' })
  assert.equal(r.kind, 'error')
  assert.match(r.text, /没有可蒸馏/)
})

test('verify 要求给出路径', async () => {
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  const r = await registered[0].handler({ agent: {}, rawInput: 'verify' })
  assert.equal(r.kind, 'error')
  assert.match(r.text, /用法/)
})

test('配置校验：bundleDir 可以为空（空 = 库里的 local/<工作区>）；预算能设 0（不限）', () => {
  assert.equal(readConfig({ bundleDir: '' }).bundleDir, '')
  assert.equal(readConfig({}).bundleDir, '')
  const d = readConfig({})
  assert.equal(d.provider, 'deepseek-account', '必须与 profile 的 agent-default-model 一致')
  assert.equal(d.maxTokensPerRun, 50000)
  assert.equal(readConfig({ maxTokensPerDay: 0 }).maxTokensPerDay, 0, '0 表示不限')
  assert.equal(readConfig({ maxTokensPerDay: 'abc' }).maxTokensPerDay, 100000, '非法值回到默认')
})

test('投影默认是「包 + 笔记」，记忆不在里面', () => {
  const d = readConfig({})
  assert.deepEqual(d.projections, ['okf', 'notes'])
  assert.equal(d.notesDir, 'notes')
  assert.equal(readConfig({ projections: ['okf'] }).projections.length, 1)
  assert.throws(() => readConfig({ projections: ['memory'] }), /未知投影/)
})

function ctxWithAgents() {
  const listeners = new Map()
  const ctx = {
    on: (name, fn) => {
      const arr = listeners.get(name) ?? []
      arr.push(fn)
      listeners.set(name, arr)
      return () => {}
    },
    effect: (fn) => fn(),
    commands: { register: () => () => {} },
    systemPrompt: { section: () => () => {} },
    llm: { async *stream() { yield { type: 'finish', reason: { kind: 'stop' } } } },
  }
  const emit = (name, ...args) => (listeners.get(name) ?? []).forEach((f) => f(...args))
  return { ctx, emit, count: (n) => (listeners.get(n) ?? []).length }
}

// 宿主真实的载荷形状：agent/created 给 { agent, source }，turn/end 是 session/event 里的一种。
const fakeAgent = (over = {}) => ({
  session: { id: 's1', header: { cwd: os.tmpdir(), delegationDepth: 0 }, snapshotEvents: () => [], ...over.session },
  ...over,
})

const flush = async (n = 20) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r))
}

test('自动触发默认关闭：不订阅会话事件（agent/created 只留给子 agent 提示）', () => {
  const { ctx, count } = ctxWithAgents()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  // turn/end 只在 session/event 里出现：这一条为零，才说明自动触发真的没挂上
  assert.equal(count('session/event'), 0)
  // agent/created 上有且仅有「子 agent 定向提示」那一个监听（第 94 轮新增，默认开）
  assert.equal(count('agent/created'), 1)
})

test('关掉子 agent 提示后，agent/created 也不再订阅', () => {
  const { ctx, count } = ctxWithAgents()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')), subagentHints: false })
  assert.equal(count('agent/created'), 0)
})

test('打开之后订阅 agent/created 与 session/event', () => {
  const { ctx, count, emit } = ctxWithAgents()
  apply(ctx, { auto: true, bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  // 1 个是子 agent 提示，1 个是自动触发
  assert.equal(count('agent/created'), 2)
  assert.equal(count('session/event'), 1, 'turn/end 只在 session/event 里出现，宿主不会单独发它')
  emit('agent/created', { agent: fakeAgent(), source: 'test' }) // 不应抛
})

test('自动触发：一轮结束后排空闲计时器，到点真的跑一次', async () => {
  const { mock } = await import('node:test')
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-auto-'))
    const { ctx, emit } = ctxWithAgents()
    // libraryDir 也要给临时目录：默认库是 ~/okf-lib，沙箱只读时锁文件写不进去（EROFS）
    apply(ctx, { auto: true, bundleDir: dir, libraryDir: dir, idleMinutes: 1, provider: 'p', model: 'm' })
    const session = {
      id: 's1',
      header: { cwd: dir, delegationDepth: 0 },
      snapshotEvents: () => [{ type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: 'type 是唯一必填键。' }], source: { kind: 'user' } } }],
    }
    emit('agent/created', { agent: { session }, source: 'test' })
    emit('session/event', session, { type: 'turn/end' })
    mock.timers.tick(60_000 - 1)
    await flush()
    assert.equal(fs.existsSync(path.join(dir, 'index.md')), false, '没到空闲时间不该跑')
    mock.timers.tick(2)
    await flush()
    assert.equal(fs.existsSync(path.join(dir, 'index.md')), true, '空闲到点后应该落盘一个包')
  } finally {
    mock.timers.reset()
  }
})

test('自动触发：子代理会话不排（delegationDepth 在 header 里）', async () => {
  const { mock } = await import('node:test')
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-auto-sub-'))
    const { ctx, emit } = ctxWithAgents()
    apply(ctx, { auto: true, bundleDir: dir, idleMinutes: 1 })
    const session = { id: 'sub', header: { cwd: dir, delegationDepth: 1 }, snapshotEvents: () => [{ type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: '子代理的讨论。' }], source: { kind: 'user' } } }] }
    emit('agent/created', { agent: { session }, source: 'test' })
    emit('session/event', session, { type: 'turn/end' })
    mock.timers.tick(120_000)
    await flush()
    assert.equal(fs.existsSync(path.join(dir, 'index.md')), false)
  } finally {
    mock.timers.reset()
  }
})

test('关掉自动触发就不订阅 session/event', () => {
  const { ctx, count } = ctxWithAgents()
  apply(ctx, { auto: false, bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  assert.equal(count('session/event'), 0)
  assert.equal(count('agent/created'), 1, '只留子 agent 提示那个监听')
})

test('没有 on 的环境也不炸（退化成只有命令）', () => {
  const ctx = {
    effect: (fn) => fn(),
    commands: { register: () => () => {} },
    systemPrompt: { section: () => () => {} },
    llm: { async *stream() { yield { type: 'finish', reason: { kind: 'stop' } } } },
  }
  assert.doesNotThrow(() => apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) }))
})

test('idleMinutes 非数字时回落到默认值', () => {
  assert.equal(readConfig({ idleMinutes: 'abc' }).idleMinutes, 10)
  assert.equal(readConfig({ idleMinutes: 0 }).idleMinutes, 10)
  assert.equal(readConfig({ idleMinutes: 0.5 }).idleMinutes, 0.5)
})

test('verify 之后：frontmatter 有人确认，索引标出可信层，日志留痕', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-'))
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: dir, userName: 'lime' })
  await registered[0].handler({ agent: {}, rawInput: 'verify decisions/x.md' })
  // 包是空的，命令该报错而不是崩
  assert.equal(fs.existsSync(path.join(dir, 'decisions/x.md')), false)

  // 手写一条，再确认
  fs.mkdirSync(path.join(dir, 'decisions'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'decisions/x.md'),
    '---\ntype: Decision\ntitle: 甲\ndescription: 甲这件事。\nstatus: draft\ngenerated: { by: dsh-scribe/0.2.2, at: 2026-12-07T10:00:00Z }\nsources: [ { id: s1, resource: human:lime } ]\n---\n正文。\n',
  )
  const r = await registered[0].handler({ agent: {}, rawInput: 'verify decisions/x.md' })
  assert.equal(r.kind, 'success')
  const text = fs.readFileSync(path.join(dir, 'decisions/x.md'), 'utf8')
  assert.match(text, /human:lime/)
  assert.match(text, /status: stable/)

  // 确认立刻反映在索引上：读者打开目录索引就看得到谁确认过
  const index = fs.readFileSync(path.join(dir, 'decisions/index.md'), 'utf8')
  assert.match(index, /甲.*（人已确认）/)
  const log = fs.readFileSync(path.join(dir, 'log.md'), 'utf8')
  assert.match(log, /确认「甲」（human:lime）/)
})

// ---- 成本可见：status 报用量；预算用完就不调模型 ----
test('status 报今日 token 与上限', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-'))
  const { addUsage } = await import('../src/usage.js')
  addUsage(dir, { calls: 2, inputTokens: 1200, outputTokens: 300 })
  const { ctx, registered } = fakeCtx()
  apply(ctx, { bundleDir: dir, libraryDir: dir, maxTokensPerDay: 5000 })
  const r = await registered[0].handler({ agent: {}, rawInput: 'status' })
  assert.match(r.text, /今日 token 1\.5k（上限 5\.0k）/)
  assert.match(r.text, /deepseek-account\/deepseek-flash/)
})

test('今日预算用完：直接拒绝，不去花下一次的钱', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-'))
  const { addUsage } = await import('../src/usage.js')
  addUsage(dir, { calls: 3, inputTokens: 5000, outputTokens: 0 })
  let called = 0
  const ctx = {
    effect: (fn) => fn(),
    commands: { register: (def) => (registered.push(def), () => {}) },
    systemPrompt: { section: () => () => {} },
    llm: {
      async *stream() {
        called++
        yield { type: 'text-delta', index: 0, text: '{"claims":[]}' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  const registered = []
  apply(ctx, { bundleDir: dir, libraryDir: dir, maxTokensPerDay: 5000 })
  const agent = {
    session: {
      id: 'S1',
      events: [{ type: 'user/message', seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '用 pnpm' }] } }],
    },
  }
  const r = await registered[0].handler({ agent, rawInput: 'run' })
  assert.equal(r.kind, 'error')
  // 报错要能照做：哪条额度、用了多少、上限多少、还有没有别的路
  assert.match(r.text, /今日额度已用完（5\.0k\/5\.0k/)
  assert.match(r.text, /侧边栏/)
  assert.equal(called, 0, '一次模型调用都不该发生')
})

test('blueprint 命令：按族在库里找包，不再把会话产出目录当 --pack', async () => {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-lib-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  const CASE = (id) => `---
type: Case
title: 案例 ${id}
family: legacy
status: draft
source: { kind: paper, resource: https://example.org/${id}, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: ${id}
    role: source-inventory
    impl: { human: 1 }
failures:
  - { where: ${id}, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: x, criterion: "n >= 1", how: manual }
sources: [ { id: s1, resource: https://example.org/${id} } ]
---
`
  fs.writeFileSync(path.join(pack, 'cases', 'c1.md'), CASE('c1'))
  fs.writeFileSync(path.join(pack, 'cases', 'c2.md'), CASE('c2'))

  const { ctx, registered } = fakeCtx()
  apply(ctx, { libraryDir: lib, bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-glue-')) })
  const bp = registered.find((r) => r.name === 'blueprint')

  const ok = await bp.handler({ agent: {}, rawInput: 'build --family legacy' })
  assert.equal(ok.kind, 'success', ok.text)
  assert.match(ok.text, /source-inventory/, '草稿表里应有从案例并出来的槽')

  const missing = await bp.handler({ agent: {}, rawInput: 'build --family nope' })
  assert.equal(missing.kind, 'error')
  assert.match(missing.text, /库里没有族 nope/)
})
