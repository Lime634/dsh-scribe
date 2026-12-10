#!/usr/bin/env node
// 逐槽找填料（只读，不写包，不调模型）。
//   1. 校验蓝图（有 FAIL 就不填：坏蓝图上的填充没有意义）
//   2. 每个槽按（族、槽名、不变量）去包里检索，按类型分到 守卫/步骤/分叉/数值
//   3. 有候选的槽列出出处；没有的进 gaps
//   4. slot-index 落到包外 <lib>/.scribe/<包名>/slot-index.json
//
// 用法：
//   node tools/blueprint/fill.mjs --pack <包目录> --family <族> [--lib <库根>] [--write] [--json]
// 退出码：0 有候选或允许缺口 · 1 蓝图不合格 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { parseBlueprint, validateBlueprint } from '../../src/blueprint/schema.js'
import { collectDocs, buildIndex, search } from '../../src/search.js'
import { tokens } from '../../src/text.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const write = args.includes('--write')
const pack = path.resolve(argOf('--pack', '.'))
const family = argOf('--family', '')
const TOP = Number(argOf('--top', 5))
// 经验下限：低于它的命中多半是词面巧合。不是科学阈值，只是一个"别把噪声报成候选"的闸。
const MIN = Number(argOf('--min', 0.2))

if (!family) {
  console.error('用法：node fill.mjs --pack <包目录> --family <族> [--lib <库根>] [--write] [--json]')
  process.exit(2)
}

const bpFile = path.join(pack, 'blueprints', `${family}.md`)
if (!fs.existsSync(bpFile)) {
  console.error(`没有蓝图：${bpFile}（先跑 build.mjs）`)
  process.exit(2)
}
const parsed = parseBlueprint(fs.readFileSync(bpFile, 'utf8'), `blueprints/${family}.md`)
const bad = [...parsed.issues, ...validateBlueprint(parsed, `blueprints/${family}.md`)].filter((i) => i.level === 'FAIL')
if (bad.length) {
  for (const b of bad) console.error(`${b.code}  ${b.message}`)
  console.error(`蓝图不合格（${bad.length} 项），拒绝填充`)
  process.exit(1)
}

// 库根：优先 --lib；否则从 .../packs/<包> 推出来。
function inferLib(p) {
  const parts = p.split(path.sep)
  const i = parts.lastIndexOf('packs')
  return i > 0 ? parts.slice(0, i).join(path.sep) : path.dirname(path.dirname(p))
}
let lib = path.resolve(argOf('--lib', inferLib(pack)))
// 传进来的是包根（<lib>/packs）时退到库根：状态必须落在所有包外面，
// 和 lint.mjs 对同一个参数的理解保持一致。
if (!fs.existsSync(path.join(lib, 'packs')) && path.basename(lib) === 'packs') lib = path.dirname(lib)
const slug = path.basename(pack)

// 填料可以来自任何包：迁移工程的知识未必和蓝图住在同一个包里。
// 只排除蓝图本身——拿蓝图的槽去填蓝图的槽是循环论证。
const docs = collectDocs(lib).filter((d) => d.type !== 'Blueprint' && d.type !== 'Case')
const index = buildIndex(docs)

// 槽表解析成对象
const slots = (parsed.tables.slots?.rows ?? []).map((r) => ({
  id: r.cells[0],
  kind: r.cells[1],
  invariants: String(r.cells[5] ?? '').split(/[；;]/).map((s) => s.trim()).filter(Boolean),
  acceptance: String(r.cells[6] ?? '').trim(),
  io: [r.cells[3], r.cells[4]].map((x) => String(x ?? '').replace(/—/g, ' ')).join(' '),
}))
const caseNumbers = (parsed.tables.values?.rows ?? []).map((r) => ({ slot: r.cells[0], case: r.cells[1], value: r.cells[2] }))
// 失败表里的症状/原因/怎么发现，是这个槽最具体的领域词——不变量说的是"要什么"，
// 失败说的是"在哪坏过"，后者更容易撞上命题层的概念。
const valueText = new Map()
for (const n of caseNumbers) {
  if (!valueText.has(n.slot)) valueText.set(n.slot, [])
  valueText.get(n.slot).push(n.value)
}
const failureText = new Map()
for (const r of parsed.tables.failures?.rows ?? []) {
  const slot = r.cells[0]
  const text = [r.cells[1], r.cells[2], r.cells[3]].join(' ')
  if (!failureText.has(slot)) failureText.set(slot, [])
  failureText.get(slot).push(text)
}

// 槽类型自带的一小撮检索词：不变量说的是"要什么"，这些词说的是"这类东西叫什么"。
// 只是检索用词，不写进蓝图，也不影响判定。
const KIND_TERMS = {
  artifact: '清单 规则 依赖 调用图 结构 组件 切片 耦合 模块',
  step: '重写 迁移 翻译 移植 重构 替换 增量 大爆炸 补丁 批量 环境',
  role: '验收 复核 评审 覆盖率 通过率 回归 告警 一致 裁决',
  check: '检查 门禁 阈值 告警 失败率 回归',
  interface: '接口 契约 适配 协议 回放',
  data: '数据 迁移 对账 一致性 快照',
}

const KIND_BUCKET = {
  Constraint: 'constraints',
  Procedure: 'procedures',
  Decision: 'decisions',
  Case: 'cases',
  Fact: 'facts',
}

const report = []
const slotIndex = {}
for (const slot of slots) {
  // 一个槽拆成几种说法分别检索，每篇文档取最高分：长查询会把覆盖度拉低，
  // 一条 20 个词的查询命中 5 个词，分数还不如一条 5 词查询全中。
  // 只被一种说法命中的文档不算候选（除非是案例）：一条短查询就能撞上的，多半是词面巧合。
  const queries = [
    ...slot.invariants,
    ...(failureText.get(slot.id) ?? []),
    ...(failureText.get('—') ?? []),
    slot.acceptance.replace(/^no-check[:：]\s*/, ''),
    KIND_TERMS[slot.kind] ?? '',
  ].map((q) => q.trim()).filter((q) => tokens(q).length >= 4)
  const best = new Map()
  for (const q of queries) {
    for (const h of search(index, q, { top: 10 }).hits) {
      const prev = best.get(h.doc.key)
      if (!prev || prev.score < h.score) best.set(h.doc.key, h)
    }
  }
  const hits = [...best.values()].sort((a, b) => b.score - a.score).slice(0, TOP)
  const buckets = { constraints: [], procedures: [], decisions: [], cases: [], facts: [] }
  for (const h of hits) {
    const bucket = KIND_BUCKET[h.doc.type]
    if (!bucket) continue
    buckets[bucket].push({ path: `${h.doc.slug}/${h.doc.rel}`, title: h.doc.title, score: Number((h.score ?? 0).toFixed(3)) })
  }
  const numbers = caseNumbers.filter((n) => n.slot === slot.id)
  const all = Object.values(buckets).flat()
  const total = all.length
  const topScore = total ? Math.max(...all.map((c) => c.score)) : 0
  // 候选数 > 0 不等于有填料：分数太低说明只是撞了词。缺口按"最高分"判，不按"条数"判。
  const gaps = total === 0 || topScore < MIN
  report.push({ slot: slot.id, kind: slot.kind, candidates: total, top: Number(topScore.toFixed(3)), gaps, numbers: numbers.length })
  slotIndex[`${family}/${slot.id}`] = {
    kind: slot.kind,
    invariants: slot.invariants,
    ...buckets,
    top_score: Number(topScore.toFixed(3)),
    case_numbers: numbers,
  }
}

const gaps = report.filter((r) => r.gaps).map((r) => r.slot)
const out = { ok: true, family, lib, slots: report.length, gaps, report, slotIndex }

if (write) {
  // 与 journal.js 同一约定：状态放在**包的父目录**，不在包里也不在库根。
  // 一个包可以有多族：文件是全包一份，但键是 `<族>/<槽>`，所以写入时**合并**，
  // 只替换本族的键。以前整份覆盖，填完 B 族会把 A 族的填料抹掉。
  const stateDir = path.join(path.dirname(pack), '.scribe', slug)
  fs.mkdirSync(stateDir, { recursive: true })
  const dest = path.join(stateDir, 'slot-index.json')
  let merged = {}
  try {
    const prev = JSON.parse(fs.readFileSync(dest, 'utf8'))
    for (const [key, value] of Object.entries(prev.slots ?? {})) {
      if (!key.startsWith(`${family}/`)) merged[key] = value
    }
  } catch {
    merged = {}
  }
  Object.assign(merged, slotIndex)
  fs.writeFileSync(dest, JSON.stringify({ pack: slug, family, generated_at: new Date().toISOString(), slots: merged }, null, 2))
  out.written = dest
}

if (json) {
  console.log(JSON.stringify(out))
} else {
  for (const r of report) {
    const mark = r.gaps ? '缺' : String(r.candidates)
    console.log(`${mark.padEnd(3)} ${r.slot.padEnd(24)} ${r.kind}  最高分 ${r.top}  数值 ${r.numbers} 条`)
  }
  console.log(`\n槽 ${report.length} · 缺口 ${gaps.length}${gaps.length ? `（${gaps.join(', ')}）` : ''}`)
  if (out.written) console.log(`slot-index → ${out.written}`)
}
