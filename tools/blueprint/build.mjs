#!/usr/bin/env node
// 抽蓝图（确定性部分）。只做机械合并，不做判断：
//   - 同族案例按 role 归并成候选槽
//   - 数值进「取值」表，失败进「失败」表（这两张表是抄的，不是编的）
//   - 不变量/验收/契约留空——这些必须人填（docs/blueprint-layer.md §6.4）
//
// 用法：
//   node tools/blueprint/build.mjs --pack <包目录> --family <族> [--write] [--json]
// 退出码：0 生成 · 1 缺口太多（同族案例 < 2）· 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseCase, validateCase, IMPL_COLUMNS } from '../../src/blueprint/schema.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const write = args.includes('--write')
const pack = path.resolve(argOf('--pack', '.'))
const family = argOf('--family', '')

if (!family) {
  console.error('用法：node build.mjs --pack <包目录> --family <族> [--write] [--json]')
  process.exit(2)
}

const casesDir = path.join(pack, 'cases')
if (!fs.existsSync(casesDir)) {
  console.error(`包里没有 cases/：${pack}`)
  process.exit(2)
}

const cases = []
for (const name of fs.readdirSync(casesDir)) {
  if (!name.endsWith('.md') || name === 'index.md') continue
  const content = fs.readFileSync(path.join(casesDir, name), 'utf8')
  const parsed = parseCase(content, `cases/${name}`)
  if (!parsed.doc) continue
  if (String(parsed.doc.family ?? '').trim() !== family) continue
  const issues = validateCase(parsed, `cases/${name}`)
  const bad = issues.filter((i) => i.level === 'FAIL')
  if (bad.length) {
    for (const b of bad) console.error(`案例不合格 ${name}：${b.code} ${b.message}`)
    process.exit(1)
  }
  cases.push({ name, doc: parsed.doc })
}

if (cases.length < 2) {
  console.error(`E_FAMILY_ONE_CASE：族 ${family} 只有 ${cases.length} 个案例，先补案例`)
  process.exit(1)
}

const base = (name) => name.replace(/\.md$/, '')
// 空单元格保持空：缺口必须看得见（抄成 — 会让人以为已经填了）。
const cell = (v) => String(v ?? '').replace(/\|/g, '／')

// 按 role 归并；槽 id 就是 role（受控词表的一项），出现顺序按第一次出现。
const byRole = new Map()
for (const c of cases) {
  for (const p of Array.isArray(c.doc.parts) ? c.doc.parts : []) {
    const role = String(p.role ?? '').trim()
    if (!role) continue
    if (!byRole.has(role)) byRole.set(role, { role, kind: 'artifact', cases: new Set(), parts: [] })
    const slot = byRole.get(role)
    slot.cases.add(base(c.name))
    slot.parts.push({ case: base(c.name), part: p })
    const impl = p.impl && typeof p.impl === 'object' ? p.impl : {}
    if (impl.agent) slot.kind = 'step'
    else if (impl.human) slot.kind = 'role'
  }
}

// 实现件：案例的 parts[].implements 原样抄进来。没有就空着——
// 空着的槽就是"还没落到文件/接口"的槽，validate 会给 WARN（draft）或 FAIL（confirmed）。
const impls = []
for (const [role, slot] of byRole) {
  for (const { case: caseName, part } of slot.parts) {
    for (const im of Array.isArray(part.implements) ? part.implements : []) {
      impls.push([role, im.item ?? im.at ?? '', im.kind ?? '', im.at ?? '', im.contract ?? '', im.swap ?? ''])
    }
  }
}

const values = []
const failures = []
const seenFailures = new Set()
for (const [role, slot] of byRole) {
  for (const { case: caseName, part } of slot.parts) {
    const numbers = part.numbers && typeof part.numbers === 'object' ? part.numbers : null
    if (numbers && Object.keys(numbers).length) {
      const v = Object.entries(numbers)
        .map(([k, x]) => `${k}=${x}`)
        .join('；')
      values.push([role, caseName, v])
    }
  }
}
for (const c of cases) {
  for (const f of Array.isArray(c.doc.failures) ? c.doc.failures : []) {
    const where = String(f.where ?? '').trim()
    // 失败的落点可能是 part id；能对上 role 就挂槽，对不上就挂全局（—）。
    const owner = [...byRole.values()].find((s) => s.parts.some((p) => p.part.id === where))
    const line = [owner ? owner.role : '—', f.symptom, f.cause, f.detection, f.cost]
    // 同一失败在多个案例里重复出现时只留一行：失败表没有案例列，重复没有信息量。
    if (!seenFailures.has(line.join('\u0000'))) {
      seenFailures.add(line.join('\u0000'))
      failures.push(line)
    }
  }
}

const mix = {}
for (const c of cases) {
  const kind = String(c.doc.source?.kind ?? 'unknown')
  mix[kind] = (mix[kind] ?? 0) + 1
}
const roles = [...byRole.keys()]

const row = (cells) => `| ${cells.map(cell).join(' | ')} |`
const md = [
  '---',
  'type: Blueprint',
  `title: ${family}`,
  `family: ${family}`,
  `status: draft`,
  `derived_from: [${cases.map((c) => `../cases/${c.name}`).join(', ')}]`,
  `evidence_mix: ${JSON.stringify(mix)}`,
  `roles: [${roles.join(', ')}]`,
  '---',
  '',
  '## 槽（骨架）',
  '',
  row(['槽', '类型', '依赖', '输入', '输出', '不变量', '验收', '变体']),
  '|---|---|---|---|---|---|---|---|',
  ...[...byRole.values()].map((s) => row([s.role, s.kind, '—', '', '', '', '', '必选'])),
  '',
  '## 实现（件）',
  '',
  row(IMPL_COLUMNS),
  '|---|---|---|---|---|---|',
  ...impls.map(row),
  '',
  '## 取值（分叉记录）',
  '',
  row(['槽', '案例', '值']),
  '|---|---|---|',
  ...values.map(row),
  '',
  '## 失败（事故记录）',
  '',
  row(['槽', '症状', '原因', '怎么发现', '代价']),
  '|---|---|---|---|---|',
  ...failures.map(row),
  '',
  '',
  '<!-- 不变量/验收/契约是空的：必须人填。填完跑 blueprint lint。 -->',
].join('\n')

const gaps = [...byRole.values()]
  .filter((s) => true)
  .map((s) => `${s.role}：缺输入/输出/不变量/验收（${s.cases.size} 个案例支撑）`)
const slotsWithoutImpl = [...byRole.keys()].filter((role) => !impls.some((r) => r[0] === role))
if (slotsWithoutImpl.length) gaps.push(`缺实现件（只有骨架，不能 confirmed）：${slotsWithoutImpl.join('、')}`)

if (json) {
  console.log(JSON.stringify({ ok: true, family, slots: roles.length, cases: cases.length, gaps, text: md }))
} else if (write) {
  const dir = path.join(pack, 'blueprints')
  const dest = path.join(dir, `${family}.md`)
  // 已有蓝图默认不覆盖：build 产出的是草稿，人补过的文件被草稿盖掉是不可逆的事故。
  if (fs.existsSync(dest) && !args.includes('--force')) {
    console.error(`蓝图已存在：${dest}（要覆盖加 --force）`)
    process.exit(1)
  }
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(dest, md)
  console.log(`已写出草稿：${dest}`)
  console.log(`槽 ${roles.length} 个 · 案例 ${cases.length} 个 · 缺口 ${gaps.length} 个（人填不变量与契约）`)
} else {
  console.log(md)
}
