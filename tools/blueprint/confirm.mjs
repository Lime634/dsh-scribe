#!/usr/bin/env node
// 确认（签字）：把"谁在什么时候核过"写进文件，而不是只留在脑子里。
//
// 两级签字，别混：
//   human:<id> —— 判断类。这类项目值不值得学、骨架该长这样，机器核不了，只能人签。
//   ai:<id>    —— 对账类。数字有没有出处、失败点是不是真部件、验收式能不能算。
//                 必须带 --from <verify.json>（verify.mjs 的产物），且哈希要对上当前文件：
//                 签的是"这份内容的这几项对账过了"，不是"AI 觉得不错"。
//
// 案例：字段与数字能回原文 → status: confirmed + verified。
// 蓝图：逐槽认过不变量/验收 → confirmed_slots + verified；全部槽都认过才升 confirmed。
// 没有这一步，E_BLUEPRINT_NO_IMPL、E_CASE_UNVERIFIED 这些"确认后的规则"永远不会生效。
//
// 用法：
//   node tools/blueprint/confirm.mjs --root <包目录> --case cases/x.md [--by human:lime] [--json]
//   node tools/blueprint/confirm.mjs --root <包目录> --case cases/x.md --by ai:verifier --from <verify.json>
//   node tools/blueprint/confirm.mjs --root <包目录> --blueprint blueprints/f.md --all [--by ...] [--json]
//   node tools/blueprint/confirm.mjs --root <包目录> --blueprint blueprints/f.md --slot codegen [--slot verify] [--by ...]
//   node tools/blueprint/confirm.mjs --root <包目录> --family 族 --auto-ai [--json]   # 对账过就签，没过留 draft
// 退出码：0 已确认 · 1 内容不合格 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { parseCase, validateCase, parseBlueprint, validateBlueprint, validateFamily } from '../../src/blueprint/schema.js'
import { parseYaml } from '../../src/yaml.js'
import { splitDocument } from '../../src/text.js'
import { serializeFrontmatter } from '../../src/bundle.js'
import { verifyCase, verifyFamily } from './verify.mjs'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const argAll = (name) => {
  const out = []
  for (let i = 0; i < args.length; i++) if (args[i] === name && args[i + 1]) out.push(args[i + 1])
  return out
}
const json = args.includes('--json')
const autoAi = args.includes('--auto-ai')
const fromArg = argOf('--from', '')
const familyArg = argOf('--family', '')
const root = path.resolve(argOf('--root', '.'))
const caseArg = argOf('--case', '')
const bpArg = argOf('--blueprint', '')
const all = args.includes('--all')
const slots = argAll('--slot')
const by = argOf('--by', autoAi ? 'ai:verifier' : `human:${process.env.USER || 'owner'}`)
const isAi = /^ai:.+/.test(by)

const usage =
  '用法：confirm.mjs --root <包> (--case <文件> | --blueprint <文件> [--all|--slot <id>] | --family <族> --auto-ai) [--by human:<id>|ai:<id> [--from <verify.json>]] [--json]'

if (!caseArg && !bpArg && !(autoAi && familyArg)) {
  console.error(usage)
  process.exit(2)
}
if (caseArg && bpArg) {
  console.error('一次只确认一个对象：--case 或 --blueprint')
  process.exit(2)
}
if (!isAi && !/^human:.+/.test(by)) {
  console.error('--by 必须是 human:<id> 或 ai:<id>')
  process.exit(2)
}
// AI 签字必须带证据：签的是"这份内容对账过了"，不是"AI 觉得不错"。
if (isAi && !fromArg && !autoAi) {
  console.error('ai:<id> 签字必须带 --from <verify.json>（先跑 verify.mjs），或用 --auto-ai 让工具自己核')
  process.exit(2)
}
if (!isAi && fromArg) {
  console.error('--from 只对 ai:<id> 生效：人签字不需要对账文件')
  process.exit(2)
}

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex')

// 只允许包内相对路径：确认动作不该能写到库外。
function inside(file) {
  const full = path.resolve(root, file)
  const rel = path.relative(root, full)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    console.error(`文件不在包里：${file}`)
    process.exit(2)
  }
  if (!fs.existsSync(full)) {
    console.error(`文件不存在：${full}`)
    process.exit(2)
  }
  return full
}

function done(payload) {
  if (json) console.log(JSON.stringify(payload))
  else if (payload.ok) console.log(payload.text)
  else for (const f of payload.findings ?? []) console.log(`${f.level}  ${f.code}  ${f.message}`)
  process.exit(payload.ok ? 0 : 1)
}

const now = new Date().toISOString()

// 对账证据放在状态目录，不放进包：它是"核过的记录"，不是知识本体。
function scribeDir() {
  const parent = path.dirname(root)
  if (path.basename(parent) === 'packs') return path.join(parent, '.scribe', path.basename(root))
  return path.join(root, '.scribe')
}

function writeEvidence(rel, payload) {
  const dir = path.join(scribeDir(), 'verify')
  fs.mkdirSync(dir, { recursive: true })
  const name = `${path.basename(rel, '.md').replace(/[^\w.\-\u4e00-\u9fa5]/g, '_')}.json`
  const file = path.join(dir, name)
  fs.writeFileSync(file, JSON.stringify(payload, null, 2) + '\n')
  return file
}

// 读 --from 的对账结果：必须 ok、必须是这份内容的哈希。
// 内容改过就失效，不靠记忆——不然"改三个字"就能让旧签字继续有效。
function checkEvidence(hash, kind) {
  const file = path.resolve(fromArg)
  if (!fs.existsSync(file)) {
    console.error(`没有这个对账结果：${file}`)
    process.exit(2)
  }
  let payload = null
  try {
    payload = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    console.error(`对账结果不是 JSON：${e.message}`)
    process.exit(2)
  }
  if (payload.kind && payload.kind !== kind) {
    console.error(`这份对账结果是给 ${payload.kind} 的，不是给 ${kind} 的`)
    process.exit(2)
  }
  if (payload.ok !== true) {
    done({
      ok: false,
      findings: [{ level: 'FAIL', code: 'E_VERIFY_FAILED', message: `对账没全过，不能签：${payload.file ?? ''}` }],
    })
  }
  if (payload.sha256 !== hash) {
    done({
      ok: false,
      findings: [
        {
          level: 'FAIL',
          code: 'E_VERIFY_STALE',
          message: '对账结果不是这份内容的（文件改过了）：重跑 verify.mjs 再签',
        },
      ],
    })
  }
  return { method: 'ai-verify', evidence: file, content_hash: hash, checks: (payload.checks ?? []).length }
}

function entryFor(hash, kind) {
  if (!isAi) return { by, at: now }
  // 自动模式的对账证据由调用方算好写进 frontmatter；手动模式才需要 --from。
  if (!fromArg) return { by, at: now }
  return { by, at: now, ...checkEvidence(hash, kind) }
}

function signCase(full, rel, extra = {}) {
  const content = fs.readFileSync(full, 'utf8')
  const split = splitDocument(content)
  const doc = split.frontmatter ? parseYaml(split.frontmatter) : null
  if (!doc) done({ ok: false, findings: [{ level: 'FAIL', code: 'E_CASE_INCOMPLETE', message: '没有 frontmatter' }] })
  if (String(doc.type).trim() !== 'Case') done({ ok: false, findings: [{ level: 'FAIL', code: 'E_TYPE', message: '不是 Case' }] })
  const verified = Array.isArray(doc.verified) ? doc.verified : []
  const entry = { ...entryFor(sha256(content), 'case'), ...extra }
  // 写 stable 而不是 confirmed：status 用 OKF 的词，确认这件事由 verified 表达
  const next = { ...doc, status: 'stable', verified: [...verified, entry] }
  const parsed = parseCase(serializeFrontmatter(next) + split.body, rel)
  const findings = [...parsed.issues, ...validateCase(parsed, rel)]
  if (findings.some((f) => f.level === 'FAIL')) return { ok: false, findings }
  fs.writeFileSync(full, serializeFrontmatter(next) + split.body)
  return { ok: true, kind: 'case', file: rel, status: 'stable', by, at: now }
}

function signBlueprint(full, rel, want, extra = {}) {
  const content = fs.readFileSync(full, 'utf8')
  const split = splitDocument(content)
  const doc = split.frontmatter ? parseYaml(split.frontmatter) : null
  if (!doc) done({ ok: false, findings: [{ level: 'FAIL', code: 'E_BLUEPRINT_INCOMPLETE', message: '没有 frontmatter' }] })
  const parsed = parseBlueprint(content, rel)
  const baseFails = [...parsed.issues, ...validateBlueprint(parsed, rel)].filter((f) => f.level === 'FAIL')
  if (baseFails.length) return { ok: false, findings: baseFails }

  const slotIds = (parsed.tables.slots?.rows ?? []).map((r) => String(r.cells[0] ?? '').trim()).filter(Boolean)
  const unknown = want.filter((s) => !slotIds.includes(s))
  if (unknown.length) {
    console.error(`蓝图里没有这些槽：${unknown.join('、')}`)
    process.exit(2)
  }
  const prev = Array.isArray(doc.confirmed_slots) ? doc.confirmed_slots.map(String) : []
  const confirmedSlots = [...new Set([...prev, ...want])]
  const verified = Array.isArray(doc.verified) ? doc.verified : []
  const entry = { ...entryFor(sha256(content), 'blueprint'), ...extra }
  const next = {
    ...doc,
    confirmed_slots: confirmedSlots,
    verified: [...verified, entry],
    status: slotIds.every((id) => confirmedSlots.includes(id)) ? 'stable' : 'draft',
  }

  // 确认后的状态必须自己站得住：confirmed 要求每槽有实现件、每个槽都确认过，
  // 且族级校验也要过（derived_from 的案例真的存在、evidence_mix 对得上）。
  const casesDir = path.join(root, 'cases')
  let siblings = []
  try {
    siblings = fs
      .readdirSync(casesDir)
      .filter((n) => n.endsWith('.md') && n !== 'index.md')
      .map((n) => {
        const file = `cases/${n}`
        const parsedCase = parseCase(fs.readFileSync(path.join(casesDir, n), 'utf8'), file)
        return { file, doc: parsedCase.doc }
      })
  } catch {
    siblings = []
  }
  const after = parseBlueprint(serializeFrontmatter(next) + split.body, rel)
  after.file = rel
  const afterFails = [...after.issues, ...validateBlueprint(after, rel), ...validateFamily({ blueprint: after, cases: siblings })].filter(
    (f) => f.level === 'FAIL',
  )
  if (afterFails.length) return { ok: false, findings: afterFails }
  fs.writeFileSync(full, serializeFrontmatter(next) + split.body)
  return {
    ok: true,
    kind: 'blueprint',
    file: rel,
    status: next.status,
    confirmed_slots: confirmedSlots,
    total_slots: slotIds.length,
    by,
    at: now,
    text:
      next.status === 'confirmed'
        ? `蓝图已确认（${slotIds.length}/${slotIds.length} 槽）：${rel}`
        : `已确认 ${confirmedSlots.length}/${slotIds.length} 槽：${rel}（还差 ${slotIds.length - confirmedSlots.length} 个）`,
  }
}

// ── 自动对账签收：能机器核的让机器签，核不过的留 draft 并说清哪条不过 ──
if (autoAi && familyArg) {
  const fam = verifyFamily(familyArg)
  const signed = []
  const skipped = []
  const failed = []
  for (const r of fam.cases) {
    const full = path.join(root, r.file)
    const doc = parseYaml(splitDocument(fs.readFileSync(full, 'utf8')).frontmatter ?? '') ?? {}
    if (String(doc.status ?? '').trim() === 'confirmed') {
      skipped.push({ file: r.file, why: '已确认过' })
      continue
    }
    if (!r.ok) {
      const bad = r.checks.filter((c) => c.ok === false && c.hard !== false)
      const why = bad.map((c) => `${c.id}：${c.detail}`).join('；') || '对账没过'
      failed.push({ file: r.file, why })
      skipped.push({ file: r.file, why })
      continue
    }
    const evidence = writeEvidence(r.file, r)
    const res = signCase(full, r.file, { evidence, content_hash: r.sha256, method: 'ai-verify', checks: r.checks.length })
    if (res.ok) signed.push(r.file)
    else skipped.push({ file: r.file, why: res.findings.map((f) => f.code).join('；') })
  }
  if (fam.blueprint && failed.length) {
    // 同族还有案例对不过：蓝图是从这些案例抽出来的，这时候签它等于替坏数据背书。
    skipped.push({ file: fam.blueprint.file, why: `同族案例还有 ${failed.length} 个对不过，先修案例` })
  } else if (fam.blueprint) {
    const bpFull = path.join(root, fam.blueprint.file)
    const bpStatus = String(parseYaml(splitDocument(fs.readFileSync(bpFull, 'utf8')).frontmatter ?? '')?.status ?? '').trim()
    if (bpStatus === 'confirmed') {
      skipped.push({ file: fam.blueprint.file, why: '已确认过' })
    } else if (fam.blueprint.ok) {
      const slotIds = (parseBlueprint(fs.readFileSync(bpFull, 'utf8'), fam.blueprint.file).tables.slots?.rows ?? [])
        .map((r) => String(r.cells[0] ?? '').trim())
        .filter(Boolean)
      const evidence = writeEvidence(fam.blueprint.file, fam.blueprint)
      const res = signBlueprint(bpFull, fam.blueprint.file, slotIds, {
        evidence,
        content_hash: fam.blueprint.sha256,
        method: 'ai-verify',
        checks: fam.blueprint.checks.length,
      })
      if (res.ok) signed.push(fam.blueprint.file)
      else skipped.push({ file: fam.blueprint.file, why: res.findings.map((f) => `${f.code} ${f.message}`).join('；') })
    } else {
      const bad = fam.blueprint.checks.filter((c) => !c.ok)
      skipped.push({ file: fam.blueprint.file, why: bad.map((c) => `${c.id}：${c.detail}`).join('；') })
    }
  }
  const text = !signed.length && !failed.length
    ? '都签过了，没有要动的'
    : `AI 对账签收：签了 ${signed.length} 个${signed.length ? `（${signed.join('、')}）` : ''}${skipped.length ? `；没签 ${skipped.length} 个：${skipped.map((s) => `${s.file}（${s.why}）`).join('；')}` : ''}`
  if (json) console.log(JSON.stringify({ ok: failed.length === 0, signed, skipped, by, at: now, text }))
  else console.log(text)
  process.exit(failed.length === 0 ? 0 : 1)
}

// ── 单个对象 ──────────────────────────────────────────────────────
if (caseArg) {
  const full = inside(caseArg)
  const res = signCase(full, caseArg)
  if (!res.ok) done({ ok: false, findings: res.findings })
  done({ ok: true, ...res, text: `已确认案例：${caseArg}${isAi ? `（${by}，带对账证据）` : ''}` })
}

const full = inside(bpArg)
const parsedForSlots = parseBlueprint(fs.readFileSync(full, 'utf8'), bpArg)
const slotIds = (parsedForSlots.tables.slots?.rows ?? []).map((r) => String(r.cells[0] ?? '').trim()).filter(Boolean)
const want = all ? slotIds : slots
if (!want.length) {
  console.error('要确认哪些槽？用 --slot <id> 或 --all')
  process.exit(2)
}
const res = signBlueprint(full, bpArg, want)
if (!res.ok) done({ ok: false, findings: res.findings })
done({ ok: true, ...res })
