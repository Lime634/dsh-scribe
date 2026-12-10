import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createWriteTools } from '../src/tools/write-tools.js'
import { preExecuteDecision } from '../src/tools/policy.js'

// 写组契约：名字、描述三段、参数封闭、许可决策。
// 判据来自 docs/tool-contracts.md：改知识本体的问，可重算的放行。

const tools = (lib) => Object.fromEntries(createWriteTools({ getLib: () => lib }).map((t) => [t.name, t]))

test('七个写工具：名字唯一，描述写清"何时用/不用于/输入"，参数是封闭对象', () => {
  const all = Object.values(tools('/tmp'))
  assert.deepEqual(all.map((t) => t.name).sort(), [
    'scribe_build',
    'scribe_case',
    'scribe_confirm',
    'scribe_fill',
    'scribe_plan',
    'scribe_project',
    'scribe_report',
  ])
  for (const t of all) {
    assert.match(t.description, /输入：/, `${t.name} 缺少"输入从哪来"`)
    assert.match(t.description, /不用于/, `${t.name} 缺少"不用于什么"`)
    assert.equal(t.parameters.type, 'object')
    assert.equal(t.parameters.additionalProperties, false)
    for (const key of t.parameters.required ?? []) {
      assert.ok(t.parameters.properties[key], `${t.name} 的 required 里有未声明的参数 ${key}`)
    }
  }
})

test('许可：可重算与只预览放行', () => {
  assert.equal(preExecuteDecision('scribe_fill', { family: 'f', write: true }).kind, 'allow')
  assert.equal(preExecuteDecision('scribe_build', { family: 'f' }).kind, 'allow')
  assert.equal(preExecuteDecision('scribe_case', { file: 'x.md' }).kind, 'allow')
  assert.equal(preExecuteDecision('scribe_plan', { blueprint: 'b', out: 'runs/x' }).kind, 'allow')
  assert.equal(preExecuteDecision('scribe_project', { action: 'run', project: 'p' }).kind, 'allow')
  assert.equal(preExecuteDecision('scribe_project', { action: 'delete', project: 'p' }).kind, 'allow')
  // 只读组完全不受影响
  for (const name of ['scribe_ask', 'scribe_list', 'scribe_show', 'scribe_lint', 'scribe_verify', 'scribe_check']) {
    assert.equal(preExecuteDecision(name, {}).kind, 'allow')
  }
})

test('许可：改知识本体要问，且说清改哪个文件、能不能撤销', () => {
  const build = preExecuteDecision('scribe_build', { family: 'legacy-modernization', write: true })
  assert.equal(build.kind, 'ask')
  assert.match(build.displayReason, /blueprints\/legacy-modernization\.md/)
  assert.match(build.displayReason, /不可恢复/)

  const sign = preExecuteDecision('scribe_confirm', { kind: 'case', file: 'cases/a.md', by: 'human:lime' })
  assert.equal(sign.kind, 'ask')
  assert.match(sign.displayReason, /cases\/a\.md/)
  assert.match(sign.displayReason, /human:lime/)
  assert.match(sign.displayReason, /不会自动撤回/)

  const writeCase = preExecuteDecision('scribe_case', { file: 'm.md', out: 'cases/x.md' })
  assert.equal(writeCase.kind, 'ask')
  assert.match(writeCase.displayReason, /cases\/x\.md/)
  assert.match(writeCase.displayReason, /不覆盖/)
})

test('scribe_confirm：人签不带 by 拒绝；AI 签没 from 拒绝', () => {
  const t = tools('/tmp').scribe_confirm
  assert.throws(() => t.execute({ slug: 'demo', kind: 'case', file: 'cases/a.md' }, {}), /by 必须是/)
  assert.throws(
    () => t.execute({ slug: 'demo', kind: 'case', file: 'cases/a.md', by: 'ai:verifier' }, {}),
    /ai 签字必须带 from/,
  )
})

test('scribe_project：delete 之外需要 project；project 名不许越出 runs/', () => {
  const t = tools('/tmp').scribe_project
  assert.throws(() => t.execute({ action: 'run' }, {}), /需要 project/)
  assert.throws(() => t.execute({ action: 'run', project: '../x' }, {}), /runs 下的目录名/)
})

test('scribe_case/scribe_build 在包不存在时给可读错误码', () => {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-write-'))
  assert.throws(() => tools(lib).scribe_build.execute({ family: 'nope' }, {}), /E_NO_PACK/)
})

// 报告能不能让 agent 填：能，但只能从执行痕迹填。
// 判据：出处必须能解析到真实文件；键名必须在判据里；拒绝时一个字都不写。
function reportFixture() {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-report-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n')
  fs.writeFileSync(
    path.join(pack, 'blueprints', 'f.md'),
    `---
type: Blueprint
title: 族 f
family: f
status: confirmed
derived_from: [../cases/a.md, ../cases/b.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
confirmed_slots: [source-inventory]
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
| source-inventory | b | 5 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 没落点 | 只抄 README | 逐条对账 | 返工 |
`,
  )
  const run = path.join(lib, 'runs', 'p1')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'project.json'), JSON.stringify({ slug: 'p1', family: 'f', pack: 'demo' }))
  return { lib, run }
}

test('scribe_report：有真实出处就写盘（合并、保留未提交槽）', () => {
  const { lib, run } = reportFixture()
  fs.writeFileSync(path.join(run, 'inventory.log'), 'unlocated=0\n')
  const t = tools(lib).scribe_report
  const out = t.execute(
    { project: 'p1', slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['inventory.log'] }] },
    {},
  )
  assert.equal(out.filled, 1)
  const saved = JSON.parse(fs.readFileSync(path.join(run, 'report.json'), 'utf8'))
  assert.deepEqual(saved.slots[0].values, { unlocated_items: 0 })
  assert.equal(saved.slots[0].filled_by, 'ai:scribe')
})

test('scribe_report：出处找不到就拒绝，且不写盘', () => {
  const { lib, run } = reportFixture()
  const t = tools(lib).scribe_report
  assert.throws(
    () => t.execute({ project: 'p1', slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['nope.log'] }] }, {}),
    /E_NO_EVIDENCE/,
  )
  assert.equal(fs.existsSync(path.join(run, 'report.json')), false)
})

test('scribe_report：键名不在判据里就拒绝（填了也算不出）', () => {
  const { lib, run } = reportFixture()
  fs.writeFileSync(path.join(run, 'x.log'), 'x\n')
  const t = tools(lib).scribe_report
  assert.throws(
    () => t.execute({ project: 'p1', slots: [{ slot: 'source-inventory', values: { anything: 1 }, provenance: ['x.log'] }] }, {}),
    /判据里没有 anything/,
  )
})

test('scribe_report：有值没出处拒绝', () => {
  const { lib } = reportFixture()
  const t = tools(lib).scribe_report
  assert.throws(
    () => t.execute({ project: 'p1', slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: [] }] }, {}),
    /E_NO_EVIDENCE/,
  )
})

test('许可：写报告放行（闸在出处的文件检查，不在弹窗）', () => {
  assert.equal(preExecuteDecision('scribe_report', { project: 'p1', slots: [] }).kind, 'allow')
})

test('scribe_report：拿流程自己生成的文件当出处（自证）也拒绝', () => {
  const { lib, run } = reportFixture()
  for (const name of ['report.json', 'PLAN.md', 'plan.json', 'check.json']) fs.writeFileSync(path.join(run, name), '{}\n')
  const t = tools(lib).scribe_report
  for (const name of ['report.json', 'PLAN.md', 'plan.json', 'check.json']) {
    assert.throws(
      () => t.execute({ project: 'p1', slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: [name] }] }, {}),
      /不能是流程自己生成的文件/,
      `${name} 不该被当成出处`,
    )
  }
})
