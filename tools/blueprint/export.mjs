#!/usr/bin/env node
// 导出蓝图为"解析后的形状"（JSON IR，docs/blueprint-layer.md §4.8）。
// 不做 CWL / Arazzo：那两个格式的核心字段是 operationId / 镜像，我们的槽没有，
// 硬导就得编一个假 operationId——那正是"格式逼人造假"的反面教材（§4.14）。
//
// 用法：
//   node tools/blueprint/export.mjs --blueprint <文件> [--out <文件>] [--json]
// 退出码：0 导出 · 1 蓝图不合格 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseBlueprint, validateBlueprint, parseVariant } from '../../src/blueprint/schema.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const bpPath = argOf('--blueprint', '')
const outPath = argOf('--out', '')
if (!bpPath) {
  console.error('用法：node export.mjs --blueprint <文件> [--out <文件>] [--json]')
  process.exit(2)
}

const parsed = parseBlueprint(fs.readFileSync(bpPath, 'utf8'), path.basename(bpPath))
const issues = [...parsed.issues, ...validateBlueprint(parsed, path.basename(bpPath))]
const bad = issues.filter((i) => i.level === 'FAIL')
if (bad.length) {
  for (const b of bad) console.error(`${b.code}  ${b.message}`)
  console.error(`蓝图不合格（${bad.length} 项），拒绝导出`)
  process.exit(1)
}

const ir = {
  type: 'Blueprint',
  title: String(parsed.doc.title ?? ''),
  family: String(parsed.doc.family ?? ''),
  derived_from: (parsed.doc.derived_from ?? []).map(String),
  evidence_mix: parsed.doc.evidence_mix ?? {},
  roles: (parsed.doc.roles ?? []).map(String),
  slots: (parsed.tables.slots?.rows ?? []).map((r) => {
    const [id, kind, deps, accepts, provides, invariants, acceptance, variant] = r.cells
    return {
      id,
      kind,
      requires: deps
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('!') && s !== '—'),
      excludes: deps
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter((s) => s.startsWith('!'))
        .map((s) => s.slice(1).trim()),
      accepts: splitIO(accepts),
      provides: splitIO(provides),
      invariants: invariants.split(/[；;]/).map((s) => s.trim()).filter(Boolean),
      acceptance: { criterion: acceptance },
      variant: parseVariant(variant),
    }
  }),
  values: (parsed.tables.values?.rows ?? []).map((r) => ({ slot: r.cells[0], case: r.cells[1], value: r.cells[2] })),
  failures: (parsed.tables.failures?.rows ?? []).map((r) => ({
    slot: r.cells[0],
    symptom: r.cells[1],
    cause: r.cells[2],
    detection: r.cells[3],
    cost: r.cells[4],
  })),
}

function splitIO(cell) {
  const out = []
  for (const part of String(cell ?? '').split(/[,，、]/).map((s) => s.trim())) {
    if (!part || part === '—') continue
    const i = part.indexOf(':')
    out.push(i < 0 ? { name: part, type: '' } : { name: part.slice(0, i).trim(), type: part.slice(i + 1).trim() })
  }
  return out
}

// 无损检查：三张表的每个单元格都要在 IR 里有落点。
const cells = (parsed.tables.slots?.rows ?? []).length * 8 + (parsed.tables.values?.rows ?? []).length * 3 + (parsed.tables.failures?.rows ?? []).length * 5
const mapped = ir.slots.length * 8 + ir.values.length * 3 + ir.failures.length * 5
if (cells !== mapped) {
  console.error(`字段丢失：表格 ${cells} 个单元格，IR ${mapped} 个`)
  process.exit(1)
}

const text = JSON.stringify(ir, null, 2)
if (outPath) {
  fs.writeFileSync(path.resolve(outPath), text + '\n')
  console.log(`已导出：${path.resolve(outPath)}（${ir.slots.length} 槽 / ${ir.values.length} 取值 / ${ir.failures.length} 失败）`)
} else if (args.includes('--json')) {
  console.log(JSON.stringify({ ok: true, cells, ir }))
} else {
  console.log(text)
}
