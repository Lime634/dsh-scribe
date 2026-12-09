import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runPipeline as runPipelineRaw } from '../src/pipeline.js'

// 这些用例测的是流水线机制（切段、判重、落盘、断点、并发），断言取"用户说过的话"最容易造数据。
// 产品默认是"只收 Agent 的知识"（includeUserClaims: false），那条默认由 pipeline.test.js 里专门的用例守着。
const runPipeline = (opts) => runPipelineRaw({ ...opts, config: { includeUserClaims: true, ...(opts.config ?? {}) } })
import { readState, cursorOf } from '../src/journal.js'
import { lintDir } from '../src/lint.js'
import { loadBundle, encodePath } from '../src/bundle.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-pipe-'))
const NOW = Date.parse('2026-12-07T10:00:00Z')

const TURNS = [
  { seq: 1, role: 'user', text: '这个项目叫 kinetic，是一个 Rust 写的命令行工具。' },
  { seq: 2, role: 'user', text: '错误处理别用 anyhow，统一用 thiserror 定义错误类型。' },
  { seq: 3, role: 'user', text: '发布前必须跑 cargo clippy --all-targets -- -D warnings，这个不能省。' },
]

const EXTRACT_JSON = JSON.stringify({
  claims: [
    {
      kind: 'preference',
      title: '错误类型',
      statement: 'kinetic 的错误处理不用 anyhow，统一用 thiserror。',
      quote: '错误处理别用 anyhow，统一用 thiserror 定义错误类型。',
      speaker: 'user',
      certainty: 'certain',
    },
    {
      kind: 'constraint',
      title: '发布前跑 clippy',
      statement: 'kinetic 发布前必须跑 cargo clippy --all-targets -- -D warnings。',
      quote: '发布前必须跑 cargo clippy --all-targets -- -D warnings，这个不能省。',
      speaker: 'user',
      certainty: 'certain',
    },
  ],
})

// 假模型：抽取时引用提示词里最后一句用户话（保证引用一定命中），判重时返回指定判定。
const quoteFromPrompt = (prompt) => {
  const m = [...prompt.matchAll(/\[\d+\] 用户: (.+)/g)]
  return m.at(-1)?.[1]?.trim() ?? ''
}
const fakeExtract = (prompt) => {
  const q = quoteFromPrompt(prompt)
  return JSON.stringify({
    claims: [{ kind: 'constraint', title: '新约定', statement: `新约定：${q.slice(0, 40)}`, quote: q, speaker: 'user', certainty: 'certain' }],
  })
}

const RECONCILE_JSON = (target) =>
  JSON.stringify({
    decisions: [
      { index: 1, relation: 'contradiction', target, retractedBy: '错误处理改用 anyhow 吧' },
      { index: 2, relation: 'duplicate', target: null },
    ],
  })

test('第一次运行：抽取两条、写两个概念、游标前移、包过 lint', async () => {
  const root = tmp()
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: async () => EXTRACT_JSON,
    runId: 'p1',
    now: NOW,
    config: { bundleTitle: 'kinetic' },
  })
  assert.equal(r.ok, true)
  assert.equal(r.claims, 2)
  assert.equal(r.ops.filter((o) => o.op === 'add').length, 2)
  assert.equal(cursorOf(readState(root), '*'), 3)
  assert.equal(loadBundle(root).concepts.size, 2)
  assert.deepEqual(lintDir(root).findings, [])
})

test('没有新事件：直接跳过，不调模型', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => EXTRACT_JSON, runId: 'p1', now: NOW })
  let called = 0
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: async () => {
      called++
      return EXTRACT_JSON
    },
    runId: 'p2',
    now: NOW,
  })
  assert.equal(r.skipped, true)
  assert.equal(called, 0)
})

test('第二轮推翻旧结论：新增 + 弃用，旧条正文不动', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => EXTRACT_JSON, runId: 'p1', now: NOW })
  const before = loadBundle(root)
  const target = [...before.concepts.keys()].find((k) => k.includes('错误'))

  const r = await runPipeline({
    events: [...TURNS, { seq: 4, role: 'user', text: '错误处理改用 anyhow 吧。' }],
    bundleDir: root,
    callModel: async (prompt) => (prompt.includes('归档器') ? RECONCILE_JSON(target) : fakeExtract(prompt)),
    runId: 'p2',
    now: NOW,
  })
  assert.equal(r.ok, true)
  const after = loadBundle(root)
  assert.equal(after.concepts.get(target).meta.status, 'deprecated')
  // 写进包的是 §6 的路径形式：根绝对 + 百分号编码
  const by = r.ops.find((o) => o.op === 'retire').by
  assert.equal(after.concepts.get(target).meta.superseded_by, `/${encodePath(by)}`)
  assert.deepEqual(lintDir(root).findings, [])
})

test('抽取失败：不落盘、游标不动', async () => {
  const root = tmp()
  const bad = JSON.stringify({ claims: [{ kind: 'preference', title: '甲', statement: '该仓库用 pnpm。', quote: '用 pnpm', speaker: 'user' }] })
  const r = await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => bad, runId: 'p1', now: NOW, config: { maxInputTokens: 4000 } })
  assert.equal(r.ok, false)
  assert.equal(cursorOf(readState(root), '*'), 0)
  assert.equal(loadBundle(root).concepts.size, 0)
})

test('模型判重失败：退化为全部新增（安全方向），不阻塞', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => EXTRACT_JSON, runId: 'p1', now: NOW })
  const r = await runPipeline({
    events: [...TURNS, { seq: 4, role: 'user', text: '再来一条：提交信息用中文。' }],
    bundleDir: root,
    callModel: async (prompt) => (prompt.includes('归档器') ? '这不是 JSON' : fakeExtract(prompt)),
    runId: 'p2',
    now: NOW,
  })
  assert.equal(r.ok, true)
  assert.ok(r.ops.some((o) => o.op === 'add'))
})

// ---- 交付物纯净：状态在包外，证据打不开的不进包 ----
test('本地状态落在包外，包里不出现 .scribe', async () => {
  const root = path.join(tmp(), 'okf')
  await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: async () => EXTRACT_JSON,
    now: NOW,
    runId: 'r1',
    sessionId: 'A',
  })
  assert.ok(!fs.existsSync(path.join(root, '.scribe')), '包里不该有本地状态')
  assert.equal(cursorOf(readState(root), 'A'), 3)
  assert.deepEqual(lintDir(root).findings, [])
})

test('助手断言只有仓库路径作证：不进包，但本地留档', async () => {
  const parent = tmp()
  const root = path.join(parent, 'okf')
  const model = (prompt) =>
    prompt.includes('归档器')
      ? '{"decisions":[]}'
      : JSON.stringify({
          claims: [
            {
              kind: 'constraint',
              title: 'type 必填',
              statement: 'type 是唯一必填键。',
              quote: 'type 是唯一必填键',
              speaker: 'user',
              certainty: 'certain',
            },
            {
              kind: 'fact',
              title: '架构图里的分层',
              statement: 'type 必填，其余字段都可以不给。',
              quote: 'type 必填，其余字段都可以不给',
              speaker: 'assistant',
              certainty: 'certain',
              resource: 'dsh-scribe/docs/architecture.png',
            },
          ],
        })
  const r = await runPipeline({
    events: [{ seq: 1, role: 'user', text: 'type 是唯一必填键，别的一律可选。' }, { seq: 2, role: 'assistant', text: '对，规范里写的是 type 必填，其余字段都可以不给。' }],
    bundleDir: root,
    callModel: async (p) => model(p),
    now: NOW,
    runId: 'r2',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  assert.equal(r.unportable.count, 1)
  assert.equal(r.ops.filter((o) => o.op === 'add').length, 1)
  assert.ok(!JSON.stringify(loadBundle(root).raw).includes('architecture.png'), '包内不该出现那个路径')
  const local = path.join(path.dirname(root), '.scribe', 'okf', 'quarantine')
  const files = fs.readdirSync(local)
  assert.ok(files.some((f) => f.includes('unportable')), '原文留在本地隔离区')
  assert.deepEqual(lintDir(root).findings, [])
})

test('用户断言带 human: 来源，助手断言带 URL 时都能通过 lint（allowAssistant: true）', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipeline({
    events: [{ seq: 1, role: 'user', text: 'type 是唯一必填键，别的一律可选。' }, { seq: 2, role: 'assistant', text: '规范里写的是 type 必填，其余字段都可以不给。出处 https://example.com/spec。' }],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              { kind: 'constraint', title: 'type 必填', statement: 'type 是唯一必填键。', quote: 'type 是唯一必填键', speaker: 'user', certainty: 'certain' },
              {
                kind: 'fact',
                title: '其余字段可选',
                statement: 'type 必填，其余字段都可以不给。',
                quote: 'type 必填，其余字段都可以不给',
                speaker: 'assistant',
                certainty: 'certain',
                provenance: 'document',
                resource: 'https://example.com/spec',
              },
            ],
          }),
    now: NOW,
    runId: 'r3',
    config: { maxInputTokens: 2000, userName: 'lime', allowAssistant: true },
  })
  assert.equal(r.unportable.count, 0)
  const { concepts } = loadBundle(root)
  const src = [...concepts.values()].map((c) => c.meta.sources?.[0]).sort((a, b) => (a.resource < b.resource ? -1 : 1))
  assert.deepEqual(src.map((s) => s.resource), ['conversation transcript', 'https://example.com/spec'])
  assert.equal(src[0].author, 'human:lime', '会话记录的作者是人')
  assert.deepEqual(lintDir(root).findings, [])
})

// ---- 二次复核与本地留档 ----
const dupClaim = {
  kind: 'preference',
  title: '依赖管理',
  statement: '依赖安装用 pnpm。',
  quote: '依赖安装用 pnpm',
  speaker: 'user',
  certainty: 'certain',
}

test('模型漏判的近似重复：整包二次复核把它降级成 noop', async () => {
  const root = path.join(tmp(), 'okf')
  // 先放一条已有概念
  fs.mkdirSync(path.join(root, 'preferences'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'preferences/依赖管理.md'),
    '---\ntype: Preference\ntitle: 依赖管理\nstatus: draft\ngenerated: { by: dsh-scribe/0.3.0, at: 2026-12-07T09:00:00Z }\nsources: [ { id: s1, resource: conversation transcript, author: "human:owner" } ]\n---\n依赖安装用 pnpm。\n',
  )
  const r = await runPipeline({
    events: [{ seq: 1, role: 'user', text: '依赖安装用 pnpm，别用 npm。' }],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器') ? '{"decisions":[{"index":1,"relation":"unrelated","target":null}]}' : JSON.stringify({ claims: [dupClaim] }),
    now: NOW,
    runId: 'r-dup',
    config: { maxInputTokens: 2000 },
  })
  const add = r.ops.find((o) => o.claim && o.claim.title === '依赖管理')
  assert.equal(add.op, 'noop', '模型说无关，代码也要拦住')
  assert.equal(add.reason, 'near-duplicate')
})

test('超出单次上限的断言留在本地隔离区，不再静默消失', async () => {
  const root = path.join(tmp(), 'okf')
  const claims = [
    { kind: 'constraint', title: '发布前跑 clippy', statement: '发布前必须跑 clippy。', quote: '发布前必须跑 clippy', speaker: 'user', certainty: 'certain' },
    { kind: 'constraint', title: '锁文件提交', statement: '锁文件必须提交进仓库。', quote: '锁文件必须提交', speaker: 'user', certainty: 'certain' },
  ]
  const r = await runPipeline({
    events: [{ seq: 1, role: 'user', text: '发布前必须跑 clippy，锁文件必须提交。' }],
    bundleDir: root,
    callModel: async (p) => (p.includes('归档器') ? '{"decisions":[]}' : JSON.stringify({ claims })),
    now: NOW,
    runId: 'r-over',
    config: { maxInputTokens: 2000, maxClaims: 1 },
  })
  assert.equal(r.droppedClaims, 1)
  const local = path.join(path.dirname(root), '.scribe', 'okf', 'quarantine')
  const files = fs.readdirSync(local)
  assert.ok(files.some((f) => f.includes('r-over-overflow')), '超上限的原文要留档')
})

test('一次提炼，两层召回：跑完有包，也有笔记和笔记索引', async () => {
  const parent = tmp()
  const root = path.join(parent, 'okf')
  await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: async () => EXTRACT_JSON,
    now: NOW,
    runId: 'r-two-layers',
    sessionId: 'A',
  })
  const notesDir = path.join(parent, 'notes')
  assert.ok(fs.existsSync(notesDir), '笔记目录在包外、和包平级')
  // 笔记镜像包内的目录结构：constraints/xxx.md
  const sub = fs.readdirSync(notesDir, { withFileTypes: true }).filter((d) => d.isDirectory())
  assert.ok(sub.length > 0, '至少有一个分类目录')
  const notes = sub.flatMap((d) => fs.readdirSync(path.join(notesDir, d.name)).map((f) => `${d.name}/${f}`))
  assert.ok(notes.length >= 2, `笔记条数：${notes.join(',')}`)
  assert.ok(fs.existsSync(path.join(notesDir, 'INDEX.md')))
  const index = fs.readFileSync(path.join(notesDir, 'INDEX.md'), 'utf8')
  assert.match(index, /## 最近/)
  // 笔记不带 frontmatter，改了也不会被覆盖
  assert.ok(!fs.readFileSync(path.join(notesDir, notes[0]), 'utf8').startsWith('---'))
})

test('allowAssistant: false 时，助手带公开 URL 的条目也不进包', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipeline({
    events: [
      { seq: 1, role: 'user', text: 'type 是唯一必填键，别的一律可选。' },
      { seq: 2, role: 'assistant', text: '另外 FLywheel 的检索栈是 FTS5 + BM25，见 https://example.com/flywheel 。' },
    ],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              { kind: 'constraint', title: 'type 必填', statement: 'type 是唯一必填键。', quote: 'type 是唯一必填键', speaker: 'user', certainty: 'certain' },
              {
                kind: 'fact',
                title: 'Flywheel 检索栈',
                statement: 'FLywheel 的检索栈是 FTS5 + BM25。',
                quote: 'FLywheel 的检索栈是 FTS5 + BM25',
                speaker: 'assistant',
                certainty: 'certain',
                resource: 'https://example.com/flywheel',
              },
            ],
          }),
    now: NOW,
    runId: 'r-assistant-off',
    config: { maxInputTokens: 2000, allowAssistant: false },
  })
  assert.equal(r.ok, true)
  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 1, '只留用户那条')
  assert.match([...concepts.keys()][0], /type/, '留下的是用户说的 type 必填')
  assert.equal(r.unportable.count, 1, '助手那条被拦下并记账')
})

test('scope 不合格的不进包：用户的需求和题外话都拦下，助手查到的资料照收', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipeline({
    events: [
      {
        seq: 1,
        role: 'user',
        text: '自动蒸馏默认关着，要开得显式打开。另外加个开关让我能关掉它。',
      },
      { seq: 2, role: 'assistant', text: 'BEIR 的结论是 BM25 在域外很强，见 https://example.com/beir 。' },
    ],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              {
                kind: 'preference',
                scope: 'instruction',
                title: '加个自动蒸馏开关',
                statement: '需要给自动蒸馏加一个开关。',
                quote: '加个开关让我能关掉它',
                speaker: 'user',
                certainty: 'certain',
              },
              {
                kind: 'constraint',
                scope: 'knowledge',
                title: '自动蒸馏默认关',
                statement: '自动蒸馏默认关着，要开得显式打开。',
                quote: '自动蒸馏默认关着，要开得显式打开。',
                speaker: 'user',
                certainty: 'certain',
              },
              {
                kind: 'fact',
                scope: 'aside',
                title: 'BM25 域外基线',
                statement: 'BEIR 的结论是 BM25 在域外很强。',
                quote: 'BEIR 的结论是 BM25 在域外很强',
                speaker: 'assistant',
                certainty: 'certain',
                resource: 'https://example.com/beir',
              },
            ],
          }),
    now: NOW,
    runId: 'r-scope',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 1, '只有 knowledge 那条进包')
  assert.match([...concepts.keys()][0], /自动蒸馏/)
  assert.equal(r.unportable.count, 2, '需求与题外话都记账')
})

test('这是 Agent 的知识库：用户自己的观点默认不进包', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipelineRaw({
    events: [{ seq: 1, role: 'user', text: '我觉得这块应该先做检索再做界面。' }],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              {
                kind: 'preference',
                scope: 'knowledge',
                title: '先做检索',
                statement: '应该先做检索再做界面。',
                quote: '我觉得这块应该先做检索再做界面',
                speaker: 'user',
                certainty: 'certain',
              },
            ],
          }),
    now: NOW,
    runId: 'r-user-off',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  assert.equal(loadBundle(root).concepts.size, 0, '用户的偏好不是 Agent 的知识')
  assert.equal(r.unportable.count, 1)
})

test('用户明确要求记下来的条目才收（declared）', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipelineRaw({
    events: [{ seq: 1, role: 'user', text: '这条记进知识库：我们的包名一律用 kebab-case。' }],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              {
                kind: 'constraint',
                scope: 'knowledge',
                title: '包名用 kebab-case',
                statement: '包名一律用 kebab-case。',
                quote: '我们的包名一律用 kebab-case',
                speaker: 'user',
                certainty: 'certain',
                declared: true,
              },
            ],
          }),
    now: NOW,
    runId: 'r-user-declared',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  assert.equal(loadBundle(root).concepts.size, 1, '用户点名要记的才进')
})

test('工作中的结论不必带外部 URL；闲聊和愿想一件不留', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipelineRaw({
    events: [
      {
        seq: 1,
        role: 'assistant',
        text: '我跑了两遍，第二次同样的输入也失败了，说明是状态没清干净。也许可以加个缓存试试。',
      },
    ],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              {
                kind: 'fact',
                scope: 'knowledge',
                provenance: 'work',
                title: '重跑要先清状态',
                statement: '同样的输入第二次也失败，原因是状态没清干净。',
                quote: '第二次同样的输入也失败了，说明是状态没清干净',
                speaker: 'assistant',
                certainty: 'certain',
              },
              {
                kind: 'fact',
                scope: 'knowledge',
                provenance: 'chat',
                title: '也许加缓存',
                statement: '也许可以加个缓存。',
                quote: '也许可以加个缓存试试',
                speaker: 'assistant',
                certainty: 'hedged',
              },
            ],
          }),
    now: NOW,
    runId: 'r-provenance',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 1, '只留 work 那一条')
  const meta = [...concepts.values()][0].meta
  assert.equal(meta.sources[0].resource, 'conversation transcript')
  assert.equal(meta.sources[0].author, 'process:dsh-scribe', '凭据是这次工作本身，不是外部 URL')
  assert.equal(r.unportable.count, 1, '闲聊那条被记账')
})

// "你的 Harness 由 systemd 托管" 被削成 "的 Harness 由…" 时，这条读不出主语：
// 按条丢，不让整段作废，也不进包。
test('主语被削掉的断言（“的 X 由 Y”）不进包', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipelineRaw({
    events: [{ seq: 1, role: 'assistant', text: '你的 Harness 由 systemd 托管，重启走 systemctl。' }],
    bundleDir: root,
    callModel: async (p) =>
      p.includes('归档器')
        ? '{"decisions":[]}'
        : JSON.stringify({
            claims: [
              {
                kind: 'fact',
                scope: 'knowledge',
                provenance: 'work',
                title: 'Harness 由 systemd 托管',
                statement: '的 Harness 由 systemd 托管，重启走 systemctl。',
                quote: '你的 Harness 由 systemd 托管，重启走 systemctl。',
                speaker: 'assistant',
                certainty: 'certain',
              },
            ],
          }),
    now: NOW,
    runId: 'r-dangling',
    config: { maxInputTokens: 2000 },
  })
  assert.equal(r.ok, true)
  assert.equal(loadBundle(root).concepts.size, 0)
  assert.equal(r.unportable.count, 1, '要有 D_DANGLING 记账')
})

// ------------------------------------------------------------ 部分完成（额度/段数上限）

// 面板上"额度只装得下前 k 段"就是这么跑的：跑完 k 段落盘、推游标，剩下的下次接着跑。
// 这不是失败——失败语义会让面板说"什么都没写"，而实际上写了。
test('maxSegments：只跑前 k 段，游标只推到跑完的地方', async () => {
  const root = path.join(tmp(), 'okf')
  const r = await runPipelineRaw({
    events: TURNS,
    bundleDir: root,
    // 预算切到最小，让三轮各成一段
    config: { maxInputTokens: 8, maxSegments: 1 },
    callModel: async () => '{"claims":[]}',
    now: NOW,
    runId: 'r-limit',
  })
  assert.equal(r.ok, true)
  assert.equal(r.planned, 3)
  assert.equal(r.segments, 1, '只跑了一段')
  assert.equal(r.remainingSegments, 2)
  assert.equal(r.partial, true)
  assert.equal(r.stop, 'limit')
  assert.equal(cursorOf(readState(root)), 1, '游标推到第一段末尾，下次从第二段开始')

  // 下一次（不给上限）把剩下两段跑完，不重跑第一段
  // 第二次不给上限：只处理剩下的两段（不再从第一段重跑）。
  // 这里用"没有断言"的假模型——测的是游标和段数，不是抽取规则。
  let calls = 0
  const r2 = await runPipelineRaw({
    events: TURNS,
    bundleDir: root,
    config: { maxInputTokens: 8 },
    callModel: async () => {
      calls++
      return '{"claims":[]}'
    },
    now: NOW,
    runId: 'r-rest',
  })
  assert.equal(calls, 2, '只处理剩下的两段')
  assert.equal(r2.partial, false)
  assert.equal(r2.remainingSegments, 0)
  assert.equal(cursorOf(readState(root)), 3)
})

// 抽到东西之后才超额度：已抽的那段要落盘，并且明确告诉面板"还有几段没跑"。
test('预算在第二段用完：第一段的产出落盘，结果标 partial + stop=budget', async () => {
  const root = path.join(tmp(), 'okf')
  let n = 0
  const r = await runPipeline({
    events: [
      // 每轮约 77 token < 一段的 90 预算：不截断，引用能逐字命中；
      // 两轮加起来超预算，所以正好切成两段
      { seq: 1, role: 'user', text: '第一段：' + '甲'.repeat(60) },
      { seq: 2, role: 'user', text: '第二段：' + '乙'.repeat(60) },
    ],
    bundleDir: root,
    config: { maxInputTokens: 100 },
    callModel: async (prompt) => {
      n++
      if (n === 1) {
        const q = [...prompt.matchAll(/\[\d+\] 用户: (.+)/g)].at(-1)?.[1]?.trim() ?? ''
        return JSON.stringify({
          claims: [{ kind: 'constraint', scope: 'knowledge', provenance: 'work', title: '新约定', statement: `新约定：${q.slice(0, 40)}`, quote: q, speaker: 'user', certainty: 'certain' }],
        })
      }
      const e = new Error('单次运行额度用完（51000/50000）')
      e.code = 'E_BUDGET'
      throw e
    },
    now: NOW,
    runId: 'r-budget-partial',
  })
  assert.equal(r.ok, true, '有落盘的段就不算整次失败')
  assert.equal(r.partial, true)
  assert.equal(r.stop, 'budget')
  assert.equal(r.remainingSegments, 1)
  assert.equal(loadBundle(root).concepts.size, 1)
})
