// 蓝图与案例的格式校验。不调用模型，不做语义判断：
// 这里只回答"这份文件能不能被 build/fill/check 使用"。
//
// 判据来源：docs/blueprint-agent-spec.md §2（对象）、§6（错误码）、
// docs/blueprint-layer.md §4.2/§4.3（字段与三张表）。
// 一条原则：缺东西就拒绝，不替作者补默认值——补出来的默认值没人认账。

import { parseYaml } from '../yaml.js'
import { splitDocument } from '../text.js'
import { parseTable, splitSections, TableError } from './table.js'

export const CASE_KINDS = ['paper', 'oss', 'commercial', 'internal', 'talk', 'postmortem']
export const VERIFIABILITY = ['public', 'attested', 'none']
export const SLOT_KINDS = ['artifact', 'interface', 'data', 'step', 'role', 'check']

export const SLOT_COLUMNS = ['槽', '类型', '依赖', '输入', '输出', '不变量', '验收', '变体']
export const VALUE_COLUMNS = ['槽', '案例', '值']
export const FAILURE_COLUMNS = ['槽', '症状', '原因', '怎么发现', '代价']
// 实现表：槽落到具体的件（文件/接口/数据结构/构建/测试），每件带契约和替换点。
// 槽回答"由哪些位点组成"，件回答"每个位点长什么样、能换成什么"。
export const IMPL_COLUMNS = ['槽', '件', '形态', '位置', '契约', '替换']
export const IMPL_KINDS = ['code', 'api', 'data', 'config', 'test', 'doc']
export const MAX_IMPL_PER_SLOT = 8

export const MAX_SLOTS = 20
export const BIG_SLOTS = 15
export const MAX_ROLES = 12

// 空值写法：表格里"没有"就写 —，不写"无"（无 也可能是值）。
const EMPTY = new Set(['', '—', '–', '-', '——'])

function finding(level, code, file, message, extra = {}) {
  return { level, code, file, message, ...extra }
}
const fail = (code, file, message, extra) => finding('FAIL', code, file, message, extra)
const warn = (code, file, message, extra) => finding('WARN', code, file, message, extra)

function str(v) {
  return typeof v === 'string' ? v : v == null ? '' : String(v)
}
function asArray(v) {
  if (v == null) return []
  return Array.isArray(v) ? v : [v]
}
function isMap(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v)
}

function parseFrontmatter(content, file, issues, code) {
  const { frontmatter, body, hasFrontmatter } = splitDocument(content)
  if (!hasFrontmatter) {
    issues.push(fail(code, file, '缺少 frontmatter（--- 包起来的那段）'))
    return { doc: null, body }
  }
  try {
    return { doc: parseYaml(frontmatter), body }
  } catch (e) {
    issues.push(fail(code, file, `frontmatter 解析失败：${e.message}`))
    return { doc: null, body }
  }
}

function splitList(cell) {
  return str(cell)
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter((s) => !EMPTY.has(s))
}

// "a, !b" = 需要 a、排斥 b。感叹号是跨树约束的既有写法（SPL requires/excludes），不是自造。
export function parseDeps(cell) {
  const requires = []
  const excludes = []
  for (const part of splitList(cell)) {
    if (part.startsWith('!')) excludes.push(part.slice(1).trim())
    else requires.push(part)
  }
  return { requires, excludes }
}

// "名字: 类型" 逗号分隔。没写类型也收，类型留空由导出层报。
export function parseIO(cell) {
  const out = []
  for (const part of splitList(cell)) {
    const i = part.indexOf(':')
    if (i < 0) out.push({ name: part, type: '' })
    else out.push({ name: part.slice(0, i).trim(), type: part.slice(i + 1).trim() })
  }
  return out
}

// 必选 / 可选 / 择一:组名。默认必选（写死默认，是为了让"忘了标"等于"它是骨架的一部分"）。
export function parseVariant(cell) {
  const raw = str(cell).trim()
  if (EMPTY.has(raw) || raw === '必选' || raw === 'required') return { variant: 'required', group: null }
  if (raw === '可选' || raw === 'optional') return { variant: 'optional', group: null }
  const m = raw.match(/^择一[:：]\s*(.+)$/)
  if (m) return { variant: 'alternative', group: m[1].trim() }
  const o = raw.match(/^or[:：]\s*(.+)$/i)
  if (o) return { variant: 'alternative', group: o[1].trim() }
  return { variant: null, group: null }
}

// 验收列只认 check.mjs 真的能算的那一种：`标识符 比较符 数字`。
// 以前这里放宽到函数调用（count(rules) > 0），lint 放行、check 永远 unknown——
// 判据语法必须只有一套，否则"通过 lint"不等于"能被验收"。
// 多条判据用 `；` 分隔；任一条不合格即不合格。
const CRITERION = /^[A-Za-z_][\w.]*\s*(>=|<=|==|!=|>|<)\s*-?\d+(?:\.\d+)?$/

export function criterionParts(text) {
  const s = str(text).trim()
  if (!s) return []
  if (s.startsWith('no-check:') || s.startsWith('no-check：')) return [s]
  return s.split(/[；;]/).map((p) => p.trim()).filter(Boolean)
}

export function looksLikeCriterion(text) {
  const s = str(text).trim()
  if (!s) return false
  if (s.startsWith('no-check:') || s.startsWith('no-check：')) return s.slice(9).trim().length > 0
  return CRITERION.test(s)
}

export function criterionBadPart(text) {
  const parts = criterionParts(text)
  if (!parts.length) return ''
  return parts.find((p) => !looksLikeCriterion(p)) ?? null
}

function tableError(e, file, code) {
  return fail(code, file, e instanceof TableError ? e.message : str(e.message))
}

// ── 案例 ─────────────────────────────────────────────────────────────

export function parseCase(content, file = '') {
  const issues = []
  const { doc, body } = parseFrontmatter(content, file, issues, 'E_CASE_INCOMPLETE')
  return { doc, body, issues }
}

// 案例/蓝图的状态词：只用 OKF 那三个（draft / stable / deprecated）。
//
// 以前我们用 `confirmed` 表示"人签过了"，而同一份文件的 status 又受 OKF 词表约束，
// 于是同一件事被两套词表判：库体检报"未知 status: confirmed"，确认流程又要求它是 confirmed。
// 现在统一成 **stable + verified[]**：status 说概念可不可信，verified 说谁在什么时候核的。
// 旧的 `confirmed` 仍然认（老文件不用改就能跑），但会给一条 WARN 催迁移。
export const DOC_STATUS = ['draft', 'stable', 'deprecated']
export const LEGACY_CONFIRMED = 'confirmed'

// "这份案例/蓝图算不算被确认过"——判断只看 verified[]，不看字符串怎么写。
// 这样无论新写法（stable）还是旧写法（confirmed），语义只有一处。
export function isConfirmedDoc(doc) {
  const status = str(doc?.status).trim()
  if (status === 'deprecated') return false
  if (status !== 'stable' && status !== LEGACY_CONFIRMED) return false
  return asArray(doc?.verified).length > 0
}

export function validateCase(parsed, file = parsed.file ?? '') {
  const { doc } = parsed
  const issues = []
  if (!doc) return issues
  const put = (level, code, message, extra) => issues.push(finding(level, code, file, message, extra))

  const type = str(doc.type).trim()
  if (type !== 'Case') put('FAIL', 'E_TYPE', `type 应为 Case，实际是 '${type}'`)

  // 案例状态机：draft 可写；confirmed 必须有人的确认记录（/blueprint confirm 写入）。
  const status = str(doc.status).trim()
  if (status === LEGACY_CONFIRMED) {
    put('WARN', 'W_LEGACY_STATUS', 'status: confirmed 是旧写法，改成 stable（verified 已经是确认记录）')
  } else if (status && !DOC_STATUS.includes(status)) {
    put('FAIL', 'E_CASE_INCOMPLETE', `status 非法：'${status}'（${DOC_STATUS.join(' / ')}）`)
  }
  // 写了 stable（或旧的 confirmed）却没有 verified：那是"自称稳定"，案例/蓝图不接受
  if ((status === 'stable' || status === LEGACY_CONFIRMED) && !asArray(doc.verified).length) {
    put('FAIL', 'E_CASE_UNVERIFIED', 'status=stable 但没有 verified：确认必须留谁在什么时候核的')
  }

  const family = str(doc.family).trim()
  if (!family) put('FAIL', 'E_CASE_INCOMPLETE', '缺少 family（抽蓝图的分组键）')

  const source = isMap(doc.source) ? doc.source : null
  if (!source) {
    put('FAIL', 'E_CASE_INCOMPLETE', '缺少 source（案例从哪来）')
  } else {
    const kind = str(source.kind).trim()
    if (!CASE_KINDS.includes(kind)) {
      put('FAIL', 'E_CASE_INCOMPLETE', `source.kind 非法：'${kind}'（${CASE_KINDS.join('/')}）`)
    }
    if (source.verifiability != null && !VERIFIABILITY.includes(str(source.verifiability).trim())) {
      put('FAIL', 'E_CASE_INCOMPLETE', `source.verifiability 非法：'${source.verifiability}'`)
    }
    if (kind !== 'internal' && !str(source.resource).trim()) {
      put('FAIL', 'E_CASE_INCOMPLETE', `source.resource 为空（${kind} 必须有可查的出处）`)
    }
    if (kind === 'oss' && !str(source.pin?.commit).trim()) {
      put('FAIL', 'E_CASE_UNPINNED', 'oss 案例必须钉 commit（tag 会移动，不接受）')
    }
    if (kind === 'internal' && !str(source.attestation).trim()) {
      put('FAIL', 'E_CASE_NO_ATTESTATION', 'internal 案例必须有见证人（attestation: human:<id>）')
    }
  }

  const envelope = doc.envelope
  if (!isMap(envelope) || Object.keys(envelope).length === 0) {
    put('FAIL', 'E_CASE_INCOMPLETE', '缺少 envelope（规模/成本上下界）')
  }

  const parts = asArray(doc.parts)
  if (!parts.length) put('FAIL', 'E_CASE_INCOMPLETE', '缺少 parts（部件/阶段是抽槽的原料）')
  const partIds = new Set()
  parts.forEach((p, i) => {
    if (!isMap(p)) return put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}] 不是映射`)
    const id = str(p.id).trim()
    if (!id) put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}] 缺少 id`)
    else if (partIds.has(id)) put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].id 重复：${id}`)
    partIds.add(id)
    if (!str(p.role).trim()) put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}] 缺少 role（受控词表里的角色）`)
    // 序列化损坏比缺字段更危险：值变成 "[object Object]" 时结构校验照样过，
    // 只是 implements 不是数组被当成"没写"——一次确认就能把件层信息永久写没。
    for (const key of ['impl', 'numbers', 'implements', 'id', 'role']) {
      const v = p[key]
      if (typeof v === 'string' && v.includes('[object Object]')) {
        put('FAIL', 'E_CASE_CORRUPT', `parts[${i}].${key} 是 "[object Object]"：frontmatter 被写坏了，要按原文重建`)
      }
    }
    if (p.implements != null && !Array.isArray(p.implements)) {
      put('FAIL', 'E_CASE_CORRUPT', `parts[${i}].implements 必须是数组（现在是 ${typeof p.implements}）：写坏了会被当成"没写件"`)
    }
    // implements 可选：写了的案例能把蓝图一路抽到"件"这一层，没写的只到"槽"。
    const impls = Array.isArray(p.implements) ? p.implements : []
    impls.forEach((im, j) => {
      if (!isMap(im)) return put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].implements[${j}] 不是映射`)
      if (!IMPL_KINDS.includes(str(im.kind).trim())) {
        put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].implements[${j}].kind 非法：'${im.kind}'（${IMPL_KINDS.join('/')}）`)
      }
      if (!str(im.at).trim()) put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].implements[${j}] 缺少 at（路径或签名）`)
      const contract = str(im.contract).trim()
      if (!contract || !/(→|->)/.test(contract)) {
        put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].implements[${j}] 的 contract 要写成「收 … → 给 …」`)
      }
      if (im.swap != null && !parseSwap(str(im.swap)).swap) {
        put('FAIL', 'E_CASE_INCOMPLETE', `parts[${i}].implements[${j}] 的 swap 写法不认识（可替换: A / 不可替换: 理由）`)
      }
    })
  })

  const failures = asArray(doc.failures)
  const kind = str(source?.kind).trim()
  if (!failures.length) {
    // commercial 没有失败是常态（营销材料只报成功）：软提示，不拦。
    if (kind === 'commercial') {
      put('WARN', 'W_CASE_MARKETING', 'commercial 案例没有 failures：数字可能经美化，蓝图不得升 confirmed')
    } else {
      put('FAIL', 'E_CASE_INCOMPLETE', '缺少 failures（没有失败记录的案例只剩广告）')
    }
  }
  const FAILURE_FIELDS = [
    ['where', '在哪坏'],
    ['symptom', '症状'],
    ['cause', '原因'],
    ['detection', '怎么发现'],
    ['cost', '代价'],
  ]
  failures.forEach((f, i) => {
    if (!isMap(f)) return put('FAIL', 'E_CASE_INCOMPLETE', `failures[${i}] 不是映射`)
    for (const [key, label] of FAILURE_FIELDS) {
      if (!str(f[key]).trim()) put('FAIL', 'E_CASE_INCOMPLETE', `failures[${i}] 缺少 ${key}（${label}）`)
    }
  })

  const checks = asArray(doc.checks)
  if (!checks.length) put('FAIL', 'E_CASE_INCOMPLETE', '缺少 checks（没有验收的案例不可判定）')
  checks.forEach((c, i) => {
    if (!isMap(c)) return put('FAIL', 'E_CASE_INCOMPLETE', `checks[${i}] 不是映射`)
    if (!str(c.claim).trim()) put('FAIL', 'E_CASE_INCOMPLETE', `checks[${i}] 缺少 claim`)
    if (!str(c.criterion).trim()) put('FAIL', 'E_CASE_INCOMPLETE', `checks[${i}] 缺少 criterion`)
  })

  if (kind !== 'internal') {
    const sources = asArray(doc.sources).filter(isMap)
    if (!sources.some((s) => str(s.resource).trim())) {
      put('FAIL', 'E_CASE_INCOMPLETE', '缺少 sources[].resource（正文脚注要能落到一条 URL）')
    }
  }

  return issues
}

// ── 蓝图 ─────────────────────────────────────────────────────────────

const BLUEPRINT_TABLES = [
  ['slots', '槽', SLOT_COLUMNS],
  ['values', '取值', VALUE_COLUMNS],
  ['failures', '失败', FAILURE_COLUMNS],
]
// 实现表可以晚来：没有它蓝图只是骨架（draft），有了才能 confirmed。见 §12.2。
const OPTIONAL_TABLES = [['impl', '实现', IMPL_COLUMNS]]

export function parseBlueprint(content, file = '') {
  const issues = []
  const { doc, body } = parseFrontmatter(content, file, issues, 'E_BLUEPRINT_INCOMPLETE')
  const tables = {}
  if (!doc) return { doc: null, tables, issues }

  if (str(doc.type).trim() !== 'Blueprint') {
    issues.push(fail('E_TYPE', file, `type 应为 Blueprint，实际是 '${str(doc.type).trim()}'`))
  }

  const sections = splitSections(body)
  for (const [key, label, columns] of BLUEPRINT_TABLES) {
    const lines = sections.get(key)
    if (!lines) {
      issues.push(fail('E_BLUEPRINT_SHAPE', file, `缺少「## ${label}」小节（三张表缺一张就不成立）`))
      continue
    }
    try {
      const t = parseTable(lines)
      if (t.header.join('') !== columns.join('')) {
        issues.push(
          fail('E_BLUEPRINT_SHAPE', file, `「## ${label}」表头应为：${columns.join(' | ')}；实际：${t.header.join(' | ')}`),
        )
        continue
      }
      tables[key] = t
    } catch (e) {
      issues.push(tableError(e, file, 'E_BLUEPRINT_SHAPE'))
    }
  }
  for (const [key, label, columns] of OPTIONAL_TABLES) {
    const lines = sections.get(key)
    if (!lines) continue
    try {
      const t = parseTable(lines)
      if (t.header.join('') !== columns.join('')) {
        issues.push(
          fail('E_BLUEPRINT_SHAPE', file, `「## ${label}」表头应为：${columns.join(' | ')}；实际：${t.header.join(' | ')}`),
        )
        continue
      }
      tables[key] = t
    } catch (e) {
      issues.push(tableError(e, file, 'E_BLUEPRINT_SHAPE'))
    }
  }
  return { doc, tables, issues }
}

// 「不可替换: 原因」或「可替换: A / B」。替换点必须显式表态：
// 空着等于没想，和"忘了标"分不开（§4.3 对契约列同一条要求）。
export function parseSwap(cell) {
  const raw = str(cell).trim()
  if (!raw || EMPTY.has(raw)) return { swap: null }
  const fixed = raw.match(/^不可替换\s*[:：]\s*(.+)$/)
  if (fixed) return { swap: 'fixed', reason: fixed[1].trim() }
  const flexible = raw.match(/^可替换\s*[:：]\s*(.+)$/)
  if (flexible) {
    const alternatives = flexible[1]
      .split(/[\/／、,，]/)
      .map((s) => s.trim())
      .filter((s) => s && !EMPTY.has(s))
    return alternatives.length ? { swap: 'swappable', alternatives } : { swap: null }
  }
  return { swap: null }
}

function collectSlots(tables) {
  const slots = []
  const seen = new Set()
  for (const row of tables.slots?.rows ?? []) {
    const c = row.cells
    slots.push({
      id: c[0],
      kind: c[1],
      deps: parseDeps(c[2]),
      accepts: parseIO(c[3]),
      provides: parseIO(c[4]),
      invariants: str(c[5]).split(/[；;]/).map((s) => s.trim()).filter(Boolean),
      acceptance: c[6],
      variant: parseVariant(c[7]),
      line: row.line,
      raw: c,
    })
    seen.add(c[0])
  }
  return { slots, ids: seen }
}

export function validateBlueprint(parsed, file = parsed.file ?? '') {
  const { doc, tables } = parsed
  const issues = []
  if (!doc) return issues
  const put = (level, code, message, extra) => issues.push(finding(level, code, file, message, extra))

  const family = str(doc.family).trim()
  if (!family) put('FAIL', 'E_BLUEPRINT_INCOMPLETE', '缺少 family（同族案例的分组键）')

  const derivedFrom = asArray(doc.derived_from).filter((v) => str(v).trim())
  if (derivedFrom.length < 2) {
    put('FAIL', 'E_FAMILY_ONE_CASE', `derived_from 只有 ${derivedFrom.length} 个案例；同族案例 < 2，先补案例`)
  }

  const roles = asArray(doc.roles).map((r) => str(r).trim()).filter(Boolean)
  if (!roles.length) put('FAIL', 'E_BLUEPRINT_INCOMPLETE', '缺少 roles（受控词表，全族共用）')
  else if (roles.length > MAX_ROLES) put('FAIL', 'E_BLUEPRINT_SHAPE', `roles 有 ${roles.length} 个，超过上限 ${MAX_ROLES}`)

  if (!tables.slots) return issues
  const { slots, ids } = collectSlots(tables)

  // 蓝图状态机：draft 可用；confirmed 还要求两件事——有人的确认记录，且每个槽都确认过。
  // 只把 status 改成 confirmed 不算数（那正是"自动晋升"要防的）。
  const status = str(doc.status).trim()
  if (status === LEGACY_CONFIRMED) {
    put('WARN', 'W_LEGACY_STATUS', 'status: confirmed 是旧写法，改成 stable（verified 已经是确认记录）')
  } else if (status && !DOC_STATUS.includes(status)) {
    put('FAIL', 'E_BLUEPRINT_INCOMPLETE', `status 非法：'${status}'（${DOC_STATUS.join(' / ')}）`)
  }
  const confirmedSlots = asArray(doc.confirmed_slots).map((v) => str(v).trim()).filter(Boolean)
  for (const id of confirmedSlots) {
    if (!ids.has(id)) put('FAIL', 'E_BLUEPRINT_SHAPE', `confirmed_slots 里有不存在的槽：${id}`)
  }
  if (status === 'stable' || status === LEGACY_CONFIRMED) {
    if (!asArray(doc.verified).length) {
      put('FAIL', 'E_BLUEPRINT_UNVERIFIED', 'status=stable 但没有 verified：确认必须留谁在什么时候核的')
    }
    const missing = slots.map((s) => s.id).filter((id) => id && !confirmedSlots.includes(id))
    if (missing.length) {
      put('FAIL', 'E_BLUEPRINT_SLOT_UNCONFIRMED', `还有 ${missing.length} 个槽没人工确认：${missing.join('、')}`)
    }
  }

  if (slots.length > MAX_SLOTS) {
    put('FAIL', 'E_BLUEPRINT_TOO_BIG', `槽有 ${slots.length} 个，超过硬上限 ${MAX_SLOTS}（没抽象好）`)
  } else if (slots.length > BIG_SLOTS) {
    put('WARN', 'W_BLUEPRINT_TOO_BIG', `槽有 ${slots.length} 个，超过 ${BIG_SLOTS}：可能没抽象好`)
  }

  const seenIds = new Set()
  for (const s of slots) {
    if (!s.id) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', '槽行缺 id', { line: s.line })
      continue
    }
    if (seenIds.has(s.id)) put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 id 重复：${s.id}`, { line: s.line })
    seenIds.add(s.id)
    if (!SLOT_KINDS.includes(s.kind)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 ${s.id} 的 kind 非法：'${s.kind}'（${SLOT_KINDS.join('/')}）`, { line: s.line })
    }
    if (!s.accepts.length && !s.provides.length) {
      put('FAIL', 'E_SLOT_NO_CONTRACT', `槽 ${s.id} 的输入与输出同时为空：没有契约，导不出也填不了`, { line: s.line })
    }
    if (!s.invariants.length) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 ${s.id} 的不变量为空（至少一条）`, { line: s.line })
    }
    const badPart = criterionBadPart(s.acceptance)
    if (badPart !== null) {
      put(
        'FAIL',
        'E_SLOT_NO_ACCEPTANCE',
        `槽 ${s.id} 的验收列不是判据：'${badPart || '（空）'}'（只认「标识符 比较符 数字」，多条用；分隔；写 no-check: 理由 才能豁免）`,
        { line: s.line },
      )
    }
    if (s.variant.variant == null) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 ${s.id} 的变体写法不认识：'${s.raw[7]}'（必选/可选/择一:组）`, { line: s.line })
    }
  }

  // 实现表：槽 → 具体的件（文件/接口/数据/构建/测试），每件带契约与替换点。
  // 这一层是"蓝图不只是概括"的地方：没有它，蓝图只说明这类项目有哪些阶段。
  const impls = []
  for (const row of tables.impl?.rows ?? []) {
    const [slotCell, itemCell, kindCell, atCell, contractCell, swapCell] = row.cells
    const item = str(itemCell).trim()
    if (!ids.has(slotCell)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表引用了不存在的槽：${slotCell}`, { line: row.line })
    }
    if (EMPTY.has(item)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表「${slotCell}」缺件名（写具体产物，不写"源码"）`, { line: row.line })
    }
    if (!IMPL_KINDS.includes(str(kindCell).trim())) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表「${slotCell}/${item}」的形态非法：'${kindCell}'（${IMPL_KINDS.join('/')}）`, {
        line: row.line,
      })
    }
    if (EMPTY.has(atCell)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表「${slotCell}/${item}」缺位置（路径或签名）`, { line: row.line })
    }
    const contract = str(contractCell).trim()
    if (EMPTY.has(contract) || !/(→|->)/.test(contract)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表「${slotCell}/${item}」的契约要写成「收 … → 给 …」：替换时要守的就是它`, {
        line: row.line,
      })
    }
    if (!parseSwap(swapCell).swap) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `实现表「${slotCell}/${item}」的替换列要写「可替换: A / B」或「不可替换: 理由」`, {
        line: row.line,
      })
    }
    impls.push({ slot: slotCell, item, line: row.line })
  }

  // 每个槽都要有件：draft 允许只有骨架，confirmed 不允许（spec §5 的必要条件）。
  const implCount = new Map()
  for (const r of impls) implCount.set(r.slot, (implCount.get(r.slot) ?? 0) + 1)
  const confirmed = isConfirmedDoc(doc)
  for (const s of slots) {
    if (!s.id) continue
    const n = implCount.get(s.id) ?? 0
    if (n === 0) {
      if (confirmed) {
        put('FAIL', 'E_BLUEPRINT_NO_IMPL', `槽 ${s.id} 没有实现件：confirmed 的蓝图必须落到文件/接口/数据`, {
          line: s.line,
        })
      } else {
        put('WARN', 'W_BLUEPRINT_SKELETON', `槽 ${s.id} 没有实现件：还只是骨架，不能指导施工`, { line: s.line })
      }
    } else if (n > MAX_IMPL_PER_SLOT) {
      put('WARN', 'W_BLUEPRINT_SHAPE', `槽 ${s.id} 有 ${n} 个件，超过 ${MAX_IMPL_PER_SLOT}：可能没归拢`, { line: s.line })
    }
  }

  // 依赖必须指向存在的槽：悬空依赖比环更难查，先拦。
  const adjacency = new Map()
  for (const s of slots) {
    adjacency.set(s.id, s.deps.requires.filter((id) => ids.has(id)))
    for (const id of s.deps.requires) {
      if (!ids.has(id)) put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 ${s.id} 依赖不存在的槽：${id}`, { line: s.line })
    }
    for (const id of s.deps.excludes) {
      if (!ids.has(id)) put('FAIL', 'E_BLUEPRINT_SHAPE', `槽 ${s.id} 排斥不存在的槽：${id}`, { line: s.line })
    }
  }

  const cycle = findCycle(adjacency)
  if (cycle) {
    put('FAIL', 'E_SLOT_CYCLE', `依赖成环：${cycle.join(' → ')}`)
  }

  // 取值表：案例名是证据链的一环，不能空。
  for (const row of tables.values?.rows ?? []) {
    const [slot, caseId, value] = row.cells
    if (!ids.has(slot)) put('FAIL', 'E_BLUEPRINT_SHAPE', `取值表引用了不存在的槽：${slot}`, { line: row.line })
    if (EMPTY.has(caseId)) put('FAIL', 'E_BLUEPRINT_SHAPE', `取值表「${slot}」缺案例名`, { line: row.line })
    if (EMPTY.has(value)) put('FAIL', 'E_BLUEPRINT_SHAPE', `取值表「${slot}」缺值`, { line: row.line })
  }

  // 失败表：转不成不变量/验收/代价的行是抱怨，不是知识（§4.11）。
  for (const row of tables.failures?.rows ?? []) {
    const [slot, symptom, cause, detection, cost] = row.cells
    const global = EMPTY.has(slot) || slot === '*' || slot === '全局'
    if (!global && !ids.has(slot)) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `失败表引用了不存在的槽：${slot}`, { line: row.line })
    }
    const missing = [symptom, cause, detection, cost].some((v) => EMPTY.has(v))
    if (missing) {
      put('FAIL', 'E_BLUEPRINT_SHAPE', `失败表「${slot || '全局'}」四列（症状/原因/怎么发现/代价）必须齐全`, { line: row.line })
    }
  }

  // 只被一个案例支撑的槽：降级待定，不拦。
  const support = new Map()
  for (const row of tables.values?.rows ?? []) {
    const [slot, caseId] = row.cells
    if (!support.has(slot)) support.set(slot, new Set())
    if (!EMPTY.has(caseId)) support.get(slot).add(caseId)
  }
  for (const s of slots) {
    if (!s.id) continue
    const cases = support.get(s.id) ?? new Set()
    if (cases.size < 2) {
      put('WARN', 'W_SINGLE_CASE_INVARIANT', `槽 ${s.id} 只被 ${cases.size} 个案例支撑：降级 draft，报告标注`, {
        line: s.line,
      })
    }
  }

  return issues
}

function findCycle(adjacency) {
  const state = new Map()
  const stack = []
  const visit = (id) => {
    const s = state.get(id)
    if (s === 1) {
      const at = stack.indexOf(id)
      return [...stack.slice(at), id]
    }
    if (s === 2) return null
    state.set(id, 1)
    stack.push(id)
    for (const next of adjacency.get(id) ?? []) {
      const found = visit(next)
      if (found) return found
    }
    stack.pop()
    state.set(id, 2)
    return null
  }
  for (const id of adjacency.keys()) {
    const found = visit(id)
    if (found) return found
  }
  return null
}

// 族级校验：要同时看到蓝图和它引用的案例。
export function validateFamily({ blueprint, cases }) {
  const issues = []
  if (!blueprint?.doc) return issues
  const file = blueprint.file ?? ''
  const put = (level, code, message) => issues.push(finding(level, code, file, message))

  const byName = new Map()
  for (const c of cases) byName.set(str(c.file).split('/').pop().replace(/\.md$/, ''), c)

  const derived = asArray(blueprint.doc.derived_from).map((v) => str(v).trim()).filter(Boolean)
  const referenced = []
  for (const entry of derived) {
    const name = entry.split('/').pop().replace(/\.md$/, '')
    const c = byName.get(name)
    if (!c) {
      put('FAIL', 'E_BLUEPRINT_INCOMPLETE', `derived_from 指向的案例不存在：${entry}`)
      continue
    }
    referenced.push(c)
    if (str(c.doc?.family).trim() !== str(blueprint.doc.family).trim()) {
      put('FAIL', 'E_BLUEPRINT_INCOMPLETE', `案例 ${name} 的 family 是 '${str(c.doc?.family)}'，与蓝图 '${str(blueprint.doc.family)}' 不同`)
    }
  }

  const sameFamily = cases.filter((c) => str(c.doc?.family).trim() === str(blueprint.doc.family).trim())
  if (sameFamily.length < 2) put('FAIL', 'E_FAMILY_ONE_CASE', `同族案例只有 ${sameFamily.length} 个`)

  // evidence_mix 是工具算出来的，不是手写的：手写的版本必然过期。
  const mix = {}
  for (const c of referenced) {
    const kind = str(c.doc?.source?.kind).trim() || 'unknown'
    mix[kind] = (mix[kind] ?? 0) + 1
  }
  const declared = isMap(blueprint.doc.evidence_mix) ? blueprint.doc.evidence_mix : null
  if (declared) {
    const keys = new Set([...Object.keys(declared), ...Object.keys(mix)])
    const diff = [...keys].some((k) => Number(declared[k] ?? 0) !== (mix[k] ?? 0))
    if (diff) {
      put(
        'FAIL',
        'E_BLUEPRINT_INCOMPLETE',
        `evidence_mix 与案例不符：文件写 ${JSON.stringify(declared)}，实为 ${JSON.stringify(mix)}（应由工具生成）`,
      )
    }
  }

  const roles = new Set(asArray(blueprint.doc.roles).map((r) => str(r).trim()))
  for (const c of referenced) {
    for (const p of asArray(c.doc?.parts)) {
      const role = str(p?.role).trim()
      if (role && roles.size && !roles.has(role)) {
        put('FAIL', 'E_BLUEPRINT_INCOMPLETE', `案例 ${c.file} 的角色 '${role}' 不在蓝图的受控词表里`)
      }
    }
  }

  return issues
}

// ── 填充报告（使用层） ───────────────────────────────────────────────

export function validateFillReport(report, slotIds = null, file = '') {
  const issues = []
  if (!isMap(report) || !Array.isArray(report.slots)) {
    issues.push(fail('E_BLUEPRINT_SHAPE', file, '填充报告应为 { slots: [...] }'))
    return issues
  }
  for (const [i, s] of report.slots.entries()) {
    if (!isMap(s)) {
      issues.push(fail('E_BLUEPRINT_SHAPE', file, `slots[${i}] 不是映射`))
      continue
    }
    const id = str(s.slot).trim()
    if (!id) {
      issues.push(fail('E_BLUEPRINT_SHAPE', file, `slots[${i}] 缺 slot`))
      continue
    }
    if (slotIds && !slotIds.has(id)) {
      issues.push(fail('E_BLUEPRINT_SHAPE', file, `slots[${i}] 指向蓝图里不存在的槽：${id}`))
    }
    // 两种形状都算出货：老 FillReport 的 `fill`，以及项目 report.json 的 `values`。
    // 只要填了值，就必须说出处——数值不是从天上掉的。
    const hasValues = s.values != null && typeof s.values === 'object' && Object.keys(s.values).length > 0
    if (s.values != null && (typeof s.values !== 'object' || Array.isArray(s.values))) {
      issues.push(fail('E_BLUEPRINT_SHAPE', file, `槽 ${id} 的 values 应为映射（键 = 判据里的标识符）`))
    }
    const hasFill = (s.fill != null && str(s.fill).trim() !== '') || hasValues
    const provenance = asArray(s.provenance).map((p) => str(p).trim()).filter(Boolean)
    if (hasFill && !provenance.length) {
      issues.push(fail('E_FILL_NO_PROVENANCE', file, `槽 ${id} 填了值但没有出处（provenance 为空，写命令/日志/文件路径）`))
    }
  }
  return issues
}

// 供 lint 工具汇总用：一次跑完一个目录里能看到的全部对象。
export { finding }
