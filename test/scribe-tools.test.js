import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createReadTools } from '../src/tools/read-tools.js'

// 工具契约测试：这里测的是"模型看到并调用时会拿到什么"，
// 不是测 DSH 注册表（那是宿主的事）。docs/tool-contracts.md 第 4 节是判据。

const CASE = `---
type: Case
title: 案例 a
description: "共 3 条"
family: f
status: draft
source: { kind: paper, resource: https://example.org/a, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: p
    role: source-inventory
    impl: { human: 1 }
failures:
  - { where: p, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: 条数, criterion: "n >= 1", how: 逐条对账, value: "3" }
sources: [ { id: s1, resource: https://example.org/a } ]
---

正文：3 条[^s1]

[^s1]: https://example.org/a
`

const BP = `---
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
| source-inventory | 清单 | data | inventory/a.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| source-inventory | a | 3 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 没落点 | 只抄 README | 逐条对账 | 返工 |
`

function tmpLib() {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-tools-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  fs.writeFileSync(path.join(pack, 'cases', 'a.md'), CASE)
  fs.writeFileSync(path.join(pack, 'cases', 'b.md'), CASE.replaceAll('3 条', '5 条').replace('案例 a', '案例 b').replace('value: "3"', 'value: "5"'))
  fs.writeFileSync(path.join(pack, 'cases', 'index.md'), '---\ntitle: 案例\n---\n\n- a\n')
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), BP)
  fs.writeFileSync(path.join(pack, 'blueprints', 'index.md'), '---\ntitle: 蓝图\n---\n\n- f\n')
  return { lib, pack }
}

const tools = (lib) => Object.fromEntries(createReadTools({ getLib: () => lib }).map((t) => [t.name, t]))
const exec = (tool, args) => tool.execute(args ?? {}, {})

test('六个只读工具：名字唯一，描述写清"何时用/不用于/输入"，参数是封闭对象', () => {
  const { lib } = tmpLib()
  const all = Object.values(tools(lib))
  assert.deepEqual(all.map((t) => t.name).sort(), [
    'scribe_ask',
    'scribe_check',
    'scribe_lint',
    'scribe_list',
    'scribe_show',
    'scribe_verify',
  ])
  for (const t of all) {
    assert.match(t.description, /输入：/, `${t.name} 缺少"输入从哪来"`)
    assert.match(t.description, /不用于/, `${t.name} 缺少"不用于什么"`)
    assert.equal(t.parameters.type, 'object')
    assert.equal(t.parameters.additionalProperties, false)
    for (const key of t.parameters.required ?? []) {
      assert.ok(t.parameters.properties[key], `${t.name} 的 required 里有未声明的参数 ${key}`)
    }
    assert.equal(typeof t.execute, 'function')
    assert.equal(typeof t.output.render, 'function')
  }
})

test('scribe_list：给出包、族、案例状态（不读正文）', () => {
  const { lib } = tmpLib()
  const out = exec(tools(lib).scribe_list, {})
  assert.equal(out.packs.length, 1)
  const p = out.packs[0]
  assert.equal(p.slug, 'demo')
  assert.deepEqual(p.blueprints.map((b) => b.family), ['f'])
  assert.equal(p.cases[0].file, 'cases/a.md')
  assert.equal(p.cases[0].status, 'draft')
  assert.equal(p.enabled, true)
})

test('scribe_show：读包摘要；读文件给 frontmatter + 前 40 行并标注截断', () => {
  const { lib } = tmpLib()
  const t = tools(lib).scribe_show
  const summary = exec(t, { slug: 'demo' })
  assert.equal(summary.dir.endsWith(path.join('packs', 'demo')), true)
  const file = exec(t, { slug: 'demo', file: 'cases/a.md' })
  assert.equal(file.frontmatter.family, 'f')
  assert.equal(file.truncated, false)
  assert.ok(file.totalLines > 10)
})

test('scribe_show：包外路径与不存在的文件都拒绝', () => {
  const { lib } = tmpLib()
  const t = tools(lib).scribe_show
  assert.throws(() => exec(t, { slug: 'nope' }), /E_NO_PACK/)
  assert.throws(() => exec(t, { slug: 'demo', file: '../x.md' }), /E_OUTSIDE_PACK/)
  assert.throws(() => exec(t, { slug: 'demo', file: 'cases/zzz.md' }), /E_NOT_FOUND/)
})

test('scribe_lint：结构问题报出来，不是"0 个对象=通过"', () => {
  const { lib, pack } = tmpLib()
  const good = exec(tools(lib).scribe_lint, {})
  assert.equal((good.findings ?? []).filter((f) => f.level === 'FAIL').length, 0, JSON.stringify(good).slice(0, 300))
  fs.writeFileSync(path.join(pack, 'blueprints', 'f.md'), BP.replace('unlocated_items == 0', 'count(rules) > 0'))
  const bad = exec(tools(lib).scribe_lint, {})
  assert.ok(JSON.stringify(bad).includes('E_SLOT_NO_ACCEPTANCE'), JSON.stringify(bad).slice(0, 400))
})

test('scribe_verify：对账给出逐项结果与哈希', () => {
  const { lib } = tmpLib()
  const out = exec(tools(lib).scribe_verify, { family: 'f' })
  assert.equal(out.family, 'f')
  assert.match(out.cases[0].sha256, /^[0-9a-f]{64}$/)
  assert.ok(Array.isArray(out.cases[0].checks))
})

test('scribe_check：三态验收，unknown 不折成 pass', () => {
  const { lib, pack } = tmpLib()
  const report = path.join(pack, 'report.json')
  // 报告形状是 { blueprint, slots:[{slot, values:{}}] }：values 在槽里，不是顶层
  fs.writeFileSync(report, JSON.stringify({ blueprint: 'f.md', slots: [{ slot: 'source-inventory', values: {} }] }))
  const out = exec(tools(lib).scribe_check, { slug: 'demo', blueprint: 'blueprints/f.md', report })
  // 没填值的门是 unknown，不是 pass——这是验收三态的核心判据
  assert.equal(out.counts.unknown, 1, JSON.stringify(out))
  assert.equal(out.counts.pass, 0)
  assert.equal(out.results[0].state, 'unknown')
})

test('scribe_ask：命中给出 pack + 包内路径（能直接喂给 scribe_show）', () => {
  const { lib } = tmpLib()
  const out = exec(tools(lib).scribe_ask, { query: '案例' })
  assert.ok(out.hits.length > 0, JSON.stringify(out))
  for (const h of out.hits) {
    assert.equal(h.pack, 'demo')
    assert.match(h.file, /\.md$/)
  }
})

test('scribe_ask：空查询直接拒绝，不返回空结果充当"查过了"', () => {
  const { lib } = tmpLib()
  assert.throws(() => exec(tools(lib).scribe_ask, { query: '  ' }), /E_EMPTY_QUERY/)
})
