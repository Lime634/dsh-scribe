import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { scanBlueprints } from '../src/blueprints.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const lintTool = path.join(here, '..', 'tools', 'blueprint', 'lint.mjs')

// family 是包内分组键，不是全局 ID：同一个族名可以在两个包里各写一份，两份都合法。
// 这里只保证"撞名会被人看见"，不替人裁决该合并还是改名。
const bp = (family) => `---
type: Blueprint
title: 族 ${family}
family: ${family}
roles: [a]
derived_from: [../cases/c1.md, ../cases/c2.md]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| a | artifact | — | 源码 | 清单 | 清单能落到代码位置 | unlocated_items == 0 | 必选 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| a | c1 | 只有声明没有动作 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| a | 假绿 | 吞异常 | 审计 | 返工 |
`

function tmpLib(shape) {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-collide-'))
  for (const [pack, families] of Object.entries(shape)) {
    fs.mkdirSync(path.join(lib, 'packs', pack, 'blueprints'), { recursive: true })
    fs.writeFileSync(path.join(lib, 'packs', pack, 'index.md'), `---\ntitle: ${pack}\nokf_version: "0.3"\n---\n\n# ${pack}\n`)
    for (const family of families) {
      fs.writeFileSync(path.join(lib, 'packs', pack, 'blueprints', `${family}.md`), bp(family))
    }
  }
  return lib
}

test('lint：两个包写同一个族名 → W_FAMILY_COLLISION，两边都点名对方', () => {
  const lib = tmpLib({ alpha: ['legacy'], beta: ['legacy'] })
  const r = spawnSync(process.execPath, [lintTool, path.join(lib, 'packs'), '--json'], { encoding: 'utf8' })
  const out = JSON.parse(r.stdout)
  const warn = out.findings.filter((f) => f.code === 'W_FAMILY_COLLISION')
  assert.equal(warn.length, 2, '两条，一条落在一个文件上')
  assert.ok(warn.every((f) => f.level === 'WARN'), '撞名不是格式错误，不该 FAIL')
  assert.ok(warn[0].message.includes('alpha') && warn[0].message.includes('beta'))
})

test('lint：族名不同 → 不报撞名', () => {
  const lib = tmpLib({ alpha: ['legacy'], beta: ['greenfield'] })
  const r = spawnSync(process.execPath, [lintTool, path.join(lib, 'packs'), '--json'], { encoding: 'utf8' })
  const out = JSON.parse(r.stdout)
  assert.equal(out.findings.filter((f) => f.code === 'W_FAMILY_COLLISION').length, 0)
})

test('scanBlueprints：撞名的族在两边都带上对方的包名，界面才画得出"与谁同名"', () => {
  const lib = tmpLib({ alpha: ['legacy'], beta: ['legacy'] })
  const r = scanBlueprints(lib)
  assert.equal(r.stats.families, 2)
  assert.equal(r.stats.collisions, 2)
  const byPack = Object.fromEntries(r.families.map((f) => [f.pack, f]))
  assert.deepEqual(byPack.alpha.collides, ['beta'])
  assert.deepEqual(byPack.beta.collides, ['alpha'])
})

test('scanBlueprints：不撞名时 collides 是空数组，不是 undefined', () => {
  const lib = tmpLib({ alpha: ['legacy'] })
  const r = scanBlueprints(lib)
  assert.deepEqual(r.families[0].collides, [])
  assert.equal(r.stats.collisions, 0)
})
