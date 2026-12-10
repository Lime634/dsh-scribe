import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const fill = path.join(here, '..', 'tools', 'blueprint', 'fill.mjs')

const BP = (family, slot) => `---
type: Blueprint
title: ${family}
family: ${family}
status: draft
derived_from: [../cases/a.md, ../cases/b.md]
evidence_mix: { paper: 2 }
roles: [${slot}]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| ${slot} | artifact | — | 源码 | 清单 | 能落到位置 | n == 0 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
| ${slot} | 清单 | data | inventory/a.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| ${slot} | a | 3 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| ${slot} | 没落点 | 只抄 README | 逐条对账 | 返工 |
`

test('fill 写 slot-index 时按族合并：填第二族不会抹掉第一族', () => {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-fill-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'blueprints'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'index.md'), '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n')
  fs.writeFileSync(path.join(pack, 'blueprints', 'f1.md'), BP('f1', 'slot-a'))
  fs.writeFileSync(path.join(pack, 'blueprints', 'f2.md'), BP('f2', 'slot-b'))

  for (const family of ['f1', 'f2']) {
    const r = spawnSync(process.execPath, [fill, '--pack', pack, '--family', family, '--lib', lib, '--write'], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
  }

  const st = JSON.parse(fs.readFileSync(path.join(lib, 'packs', '.scribe', 'demo', 'slot-index.json'), 'utf8'))
  assert.ok(st.slots['f1/slot-a'], 'f1 的填料还在')
  assert.ok(st.slots['f2/slot-b'], 'f2 的填料也在')
})
