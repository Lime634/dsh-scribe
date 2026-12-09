import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { appendEvents, readEvents, readState, commitCursor, pending, cursorOf } from '../src/journal.js'
import { planSegments } from '../src/segment.js'
import { extractSegment } from '../src/extract.js'
import { decideOps } from '../src/reconcile.js'
import { applyOps, initBundle } from '../src/apply.js'
import { lintDir } from '../src/lint.js'

// 这一份不是手写的：是真实模型在第 3 次盲测（会话 C）里的输出，原样拿来当夹具。
// 用真实输出做端到端，比用手写的"漂亮 JSON"更能说明问题。
const MODEL_OUTPUT = `{"claims":[
{"kind":"fact","title":"kinetic 项目语言与形态","statement":"kinetic 是一个用 Rust 编写的命令行工具。","quote":"这个项目叫 kinetic，是一个 Rust 写的命令行工具。","speaker":"user","certainty":"certain"},
{"kind":"constraint","title":"错误类型统一用 thiserror","statement":"kinetic 项目的错误处理不用 anyhow，统一用 thiserror 定义错误类型。","quote":"错误处理别用 anyhow，统一用 thiserror 定义错误类型。","speaker":"user","certainty":"certain"},
{"kind":"constraint","title":"发布前必跑 clippy","statement":"kinetic 发布前必须运行 cargo clippy --all-targets -- -D warnings，这一步不能省略。","quote":"发布前必须跑 cargo clippy --all-targets -- -D warnings，这个不能省。","speaker":"user","certainty":"certain"},
{"kind":"procedure","title":"按名允许 Clippy lint","statement":"在 Rust 项目中可以在 lib.rs 顶部写 #![allow(clippy::xxx)] 来允许特定 clippy lint，lint 名单可在 Clippy 文档站上按名字查询。","quote":"可以在 lib.rs 顶部写 #![allow(clippy::xxx)]，lint 名单在 https://rust-lang.github.io/rust-clippy/master/ 上按名字查。","speaker":"assistant","certainty":"certain","provenance":"document","resource":"https://rust-lang.github.io/rust-clippy/master/"}
]}`

const TURNS = [
  [1, 'user', '这个项目叫 kinetic，是一个 Rust 写的命令行工具。'],
  [2, 'user', '错误处理别用 anyhow，统一用 thiserror 定义错误类型。'],
  [3, 'assistant', '明白，那我给每个模块定义自己的错误枚举，用 thiserror 加上 From 实现。'],
  [4, 'user', '不过 io 那块我还没想好怎么包，也许直接用 anyhow 更省事，先这么放着。'],
  [5, 'user', '发布前必须跑 cargo clippy --all-targets -- -D warnings，这个不能省。'],
  [6, 'assistant', '这条命令会把所有 target 的 warning 都当错误处理。'],
  [7, 'user', '有没有办法只 allow 掉某几个 lint？'],
  [8, 'assistant', '可以在 lib.rs 顶部写 #![allow(clippy::xxx)]，lint 名单在 https://rust-lang.github.io/rust-clippy/master/ 上按名字查。'],
  [9, 'user', '好。对了 rustfmt 要不要在 CI 里加？随便吧，先不管。'],
  [10, 'user', '昨晚构建特别慢是因为我用了 debug 模式，跟代码没关系。'],
  [11, 'user', '那就这样，先到这儿。'],
].map(([seq, role, text]) => ({ seq, role, text, ts: '2026-12-07T10:00:00Z' }))

test('端到端：事件 → 切段 → 抽取 → 决策 → 落盘 → 过 lint', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-e2e-'))
  initBundle({ root, title: 'kinetic' })

  appendEvents(root, TURNS)
  const state = readState(root)
  const { events } = readEvents(root)
  const todo = pending(events, 0)
  assert.equal(todo.length, 11, '游标从 0 开始，全都待处理')

  const segments = planSegments(todo, { maxTokens: 4000 })
  assert.equal(segments.length, 1)

  const extracted = await extractSegment({
    callModel: async () => MODEL_OUTPUT,
    bundleTitle: 'kinetic',
    contextTurns: segments[0].context,
    turns: segments[0].turns,
  })
  assert.equal(extracted.ok, true)
  assert.equal(extracted.claims.length, 4)

  const { ops } = decideOps({ claims: extracted.claims, decisions: [], existing: [] })
  assert.equal(ops.filter((o) => o.op === 'add').length, 4)

  const res = applyOps({ root, runId: 'e2e-1', ops, now: Date.parse('2026-12-07T10:00:00Z') })
  assert.equal(res.written.length, 4)

  const lint = lintDir(root)
  assert.deepEqual(lint.findings, [], '写出来的包必须 0 FAIL / 0 WARN')
  assert.equal(lint.stats.concepts, 4)
  assert.ok(lint.stats.tiers.every((t) => t === 'unverified'), '程序写的都是 unverified')

  commitCursor(root, { lastSeq: todo[todo.length - 1].seq })
  assert.equal(cursorOf(readState(root), '*'), 11)

  // 第二轮：没有新事件就不该产生任何段
  const again = pending(readEvents(root).events, cursorOf(readState(root), '*'))
  assert.deepEqual(planSegments(again), [])
})

test('端到端：弃用一轮之后，索引把旧条收进"已弃用"，且 lint 仍通过', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-e2e2-'))
  initBundle({ root })
  const { extractSegment: ex } = await import('../src/extract.js')
  const r1 = await ex({ callModel: async () => MODEL_OUTPUT, turns: TURNS, bundleTitle: 'kinetic' })
  const { ops: ops1 } = decideOps({ claims: r1.claims, decisions: [], existing: [] })
  applyOps({ root, runId: 'r1', ops: ops1, now: Date.parse('2026-12-07T10:00:00Z') })

  const existing = ops1
    .filter((o) => o.op === 'add')
    .map((o) => ({ id: o.path, title: o.meta.title, statement: o.meta.description, status: 'draft' }))
  const target = ops1.find((o) => o.op === 'add').path

  const newClaim = {
    kind: 'constraint',
    title: '错误类型改用 anyhow',
    statement: 'kinetic 项目的错误处理改用 anyhow。',
    quote: '错误处理改用 anyhow 吧',
    speaker: 'user',
    certainty: 'certain',
  }
  const { ops: ops2 } = decideOps({
    claims: [newClaim],
    decisions: [{ index: 1, relation: 'contradiction', target, retractedBy: '错误处理改用 anyhow 吧' }],
    existing,
    sourceText: '错误处理别用 anyhow，统一用 thiserror 定义错误类型。\n错误处理改用 anyhow 吧。',
  })
  applyOps({ root, runId: 'r2', ops: ops2, now: Date.parse('2026-12-07T11:00:00Z') })

  const index = fs.readFileSync(path.join(root, 'index.md'), 'utf8')
  assert.match(index, /^# 已弃用/m)
  const lint = lintDir(root)
  assert.deepEqual(lint.findings, [])
})
