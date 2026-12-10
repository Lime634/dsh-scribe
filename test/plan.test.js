import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const planTool = path.join(here, '..', 'tools', 'blueprint', 'plan.mjs')
const checkTool = path.join(here, '..', 'tools', 'blueprint', 'check.mjs')

const BP = `---
type: Blueprint
title: 测试族
family: demo-family
roles: [a, b]
derived_from: [../cases/c1.md, ../cases/c2.md]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| a | artifact | — | 源码 | 清单 | 清单能落到代码位置 | unlocated_items == 0 | 必选 |
| b | role | a | 清单 | 结论 | 结论必须带数字 | stable_without_prerelease == 0 | 必选 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| a | c1 | 清单 3 条 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| a | 假绿 | 吞异常 | 审计 | 返工 |
`

function tmpLib() {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-plan-'))
  fs.mkdirSync(path.join(lib, 'packs', 'demo', 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(lib, 'packs', 'demo', 'index.md'), '# demo\n')
  // 材料路径必须真的打得开：策划只收有出处的候选
  fs.mkdirSync(path.join(lib, 'packs', 'x', 'constraints'), { recursive: true })
  fs.mkdirSync(path.join(lib, 'packs', 'x', 'facts'), { recursive: true })
  fs.writeFileSync(path.join(lib, 'packs', 'x', 'constraints', 'y.md'), '# y\n')
  fs.writeFileSync(path.join(lib, 'packs', 'x', 'facts', 'z.md'), '# z\n')
  fs.writeFileSync(path.join(lib, 'packs', 'demo', 'blueprints', 'f.md'), BP)
  const stateDir = path.join(lib, 'packs', '.scribe', 'demo')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(
    path.join(stateDir, 'slot-index.json'),
    JSON.stringify({
      family: 'demo-family',
      slots: {
        'demo-family/a': {
          top_score: 0.9,
          constraints: [{ title: '相关约束', path: 'x/constraints/y.md', score: 0.9 }],
          // 0.3 那条是撞词：留在 slot-index 里，但不许写进策划书当"材料"
          facts: [{ title: '噪声', path: 'x/facts/z.md', score: 0.3 }],
        },
      },
    }),
  )
  return lib
}

test('plan：解构成槽、按依赖排序、材料只收分数够的、报告留空', () => {
  const lib = tmpLib()
  const out = path.join(lib, 'runs', 'r1')
  const r = spawnSync(process.execPath, [planTool, '--blueprint', path.join(lib, 'packs', 'demo', 'blueprints', 'f.md'), '--out', out, '--name', '测试项目'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const plan = JSON.parse(fs.readFileSync(path.join(out, 'plan.json'), 'utf8'))
  assert.equal(plan.name, '测试项目')
  assert.deepEqual(plan.order, ['a', 'b'], '依赖在前')
  assert.equal(plan.gates, 2)
  assert.equal(plan.slots[0].artifact, '01-a.md')

  // 材料：0.9 收，0.3 不收，但要报个数——不假装它不存在
  assert.equal(plan.slots[0].materials.length, 1)
  assert.equal(plan.slots[0].materials[0].title, '相关约束')
  assert.equal(plan.slots[0].weak, 1)
  assert.equal(plan.slots[1].materials.length, 0)

  // 失败史按槽归位
  assert.equal(plan.slots[0].failures[0].symptom, '假绿')

  // 报告是空骨架：不许预填任何数值
  const report = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'))
  assert.deepEqual(report.slots.map((s) => s.values), [{}, {}])

  // 策划书是能读的，三节都在
  const md = fs.readFileSync(path.join(out, 'PLAN.md'), 'utf8')
  assert.match(md, /## 一、解构/)
  assert.match(md, /## 二、设计/)
  assert.match(md, /## 三、策划/)
  assert.match(md, /unlocated_items == 0/)
})
