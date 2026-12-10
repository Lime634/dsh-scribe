#!/usr/bin/env node
// 案例工具：
//   node tools/blueprint/case.mjs <文件> [--kind paper] [--family 族] [--out 路径] [--json]
//
// 两种行为：
//   1. 文件已经是 type: Case → 校验（同 lint，但只看一个文件）。
//   2. 文件是原始材料（pdf 转出的 md、仓库 README、复盘）→ 生成 Case 骨架：
//      只从原文抄可机械确定的东西（标题、URL、引用），parts/failures/checks 留空位。
//      抽取本身由 agent 读原文完成——工具不编造数字，也不调模型。
//
// 退出码：0 通过 · 1 有 FAIL · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseCase, validateCase } from '../../src/blueprint/schema.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const file = args.find((a) => !a.startsWith('--'))
if (!file) {
  console.error('用法：node case.mjs <文件> [--kind paper] [--family 族] [--out 路径] [--json]')
  process.exit(2)
}
const full = path.resolve(file)
if (!fs.existsSync(full)) {
  console.error(`文件不存在：${full}`)
  process.exit(2)
}
const content = fs.readFileSync(full, 'utf8')

function emit(payload) {
  if (json) console.log(JSON.stringify(payload))
  else if (payload.ok === false) {
    for (const f of payload.findings) console.log(`${f.level === 'FAIL' ? 'FAIL' : 'WARN'}  ${f.code}  ${f.message}`)
  } else {
    console.log(payload.text)
  }
}

// ── 已是案例：校验 ─────────────────────────────────────────────────
if (/^---\r?\n[\s\S]*?\btype:\s*Case\b/m.test(content.split(/\r?\n---/)[0] ?? '')) {
  const parsed = parseCase(content, path.basename(full))
  const findings = [...parsed.issues, ...validateCase(parsed, path.basename(full))]
  const ok = !findings.some((f) => f.level === 'FAIL')
  emit({ ok, findings, file: full })
  process.exit(ok ? 0 : 1)
}

// ── 原始材料：生成骨架 ─────────────────────────────────────────────
const kind = argOf('--kind', 'paper')
const family = argOf('--family', 'TODO-family')
const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim()
const firstUrl = body.match(/https?:\/\/[^\s)>"'\]]+/)?.[0] ?? ''
const title = heading || path.basename(full).replace(/\.(md|txt)$/i, '')

const skeleton = `---
type: Case
title: "案例：${title}"
description: "TODO：一句话讲清规模、主要做法、一个数字"
status: draft
family: ${family}
source:
  kind: ${kind}
  resource: ${firstUrl || 'TODO-url'}
  verifiability: public
  retrieved_at: "${new Date().toISOString()}"
sources: [ { id: s1, resource: ${firstUrl || 'TODO-url'}, title: "${title}" } ]
envelope: { TODO: 规模与成本上下界 }
parts:
  - id: TODO-part-id
    role: TODO-role
    impl: { TODO: 实现 }
    numbers: { TODO: 数字 }
failures:
  - where: TODO-part-id
    symptom: TODO 观察到的症状
    cause: TODO 根因
    detection: TODO 怎么发现的
    cost: TODO 代价
checks:
  - claim: TODO 承诺
    criterion: "TODO 判据"
    how: TODO 怎么量
---

TODO：从这里起写人读的摘要，脚注引 sources。

[^s1]: ${firstUrl || 'TODO-url'}
`

const outPath = argOf('--out', '')
if (outPath) {
  const dest = path.resolve(outPath)
  fs.writeFileSync(dest, skeleton)
  emit({ ok: true, text: `已写出骨架：${dest}（TODO 未填完前 lint 会拒绝）` })
} else {
  emit({ ok: true, text: skeleton })
}
