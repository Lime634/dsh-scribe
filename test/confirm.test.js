import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const tool = path.join(here, '..', 'tools', 'blueprint', 'confirm.mjs')
const lint = path.join(here, '..', 'tools', 'blueprint', 'lint.mjs')

const CASE = (id = 'a') => `---
type: Case
title: 案例 ${id}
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
  - { claim: x, criterion: "n >= 1", how: manual }
sources: [ { id: s1, resource: https://example.org/${id} } ]
---

正文[^s1]

[^s1]: https://example.org/${id}
`

const BP = ({ status = 'draft', confirmed = '', impl = true } = {}) => `---
type: Blueprint
title: 测试族
family: f
status: ${status}
derived_from: [../cases/a.md, ../cases/b.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
${confirmed ? `confirmed_slots: [${confirmed}]` : ''}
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

function tmpPack() {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-confirm-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  fs.writeFileSync(path.join(pack, 'cases', 'a.md'), CASE('a'))
  fs.writeFileSync(path.join(pack, 'cases', 'b.md'), CASE('b'))
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), BP())
  return { lib, pack }
}

const run = (argv) => spawnSync(process.execPath, [tool, ...argv], { encoding: 'utf8' })
const runLint = (dir) => spawnSync(process.execPath, [lint, dir], { encoding: 'utf8' })

test('确认案例：写 status + verified，lint 通过', () => {
  const { pack } = tmpPack()
  const r = run(['--root', pack, '--case', 'cases/a.md', '--by', 'human:lime', '--json'])
  assert.equal(r.status, 0, r.stderr)
  const content = fs.readFileSync(path.join(pack, 'cases', 'a.md'), 'utf8')
  assert.match(content, /^status: stable$/m)
  assert.match(content, /human:lime/)
  assert.equal(runLint(pack).status, 0)
})

test('确认蓝图：逐槽确认后升 stable；--all 一次确认全部', () => {
  const { pack } = tmpPack()
  const r = run(['--root', pack, '--blueprint', 'blueprints/f.md', '--all', '--by', 'human:lime', '--json'])
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.status, 'stable')
  assert.deepEqual(out.confirmed_slots, ['source-inventory'])
  assert.equal(runLint(pack).status, 0)
})

test('确认蓝图：没有实现件的 draft 不能升 stable（会被拒绝）', () => {
  const { pack } = tmpPack()
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), BP({ impl: false }))
  const r = run(['--root', pack, '--blueprint', 'blueprints/f.md', '--all', '--by', 'human:lime', '--json'])
  assert.equal(r.status, 1)
  assert.match(r.stdout + r.stderr, /E_BLUEPRINT_NO_IMPL|没有实现件/)
  const content = fs.readFileSync(path.join(pack, 'blueprints', 'f.md'), 'utf8')
  assert.match(content, /^status: draft$/m, '失败时不许写盘')
})

test('--by 不是 human:* 时拒绝（程序不能替人确认）', () => {
  const { pack } = tmpPack()
  const r = run(['--root', pack, '--case', 'cases/a.md', '--by', 'dsh-scribe/0.1', '--json'])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /human/)
})

test('确认蓝图时槽名不存在 → 用法错误', () => {
  const { pack } = tmpPack()
  const r = run(['--root', pack, '--blueprint', 'blueprints/f.md', '--slot', 'nope', '--by', 'human:lime', '--json'])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /没有这些槽/)
})

test('lint 扫不到案例/蓝图时报错，不再"0 个对象=通过"', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-empty-'))
  const r = runLint(dir)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /没有 cases\/ 或 blueprints\//)
})

test('函数式判据（lint 能过、check 算不出）现在被 lint 拒绝', () => {
  const { pack } = tmpPack()
  const bad = BP().replace('unlocated_items == 0', 'count(rules) > 0')
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), bad)
  const r = runLint(pack)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /E_SLOT_NO_ACCEPTANCE/)
})
