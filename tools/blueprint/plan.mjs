#!/usr/bin/env node
// 把一份蓝图变成一份项目的实施策划（只读蓝图与库，不调模型）。
//
// 三件事对应三个阶段：
//   解构 decompose：项目由哪几个槽组成、每槽要交什么、不许违反什么、怎么算过
//   设计 design   ：每槽用库里的哪些材料（来自 slot-index，带分数与出处）、已知在哪坏过
//   策划 plan     ：顺序由依赖决定（拓扑排序），每一步配一道门（验收表达式）
//
// 产出是**计划**，不是执行结果：report.json 是留给执行者填数值的，check.json 初始全 unknown。
// 把 unknown 写成 pass 是最容易犯的谎，所以这里一个数都不编。
//
// 用法：node tools/blueprint/plan.mjs --blueprint <文件> --out <run 目录> [--name 项目名] [--force]
// 退出码：0 成功 · 1 蓝图不合格 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseBlueprint, validateBlueprint } from '../../src/blueprint/schema.js'
import { MATERIAL_MIN } from '../../src/blueprints.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const bpPath = path.resolve(argOf('--blueprint', ''))
const name = argOf('--name', '')
const force = args.includes('--force')
if (!bpPath) {
  console.error('用法：node plan.mjs --blueprint <文件> --out <run 目录> [--name 项目名] [--force]')
  process.exit(2)
}
const packDir = path.dirname(path.dirname(bpPath)) // <pack>/blueprints/x.md → <pack>
const slug = path.basename(packDir)
const out = path.resolve(
  argOf('--out', path.join(path.dirname(path.dirname(packDir)), 'runs', `${new Date().toISOString().slice(0, 10)}-${path.basename(bpPath, '.md')}`)),
)

const parsed = parseBlueprint(fs.readFileSync(bpPath, 'utf8'), path.basename(bpPath))
const issues = [...parsed.issues, ...validateBlueprint(parsed, path.basename(bpPath))]
const bad = issues.filter((i) => i.level === 'FAIL')
if (bad.length) {
  for (const b of bad) console.error(`${b.code}  ${b.message}`)
  console.error(`蓝图不合格（${bad.length} 项），拒绝策划`)
  process.exit(1)
}

// 族的键以蓝图里的 family 为准（文件名可以更短），和 fill.mjs 的 slot-index 键一致。
const family = String(parsed.doc?.family ?? path.basename(bpPath, '.md')).trim()

// 填料：和面板/fill.mjs 读同一个状态文件。没有就是没有。
const stateFile = path.join(path.dirname(packDir), '.scribe', slug, 'slot-index.json')
let fill = {}
try {
  fill = JSON.parse(fs.readFileSync(stateFile, 'utf8')).slots ?? {}
} catch {
  fill = {}
}

const slots = (parsed.tables.slots?.rows ?? []).map((r) => {
  const c = r.cells
  const id = String(c[0] ?? '')
  const deps = String(c[2] ?? '').trim()
  const state = fill[`${family}/${id}`] ?? {}
  // 只有分数够的候选才配叫"材料"：0.3 分那种是撞了词，写进策划书就是拿噪声充数。
  // 低分的仍留在 slot-index 里，这里只报个数。
  const all = ['constraints', 'procedures', 'decisions', 'facts']
    .flatMap((k) => (Array.isArray(state[k]) ? state[k].map((x) => ({ ...x, kind: k.slice(0, -1) })) : []))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  // 出处必须真的打得开：停用/删除包后，旧 slot-index 里可能还躺着已经不在的路径。
  const libRoot = path.dirname(path.dirname(packDir))
  const strong = all.filter((m) => (m.score ?? 0) >= MATERIAL_MIN)
  const materials = strong.filter((m) => fs.existsSync(path.join(libRoot, 'packs', String(m.path ?? '')))).slice(0, 3)
  const stale = strong.length - strong.filter((m) => fs.existsSync(path.join(libRoot, 'packs', String(m.path ?? '')))).length
  const weak = all.length - materials.length - stale
  const failures = (parsed.tables.failures?.rows ?? [])
    .filter((row) => String(row.cells[0]) === id)
    .map((row) => ({ symptom: String(row.cells[1] ?? ''), cause: String(row.cells[2] ?? ''), price: String(row.cells[4] ?? '') }))
  return {
    id,
    kind: String(c[1] ?? ''),
    variant: String(c[7] ?? ''),
    requires: deps.replace(/!/g, '').split(',').map((s) => s.trim()).filter(Boolean),
    excludes: (deps.match(/![^\s,]+/g) ?? []).map((s) => s.slice(1)),
    rawDeps: deps,
    inputs: String(c[3] ?? ''),
    outputs: String(c[4] ?? ''),
    invariants: String(c[5] ?? '').split(/[；;]/).map((s) => s.trim()).filter(Boolean),
    acceptance: String(c[6] ?? ''),
    materials,
    weak,
    stale,
    failures,
  }
})

// 拓扑排序：依赖在前；同层保持蓝图里的书写顺序（人写的顺序本身有信息）
const byId = new Map(slots.map((s) => [s.id, s]))
const order = []
const mark = new Map()
const visit = (s, trail) => {
  if (mark.get(s.id) === 'done') return
  if (mark.get(s.id) === 'open') {
    console.error(`槽依赖成环：${[...trail, s.id].join(' → ')}`)
    process.exit(1)
  }
  mark.set(s.id, 'open')
  for (const dep of s.requires) if (byId.has(dep)) visit(byId.get(dep), [...trail, s.id])
  mark.set(s.id, 'done')
  order.push(s.id)
}
for (const s of slots) visit(s, [])

const ordered = order.map((id, i) => ({ ...byId.get(id), order: i + 1, artifact: `${String(i + 1).padStart(2, '0')}-${id}.md` }))
const plan = {
  version: 1,
  name: name || String(parsed.doc?.title ?? family),
  slug,
  family,
  blueprint: bpPath,
  created_at: new Date().toISOString(),
  order,
  gates: ordered.length,
  slots: ordered,
}

// 人读的策划书：三节 = 三个阶段
const esc = (v) => String(v ?? '').replace(/\|/g, '\\|')
const md = []
md.push(`# ${plan.name} · 实施策划`, '')
md.push(`> 由 \`blueprints/${family}.md\` 生成（${plan.slots.length} 槽 / ${plan.gates} 道门）。`)
md.push('> 这是**计划**，不是执行结果：\`report.json\` 里的数值要执行的人填，\`check.json\` 初始全 unknown。', '')
md.push('## 一、解构：项目由这几块组成', '')
md.push('| # | 槽 | 种类 | 依赖 | 要交什么 | 不许违反 | 怎么算过 |')
md.push('|---|---|---|---|---|---|---|')
for (const s of plan.slots) {
  md.push(`| ${s.order} | ${esc(s.id)} | ${esc(s.kind)} | ${esc(s.rawDeps)} | ${esc(s.outputs)} | ${esc(s.invariants.join('；'))} | \`${esc(s.acceptance)}\` |`)
}
md.push('', '## 二、设计：每一块用什么材料', '')
for (const s of plan.slots) {
  md.push(`### ${s.order}. ${s.id}（${s.kind}）`, '')
  md.push(`- 输入：${s.inputs}`)
  md.push(`- 产物：\`${s.artifact}\``)
  md.push(`- 门：\`${s.acceptance}\``)
  if (s.materials.length) {
    md.push('- 库里的材料：')
    for (const m of s.materials) md.push(`  - ${m.title}（${m.kind} · ${m.score ?? '—'}）\`${m.path}\``)
  } else {
    md.push('- 库里的材料：**没有**（要么还没跑 fill，要么库里确实缺这一块）')
  }
  if (s.weak) md.push(`- 另有 ${s.weak} 条候选分数低于 ${MATERIAL_MIN}，属于撞词，没列（留在 slot-index）`)
  if (s.stale) md.push(`- 另有 ${s.stale} 条候选的出处已经不在（停用/删除的包），没列`)
  if (s.failures.length) {
    md.push('- 这一类项目在这里坏过：')
    for (const f of s.failures) md.push(`  - ${f.symptom}（原因：${f.cause}；代价：${f.price || '未记录'}）`)
  }
  md.push('')
}
md.push('## 三、策划：按什么顺序做', '')
for (const s of plan.slots) {
  const why = s.requires.length ? `依赖 ${s.requires.join('、')}` : '无前置'
  md.push(`${s.order}. **${s.id}**（${why}）→ 门：\`${s.acceptance}\``)
}
md.push('', '## 四、验收（三态）', '')
md.push('跑 `check.mjs --blueprint … --report report.json` 之前，每道门都是 unknown。')
md.push('unknown 不是通过；只要有 fail，就不许进入下一步。', '')

const planFile = path.join(out, 'plan.json')
if (fs.existsSync(planFile) && !force) {
  console.error(`已存在：${planFile}（加 --force 覆盖）`)
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(planFile, JSON.stringify(plan, null, 2), 'utf8')
fs.writeFileSync(path.join(out, 'PLAN.md'), md.join('\n'), 'utf8')
// 报告骨架：执行者只填 values，不改结构；没填的键在 check 里自然是 unknown
fs.writeFileSync(
  path.join(out, 'report.json'),
  JSON.stringify(
    {
      blueprint: path.basename(bpPath),
      slots: plan.slots.map((s) => ({ slot: s.id, values: {}, provenance: [] })),
    },
    null,
    2,
  ),
  'utf8',
)
console.log(`策划 → ${out}`)
console.log(`  解构 ${plan.slots.length} 槽 · 策划 ${plan.gates} 道门 · 材料 ${plan.slots.reduce((a, s) => a + s.materials.length, 0)} 条`)
console.log(`  顺序：${order.join(' → ')}`)
