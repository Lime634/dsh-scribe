// 并发写同一个包：同一时刻只许一个写者。
// 这里用"同一个进程里同时发起两次运行"来制造真实的重叠——那正是两个会话的常态。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { acquireFileLock, releaseFileLock, withBundleLock, lockFileFor } from '../src/lock.js'
import { runPipeline as runPipelineRaw } from '../src/pipeline.js'

// 这些用例测的是流水线机制（切段、判重、落盘、断点、并发），断言取"用户说过的话"最容易造数据。
// 产品默认是"只收 Agent 的知识"（includeUserClaims: false），那条默认由 pipeline.test.js 里专门的用例守着。
const runPipeline = (opts) => runPipelineRaw({ ...opts, config: { includeUserClaims: true, ...(opts.config ?? {}) } })
import { readState, cursorOf } from '../src/journal.js'
import { loadBundle } from '../src/bundle.js'
import { lintDir } from '../src/lint.js'

const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `scribe-lock-${name}-`))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const TURNS = [
  { seq: 1, role: 'user', text: '这个项目叫 kinetic，是一个 Rust 写的命令行工具。' },
  { seq: 2, role: 'user', text: '错误处理别用 anyhow，统一用 thiserror。' },
]

const extractOne = (title) => (prompt) => {
  const m = [...prompt.matchAll(/\[\d+\] 用户: (.+)/g)]
  const q = m.at(-1)?.[1]?.trim() ?? ''
  return JSON.stringify({
    claims: [{ kind: 'constraint', title, statement: `${title}：${q.slice(0, 30)}`, quote: q, speaker: 'user', certainty: 'certain' }],
  })
}

// 慢模型：把"读-改-写"的窗口拉开到能重叠的程度（真实运行时它是两次模型调用）
const slow = (fn, ms = 30) => async (prompt) => {
  await sleep(ms)
  return fn(prompt)
}

test('文件租约：同一时刻只有一个持有者', () => {
  const dir = tmp('lease')
  const lockRoot = tmp('lease-root')
  const a = acquireFileLock(dir, { lockRoot })
  assert.ok(a, '第一个该拿到')
  assert.equal(acquireFileLock(dir, { lockRoot }), null, '第二个该拿不到')
  releaseFileLock(a)
  const b = acquireFileLock(dir, { lockRoot })
  assert.ok(b, '释放之后该能再拿')
  releaseFileLock(b)
  assert.equal(fs.existsSync(lockFileFor(dir, lockRoot)), false, '释放要删掉文件')
})

test('持有者崩了（租约过期）：别人能接管', () => {
  const dir = tmp('stale')
  const lockRoot = tmp('stale-root')
  const a = acquireFileLock(dir, { lockRoot })
  assert.ok(a)
  // 模拟"上一个持有者已经死了很久"：文件停在过去
  const old = new Date(Date.now() - 10 * 60_000)
  fs.utimesSync(a.file, old, old)
  const b = acquireFileLock(dir, { lockRoot })
  assert.ok(b, '过期之后该能接管')
  assert.notEqual(a.nonce, b.nonce)
  releaseFileLock(a) // 旧持有者醒来收尾：不能删掉新持有者的锁
  assert.equal(fs.existsSync(b.file), true, '别人只删自己那把锁')
  releaseFileLock(b)
})

test('心跳让长任务不会因为租约到期被抢走', async () => {
  const dir = tmp('beat')
  const lockRoot = tmp('beat-root')
  const a = acquireFileLock(dir, { lockRoot, ttlMs: 2000 })
  assert.ok(a)
  await sleep(2500) // 超过 ttl，但心跳一直在续
  assert.equal(acquireFileLock(dir, { lockRoot, ttlMs: 2000 }), null, '还在跑就不该被抢')
  releaseFileLock(a)
})

test('同一个目录的两次写排队，不交错', async () => {
  const dir = tmp('queue')
  const lockRoot = tmp('queue-root')
  const order = []
  const job = (name, ms) => async () => {
    order.push(`${name}:start`)
    await sleep(ms)
    order.push(`${name}:end`)
  }
  await Promise.all([
    withBundleLock(dir, job('a', 40), { lockRoot }),
    withBundleLock(dir, job('b', 5), { lockRoot }),
  ])
  assert.deepEqual(order, ['a:start', 'a:end', 'b:start', 'b:end'])
})

test('不同目录互不等待', async () => {
  const lockRoot = tmp('parallel-root')
  const order = []
  const job = (name, ms) => async () => {
    order.push(`${name}:start`)
    await sleep(ms)
    order.push(`${name}:end`)
  }
  await Promise.all([
    withBundleLock(tmp('dir-a'), job('a', 30), { lockRoot }),
    withBundleLock(tmp('dir-b'), job('b', 5), { lockRoot }),
  ])
  assert.deepEqual(order, ['a:start', 'b:start', 'b:end', 'a:end'])
})

test('别的进程持有租约：这次运行不写，游标不动', async () => {
  const dir = tmp('busy')
  const lockRoot = tmp('busy-root')
  const held = acquireFileLock(dir, { lockRoot })
  assert.ok(held)
  try {
    const r = await runPipeline({
      events: TURNS,
      bundleDir: dir,
      callModel: async () => extractOne('X')(`[1] 用户: ${TURNS[0].text}`),
      runId: 'r1',
      lockRoot,
    })
    assert.equal(r.ok, false)
    assert.equal(r.aborted, 'locked')
    assert.equal(cursorOf(readState(dir), '*'), 0, '游标不动，事件留给下一轮')
    assert.equal(loadBundle(dir).concepts.size, 0)
  } finally {
    releaseFileLock(held)
  }
})

test('两个会话同时跑同一个包：不丢更新、不重复', async () => {
  const dir = tmp('sessions')
  const lockRoot = tmp('sessions-root')
  const model = slow(extractOne('错误处理用 thiserror'), 40)
  const r1 = runPipeline({
    events: TURNS,
    bundleDir: dir,
    callModel: model,
    sessionId: 's1',
    runId: 'run-1',
    lockRoot,
    config: { bundleTitle: 'kinetic' },
  })
  const r2 = runPipeline({
    events: TURNS,
    bundleDir: dir,
    callModel: model,
    sessionId: 's1',
    runId: 'run-2',
    lockRoot,
    config: { bundleTitle: 'kinetic' },
  })
  const [a, b] = await Promise.all([r1, r2])

  // 同一个会话：先到的把事件处理完，后到的看到游标已经到底，跳过
  assert.equal(a.ok && b.ok, true)
  assert.equal([a, b].filter((r) => r.skipped).length, 1, '两次里只有一次真干活')
  assert.equal(loadBundle(dir).concepts.size, 1, '一个概念，不是两份')
  assert.deepEqual(lintDir(dir).findings, [])
})

test('两个会话各自的新内容都留在包里，索引两处都列', async () => {
  const dir = tmp('both')
  const lockRoot = tmp('both-root')
  const A = [{ seq: 1, role: 'user', text: '命名空间统一用 snake_case。' }]
  const B = [{ seq: 1, role: 'user', text: '日志统一走 tracing。' }]
  const runA = runPipeline({
    events: A,
    bundleDir: dir,
    callModel: slow(extractOne('命名空间'), 40),
    sessionId: 'sA',
    runId: 'runA',
    lockRoot,
    config: { bundleTitle: 'kinetic' },
  })
  const runB = runPipeline({
    events: B,
    bundleDir: dir,
    callModel: slow(extractOne('日志'), 40),
    sessionId: 'sB',
    runId: 'runB',
    lockRoot,
    config: { bundleTitle: 'kinetic' },
  })
  const [a, b] = await Promise.all([runA, runB])
  assert.equal(a.ok && b.ok, true)
  assert.equal(loadBundle(dir).concepts.size, 2)
  const index = ['index.md']
    .concat(fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'index.md'))).map((n) => `${n}/index.md`))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .join('\n')
  assert.match(index, /命名空间/)
  assert.match(index, /日志/)
  assert.deepEqual(lintDir(dir).findings, [], '索引必须同时列到两个概念')
})
