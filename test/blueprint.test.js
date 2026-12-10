import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseBlueprint,
  validateBlueprint,
  parseCase,
  validateCase,
  validateFamily,
  validateFillReport,
  parseDeps,
  parseIO,
  parseVariant,
} from '../src/blueprint/schema.js'

const codes = (issues) => issues.map((i) => i.code)
const has = (issues, code) => issues.some((i) => i.code === code)

// YAML 片段够了：测试只写标量、行内序列、行内映射。
function yamlValue(v) {
  if (Array.isArray(v)) return `[${v.map(yamlValue).join(', ')}]`
  if (v && typeof v === 'object') return `{ ${Object.entries(v).map(([k, x]) => `${k}: ${yamlValue(x)}`).join(', ')} }`
  return String(v)
}

function blueprintMd({ front = {}, slots = [], values = [], failures = [] } = {}) {
  const fm = {
    type: 'Blueprint',
    title: '测试族',
    family: 'demo',
    derived_from: ['../cases/case-a.md', '../cases/case-b.md'],
    evidence_mix: { paper: 2 },
    roles: ['rule-extraction', 'codegen'],
    ...front,
  }
  const fmLines = Object.entries(fm).map(([k, v]) => `${k}: ${yamlValue(v)}`)
  const row = (cells) => `| ${cells.join(' | ')} |`
  return [
    '---',
    ...fmLines,
    '---',
    '',
    '## 槽（骨架）',
    '',
    row(['槽', '类型', '依赖', '输入', '输出', '不变量', '验收', '变体']),
    '|---|---|---|---|---|---|---|---|',
    ...slots.map(row),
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
  ].join('\n')
}

const GOOD_SLOTS = [
  ['rule-inventory', 'artifact', '—', '源码', '规则清单', '规则必须显式成条', 'rule_count > 0', '必选'],
  ['codegen', 'step', 'rule-inventory', '规则清单', 'C# 工程', '单次生成', 'equivalence >= 0.70', '必选'],
]
const GOOD_VALUES = [
  ['rule-inventory', 'case-a', '331'],
  ['rule-inventory', 'case-b', '120'],
  ['codegen', 'case-a', '单次'],
  ['codegen', 'case-b', '迭代'],
]
const GOOD_FAILURES = [['codegen', '整块缺失', '规则散落', '逐条对账', '6 倍 token']]

function runBp(opts) {
  const content = blueprintMd(opts)
  const parsed = parseBlueprint(content, 'bp.md')
  return [...parsed.issues, ...validateBlueprint(parsed, 'bp.md')]
}

test('合法蓝图：没有 FAIL', () => {
  const issues = runBp({ slots: GOOD_SLOTS, values: GOOD_VALUES, failures: GOOD_FAILURES })
  assert.deepEqual(issues.filter((i) => i.level === 'FAIL'), [])
})

test('E_TYPE：不是 Blueprint', () => {
  const issues = runBp({ front: { type: 'Fact' }, slots: GOOD_SLOTS, values: GOOD_VALUES, failures: GOOD_FAILURES })
  assert.ok(has(issues, 'E_TYPE'))
})

test('E_FAMILY_ONE_CASE：derived_from 只有 1 个案例', () => {
  const issues = runBp({
    front: { derived_from: ['../cases/case-a.md'] },
    slots: GOOD_SLOTS,
    values: GOOD_VALUES,
    failures: GOOD_FAILURES,
  })
  assert.ok(has(issues, 'E_FAMILY_ONE_CASE'))
})

test('E_SLOT_CYCLE：依赖成环', () => {
  const slots = [
    ['a', 'step', 'b', 'in', 'out', '不变量', 'x > 0', '必选'],
    ['b', 'step', 'a', 'in', 'out', '不变量', 'x > 0', '必选'],
  ]
  const issues = runBp({ slots, values: GOOD_VALUES, failures: [] })
  const cycle = issues.find((i) => i.code === 'E_SLOT_CYCLE')
  assert.ok(cycle)
  assert.match(cycle.message, /a → b → a/)
})

test('E_SLOT_NO_CONTRACT：输入输出同时为空', () => {
  const slots = [['lonely', 'step', '—', '—', '—', '不变量', 'x > 0', '必选']]
  const issues = runBp({ slots, values: [], failures: [] })
  assert.ok(has(issues, 'E_SLOT_NO_CONTRACT'))
})

test('E_SLOT_NO_ACCEPTANCE：验收是散文', () => {
  const slots = [['a', 'step', '—', 'in', 'out', '不变量', '看起来对', '必选']]
  const issues = runBp({ slots, values: [], failures: [] })
  assert.ok(has(issues, 'E_SLOT_NO_ACCEPTANCE'))
})

test('验收列写 no-check: 理由 可以豁免', () => {
  const slots = [['a', 'role', '—', 'in', 'out', '不变量', 'no-check: 人工评审', '可选']]
  const issues = runBp({ slots, values: [], failures: [] })
  assert.ok(!has(issues, 'E_SLOT_NO_ACCEPTANCE'))
})

test('E_BLUEPRINT_TOO_BIG / W_BLUEPRINT_TOO_BIG：槽数上限', () => {
  const make = (n) =>
    Array.from({ length: n }, (_, i) => [`s${i}`, 'artifact', '—', 'in', 'out', '不变量', 'x > 0', '必选'])
  assert.ok(has(runBp({ slots: make(21) }), 'E_BLUEPRINT_TOO_BIG'))
  assert.ok(has(runBp({ slots: make(16) }), 'W_BLUEPRINT_TOO_BIG'))
  assert.ok(!has(runBp({ slots: make(15) }), 'E_BLUEPRINT_TOO_BIG'))
})

test('E_BLUEPRINT_SHAPE：缺表 / 表头不对 / 悬空依赖 / id 重复', () => {
  const noTable = blueprintMd({ slots: GOOD_SLOTS, values: [], failures: [] }).replace('## 取值（分叉记录）', '## 别的')
  assert.ok(has(parseBlueprint(noTable, 'bp.md').issues, 'E_BLUEPRINT_SHAPE'))

  const wrongHeader = blueprintMd({ slots: GOOD_SLOTS, values: [], failures: [] }).replace(
    '| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |',
    '| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 |',
  )
  assert.ok(has(parseBlueprint(wrongHeader, 'bp.md').issues, 'E_BLUEPRINT_SHAPE'))

  const dangling = [['a', 'step', 'ghost', 'in', 'out', '不变量', 'x > 0', '必选']]
  assert.ok(has(runBp({ slots: dangling }), 'E_BLUEPRINT_SHAPE'))

  const dup = [
    ['a', 'step', '—', 'in', 'out', '不变量', 'x > 0', '必选'],
    ['a', 'step', '—', 'in', 'out', '不变量', 'x > 0', '必选'],
  ]
  assert.ok(has(runBp({ slots: dup }), 'E_BLUEPRINT_SHAPE'))
})

test('失败表四列必须齐全', () => {
  const issues = runBp({ slots: GOOD_SLOTS, values: GOOD_VALUES, failures: [['codegen', '症状', '', '发现', '代价']] })
  assert.ok(issues.some((i) => i.code === 'E_BLUEPRINT_SHAPE' && /原因/.test(i.message)))
})

test('W_SINGLE_CASE_INVARIANT：某槽只被一个案例支撑', () => {
  const values = [['codegen', 'case-a', '单次']]
  const issues = runBp({ slots: GOOD_SLOTS, values, failures: GOOD_FAILURES })
  const w = issues.filter((i) => i.code === 'W_SINGLE_CASE_INVARIANT').map((i) => i.message)
  assert.equal(w.length, 2)
})

test('E_BLUEPRINT_INCOMPLETE：缺 family / roles', () => {
  assert.ok(has(runBp({ front: { family: '' } }), 'E_BLUEPRINT_INCOMPLETE'))
  assert.ok(has(runBp({ front: { roles: [] } }), 'E_BLUEPRINT_INCOMPLETE'))
})

test('parseDeps / parseIO / parseVariant', () => {
  assert.deepEqual(parseDeps('a, !b'), { requires: ['a'], excludes: ['b'] })
  assert.deepEqual(parseDeps('—'), { requires: [], excludes: [] })
  assert.deepEqual(parseIO('规则: 清单, 配置'), [
    { name: '规则', type: '清单' },
    { name: '配置', type: '' },
  ])
  assert.deepEqual(parseVariant(''), { variant: 'required', group: null })
  assert.deepEqual(parseVariant('择一:stakeholder'), { variant: 'alternative', group: 'stakeholder' })
  assert.deepEqual(parseVariant('乱写'), { variant: null, group: null })
})

// ── 案例 ─────────────────────────────────────────────────────────────

function caseMd(front = {}, body = '正文。\n') {
  const base = {
    type: 'Case',
    title: '案例：测试',
    family: 'demo',
    source: { kind: 'paper', resource: 'https://arxiv.org/abs/0000.00000', verifiability: 'public' },
    sources: [{ id: 's1', resource: 'https://arxiv.org/abs/0000.00000' }],
    envelope: { cost_usd: 1 },
    parts: [{ id: 'p1', role: 'codegen' }],
    failures: [{ where: 'p1', symptom: '症状', cause: '原因', detection: '发现', cost: '代价' }],
    checks: [{ claim: '等价率', criterion: '>= 0.70' }],
    ...front,
  }
  const lines = Object.entries(base).map(([k, v]) => `${k}: ${yamlValue(v)}`)
  return ['---', ...lines, '---', '', body].join('\n')
}

function runCase(front, body) {
  const parsed = parseCase(caseMd(front, body), 'c.md')
  return [...parsed.issues, ...validateCase(parsed, 'c.md')]
}

test('合法案例：没有 FAIL', () => {
  assert.deepEqual(runCase({}).filter((i) => i.level === 'FAIL'), [])
})

test('E_CASE_INCOMPLETE：缺 family/parts/failures/checks/envelope', () => {
  assert.ok(has(runCase({ family: '' }), 'E_CASE_INCOMPLETE'))
  assert.ok(has(runCase({ parts: [] }), 'E_CASE_INCOMPLETE'))
  assert.ok(has(runCase({ failures: [] }), 'E_CASE_INCOMPLETE'))
  assert.ok(has(runCase({ checks: [] }), 'E_CASE_INCOMPLETE'))
  assert.ok(has(runCase({ envelope: {} }), 'E_CASE_INCOMPLETE'))
  assert.ok(has(runCase({ failures: [{ where: 'p1' }] }), 'E_CASE_INCOMPLETE'))
})

test('E_CASE_UNPINNED：oss 没钉 commit', () => {
  const front = { source: { kind: 'oss', resource: 'https://github.com/x/y', verifiability: 'public' } }
  assert.ok(has(runCase(front), 'E_CASE_UNPINNED'))
  const pinned = { source: { kind: 'oss', resource: 'https://github.com/x/y', pin: { commit: 'abc123' } } }
  assert.ok(!has(runCase(pinned), 'E_CASE_UNPINNED'))
})

test('E_CASE_NO_ATTESTATION：internal 没有见证人', () => {
  const front = { source: { kind: 'internal', verifiability: 'attested' } }
  assert.ok(has(runCase(front), 'E_CASE_NO_ATTESTATION'))
  const attested = { source: { kind: 'internal', attestation: 'human:lime', verifiability: 'attested' } }
  assert.ok(!has(runCase(attested), 'E_CASE_NO_ATTESTATION'))
})

test('W_CASE_MARKETING：commercial 没有失败', () => {
  const front = {
    source: { kind: 'commercial', resource: 'https://vendor.example/case', verifiability: 'public' },
    failures: [],
  }
  const issues = runCase(front)
  assert.ok(has(issues, 'W_CASE_MARKETING'))
  assert.ok(!has(issues, 'E_CASE_INCOMPLETE'))
  assert.equal(issues.find((i) => i.code === 'W_CASE_MARKETING').level, 'WARN')
})

test('E_TYPE：案例 type 写错', () => {
  assert.ok(has(runCase({ type: 'Fact' }), 'E_TYPE'))
})

// ── 族 ───────────────────────────────────────────────────────────────

function parsedCase(file, family, kind = 'paper') {
  return {
    file,
    doc: { family, source: { kind }, parts: [{ id: 'p1', role: 'codegen' }] },
  }
}

function parsedBp(overrides = {}) {
  const content = blueprintMd({
    front: { derived_from: ['../cases/case-a.md', '../cases/case-b.md'], ...overrides.front },
    slots: GOOD_SLOTS,
    values: GOOD_VALUES,
    failures: GOOD_FAILURES,
  })
  const p = parseBlueprint(content, 'blueprints/demo.md')
  p.file = 'blueprints/demo.md'
  return p
}

test('族级：案例族名不符 / 引用了不存在的案例 / 角色不在词表', () => {
  const bp = parsedBp()
  const cases = [parsedCase('cases/case-a.md', 'other'), parsedCase('cases/case-b.md', 'demo')]
  const issues = validateFamily({ blueprint: bp, cases })
  assert.ok(has(issues, 'E_BLUEPRINT_INCOMPLETE'))

  const missing = validateFamily({ blueprint: bp, cases: [parsedCase('cases/case-b.md', 'demo')] })
  assert.ok(missing.some((i) => /不存在/.test(i.message)))

  const badRole = parsedCase('cases/case-a.md', 'demo')
  badRole.doc.parts = [{ id: 'p1', role: '不认识的角色' }]
  const roleIssues = validateFamily({ blueprint: bp, cases: [badRole, parsedCase('cases/case-b.md', 'demo')] })
  assert.ok(roleIssues.some((i) => /受控词表/.test(i.message)))
})

test('族级：E_FAMILY_ONE_CASE 与 evidence_mix 不一致', () => {
  const bp = parsedBp({ front: { evidence_mix: { paper: 1, oss: 1 } } })
  const one = validateFamily({ blueprint: bp, cases: [parsedCase('cases/case-a.md', 'demo')] })
  assert.ok(has(one, 'E_FAMILY_ONE_CASE'))

  const mix = validateFamily({
    blueprint: bp,
    cases: [parsedCase('cases/case-a.md', 'demo'), parsedCase('cases/case-b.md', 'demo')],
  })
  assert.ok(mix.some((i) => /evidence_mix/.test(i.message)))
})

// ── 填充报告 ─────────────────────────────────────────────────────────

test('E_FILL_NO_PROVENANCE：有 fill 没出处', () => {
  const report = { slots: [{ slot: 'codegen', fill: '单次生成', provenance: [] }] }
  assert.ok(has(validateFillReport(report, new Set(['codegen'])), 'E_FILL_NO_PROVENANCE'))
  const ok = { slots: [{ slot: 'codegen', fill: '单次生成', provenance: ['case-a'] }] }
  assert.deepEqual(validateFillReport(ok, new Set(['codegen'])), [])
})

test('填充报告指向不存在的槽', () => {
  const report = { slots: [{ slot: 'ghost', fill: 'x', provenance: ['a'] }] }
  assert.ok(has(validateFillReport(report, new Set(['codegen'])), 'E_BLUEPRINT_SHAPE'))
})

test('E_SLOT_NO_ACCEPTANCE：验收为空也算不合格（不能被空串绕过去）', () => {
  const slots = [['a', 'step', '—', 'in', 'out', '不变量', '', '必选']]
  const issues = runBp({ slots, values: [], failures: [] })
  assert.ok(has(issues, 'E_SLOT_NO_ACCEPTANCE'))
})

test('E_SLOT_NO_ACCEPTANCE：多判据里有一条算不出就整条不合格', () => {
  const slots = [['a', 'step', '—', 'in', 'out', '不变量', 'n == 0；count(x) > 0', '必选']]
  const issues = runBp({ slots, values: [], failures: [] })
  assert.ok(has(issues, 'E_SLOT_NO_ACCEPTANCE'))
})
