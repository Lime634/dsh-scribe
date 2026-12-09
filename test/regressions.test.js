// 这一组是"评测点名的断点"的回归测试。
// 每一条都对应一个真实发生过的失效：测试全绿、功能却不成立。
// 写在这里是为了让下一次改动必须面对同一个问题。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runPipeline as runPipelineRaw } from '../src/pipeline.js'

// 这些用例测的是流水线机制（切段、判重、落盘、断点、并发），断言取"用户说过的话"最容易造数据。
// 产品默认是"只收 Agent 的知识"（includeUserClaims: false），那条默认由 pipeline.test.js 里专门的用例守着。
const runPipeline = (opts) => runPipelineRaw({ ...opts, config: { includeUserClaims: true, ...(opts.config ?? {}) } })
import { readState, commitCursor, bumpFailStreak } from '../src/journal.js'
import { initBundle, applyOps } from '../src/apply.js'
import { loadBundle } from '../src/bundle.js'
import { lintFiles } from '../src/lint.js'
import { decideOps, dedupeClaims, checkRetraction } from '../src/reconcile.js'
import { assessClaim } from '../src/portable.js'
import { readConfig } from '../index.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-reg-'))

const TURNS = [
  { seq: 1, role: 'user', text: '这个项目叫 kinetic，是一个 Rust 写的命令行工具。' },
  { seq: 2, role: 'user', text: '错误处理别用 anyhow，统一用 thiserror 定义错误类型。' },
]

const CLAIM = {
  kind: 'constraint',
  title: '错误处理用 thiserror',
  statement: '错误处理统一用 thiserror 定义错误类型。',
  quote: '错误处理别用 anyhow，统一用 thiserror 定义错误类型',
  speaker: 'user',
  certainty: 'certain',
}

const OUTPUT = JSON.stringify({ claims: [CLAIM] })
// 根索引 + 各目录索引：条目的明细现在在目录索引里，快照要一起算。
const indexOf = (root) => {
  const parts = [fs.readFileSync(path.join(root, 'index.md'), 'utf8')]
  for (const d of fs.readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const p = path.join(root, d.name, 'index.md')
    if (fs.existsSync(p)) parts.push(fs.readFileSync(p, 'utf8'))
  }
  return parts.join('\n')
}
const nope = async () => {
  throw new Error('这里不该再调用模型')
}

// ---------------------------------------------------------------- P0-2 索引

test('P0-2 没有新事件：index.md 一个字节都不动', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => OUTPUT, runId: 'r1' })
  const before = indexOf(root)
  assert.match(before, /错误处理用 thiserror/)

  const again = await runPipeline({ events: TURNS, bundleDir: root, callModel: nope, runId: 'r2' })
  assert.equal(again.skipped, true)
  assert.equal(indexOf(root), before, '空跑不该重写索引')
})

test('P0-2 模型返回空结果：已有概念仍然留在索引里', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => OUTPUT, runId: 'r1' })
  const before = indexOf(root)

  const r = await runPipeline({
    events: [...TURNS, { seq: 3, role: 'user', text: '今天天气不错。' }],
    bundleDir: root,
    callModel: async () => '{"claims":[]}',
    runId: 'r2',
  })
  assert.equal(r.ok, true)
  assert.equal(r.claims, 0)
  assert.equal(indexOf(root), before, '没有新增时索引应保持原样')
  assert.deepEqual(lintFiles([{ path: 'index.md', content: before }], {}).findings.filter((f) => f.code === 'E_INDEX_MISSING'), [])
})

test('P0-2 抽取失败：索引不动，概念文件还在', async () => {
  const root = tmp()
  await runPipeline({ events: TURNS, bundleDir: root, callModel: async () => OUTPUT, runId: 'r1' })
  const before = indexOf(root)

  const r = await runPipeline({
    events: [...TURNS, { seq: 3, role: 'user', text: '再说一句。' }],
    bundleDir: root,
    callModel: async () => {
      throw new Error('模型欠费')
    },
    runId: 'r2',
  })
  assert.equal(r.ok, false)
  assert.equal(indexOf(root), before)
  assert.equal(loadBundle(root).concepts.size, 1)
})

test('P0-2 initBundle 只补缺，不重置用户写好的标题', () => {
  const root = tmp()
  initBundle({ root, title: '我的知识包' })
  assert.match(indexOf(root), /title: 我的知识包/)
  initBundle({ root })
  assert.match(indexOf(root), /title: 我的知识包/, '第二次调用不该把标题改回默认值')
})

test('P0-2 lint：概念没进索引是 FAIL（以前这种包 0 FAIL）', () => {
  const index = '---\nokf_version: "0.3"\ntitle: 包\n---\n\n# 约束\n'
  const concept = '---\ntype: Constraint\ntitle: 一条\n---\n\n正文\n'
  const { findings } = lintFiles(
    [
      { path: 'index.md', content: index },
      { path: 'constraints/a.md', content: concept },
    ],
    { profile: 'local' },
  )
  const miss = findings.filter((f) => f.code === 'E_INDEX_MISSING')
  assert.equal(miss.length, 1)
  assert.equal(miss[0].level, 'FAIL')
  assert.match(miss[0].message, /constraints\/a\.md/)
})

test('P0-2 lint：索引完整时这条检查不误报', () => {
  const index = '---\nokf_version: "0.3"\ntitle: 包\n---\n\n# 约束\n* [一条](constraints/a.md) - 描述（未核实）\n'
  const concept = '---\ntype: Constraint\ntitle: 一条\n---\n\n正文\n'
  const { findings } = lintFiles(
    [
      { path: 'index.md', content: index },
      { path: 'constraints/a.md', content: concept },
    ],
    { profile: 'local' },
  )
  assert.deepEqual(findings.filter((f) => f.code === 'E_INDEX_MISSING'), [])
})

// ------------------------------------------------------------ P0-5 失败计数

test('P0-5 连续失败计数会落盘，成功后清零', async () => {
  const root = tmp()
  initBundle({ root })
  assert.equal(bumpFailStreak(root, 1), 1)
  assert.equal(bumpFailStreak(root, 1), 2, '同一个起点才累加')
  assert.equal(readState(root).failStreak.count, 2)
  assert.equal(bumpFailStreak(root, 9), 1, '换了起点重新数')
  commitCursor(root, { lastSeq: 9 })
  assert.equal(readState(root).failStreak, null, '成功提交后清零')
})

test('P0-5 同一处连续失败 3 次：跳过并推游标，之后不再调模型', async () => {
  const root = tmp()
  let calls = 0
  const boom = async () => {
    calls++
    throw new Error('模型欠费')
  }
  for (let i = 0; i < 3; i++) await runPipeline({ events: TURNS, bundleDir: root, callModel: boom, runId: `r${i}` })
  assert.equal(calls, 3)
  assert.equal(readState(root).sessions['*'], 2, '第三次失败后把游标推过这一段')

  const r4 = await runPipeline({ events: TURNS, bundleDir: root, callModel: boom, runId: 'r4' })
  assert.equal(r4.skipped, true)
  assert.equal(calls, 3, '跳过之后不该再花钱重试')
})

test('P0-5 预算用完是运行级中止：不算失败、不动游标', async () => {
  const root = tmp()
  const r = await runPipeline({
    events: TURNS,
    bundleDir: root,
    callModel: async () => {
      const e = new Error('今日 token 预算已用完（100/100）')
      e.code = 'E_BUDGET'
      throw e
    },
    runId: 'b1',
  })
  assert.equal(r.ok, false)
  assert.equal(r.aborted, 'budget')
  const st = readState(root)
  assert.equal(st.failStreak, null, '预算不是失败，不该计进失败次数')
  assert.equal(st.sessions['*'] ?? 0, 0, '游标不动，预算恢复后能接着抽')
})

test('P0-5 先成功后失败：已成功的段照样提交游标', async () => {
  const root = tmp()
  // 两段：第一段正常（空结果），第二段失败。maxInputTokens 调小迫使分段。
  const events = [
    { seq: 1, role: 'user', text: '第一段：'.padEnd(1, '第') + '甲'.repeat(200) },
    { seq: 2, role: 'user', text: '第二段：' + '乙'.repeat(200) },
  ]
  let n = 0
  const r = await runPipeline({
    events,
    bundleDir: root,
    config: { maxInputTokens: 100 },
    callModel: async () => {
      n++
      if (n === 1) return '{"claims":[]}'
      throw new Error('模型欠费')
    },
    runId: 'p1',
  })
  assert.equal(r.ok, false)
  assert.equal(readState(root).sessions['*'], 1, '第一段跑完了就该推过去')
})

// -------------------------------------------------------------- P0-3 撤回语

const existing = [{ id: 'preferences/pm.md', title: '包管理', statement: '用 pnpm。', status: 'draft' }]
const npmClaim = { kind: 'preference', title: '包管理', statement: '依赖改用 npm。', quote: '算了，换成 npm 吧', speaker: 'user', certainty: 'certain' }

test('P0-3 撤回语不在原文里：不弃用，两条并存并留待裁决', () => {
  const { ops, todos } = decideOps({
    claims: [npmClaim],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/pm.md', retractedBy: '算了，换成 npm 吧' }],
    existing,
    sourceText: '用 pnpm 吧。',
  })
  assert.deepEqual(ops.map((o) => o.op), ['add'])
  assert.equal(todos.length, 1)
  assert.match(todos[0].note, /没过核验/)
})

test('P0-3 引文在原文里、但那句话没有撤回的意思：不弃用', () => {
  const { ops } = decideOps({
    claims: [npmClaim],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/pm.md', retractedBy: '用 pnpm 吧' }],
    existing,
    sourceText: '用 pnpm 吧。',
  })
  assert.deepEqual(ops.map((o) => o.op), ['add'])
})

test('P0-3 撤回语过了核验：新增 + 弃用，撤回原话进审计记录', () => {
  const root = tmp()
  initBundle({ root })
  const { ops } = decideOps({
    claims: [npmClaim],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/pm.md', retractedBy: '算了，换成 npm 吧' }],
    existing,
    sourceText: '用 pnpm 吧。……算了，换成 npm 吧。',
  })
  assert.deepEqual(ops.map((o) => o.op), ['add', 'retire'])
  assert.equal(ops[1].retractedBy, '算了，换成 npm 吧')

  // 目标得先真的在包里，才能验"弃用之后长什么样"
  const { ops: add } = decideOps({ claims: [{ ...npmClaim, title: 'pm', statement: '用 pnpm。', quote: '用 pnpm 吧' }], decisions: [], existing: [] })
  assert.deepEqual(add.map((o) => o.path), ['preferences/pm.md'])
  applyOps({ root, runId: 'seed', ops: add })
  const { ops: real } = decideOps({
    claims: [npmClaim],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/pm.md', retractedBy: '算了，换成 npm 吧' }],
    existing,
    sourceText: '用 pnpm 吧。……算了，换成 npm 吧。',
  })
  applyOps({ root, runId: 'r2', ops: real })
  const log = fs.readFileSync(path.join(root, 'log.md'), 'utf8')
  assert.match(log, /撤回原话：算了，换成 npm 吧/)
})

test('P0-3 目标不在包里：不弃用，也不让整次运行抛错', () => {
  const { ops, todos } = decideOps({
    claims: [npmClaim],
    decisions: [{ index: 1, relation: 'contradiction', target: 'preferences/不存在.md', retractedBy: '算了，换成 npm 吧' }],
    existing,
    sourceText: '算了，换成 npm 吧',
  })
  assert.deepEqual(ops.map((o) => o.op), ['add'])
  assert.equal(todos.length, 1)
})

test('P0-3 checkRetraction：引文太短/带省略号也过不了', () => {
  assert.equal(checkRetraction('算了', '算了，换成 npm 吧').ok, false)
  assert.equal(checkRetraction('算了…', '算了，换成 npm 吧').ok, false)
  assert.equal(checkRetraction('算了，换成 npm 吧', '算了，换成 npm 吧').ok, true)
})

// ------------------------------------------------------------ P0-4 助手证据

test('P0-4 助手不能自称"人说的"或"会话记录"', () => {
  for (const resource of ['human:owner', 'conversation transcript']) {
    const v = assessClaim({ speaker: 'assistant', resource }, { sourceText: `见 ${resource}` })
    assert.equal(v.portable, false, resource)
    assert.equal(v.kind, 'impersonation')
  }
})

test('P0-4 用户本人可以用 human:/transcript', () => {
  assert.equal(assessClaim({ speaker: 'user', resource: 'human:owner' }).portable, true)
  assert.equal(assessClaim({ speaker: 'user', resource: 'conversation transcript' }).portable, true)
})

test('P0-4 出处没在材料里出现过：按条丢弃（以前只看格式）', () => {
  const claim = { speaker: 'assistant', resource: 'https://example.com/okf' }
  assert.equal(assessClaim(claim, { sourceText: '这里没有任何链接。' }).portable, false)
  assert.equal(assessClaim(claim, { sourceText: '规范见 https://example.com/okf 。' }).portable, true)
  // 结尾标点/括号不该影响判定
  assert.equal(assessClaim(claim, { sourceText: '（https://example.com/okf）' }).portable, true)
})

test('P0-4 ingest 那种"材料本身就是出处"的情形用 trustedResources 放行', () => {
  const claim = { speaker: 'document', resource: 'https://example.com/paper.pdf' }
  assert.equal(assessClaim(claim, { sourceText: '论文正文里不会写自己的网址' }).portable, false)
  assert.equal(
    assessClaim(claim, { sourceText: '论文正文', trustedResources: ['https://example.com/paper.pdf'] }).portable,
    true,
  )
})

// -------------------------------------------------------------- P1-7 判重

test('P1-7 只有数字不同，不算重复', () => {
  const kept = dedupeClaims([
    { title: '默认端口', statement: '默认端口 8080。' },
    { title: '默认端口', statement: '默认端口 3000。' },
  ])
  assert.equal(kept.length, 2)
})

test('P1-7 完全同一句话仍然算重复', () => {
  const kept = dedupeClaims([
    { title: '默认端口', statement: '默认端口 8080。' },
    { title: '默认端口', statement: '默认端口 8080。' },
  ])
  assert.equal(kept.length, 1)
})

// ------------------------------------------------------------ 配置默认值口径

test('单次运行预算默认 50000：按实测 13.8k/调用，只够 3 次调用（额度用完要能部分落盘）', () => {
  assert.equal(readConfig({}).maxTokensPerRun, 50000)
})

test('P0-2 lint：分目录索引（官方样例的写法）不误报', () => {
  // OKF 允许每层目录各有一个 index.md，根索引只列子目录——只看根索引会全线误报
  const files = [
    { path: 'index.md', content: '---\nokf_version: "0.3"\ntitle: 包\n---\n\n# 子目录\n* [facts](facts/index.md) - 事实\n' },
    { path: 'facts/index.md', content: '# 事实\n* [一条](a.md) - 描述\n' },
    { path: 'facts/a.md', content: '---\ntype: Fact\ntitle: 一条\n---\n\n正文\n' },
  ]
  for (const profile of ['import', 'local', 'deliver']) {
    const { findings } = lintFiles(files, { profile })
    assert.deepEqual(findings.filter((f) => f.code === 'E_INDEX_MISSING'), [], profile)
  }
})

test('P0-2 lint：子目录索引被清空也能抓到', () => {
  const files = [
    { path: 'index.md', content: '---\nokf_version: "0.3"\ntitle: 包\n---\n\n# 子目录\n* [facts](facts/index.md) - 事实\n' },
    { path: 'facts/index.md', content: '# 事实\n' },
    { path: 'facts/a.md', content: '---\ntype: Fact\ntitle: 一条\n---\n\n正文\n' },
  ]
  const { findings } = lintFiles(files, { profile: 'local' })
  const miss = findings.filter((f) => f.code === 'E_INDEX_MISSING')
  assert.equal(miss.length, 1)
  assert.equal(miss[0].file, 'facts/index.md')
})

test('P0-5 预算中止在"已有一段成功"时也不记失败次数', async () => {
  const root = tmp()
  const events = [
    { seq: 1, role: 'user', text: '第一段：' + '甲'.repeat(200) },
    { seq: 2, role: 'user', text: '第二段：' + '乙'.repeat(200) },
  ]
  let n = 0
  await runPipeline({
    events,
    bundleDir: root,
    config: { maxInputTokens: 100 },
    callModel: async () => {
      n++
      if (n === 1) {
        const quote = '第一段：' + '甲'.repeat(40)
        return JSON.stringify({ claims: [{ ...CLAIM, quote, statement: '第一段是甲。' }] })
      }
      const e = new Error('今日 token 预算已用完')
      e.code = 'E_BUDGET'
      throw e
    },
    runId: 'b2',
  })
  assert.equal(loadBundle(root).concepts.size, 1, '第一段的产出应该已经落盘')
  assert.equal(readState(root).failStreak, null, '预算中止不该记进失败计数')
})
