import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseYaml } from '../src/yaml.js'
import { splitDocument } from '../src/text.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const confirm = path.join(here, '..', 'tools', 'blueprint', 'confirm.mjs')
const verify = path.join(here, '..', 'tools', 'blueprint', 'verify.mjs')
const lint = path.join(here, '..', 'tools', 'blueprint', 'lint.mjs')

// 正文里必须真写出这个数：对账的核心就是"描述里的数字有没有出处"。
const CASE = ({ id = 'a', value = '3', body = '正文：{{v}} 条[^s1]', footnote = 's1' } = {}) => `---
type: Case
title: 案例 ${id}
description: "共 ${value} 条"
family: f
status: draft
source: { kind: paper, resource: https://example.org/${id}, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: p
    role: source-inventory
    impl: { human: 1 }
    implements:
      - { kind: data, item: 清单 ${id}, at: inventory/${id}.md, contract: "收 源码 → 给 清单", swap: "可替换: 人工 / 脚本" }
failures:
  - { where: p, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: 条数, criterion: "n >= 1", how: 逐条对账, value: "${value}" }
sources: [ { id: s1, resource: https://example.org/${id} } ]
---

${body.replace('{{v}}', value)}

[^${footnote}]: https://example.org/${id}
`

const BP = ({ impl = true } = {}) => `---
type: Blueprint
title: 测试族
family: f
status: draft
derived_from: [../cases/a.md, ../cases/b.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| source-inventory | artifact | — | 源码 | 清单 | 能落到位置 | unlocated_items == 0 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
${impl ? '| source-inventory | 清单 | data | inventory/a.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |' : ''}

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| source-inventory | a | 3 |
| source-inventory | b | 5 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 没落点 | 只抄 README | 逐条对账 | 返工 |
`

function tmpPack(overrides = {}) {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-verify-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  fs.writeFileSync(path.join(pack, 'cases', 'a.md'), overrides.a ?? CASE({ id: 'a' }))
  fs.writeFileSync(path.join(pack, 'cases', 'b.md'), overrides.b ?? CASE({ id: 'b', value: '5' }))
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), overrides.bp ?? BP())
  return { lib, pack }
}

const run = (bin, argv) => spawnSync(process.execPath, [bin, ...argv], { encoding: 'utf8' })

test('对账：干净的案例全过，哈希是 64 位十六进制', () => {
  const { pack } = tmpPack()
  const r = run(verify, ['--root', pack, '--case', 'cases/a.md', '--json'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.ok, true)
  assert.match(out.sha256, /^[0-9a-f]{64}$/)
  assert.ok(out.checks.every((c) => c.ok), JSON.stringify(out.checks))
})

test('对账：验收值在正文里找不到 → 不过，并说出是哪条', () => {
  const { pack } = tmpPack({ a: CASE({ id: 'a', value: '3', body: '正文里没写这个数[^s1]' }) })
  const r = run(verify, ['--root', pack, '--case', 'cases/a.md', '--json'])
  assert.equal(r.status, 1)
  const out = JSON.parse(r.stdout)
  assert.equal(out.ok, false)
  const bad = out.checks.find((c) => !c.ok)
  assert.match(bad.id, /验收值有出处/)
  assert.match(bad.detail, /正文里找不到/)
})

test('对账：脚注落不到 sources → 不过', () => {
  const { pack } = tmpPack({ a: CASE({ id: 'a', footnote: 's9' }) })
  const r = run(verify, ['--root', pack, '--case', 'cases/a.md', '--json'])
  assert.equal(r.status, 1)
  const out = JSON.parse(r.stdout)
  const bad = out.checks.find((c) => c.id === '脚注落到出处')
  assert.equal(bad.ok, false)
  assert.match(bad.detail, /s9/)
})

test('确认不再把嵌套对象写成 [object Object]（回归）', () => {
  const { pack } = tmpPack()
  const r = run(confirm, ['--root', pack, '--case', 'cases/a.md', '--by', 'human:lime', '--json'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const content = fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8')
  assert.doesNotMatch(content, /\[object Object\]/)
  const doc = parseYaml(splitDocument(content).frontmatter)
  assert.equal(doc.parts[0].implements[0].kind, 'data')
  assert.equal(doc.parts[0].implements[0].at, 'inventory/a.md')
  assert.equal(run(lint, [pack]).status, 0)
})

test('AI 签字必须带对账结果：没有 --from 就拒绝', () => {
  const { pack } = tmpPack()
  const r = run(confirm, ['--root', pack, '--case', 'cases/a.md', '--by', 'ai:verifier', '--json'])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /--from/)
})

test('AI 签字：带对账结果时写入 method / content_hash / evidence', () => {
  const { pack } = tmpPack()
  const vpath = path.join(pack, 'verify-a.json')
  assert.equal(run(verify, ['--root', pack, '--case', 'cases/a.md', '--write', vpath, '--json']).status, 0)
  const r = run(confirm, ['--root', pack, '--case', 'cases/a.md', '--by', 'ai:verifier', '--from', vpath, '--json'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const doc = parseYaml(splitDocument(fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8')).frontmatter)
  assert.equal(doc.status, 'stable')
  const entry = doc.verified.at(-1)
  assert.equal(entry.by, 'ai:verifier')
  assert.equal(entry.method, 'ai-verify')
  assert.match(entry.content_hash, /^[0-9a-f]{64}$/)
  assert.ok(entry.evidence)
})

test('AI 签字：内容改过之后旧对账结果作废（不许拿旧签字糊弄）', () => {
  const { pack } = tmpPack()
  const vpath = path.join(pack, 'verify-a.json')
  assert.equal(run(verify, ['--root', pack, '--case', 'cases/a.md', '--write', vpath, '--json']).status, 0)
  fs.appendFileSync(path.join(pack, 'cases', 'a.md'), '\n补一句。\n')
  const before = fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8')
  const r = run(confirm, ['--root', pack, '--case', 'cases/a.md', '--by', 'ai:verifier', '--from', vpath, '--json'])
  assert.equal(r.status, 1)
  assert.match(r.stdout + r.stderr, /E_VERIFY_STALE/)
  assert.equal(fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8'), before, '失败时不许写盘')
})

test('--auto-ai：对账过就签，对不过留 draft 并说清哪条', () => {
  const { pack } = tmpPack({ b: CASE({ id: 'b', value: '5', body: '正文里没写这个数[^s1]' }) })
  const r = run(confirm, ['--root', pack, '--family', 'f', '--auto-ai', '--json'])
  assert.equal(r.status, 1)
  const out = JSON.parse(r.stdout)
  assert.deepEqual(out.signed, ['cases/a.md'])
  assert.ok(out.skipped.some((s) => s.file === 'cases/b.md' && /验收值有出处/.test(s.why)), JSON.stringify(out.skipped))
  assert.ok(out.skipped.some((s) => s.file === 'blueprints/f.md' && /同族案例/.test(s.why)), '同族有对不过的案例时不签蓝图')
  const a = parseYaml(splitDocument(fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8')).frontmatter)
  const b = parseYaml(splitDocument(fs.readFileSync(path.join(pack, 'cases', 'b.md'), 'utf8')).frontmatter)
  const bp = parseYaml(splitDocument(fs.readFileSync(path.join(pack, 'blueprints', 'f.md'), 'utf8')).frontmatter)
  assert.equal(a.status, 'stable')
  assert.equal(b.status, 'draft')
  assert.equal(bp.status, 'draft')
})

test('--auto-ai：全部通过时案例和蓝图一起签，蓝图 stable', () => {
  const { pack } = tmpPack()
  const r = run(confirm, ['--root', pack, '--family', 'f', '--auto-ai', '--json'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const bp = parseYaml(splitDocument(fs.readFileSync(path.join(pack, 'blueprints', 'f.md'), 'utf8')).frontmatter)
  assert.equal(bp.status, 'stable')
  assert.deepEqual(bp.confirmed_slots, ['source-inventory'])
  assert.equal(bp.verified.at(-1).by, 'ai:verifier')
  assert.equal(run(lint, [pack]).status, 0)
})

test('写坏的 frontmatter 会被 lint 抓住，而不是当成"没写件"', () => {
  const { pack } = tmpPack({ a: CASE({ id: 'a' }).replace('implements:', 'implements: "[object Object]"') })
  const r = run(lint, [pack])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /E_CASE_CORRUPT/)
})
