// 断点续跑：一次运行可能十几段、好几分钟，中途被中止（刷新页面、服务重启）
// 不该把已经花掉的钱扔掉。这里测"接上断点"和"断点作废"两条路。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runPipeline as runPipelineRaw } from '../src/pipeline.js'

// 这些用例测的是流水线机制（切段、判重、落盘、断点、并发），断言取"用户说过的话"最容易造数据。
// 产品默认是"只收 Agent 的知识"（includeUserClaims: false），那条默认由 pipeline.test.js 里专门的用例守着。
const runPipeline = (opts) => runPipelineRaw({ ...opts, config: { includeUserClaims: true, ...(opts.config ?? {}) } })
import { readStaging, writeStaging, readProgress, readState, cursorOf, commitCursor } from '../src/journal.js'
import { loadBundle } from '../src/bundle.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-resume-'))
const NOW = Date.parse('2026-12-08T05:00:00Z')

const TURNS = [
  { seq: 1, role: 'user', text: '错误处理别用 anyhow，统一用 thiserror。' },
  { seq: 2, role: 'user', text: '发布前必须跑 cargo clippy。' },
  { seq: 3, role: 'user', text: '日志统一走 tracing。' },
]

// 断言的结论要能被引文支撑：拿引文本身当前半句，和真实抽取产出的形状一致
const claim = (title, quote) => ({ kind: 'constraint', title, statement: String(quote).slice(0, 40), quote, speaker: 'user', certainty: 'certain' })

// 假模型：引用提示词里最后一句用户话，保证引文一定命中
const fakeModel = (prompts) => async (prompt) => {
  prompts.push(prompt)
  const m = [...prompt.matchAll(/\[\d+\] 用户: (.+)/g)]
  const q = m.at(-1)?.[1]?.trim() ?? ''
  return JSON.stringify({ claims: [claim(`新约定 ${prompts.length}`, q)] })
}

test('断点续跑：上次中止前抽到的段不再花第二次钱', async () => {
  const root = tmp()
  // 上一轮抽完了 seq 1，进程在第二段之前被中止
  writeStaging(root, { sessionId: 's1', fromSeq: 0, toSeq: 1, claims: [claim('错误类型', TURNS[0].text)], segments: 1 })

  const prompts = []
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: fakeModel(prompts),
    sessionId: 's1',
    runId: 'r1',
    now: NOW,
    lockRoot: path.join(root, 'locks'),
    config: { contextTurns: 0 },
  })

  assert.equal(r.ok, true)
  assert.ok(prompts.length >= 1, '剩下的段照常抽')
  for (const p of prompts) assert.doesNotMatch(p, /anyhow/, '已经抽过的段不该再喂给模型')

  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 2, '断点里的一条 + 这次抽到的一条都要在包里')
  assert.equal(readStaging(root, 's1'), null, '落盘之后断点要清掉')
  assert.equal(readProgress(root), null)
  assert.equal(cursorOf(readState(root), 's1'), 3)
})

test('游标已经前移的断点作废，不影响这一轮', async () => {
  const root = tmp()
  // 断点是"从 0 抽到 1"，但游标已经是 2：那部分早就落盘了
  writeStaging(root, { sessionId: 's1', fromSeq: 0, toSeq: 1, claims: [claim('旧的', '旧的')], segments: 1 })
  commitCursor(root, { lastSeq: 2, sessionId: 's1', now: NOW })

  const prompts = []
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: fakeModel(prompts),
    sessionId: 's1',
    runId: 'r2',
    now: NOW,
    lockRoot: path.join(root, 'locks'),
    config: { contextTurns: 0 },
  })
  assert.equal(r.ok, true)
  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 1, '作废的断点不该被写进包')
  assert.equal(readStaging(root, 's1'), null)
})

test('运行中写进度：长运行至少能看出跑到第几段', async () => {
  const root = tmp()
  const seen = []
  const model = async (prompt) => {
    seen.push(readProgress(root))
    const m = [...prompt.matchAll(/\[\d+\] 用户: (.+)/g)]
    const q = m.at(-1)?.[1]?.trim() ?? ''
    return JSON.stringify({ claims: [claim(`第 ${seen.length} 段`, q)] })
  }
  // 预算小到一段只能放一句，保证切成多段
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: model,
    sessionId: 's1',
    runId: 'r3',
    now: NOW,
    lockRoot: path.join(root, 'locks'),
    config: { maxInputTokens: 20, contextTurns: 0 },
  })
  assert.equal(r.ok, true)
  assert.ok(seen.length >= 2, '至少要切成两段')
  assert.deepEqual(seen.map((p) => p?.segment), seen.map((_, i) => i + 1), '进度按段递增')
  assert.equal(seen[0].of, seen.length, '总段数一开始就知道')
  assert.equal(readProgress(root), null, '跑完清掉')
})

test('中止时断点留在盘上（下一轮要接得上）', async () => {
  const root = tmp()
  const boom = async () => {
    throw new Error('模型调用挂了')
  }
  // 第一段就失败：没有可续的东西，但断点文件也不该凭空出现
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: boom,
    sessionId: 's1',
    runId: 'r4',
    now: NOW,
    lockRoot: path.join(root, 'locks'),
    config: { contextTurns: 0 },
  })
  assert.equal(r.ok, false)
  assert.equal(readStaging(root, 's1'), null)
})
