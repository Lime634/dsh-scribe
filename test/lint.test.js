import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { lintFiles, lintDir } from '../src/lint.js'

const codes = (r) => r.findings.map((f) => f.code)
// 模拟一个含 asset 的目录：.md 进检查，全部路径都算"存在"
const lintDirStr = (rows) =>
  lintFiles(
    rows.filter((r) => r.path.endsWith('.md')),
    { allFiles: rows.map((r) => r.path) },
  )

// 样例包可能在仓库根（打包后的仓库）或仓库上一级（开发时的 monorepo 布局）
function samplePack() {
  for (const rel of ['../examples/okf/', '../../examples/okf/']) {
    const dir = fileURLToPath(new URL(rel, import.meta.url))
    if (fs.existsSync(dir)) return dir
  }
  return null
}

test('样例包：0 FAIL / 0 WARN', (t) => {
  const dir = samplePack()
  if (!dir) return t.skip('没有 examples/okf 样例包')
  const r = lintDir(dir)
  assert.deepEqual(r.findings, [])
  assert.equal(r.stats.concepts, 3)
  assert.equal(r.stats.fail, 0)
})

test('程序自证：生成者给自己写 verified，要拦', () => {
  const r = lintFiles([
    { path: 'a.md', content: `---
type: Preference
title: 甲
status: stable
generated: { by: dsh-scribe/0.1, at: 2026-12-07T10:00:00Z }
verified: [{ by: dsh-scribe/0.1, at: 2026-12-07T10:00:00Z }]
---
正文。
` },
  ])
  assert.ok(codes(r).includes('E_TRUST_SELF_VERIFIED'))
})

test('没人核过的机器产出自称 stable：交付闸门要拦，导入闸门放行', () => {
  const content = `---
type: Preference
title: 甲
status: stable
generated: { by: dsh-scribe/0.1, at: 2026-12-07T10:00:00Z }
sources: [{ id: s1, resource: "conversation transcript", author: "human:owner" }]
---
正文。
`
  assert.ok(codes(lintFiles([{ path: 'a.md', content }])).includes('E_TRUST_STATUS'))
  const imp = lintFiles([{ path: 'a.md', content }], { profile: 'import' })
  assert.equal(imp.findings.filter((f) => f.level === 'FAIL').length, 0)
})

test('人核过的机器产出可以是 stable（官方包就是这种形状）', () => {
  const r = lintFiles([
    { path: 'a.md', content: `---
type: Metric
title: 甲
status: stable
generated: { by: reference_agent/gemini-2.5-pro, at: 2026-06-30T14:00:00Z }
verified: [{ by: human:jsmith, at: 2026-07-01T09:00:00Z }]
sources: [{ id: s1, resource: "/policies/x.md" }]
---
正文。
` },
    { path: 'policies/x.md', content: '---\ntype: Policy\ntitle: 甲\ngenerated: { by: human:jsmith, at: 2026-06-30T14:00:00Z }\n---\n政策正文。\n' },
  ], { allFiles: ['a.md', 'policies/x.md'] })
  assert.deepEqual(r.findings.filter((f) => f.level === 'FAIL'), [])
})

test('索引指向 asset（.py/.png）不算断链', () => {
  const r = lintDirStr([
    { path: 'index.md', content: '---\nokf_version: "0.3"\ntitle: T\n---\n\n# 资产\n* [脚本](x.py) - 一个脚本\n' },
    { path: 'x.py', content: 'print(1)\n' },
  ])
  assert.deepEqual(r.findings.filter((f) => f.code === 'E_INDEX_LINK'), [])
})

test('弃用必须有所指，且目标要存在', () => {
  const r = lintFiles([
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\nstatus: deprecated\n---\n正文。\n' },
    { path: 'b.md', content: '---\ntype: X\ntitle: 乙\nstatus: deprecated\nsuperseded_by: c.md\n---\n正文。\n' },
  ])
  assert.ok(codes(r).includes('E_DEPRECATED'), '缺 superseded_by')
  assert.ok(codes(r).includes('E_SUPERSEDED_BY'), '指向不存在的概念')
})

test('可移植性：具体家目录、会话 ID 都要拦；泛称占位不拦', () => {
  const ok = lintFiles([
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\ngenerated: { by: human:lime, at: 2026-12-07T10:00:00Z }\n---\n有人把文件放在 /home/user/ 下。\n' },
  ])
  assert.deepEqual(ok.findings, [])

  const bad = lintFiles([
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\n---\n文件在 /home/someone/文档 下。\n' },
    { path: 'b.md', content: '---\ntype: X\ntitle: 乙\n---\n上次运行是 sess_2f3b。\n' },
  ])
  assert.ok(codes(bad).includes('E_LEAK_HOME'))
  assert.ok(codes(bad).includes('E_LEAK_SESSION'))
})

test('反引号里引用模式不算泄漏，散文里写才算', () => {
  const r = lintFiles([
    { path: 'a.md', content: '---\ntype: Procedure\ntitle: 检查\ndescription: 查泄漏\ngenerated: { by: human:lime, at: 2026-12-07T10:00:00Z }\n---\n第 1 步：搜 `dsh://` 和 `localhost`。\n' },
  ])
  assert.deepEqual(r.findings, [])

  const r2 = lintFiles([
    { path: 'a.md', content: '---\ntype: Procedure\ntitle: 检查\n---\n我上次连的是 localhost。\n' },
  ])
  assert.ok(codes(r2).includes('E_LEAK_LOCALHOST'))
})

test('自足词表与历史措辞', () => {
  const r = lintFiles([
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\n---\n该仓库使用 pnpm。\n' },
    { path: 'b.md', content: '---\ntype: X\ntitle: 乙\n---\n依赖换成 npm 了。\n' },
  ])
  assert.ok(codes(r).includes('E_SELF_REF'))
  assert.ok(codes(r).includes('E_HISTORY'))
})

test('索引形状与链接', () => {
  const r = lintFiles([
    { path: 'index.md', content: '---\nokf_version: "0.3"\n---\n# 索引\n\n## 甲\n- [标题](a.md) — 描述\n* [坏的](missing.md) - 有描述\n' },
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\n---\n正文。\n' },
  ])
  assert.ok(codes(r).includes('E_INDEX_SHAPE'), '破折号与条目符号不对')
  assert.ok(codes(r).includes('E_INDEX_LINK'), '指向不存在的文件')
})

test('log.md 必须最新在上且不带 frontmatter', () => {
  const r = lintFiles([
    { path: 'log.md', content: '---\ntype: Log\n---\n## 2026-12-05\n- 旧\n## 2026-12-07\n- 新\n' },
  ])
  assert.ok(codes(r).includes('E_LOG_FRONTMATTER'))
  assert.ok(codes(r).includes('E_LOG_ORDER'))
})

test('sources 条目必须带 resource（v0.3 必填）', () => {
  const r = lintFiles([
    { path: 'a.md', content: '---\ntype: Fact\ntitle: 甲\ngenerated: { by: human:lime, at: 2026-12-07T10:00:00Z }\nsources:\n  - id: s1\n    title: 只有标题\n---\n正文。\n' },
  ])
  assert.ok(codes(r).includes('E_SOURCES'))
})

test('未知 status 不等于 stable，要拦', () => {
  const r = lintFiles([
    { path: 'a.md', content: '---\ntype: X\ntitle: 甲\nstatus: final\n---\n正文。\n' },
  ])
  assert.ok(codes(r).includes('E_STATUS'))
})

// ---- 交付物必须是干净的包 ----
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-lint-'))

test('包里有本地状态目录：FAIL（整个目录交付会把它一起带走）', () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, 'index.md'), '---\nokf_version: 0.3\n---\n')
  fs.mkdirSync(path.join(dir, '.scribe'), { recursive: true })
  fs.writeFileSync(path.join(dir, '.scribe/state.json'), '{"sessions":{"sess_abc":1}}')
  const r = lintDir(dir)
  assert.ok(codes(r).includes('E_STATE_IN_BUNDLE'))
  assert.ok(!JSON.stringify(r.findings).includes('sess_abc'), 'lint 不该把会话 ID 回显出来')
})

test('写了一半的临时文件要报；asset 不报', () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, 'index.md'), '---\nokf_version: 0.3\n---\n')
  fs.mkdirSync(path.join(dir, 'facts'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'facts/x.md.tmp-1234'), 'half')
  fs.writeFileSync(path.join(dir, 'architecture.png'), 'PNG')
  const c = codes(lintDir(dir))
  assert.ok(c.includes('E_TMP_LEFTOVER'))
  // 非 .md 文件是 asset（§3.2.3 明确允许），不报
})

test('来源读者打不开、也没作者：WARN（不是不合规，是没法核）', () => {
  const r = lintFiles([
    {
      path: 'facts/rule.md',
      content: '---\ntype: Fact\ntitle: 字段规则\nstatus: draft\ngenerated: { by: dsh-scribe/0.3.0, at: 2026-12-07T10:00:00Z }\nsources: [ { id: s1, resource: 内部架构图 } ]\n---\n正文。\n',
    },
  ])
  assert.ok(codes(r).includes('W_SOURCE_UNCHECKABLE'))
  assert.equal(r.stats.fail, 0, 'OKF 允许范围描述：不带路径的描述不算断链')
})

test('公开 URL 和 human 来源不报', () => {
  const r = lintFiles([
    {
      path: 'facts/a.md',
      content: '---\ntype: Fact\ntitle: 甲\ngenerated: { by: dsh-scribe/0.2.2, at: 2026-12-07T10:00:00Z }\nsources: [ { id: s1, resource: "https://example.com/spec" } ]\n---\n正文。\n',
    },
    {
      path: 'facts/b.md',
      content: '---\ntype: Fact\ntitle: 乙\ngenerated: { by: dsh-scribe/0.2.2, at: 2026-12-07T10:00:00Z }\nsources: [ { id: s1, resource: human:lime } ]\n---\n正文。\n',
    },
  ])
  assert.deepEqual(codes(r).filter((c) => c.startsWith('W_SOURCE') || c.startsWith('E_SOURCE')), [])
})

test('机器写的条目没有出处：WARN（读者不知道这话是谁说的）', () => {
  const r = lintFiles([
    {
      path: 'facts/x.md',
      content: '---\ntype: Fact\ntitle: 甲\nstatus: draft\ngenerated: { by: dsh-scribe/0.2.2, at: 2026-12-07T10:00:00Z }\n---\n正文。\n',
    },
  ])
  assert.ok(codes(r).includes('W_NO_SOURCE'))
  assert.equal(r.stats.fail, 0)
})

test('人写的条目不需要 sources', () => {
  const r = lintFiles([
    {
      path: 'facts/y.md',
      content: '---\ntype: Fact\ntitle: 乙\nstatus: stable\ngenerated: { by: human:lime, at: 2026-12-07T10:00:00Z }\nverified: [ { by: human:lime, at: 2026-12-07T10:00:00Z } ]\n---\n正文。\n',
    },
  ])
  assert.deepEqual(r.findings, [])
})

test('交付级：来源指向包外文件 → FAIL（本地级只 WARN）', () => {
  const files = [{ path: 'a.md', content: '---\ntype: Decision\ntitle: 甲\nstatus: draft\ngenerated: { by: dsh-scribe/0.6.0, at: 2026-12-07T10:00:00Z }\nsources: [ { id: s1, resource: "docs/decisions.md", author: "human:owner" } ]\n---\n正文。\n' }]
  const local = lintFiles(files, { profile: 'local' })
  assert.equal(local.findings.filter((f) => f.level === 'FAIL').length, 0, '本地级允许出处留在本地')

  const deliver = lintFiles(files, { profile: 'deliver' })
  assert.ok(deliver.findings.some((f) => f.code === 'E_SOURCE_MISSING' && f.level === 'FAIL'))
})
