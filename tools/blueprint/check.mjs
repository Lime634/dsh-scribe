#!/usr/bin/env node
// 验收闸（只读，不调模型）。
//   node tools/blueprint/check.mjs --blueprint <文件> --report <填充报告.json> [--json]
//
// 结果三态：pass / fail / unknown。
// unknown 是正常结果之一（没数据、人工检查、表达式超出子集），**绝不折成 pass**。
// 退出码：0 没有 fail · 1 有 fail · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseBlueprint, validateBlueprint, validateFillReport, looksLikeCriterion } from '../../src/blueprint/schema.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const bpPath = argOf('--blueprint', '')
const reportPath = argOf('--report', '')

if (!bpPath) {
  console.error('用法：node check.mjs --blueprint <文件> [--report <填充报告.json>] [--json]')
  process.exit(2)
}

const parsed = parseBlueprint(fs.readFileSync(bpPath, 'utf8'), path.basename(bpPath))
const issues = [...parsed.issues, ...validateBlueprint(parsed, path.basename(bpPath))]
const bad = issues.filter((i) => i.level === 'FAIL')
if (bad.length) {
  for (const b of bad) console.error(`${b.code}  ${b.message}`)
  console.error(`蓝图不合格（${bad.length} 项），拒绝验收`)
  process.exit(1)
}

const slots = (parsed.tables.slots?.rows ?? []).map((r) => ({
  id: r.cells[0],
  criterion: String(r.cells[6] ?? '').trim(),
}))

let report = { slots: [] }
if (reportPath) {
  report = JSON.parse(fs.readFileSync(path.resolve(reportPath), 'utf8'))
  const reportIssues = validateFillReport(report, new Set(slots.map((s) => s.id)), path.basename(reportPath))
  const blocking = reportIssues.filter((i) => i.level === 'FAIL')
  if (blocking.length) {
    for (const b of blocking) console.error(`${b.code}  ${b.message}`)
    console.error('填充报告不合格，拒绝验收')
    process.exit(1)
  }
}

const values = new Map()
for (const s of report.slots ?? []) {
  if (s?.slot && s.values && typeof s.values === 'object') values.set(s.slot, s.values)
}

// CEL 子集：只认「标识符 比较符 数字」。其余一律 unknown——宁可不知道，不可猜。
const CMP = /^([A-Za-z_][\w.]*)\s*(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/

function evaluateOne(slot, criterion) {
  if (criterion.startsWith('no-check:') || criterion.startsWith('no-check：')) {
    const why = criterion.slice(9).trim()
    return { state: 'unknown', why: why ? `人工检查：${why}` : '人工检查' }
  }
  if (!looksLikeCriterion(criterion)) return { state: 'unknown', why: '不是可求值的判据' }
  const m = criterion.match(CMP)
  if (!m) return { state: 'unknown', why: '表达式超出 CEL 子集（需要函数或集合）' }
  const [, name, op, num] = m
  const vals = values.get(slot)
  if (!vals || !(name in vals)) return { state: 'unknown', why: `报告里没有 ${name} 的值` }
  const have = Number(vals[name])
  if (!Number.isFinite(have)) return { state: 'unknown', why: `${name} 不是数字：${vals[name]}` }
  const want = Number(num)
  const ok =
    op === '>=' ? have >= want : op === '<=' ? have <= want : op === '>' ? have > want : op === '<' ? have < want : op === '==' ? have === want : have !== want
  return { state: ok ? 'pass' : 'fail', why: `${name}=${have} ${op} ${want}` }
}

// 一个单元格可以写多条判据（分号分隔），按"全部满足"聚合。
// 任何一条 fail 就 fail；有 unknown 没 fail 就 unknown——宁可不知道，不可猜。
function evaluate(slot, criterion) {
  const text = String(criterion ?? '').trim()
  if (!text) return { state: 'unknown', why: '验收列为空' }
  if (text.startsWith('no-check:') || text.startsWith('no-check：')) return evaluateOne(slot, text)
  const parts = text.split(/[；;]/).map((s) => s.trim()).filter(Boolean)
  if (parts.length === 1) return evaluateOne(slot, parts[0])
  const results = parts.map((p) => ({ part: p, ...evaluateOne(slot, p) }))
  const failed = results.find((r) => r.state === 'fail')
  if (failed) return { state: 'fail', why: `${failed.part} → ${failed.why}` }
  const unknown = results.find((r) => r.state === 'unknown')
  if (unknown) return { state: 'unknown', why: `${unknown.part} → ${unknown.why}` }
  return { state: 'pass', why: results.map((r) => r.why).join('；') }
}

const results = slots.map((s) => ({ slot: s.id, criterion: s.criterion, ...evaluate(s.id, s.criterion) }))
const counts = { pass: 0, fail: 0, unknown: 0 }
for (const r of results) counts[r.state]++

if (json) {
  console.log(JSON.stringify({ ok: counts.fail === 0, counts, results }))
} else {
  for (const r of results) {
    console.log(`${r.state.toUpperCase().padEnd(7)} ${r.slot.padEnd(24)} ${r.criterion.padEnd(24)} ${r.why}`)
  }
  console.log(`\npass ${counts.pass} · fail ${counts.fail} · unknown ${counts.unknown}`)
}
process.exit(counts.fail === 0 ? 0 : 1)
