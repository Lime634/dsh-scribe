// 蓝图的只读扫描：把包里 blueprints/*.md 读成面板和仪表盘能画的结构。
//
// 三件事不做：不构建（那是 build.mjs）、不找填料（那是 fill.mjs）、不裁决（那是 check.mjs）。
// 这里只回答"库里现在有几份骨架、每份缺不缺东西"——所以零模型调用、不写任何文件。
//
// 填料状态从包外的状态目录读（<包的父目录>/.scribe/<包名>/slot-index.json），
// 与 journal.js 同一约定；状态缺失时如实报 null，不猜一个分数。

import fs from 'node:fs'
import path from 'node:path'
import { parseBlueprint, validateBlueprint, parseVariant } from './blueprint/schema.js'
import { listPacks } from './library.js'

// 和 fill.mjs 的 MIN 同一个口径：低于它的命中是词面巧合，不算"有填料"。
export const FILL_MIN = 0.2
// 配料"材料"的口径比"有填料"更严：分数不够的候选写进策划书就是拿噪声充数。
export const MATERIAL_MIN = 0.5
const MAX_FAMILIES = 24

function readFillState(pack) {
  const file = path.join(path.dirname(pack.dir), '.scribe', pack.slug, 'slot-index.json')
  try {
    const row = JSON.parse(fs.readFileSync(file, 'utf8'))
    return { file, slots: row.slots ?? {}, generatedAt: row.generated_at ?? null }
  } catch {
    return { file: null, slots: {}, generatedAt: null }
  }
}

function slotOf(table, fillState, family, failuresOf, lib) {
  return (table?.rows ?? []).map((r) => {
    const c = r.cells
    const id = String(c[0] ?? '')
    const state = fillState.slots[`${family}/${id}`]
    // 和 plan.mjs 同一口径：只有 ≥FILL_MIN 的候选才叫材料，低分的只报个数。
    const all = state
      ? ['constraints', 'procedures', 'decisions', 'facts']
          .flatMap((k) => (Array.isArray(state[k]) ? state[k].map((x) => ({ ...x, kind: k.slice(0, -1) })) : []))
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      : []
    // 出处要真的打得开：停用/删除包后旧 slot-index 里的路径会失效，别在界面上当材料。
    const materials = all
      .filter((m) => (m.score ?? 0) >= MATERIAL_MIN && fs.existsSync(path.join(lib, 'packs', String(m.path ?? ''))))
      .slice(0, 3)
    const top = state && Number.isFinite(Number(state.top_score)) ? Number(state.top_score) : null
    return {
      id,
      kind: String(c[1] ?? ''),
      variant: parseVariant(c[7]).variant,
      invariants: String(c[5] ?? '').split(/[；;]/).map((s) => s.trim()).filter(Boolean),
      acceptance: String(c[6] ?? '').trim(),
      fill: state ? { top, candidates: all.length, cases: (state.case_numbers ?? []).length } : null,
      materials: materials.map((m) => ({ title: m.title ?? '', kind: m.kind, score: m.score ?? null, path: m.path ?? '' })),
      weak: all.length - materials.length,
      failures: (failuresOf?.get(id) ?? []).slice(0, 3),
      gap: state ? top === null || top < FILL_MIN : true,
    }
  })
}

/** 扫库里的蓝图。返回 { families, stats }；任何一份读不出来都不影响别的。 */
export function scanBlueprints(lib) {
  let packs = []
  try {
    packs = listPacks(lib)
  } catch {
    packs = []
  }

  const families = []
  for (const pack of packs) {
    if (pack.enabled === false || !pack.dir) continue
    const dir = path.join(pack.dir, 'blueprints')
    let files = []
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'index.md').sort()
    } catch {
      continue
    }
    const fillState = readFillState(pack)

    for (const file of files.slice(0, MAX_FAMILIES)) {
      const rel = `blueprints/${file}`
      let text = ''
      try {
        text = fs.readFileSync(path.join(dir, file), 'utf8')
      } catch {
        continue
      }
      const parsed = parseBlueprint(text, rel)
      const issues = [...parsed.issues, ...validateBlueprint(parsed, rel)]
      const family = String(parsed.doc?.family ?? file.replace(/\.md$/, '')).trim()
      // 失败史按槽归位：它比不变量更具体，是"这类项目在哪坏过"的原始记录
      const failuresOf = new Map()
      for (const row of parsed.tables.failures?.rows ?? []) {
        const slot = String(row.cells[0] ?? '')
        const rec = failuresOf.get(slot) ?? []
        rec.push({ symptom: String(row.cells[1] ?? ''), cause: String(row.cells[2] ?? ''), price: String(row.cells[4] ?? '') })
        failuresOf.set(slot, rec)
      }
      const slots = slotOf(parsed.tables.slots, fillState, family, failuresOf, lib)
      families.push({
        pack: pack.slug,
        family,
        title: String(parsed.doc?.title ?? family),
        rel,
        path: path.join(dir, file),
        status: String(parsed.doc?.status ?? ''),
        slots,
        values: (parsed.tables.values?.rows ?? []).length,
        failures: (parsed.tables.failures?.rows ?? []).length,
        // 实现件的条数：界面要能看出"这份蓝图只到骨架"还是"落到了文件/接口"
        impl: (parsed.tables.impl?.rows ?? []).length,
        gaps: slots.filter((s) => s.gap).map((s) => s.id),
        fills: fillState.file,
        fillsAt: fillState.generatedAt,
        issues: issues.map((i) => ({ level: i.level, code: i.code, message: i.message })),
      })
    }
  }

  // family 是包内分组键，不是全局 ID：两个包写到同一个字符串时，界面上会像"同一族出了两份"。
  // 不替人裁决（可能真是同一族，也可能只是撞名），只把撞名的包列出来。
  const homes = new Map()
  for (const f of families) {
    const rec = homes.get(f.family) ?? []
    rec.push(f.pack)
    homes.set(f.family, rec)
  }
  for (const f of families) {
    f.collides = (homes.get(f.family) ?? []).filter((p) => p !== f.pack)
  }

  const stats = {
    families: families.length,
    collisions: families.filter((f) => f.collides.length > 0).length,
    slots: families.reduce((a, f) => a + f.slots.length, 0),
    gaps: families.reduce((a, f) => a + f.gaps.length, 0),
    placed: families.reduce((a, f) => a + f.slots.filter((s) => s.fill).length, 0),
    values: families.reduce((a, f) => a + f.values, 0),
    impls: families.reduce((a, f) => a + f.impl, 0),
    failures: families.reduce((a, f) => a + f.failures, 0),
    fails: families.reduce((a, f) => a + f.issues.filter((i) => i.level === 'FAIL').length, 0),
    warns: families.reduce((a, f) => a + f.issues.filter((i) => i.level !== 'FAIL').length, 0),
  }
  return { families, stats }
}
