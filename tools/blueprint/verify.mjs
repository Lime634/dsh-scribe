#!/usr/bin/env node
// 对账：把"能不能签"变成可数的东西，不调模型。
//
// 为什么单独一个工具：确认（confirm）是签字，签字前总得有人核。人能核，AI 也能核——
// 但只限于"能机器判定"的部分：
//   描述里的数字在正文有没有出处、失败点是不是真部件、槽角色是不是真槽、
//   验收式是不是能算的写法、脚注能不能落到 source、结构有没有被序列化写坏。
// 判断类的事（这类项目值不值得学、骨架该不该长这样）机器核不了，只能人签。
//
// 用法：
//   node tools/blueprint/verify.mjs --root <包> --case cases/x.md [--json] [--write 路径]
//   node tools/blueprint/verify.mjs --root <包> --family legacy-modernization [--json] [--write 路径]
// 退出码：0 全过 · 1 有对不上的 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { parseCase, validateCase, parseBlueprint, validateBlueprint, looksLikeCriterion, criterionBadPart, IMPL_KINDS } from '../../src/blueprint/schema.js'
import { parseYaml } from '../../src/yaml.js'
import { splitDocument } from '../../src/text.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const root = path.resolve(argOf('--root', '.'))
const caseArg = argOf('--case', '')
const family = argOf('--family', '')
const writeTo = argOf('--write', '')

// 被 confirm.mjs import 时不能按 CLI 跑：参数是别人的。
const isCli = import.meta.url === pathToFileURL(process.argv[1]).href
if (isCli && !caseArg && !family) {
  console.error('用法：verify.mjs --root <包> (--case <文件> | --family <族>) [--json] [--write <路径>]')
  process.exit(2)
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

// 数字归一：1,234 → 1234，50.29 → 50.29。只在"同一个数换个写法"这件事上放宽。
function normNumber(s) {
  return String(s).replace(/,/g, '')
}

function numbersOf(text) {
  return [...String(text ?? '').matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => normNumber(m[0]))
}

function hasNumber(text, n) {
  const hay = normNumber(text)
  if (hay.includes(n)) return true
  const v = Number(n)
  if (!Number.isFinite(v)) return false
  // 0.70 与 70% 是同一个数
  if (v > 0 && v < 1) {
    const pct = Number((v * 100).toFixed(2))
    if (hay.includes(`${pct}%`) || hay.includes(`${pct} %`)) return true
  }
  // 832378 行 与 83.2 万行 是同一个数：按 万 换一种写法再找一次
  if (v >= 10000) {
    for (const d of [1, 2, 0]) {
      const wan = (v / 10000).toFixed(d).replace(/0+$/, '').replace(/\.$/, '')
      if (hay.includes(`${wan} 万`) || hay.includes(`${wan}万`)) return true
    }
  }
  return false
}

function readCase(file) {
  const content = fs.readFileSync(file, 'utf8')
  const parsed = parseCase(content, file)
  return { content, parsed }
}

// 案例对账：返回逐项结果。ok = 全部硬项通过。
export function verifyCase(file, blueprint) {
  const { content, parsed } = readCase(file)
  const doc = parsed.doc ?? {}
  const body = parsed.body ?? ''
  const rel = path.relative(root, file).split(path.sep).join('/')
  const checks = []
  const add = (id, ok, detail, hard = true) => checks.push({ id, ok, detail, hard })

  const schemaFails = [...parsed.issues, ...validateCase(parsed, rel)].filter((f) => f.level === 'FAIL')
  add('结构', schemaFails.length === 0, schemaFails.length ? schemaFails.map((f) => `${f.code} ${f.message}`).join('；') : '过')

  // 描述里承诺的数字，正文或结构字段里得有出处。只做参考项：
  // 中文习惯会把 "20 年" 写成 "二十余年"、把数字放进 envelope，硬拦会误伤真案例。
  const desc = String(doc.description ?? '')
  const structured = JSON.stringify({ ...doc, description: undefined, body: undefined, verified: undefined })
  const missing = numbersOf(desc).filter((n) => !hasNumber(body, n) && !hasNumber(structured, n))
  add(
    '描述数字有出处',
    missing.length === 0,
    missing.length ? `正文和结构字段里都没找到：${[...new Set(missing)].join('、')}` : '过',
    false,
  )

  // checks[].value 是验收时真的要比的数，正文必须写得出它。
  const checksArr = Array.isArray(doc.checks) ? doc.checks : []
  const badValue = checksArr
    .filter((c) => c && c.value != null && String(c.value).trim())
    .filter((c) => !hasNumber(body, normNumber(String(c.value))))
    .map((c) => `${c.claim}=${c.value}`)
  add('验收值有出处', badValue.length === 0, badValue.length ? `正文里找不到：${badValue.join('、')}` : '过')

  // 案例的验收式两种都出现过：`>= 0.70`（阈值）和 `unmapped == 0`（计数）。
  // 两种都可算，别的写法（函数调用、自然语言）就是签了也永远 unknown。
  const CASE_CRIT = /^(>=|<=|==|!=|>|<)\s*-?\d+(?:\.\d+)?$/
  const badCrit = checksArr.filter((c) => {
    const t = String(c?.criterion ?? '').trim()
    return t && !CASE_CRIT.test(t) && !looksLikeCriterion(t)
  })
  add('验收式可计算', badCrit.length === 0, badCrit.length ? badCrit.map((c) => `${c.claim}: ${c.criterion}`).join('；') : '过')

  // 失败点必须落在真部件上，不能指向不存在的阶段。
  const partIds = new Set((Array.isArray(doc.parts) ? doc.parts : []).map((p) => String(p?.id ?? '').trim()))
  const badWhere = (Array.isArray(doc.failures) ? doc.failures : [])
    .map((f) => String(f?.where ?? '').trim())
    .filter((w) => w && !partIds.has(w))
  add('失败点落在真部件', badWhere.length === 0, badWhere.length ? `没有这些部件：${[...new Set(badWhere)].join('、')}` : '过')

  // 部件角色要能被蓝图接住：否则抽槽时这条案例是断的。
  if (blueprint) {
    const slotIds = new Set(blueprint.slotIds)
    const badRole = (Array.isArray(doc.parts) ? doc.parts : [])
      .map((p) => String(p?.role ?? '').trim())
      .filter((r) => r && !slotIds.has(r))
    add('部件角色对得上槽', badRole.length === 0, badRole.length ? `蓝图里没有这些槽：${[...new Set(badRole)].join('、')}` : '过')
  }

  // 脚注要能落到 sources 上：正文引的出处不在 sources 里，就是悬空引用。
  const srcIds = new Set((Array.isArray(doc.sources) ? doc.sources : []).map((s) => String(s?.id ?? '').trim()))
  const footnotes = [...body.matchAll(/\[\^([^\]]+)\]/g)].map((m) => m[1].trim())
  const dangling = footnotes.filter((f) => !srcIds.has(f))
  add('脚注落到出处', dangling.length === 0, dangling.length ? `sources 里没有：${[...new Set(dangling)].join('、')}` : '过')

  // 序列化损坏：字段值变成 "[object Object]" 时结构校验看不出来（implements 不是数组就被当没写）。
  const corrupt = []
  for (const p of Array.isArray(doc.parts) ? doc.parts : []) {
    for (const k of ['impl', 'numbers', 'implements', 'role', 'id']) {
      const v = p?.[k]
      if (typeof v === 'string' && v.includes('[object Object]')) corrupt.push(`${p?.id ?? '?'}.${k}`)
      if (k === 'implements' && v != null && !Array.isArray(v)) corrupt.push(`${p?.id ?? '?'}.implements 不是数组`)
    }
  }
  // implements 里的条目如果还在，形态必须是受控词表里的
  for (const p of Array.isArray(doc.parts) ? doc.parts : []) {
    for (const im of Array.isArray(p?.implements) ? p.implements : []) {
      if (!IMPL_KINDS.includes(String(im?.kind ?? '').trim())) corrupt.push(`${p.id}.implements.kind='${im?.kind}'`)
      if (!/(→|->)/.test(String(im?.contract ?? ''))) corrupt.push(`${p.id}.implements.contract 不是「收 → 给」`)
    }
  }
  add('结构没有被写坏', corrupt.length === 0, corrupt.length ? corrupt.join('；') : '过')

  const ok = checks.filter((c) => c.hard !== false).every((c) => c.ok)
  return { kind: 'case', file: rel, family: String(doc.family ?? '').trim(), ok, sha256: sha256(content), checks }
}

// 蓝图对账：只核"结构自洽 + 与同族案例对应"这类能算的，核不了骨架该不该长这样。
export function verifyBlueprint(file, cases) {
  const content = fs.readFileSync(file, 'utf8')
  const parsed = parseBlueprint(content, file)
  const rel = path.relative(root, file).split(path.sep).join('/')
  const checks = []
  const add = (id, ok, detail, hard = true) => checks.push({ id, ok, detail, hard })

  const schemaFails = [...parsed.issues, ...validateBlueprint(parsed, rel)].filter((f) => f.level === 'FAIL')
  add('结构', schemaFails.length === 0, schemaFails.length ? schemaFails.map((f) => `${f.code} ${f.message}`).join('；') : '过')

  const slots = parsed.tables.slots?.rows ?? []
  const impls = parsed.tables.impl?.rows ?? []
  const slotIds = slots.map((r) => String(r.cells[0] ?? '').trim()).filter(Boolean)
  const covered = new Set(impls.map((r) => String(r.cells[0] ?? '').trim()))
  const noImpl = slotIds.filter((s) => !covered.has(s))
  add('每槽有件', noImpl.length === 0, noImpl.length ? `没有实现件的槽：${noImpl.join('、')}` : '过')

  // 验收式全要能算，否则 fill/check 的"验收门"是装饰。
  const badCrit = slots
    .map((r) => ({ slot: String(r.cells[0] ?? '').trim(), crit: String(r.cells[6] ?? '').trim() }))
    .filter((x) => x.crit && criterionBadPart(x.crit) !== null)
  add('验收式可计算', badCrit.length === 0, badCrit.length ? badCrit.map((x) => `${x.slot}: ${x.crit}`).join('；') : '过')

  // 取值表里的槽、失败表里的槽，必须是骨架里真有的槽。
  const ghost = [...(parsed.tables.values?.rows ?? []), ...(parsed.tables.failures?.rows ?? [])]
    .map((r) => String(r.cells[0] ?? '').trim())
    .filter((s) => s && !slotIds.includes(s))
  add('取值/失败不指向空槽', ghost.length === 0, ghost.length ? `骨架里没有：${[...new Set(ghost)].join('、')}` : '过')

  // 每个槽都得至少在一条同族案例里出现过，否则就是凭想象加的骨架。
  const roleSeen = new Map()
  for (const c of cases) {
    const roles = (Array.isArray(c.doc?.parts) ? c.doc.parts : []).map((p) => String(p?.role ?? '').trim())
    for (const r of roles) roleSeen.set(r, (roleSeen.get(r) ?? 0) + 1)
  }
  const unsupported = slotIds.filter((s) => !roleSeen.has(s))
  add('每槽有案例支撑', unsupported.length === 0, unsupported.length ? `没有案例用过的槽：${unsupported.join('、')}` : '过')

  const ok = checks.filter((c) => c.hard !== false).every((c) => c.ok)
  return { kind: 'blueprint', file: rel, family: String(parsed.doc?.family ?? '').trim(), ok, sha256: sha256(content), checks }
}

// ── CLI ────────────────────────────────────────────────────────────
function loadBlueprints() {
  const dir = path.join(root, 'blueprints')
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const n of fs.readdirSync(dir)) {
    if (!n.endsWith('.md') || n === 'index.md') continue
    const full = path.join(dir, n)
    const parsed = parseBlueprint(fs.readFileSync(full, 'utf8'), `blueprints/${n}`)
    const slotIds = (parsed.tables.slots?.rows ?? []).map((r) => String(r.cells[0] ?? '').trim()).filter(Boolean)
    out.push({ file: full, parsed, slotIds, family: String(parsed.doc?.family ?? '').trim() })
  }
  return out
}

export function verifyFamily(fam) {
  const casesDir = path.join(root, 'cases')
  const blueprints = loadBlueprints()
  const bp = blueprints.find((b) => b.family === fam) ?? null
  const rows = []
  for (const n of fs.readdirSync(casesDir)) {
    if (!n.endsWith('.md') || n === 'index.md') continue
    const full = path.join(casesDir, n)
    const { parsed } = readCase(full)
    if (String(parsed.doc?.family ?? '').trim() !== fam) continue
    rows.push(verifyCase(full, bp))
  }
  const blueprint = bp ? verifyBlueprint(bp.file, rows.map((r) => ({ doc: readCase(path.join(root, r.file)).parsed.doc }))) : null
  return { family: fam, cases: rows, blueprint, ok: rows.every((r) => r.ok) && (!blueprint || blueprint.ok) }
}

function emit(payload) {
  if (writeTo) {
    fs.mkdirSync(path.dirname(path.resolve(writeTo)), { recursive: true })
    fs.writeFileSync(path.resolve(writeTo), JSON.stringify(payload, null, 2) + '\n')
  }
  if (json) console.log(JSON.stringify(payload))
  else if (payload.kind) {
    console.log(`${payload.ok ? '✓' : '✗'} ${payload.file}${payload.family ? `（${payload.family}）` : ''}`)
    for (const c of payload.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.id}：${c.detail}`)
  } else {
    console.log(`${payload.ok ? '✓' : '✗'} 族 ${payload.family}：${payload.cases.length} 条案例`)
    for (const r of payload.cases) {
      console.log(`  ${r.ok ? '✓' : '✗'} ${r.file}`)
      for (const c of r.checks.filter((x) => !x.ok)) console.log(`      ${c.hard === false ? '·' : '✗'} ${c.id}：${c.detail}`)
    }
    if (payload.blueprint) {
      console.log(`  ${payload.blueprint.ok ? '✓' : '✗'} ${payload.blueprint.file}`)
      for (const c of payload.blueprint.checks.filter((x) => !x.ok)) console.log(`      ✗ ${c.id}：${c.detail}`)
    }
  }
  process.exit(payload.ok ? 0 : 1)
}

if (isCli) {
  if (caseArg) {
    const full = path.resolve(root, caseArg)
    if (!fs.existsSync(full)) {
      console.error(`文件不存在：${full}`)
      process.exit(2)
    }
    emit(verifyCase(full, null))
  } else {
    emit(verifyFamily(family))
  }
}
