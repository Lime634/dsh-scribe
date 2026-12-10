#!/usr/bin/env node
// 蓝图与案例的格式闸（随插件安装）。实现在 src/blueprint/schema.js，
// `blueprint lint` 与后续 build/fill/check 共用同一份校验。
//
// 用法：
//   node <插件目录>/tools/blueprint/lint.mjs [<包目录>] [--json]
// 退出码：0 通过 · 1 有 FAIL · 2 用法或读取错误

import fs from 'node:fs'
import path from 'node:path'
import {
  parseCase,
  validateCase,
  parseBlueprint,
  validateBlueprint,
  validateFamily,
} from '../../src/blueprint/schema.js'

const args = process.argv.slice(2)
const json = args.includes('--json')
const target = path.resolve(args.find((a) => !a.startsWith('--')) ?? '.')

function walk(dir, base = '') {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${d.name}` : d.name
    if (d.isDirectory()) {
      if (d.name === '.git' || d.name === 'node_modules') continue
      out.push(...walk(path.join(dir, d.name), rel))
    } else if (d.name.endsWith('.md') && d.name !== 'index.md' && d.name !== 'log.md') {
      out.push(rel)
    }
  }
  return out
}

function lintPack(root) {
  const findings = []
  const rel = (p) => p.split(path.sep).join('/')

  // 状态目录在包里是既有红线：整个包交付时会把它一起带走。
  if (fs.existsSync(path.join(root, '.scribe'))) {
    findings.push({
      level: 'FAIL',
      code: 'E_STATE_IN_BUNDLE',
      file: '.scribe',
      message: '本地状态目录在包里：应放到包外 <父目录>/.scribe/<包名>/',
    })
  }

  const casesDir = path.join(root, 'cases')
  const bpDir = path.join(root, 'blueprints')
  const caseFiles = walk(casesDir).map((f) => `cases/${f}`)
  const bpFiles = walk(bpDir).map((f) => `blueprints/${f}`)

  const cases = []
  for (const file of caseFiles) {
    const full = path.join(root, file)
    const content = fs.readFileSync(full, 'utf8')
    const parsed = parseCase(content, file)
    const issues = [...parsed.issues, ...validateCase(parsed, file)]
    findings.push(...issues)
    if (parsed.doc) cases.push({ file, doc: parsed.doc })
  }

  const families = []
  for (const file of bpFiles) {
    const full = path.join(root, file)
    const content = fs.readFileSync(full, 'utf8')
    const parsed = parseBlueprint(content, file)
    parsed.file = file
    findings.push(...parsed.issues, ...validateBlueprint(parsed, file))
    findings.push(...validateFamily({ blueprint: parsed, cases }))
    const family = String(parsed.doc?.family ?? '').trim()
    if (family) families.push({ family, file })
  }

  return {
    findings,
    families,
    stats: { cases: caseFiles.length, blueprints: bpFiles.length },
  }
}

function packsUnder(dir) {
  const subdirs = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .filter((x) => x.isDirectory() && !x.name.startsWith('.'))
      .map((x) => path.join(d, x.name))

  if (fs.existsSync(path.join(dir, 'index.md'))) return [dir]

  const maybe = path.join(dir, 'packs')
  if (fs.existsSync(maybe)) return subdirs(maybe)

  // 没有 index.md：可能是若干包的父目录（如 <lib>/packs），子目录带 index.md 才是包
  const subs = subdirs(dir).filter((p) => fs.existsSync(path.join(p, 'index.md')))
  if (subs.length) return subs

  // 单包但缺 index.md：交给 lintPack 报 E_INDEX_MISSING
  return [dir]
}

const packs = packsUnder(target)
if (packs.length === 0 || !packs.some((p) => fs.existsSync(p))) {
  console.error(`找不到包目录：${target}`)
  process.exit(2)
}

const all = []
const stats = { cases: 0, blueprints: 0 }
const familyHomes = []
for (const pack of packs) {
  if (!fs.existsSync(path.join(pack, 'index.md')) && packs.length > 1) continue
  const r = lintPack(pack)
  const prefix = packs.length > 1 ? `${path.basename(pack)}/` : ''
  all.push(...r.findings.map((f) => ({ ...f, file: prefix + f.file })))
  stats.cases += r.stats.cases
  stats.blueprints += r.stats.blueprints
  // family 是包内分组键，不是全局 ID：同一个字符串在两个包里就是两个族。
  // 现在没法阻止它发生（两份蓝图各自合法），所以先让它可见——由人判断是撞名还是同一族。
  for (const f of r.families) familyHomes.push({ ...f, pack: path.basename(pack), file: prefix + f.file })
}

const collision = new Map()
for (const f of familyHomes) {
  const rec = collision.get(f.family) ?? []
  rec.push(f)
  collision.set(f.family, rec)
}
for (const [family, homes] of collision) {
  if (new Set(homes.map((h) => h.pack)).size < 2) continue
  const where = homes.map((h) => `${h.pack}/${h.file.replace(`${h.pack}/`, '')}`).join(' 与 ')
  for (const h of homes) {
    all.push({
      level: 'WARN',
      code: 'W_FAMILY_COLLISION',
      file: h.file,
      message: `族 '${family}' 在多个包里出现：${where}。同一族只该有一份蓝图——迁移案例到一处，或确认是撞名后改名`,
    })
  }
}

// 扫到 0 个案例、0 个蓝图不是"通过"：多半是目标目录给错了（比如指到了蒸馏产出目录）。
// 空扫描报成功会让 agent 以为校验过了——比报错更糟。
if (stats.cases === 0 && stats.blueprints === 0) {
  console.error(`这个目录里没有 cases/ 或 blueprints/：${target}`)
  console.error('指到存案例与蓝图的知识包（或含 packs/ 的库根），不要指到会话产出目录。')
  process.exit(2)
}

const fails = all.filter((f) => f.level === 'FAIL').length
const warns = all.filter((f) => f.level === 'WARN').length
const ok = fails === 0

if (json) {
  console.log(JSON.stringify({ ok, findings: all, stats: { ...stats, fail: fails, warn: warns } }))
} else if (!all.length) {
  console.log(`通过：${stats.cases} 个案例、${stats.blueprints} 个蓝图，没有发现问题。`)
} else {
  for (const f of all) console.log(`${f.level === 'FAIL' ? 'FAIL' : 'WARN'}  ${f.code}  ${f.file}  ${f.message}`)
  console.log(`\n${fails} FAIL · ${warns} WARN · ${stats.cases} 案例 · ${stats.blueprints} 蓝图`)
}

process.exit(ok ? 0 : 1)
