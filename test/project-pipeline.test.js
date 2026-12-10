import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const tool = path.join(here, '..', 'tools', 'blueprint', 'project.mjs')

const CASE = (family, id, status = 'confirmed') => `---
type: Case
title: 案例 ${id}
family: ${family}
status: ${status}
verified: [ { by: "human:test", at: "2026-12-10T00:00:00Z" } ]
source: { kind: paper, resource: https://example.org/${id}, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: ${id}
    role: source-inventory
    impl: { human: 1 }
    implements:
      - kind: data
        item: 清单 ${id}
        at: inventory/${id}.md
        contract: "收 源码 → 给 清单"
        swap: "可替换: 人工 / 脚本"
failures:
  - { where: ${id}, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: x, criterion: ">= 1" }
sources: [ { id: s1, resource: https://example.org/${id} } ]
---

正文[^s1]

[^s1]: https://example.org/${id}
`

// 蓝图是手填的（不变量/验收人写），这里只给一份最小可用的。
const BP = (family, status = 'confirmed') => `---
type: Blueprint
title: 测试族
family: ${family}
status: ${status}
verified: [ { by: "human:test", at: "2026-12-10T00:00:00Z" } ]
confirmed_slots: [source-inventory]
derived_from: [../cases/c1.md, ../cases/c2.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| source-inventory | artifact | — | 源码 | 清单 | 清单要能落到代码位置 | unlocated_items == 0 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
| source-inventory | 清单 | data | inventory/清单.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| source-inventory | c1 | 清单 3 条 |
| source-inventory | c2 | 清单 5 条 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 清单没落点 | 只抄 README | 逐条对账 | 返工 |
`

function tmpLib({ cases = ['c1', 'c2'], blueprint = true, caseStatus = 'confirmed', bpStatus = 'confirmed', top = 0.9 } = {}) {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-proj-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'cases'), { recursive: true })
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  for (const id of cases) fs.writeFileSync(path.join(pack, 'cases', `${id}.md`), CASE('legacy', id, caseStatus))
  if (blueprint) fs.writeFileSync(path.join(pack, 'blueprints', 'legacy.md'), BP('legacy', bpStatus))
  // 填料状态：包外 .scribe/<包>/slot-index.json
  const stateDir = path.join(lib, 'packs', '.scribe', 'demo')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(
    path.join(stateDir, 'slot-index.json'),
    JSON.stringify({
      family: 'legacy',
      slots: { 'legacy/source-inventory': { top_score: top, constraints: top >= 0.2 ? [{ title: 'x', path: 'a', score: top }] : [] } },
    }),
  )
  return { lib, pack }
}

const run = (argv) => spawnSync(process.execPath, [tool, ...argv], { encoding: 'utf8' })

test('new：建项目状态，带上族/包/库根，槽位落在 runs/<日期>-<族>', () => {
  const { lib, pack } = tmpLib()
  const r = run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--name', '试点', '--json'])
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.match(out.slug, /^\d{4}-\d{2}-\d{2}-legacy$/)
  const state = JSON.parse(fs.readFileSync(path.join(out.dir, 'project.json'), 'utf8'))
  assert.equal(state.family, 'legacy')
  assert.equal(state.pack, 'demo')
  assert.equal(state.name, '试点')
  assert.equal(state.lib, lib)
})

test('run：一路推到"填执行结果"这道人闸门前停下，策划文件落进项目目录', () => {
  const { lib, pack } = tmpLib()
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const r = run(['run', '--project', made.dir, '--json'])
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.stage, 'report', '应停在 report（人填数值）')
  const steps = Object.fromEntries(out.steps.map((s) => [s.id, s]))
  assert.equal(steps.cases.status, 'pass')
  assert.equal(steps.blueprint.status, 'pass')
  assert.equal(steps.fill.status, 'pass')
  assert.equal(steps.plan.status, 'pass')
  assert.equal(steps.plan.ran, true, '策划是这一步跑出来的')
  assert.ok(fs.existsSync(path.join(made.dir, 'plan.json')))
  assert.ok(fs.existsSync(path.join(made.dir, 'PLAN.md')))
  assert.ok(fs.existsSync(path.join(made.dir, 'report.json')))
})

test('run：同族案例只有一个 → 停在案例，明说缺几个', () => {
  const { lib, pack } = tmpLib({ cases: ['c1'] })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'cases')
  const step = out.steps.find((s) => s.id === 'cases')
  assert.equal(step.status, 'blocked')
  assert.match(step.need, /补 1 个同族案例/)
})

test('run：没有蓝图 → 先生成骨架，再停在"人填不变量/验收"', () => {
  const { lib, pack } = tmpLib({ blueprint: false })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'blueprint')
  assert.ok(fs.existsSync(path.join(pack, 'blueprints', 'legacy.md')), '骨架要真的落盘')
  const step = out.steps.find((s) => s.id === 'blueprint')
  assert.equal(step.status, 'blocked')
  assert.equal(step.ran, true)
})

test('run：report 填了数值 → 跑验收，check.json 落盘，项目走完', () => {
  const { lib, pack } = tmpLib()
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  run(['run', '--project', made.dir, '--json'])
  const reportFile = path.join(made.dir, 'report.json')
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  for (const s of report.slots) {
    s.values = { unlocated_items: 0 }
    s.provenance = ['test/run.log']
  }
  fs.writeFileSync(reportFile, JSON.stringify(report))
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'done')
  const check = JSON.parse(fs.readFileSync(path.join(made.dir, 'check.json'), 'utf8'))
  assert.equal(check.counts.fail, 0)
})

test('确认闸：案例没确认 → 停在案例，说清去确认谁', () => {
  const { lib, pack } = tmpLib({ caseStatus: 'draft' })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'cases')
  const step = out.steps.find((s) => s.id === 'cases')
  assert.equal(step.status, 'blocked')
  assert.match(step.need, /确认案例/)
})

test('确认闸：蓝图没确认 → 停在蓝图，不许直接开工', () => {
  const { lib, pack } = tmpLib({ bpStatus: 'draft' })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'blueprint')
  const step = out.steps.find((s) => s.id === 'blueprint')
  assert.equal(step.status, 'blocked')
  assert.match(step.need, /确认/)
  assert.match(step.detail, /draft/)
})

test('填料闸：必选槽没料 → 停在找填料，不进策划', () => {
  const { lib, pack } = tmpLib({ top: 0.05 })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'fill')
  const step = out.steps.find((s) => s.id === 'fill')
  assert.equal(step.status, 'blocked')
  assert.match(step.need, /source-inventory/)
  assert.ok(!fs.existsSync(path.join(made.dir, 'plan.json')), '缺口没补上就不该出策划')
})

test('出处闸：report 有数值但没 provenance → 拒绝验收', () => {
  const { lib, pack } = tmpLib()
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  run(['run', '--project', made.dir, '--json'])
  const reportFile = path.join(made.dir, 'report.json')
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  for (const s of report.slots) s.values = { unlocated_items: 0 }
  fs.writeFileSync(reportFile, JSON.stringify(report))
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'report')
  const step = out.steps.find((s) => s.id === 'report')
  assert.equal(step.status, 'blocked')
  assert.match(step.need, /provenance/)
  assert.ok(!fs.existsSync(path.join(made.dir, 'check.json')), '没出处就不许跑验收')
})

test('验收结果过期：报告改过之后，旧的 check.json 不再算通过', async () => {
  const { lib, pack } = tmpLib()
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  run(['run', '--project', made.dir, '--json'])
  const reportFile = path.join(made.dir, 'report.json')
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  for (const s of report.slots) {
    s.values = { unlocated_items: 0 }
    s.provenance = ['test/run.log']
  }
  fs.writeFileSync(reportFile, JSON.stringify(report))
  assert.equal(JSON.parse(run(['run', '--project', made.dir, '--json']).stdout).stage, 'done')

  await new Promise((r) => setTimeout(r, 20))
  const again = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  for (const s of again.slots) s.values = { unlocated_items: 1 }
  fs.writeFileSync(reportFile, JSON.stringify(again))
  const out = JSON.parse(run(['run', '--project', made.dir, '--json']).stdout)
  assert.equal(out.stage, 'check')
  const step = out.steps.find((s) => s.id === 'check')
  assert.equal(step.status, 'fail')
})

test('status 在只读目录也能跑：不加锁、不写回，照常报状态', () => {
  const { lib, pack } = tmpLib()
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const before = fs.readFileSync(path.join(made.dir, 'project.json'), 'utf8')
  fs.chmodSync(made.dir, 0o555)
  try {
    const r = run(['status', '--project', made.dir, '--json'])
    assert.equal(r.status, 0, r.stderr)
    const out = JSON.parse(r.stdout)
    assert.equal(out.ok, true)
    assert.ok(Array.isArray(out.stages) && out.stages.length)
  } finally {
    fs.chmodSync(made.dir, 0o755)
  }
  // 只读时不写回：状态文件一个字都没变
  assert.equal(fs.readFileSync(path.join(made.dir, 'project.json'), 'utf8'), before)
})

test('缺口 → 写补料清单：槽名、失败史抽出的查词、补完怎么继续', () => {
  const { lib, pack } = tmpLib({ top: 0 })
  const made = JSON.parse(run(['new', '--family', 'legacy', '--lib', lib, '--pack', pack, '--json']).stdout)
  const r = run(['status', '--project', made.dir, '--json'])
  const out = JSON.parse(r.stdout)
  const fill = out.stages.find((s) => s.id === 'fill')
  assert.equal(fill.status, 'blocked')
  const list = path.join(made.dir, '补料.md')
  assert.ok(fs.existsSync(list), '缺口时要落一份补料清单')
  const text = fs.readFileSync(list, 'utf8')
  assert.match(text, /source-inventory/)
  assert.match(text, /建议查词/)
  assert.match(text, /补完怎么继续/)
  assert.match(fill.need, /清单见/)
})
