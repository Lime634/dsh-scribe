#!/usr/bin/env node
// 项目流程（确定性部分）：把一个"要做的项目"从命名推到可施工，撞到第一个闸门就停。
//
// 为什么不是一条自动跑完的流水线：有些步必须人做——
//   案例要可查可钉（E_CASE_UNPINNED / E_CASE_NO_ATTESTATION）、
//   蓝图的不变量与验收要人写、report.json 只能由执行者填。
// 所以这里只做"推进到下一个需要人的地方"，并把缺什么写进 project.json。
//
// 用法：
//   node tools/blueprint/project.mjs new    --family <族> [--pack <包目录>] [--name 名] [--goal 目] [--lib <库根>] [--json]
//   node tools/blueprint/project.mjs run    --project <runs/<slug> 或 project.json> [--json]
//   node tools/blueprint/project.mjs status --project <runs/<slug> 或 project.json> [--json]
// 退出码：0 推进成功（可能停在闸门）· 1 某一步失败 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseCase, validateCase, isConfirmedDoc } from '../../src/blueprint/schema.js'
import { scanBlueprints, FILL_MIN } from '../../src/blueprints.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const tools = here
const args = process.argv.slice(2)
const cmd = args[0]
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const Die = (code, msg) => {
  console.error(msg)
  process.exit(code)
}

// 库根：从包目录往上找到含 packs/ 的那一层；状态与 runs 都落在库根下。
function inferLib(p) {
  let dir = path.resolve(p)
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'packs'))) return dir
    const up = path.dirname(dir)
    if (up === dir) break
    dir = up
  }
  return null
}
const libArg = argOf('--lib', '')
const packArg = argOf('--pack', '')

function resolvePack(lib, packArg) {
  if (packArg) {
    const p = path.resolve(packArg)
    return { dir: p, slug: path.basename(p) }
  }
  const packsDir = lib ? path.join(lib, 'packs') : ''
  if (!packsDir || !fs.existsSync(packsDir)) return null
  const subs = fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => path.join(packsDir, d.name))
    .filter((p) => fs.existsSync(path.join(p, 'index.md')))
  return subs.length ? { dir: subs[0], slug: path.basename(subs[0]) } : null
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}
function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2))
  fs.renameSync(tmp, file)
}

function casesOfFamily(packDir, family) {
  const dir = path.join(packDir, 'cases')
  let names = []
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.md') && n !== 'index.md')
  } catch {
    return { ok: [], bad: [] }
  }
  const ok = []
  const bad = []
  const unconfirmed = []
  const signers = { human: 0, ai: 0 }
  for (const name of names) {
    const content = fs.readFileSync(path.join(dir, name), 'utf8')
    const parsed = parseCase(content, `cases/${name}`)
    if (!parsed.doc) {
      bad.push({ name, reason: parsed.issues[0]?.message ?? '读不出来' })
      continue
    }
    if (String(parsed.doc.family ?? '').trim() !== family) continue
    const fail = validateCase(parsed, `cases/${name}`).filter((i) => i.level === 'FAIL')
    if (fail.length) bad.push({ name, reason: `${fail[0].code} ${fail[0].message}` })
    else {
      ok.push(name)
      if (!isConfirmedDoc(parsed.doc)) unconfirmed.push(name)
      else {
        for (const v of Array.isArray(parsed.doc.verified) ? parsed.doc.verified : []) {
          if (/^ai:/.test(String(v?.by ?? ''))) signers.ai++
          else signers.human++
        }
      }
    }
  }
  return { ok, bad, unconfirmed, signers }
}

// 一个项目同一时间只让一个进程推进：两个进程各自读旧状态再写回，会把阶段覆盖掉。
// 锁文件在 run 目录里；超过 60 秒的锁当残留（进程崩了不会永远锁住）。
// 锁只防"两个进程同时写"。EEXIST 才是真并发；EROFS/EACCES 是沙箱不给写，
// 报成"另一个进程"会把人引到错的方向（以前就这么骗过我一次）。
// optional：只读评估（status）在没有写权限时退化成不加锁、也不写回状态。
function lockProject(dir, { optional = false } = {}) {
  const file = path.join(dir, '.lock')
  try {
    const st = fs.statSync(file)
    if (Date.now() - st.mtimeMs > 60_000) fs.unlinkSync(file)
  } catch {
    /* 没有锁就是没锁 */
  }
  try {
    fs.writeFileSync(file, String(process.pid), { flag: 'wx' })
  } catch (e) {
    if (e?.code === 'EEXIST') Die(1, `另一个进程正在推进这个项目（${file}）；等它跑完再试`)
    if (optional) return { unlock: () => {}, locked: false }
    Die(1, `项目目录不可写（${e?.code ?? '?'}）：${file}`)
  }
  const unlock = () => {
    try {
      fs.unlinkSync(file)
    } catch {
      /* 已经没了 */
    }
  }
  return { unlock, locked: true }
}

// 缺口 → 补料清单：写一份人能照做的清单，而不是只说"缺 X"。
// 查词从这条槽的失败史里抽——失败史是"这类项目在哪坏过"，比槽名更接近真实材料。
function writeShoppingList(ctx, bp, gaps, st) {
  const lines = [`# 补料清单 · ${ctx.state.family}`, '', `项目：${ctx.state.slug}`, '']
  lines.push('这些槽在库里找不到够格的填料（≥' + FILL_MIN + '）。补料之后再跑一次找填料。', '')
  for (const gap of gaps) {
    const state = st?.slots?.[`${bp.family}/${gap.id}`] ?? null
    const top = state && Number.isFinite(Number(state.top_score)) ? Number(state.top_score) : null
    const cands = state ? ['constraints', 'procedures', 'decisions', 'facts'].reduce((n, k) => n + (Array.isArray(state[k]) ? state[k].length : 0), 0) : 0
    lines.push(`## ${gap.id}（${gap.kind || '槽'}）`, '')
    lines.push(`- 现状：${cands} 个候选${top !== null ? `，最高分 ${top.toFixed(2)}` : ''}${cands ? '，都低于阈值' : '，库里没有相关材料'}`)
    if (gap.invariants?.length) lines.push(`- 这条槽要守的：${gap.invariants.join('；')}`)
    if (gap.acceptance) lines.push(`- 验收：\`\`${gap.acceptance}\`\``)
    const words = new Set()
    for (const f of gap.failures ?? []) {
      for (const part of String(f.symptom ?? '').split(/[，。；、,;：:（）()]/)) {
        const w = part.trim()
        if (w.length >= 4) words.add(w)
      }
    }
    const queries = [...words].slice(0, 4)
    if (queries.length) {
      lines.push(`- 建议查词（失败史里抽的）：${queries.map((q) => `\`${q}\``).join('、')}`)
      lines.push(`  \`ask.mjs "${queries[0]}" --top 10\``)
    } else {
      lines.push(`- 建议查词：\`${gap.id}\` 这个词本身`)
    }
    if (gap.id) lines.push(`- 手上有材料就抽进来：\`/scribe ingest <文件或网址>\``)
    lines.push('')
  }
  lines.push('## 补完怎么继续', '', '1. `/scribe ingest <文件>`（或面板里 ingest）；', '2. 跑一次找填料（`scribe_fill` 或推进时自动跑）；', '3. 缺口清零后项目会自己往下走。', '')
  const file = path.join(ctx.dir, '补料.md')
  fs.writeFileSync(file, lines.join('\n'))
  return file
}

function runTool(script, argv) {
  const r = spawnSync(process.execPath, [path.join(tools, script), ...argv], { encoding: 'utf8' })
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
}

// ── 阶段 ────────────────────────────────────────────────────────────
// 每个阶段：probe(ctx) 说"现在能不能过"，act(ctx) 是能自动做的那部分。
// 顺序就是依赖顺序；允许重复执行（都写成幂等）。
const STAGES = [
  {
    id: 'cases',
    label: '案例',
    probe(ctx) {
      const { ok, bad, unconfirmed, signers } = casesOfFamily(ctx.packDir, ctx.state.family)
      if (ok.length < 2) {
        return {
          status: 'blocked',
          detail: `同族案例 ${ok.length} 个，至少要 2 个`,
          need: `补 ${2 - ok.length} 个同族案例${bad.length ? `；另有 ${bad.length} 个不合格：${bad[0].name}（${bad[0].reason}）` : ''}`,
        }
      }
      // 案例不是"文件存在"就算数：人核过数字能不能回原文，才写 confirmed。
      if (unconfirmed.length) {
        return {
          status: 'blocked',
          detail: `${ok.length} 个案例里 ${unconfirmed.length} 个还没人核`,
          need: `确认案例：${unconfirmed.join('、')}（面板里每条案例点「确认」，或 blueprint confirm --case <文件>）`,
        }
      }
      // 担保来源要写在脸上：AI 对账签的案例也能过闸，但人得知道这批签字是谁给的。
      const who = signers.ai ? `人签 ${signers.human}、AI 对账签 ${signers.ai}` : `人签 ${signers.human}`
      return { status: 'pass', detail: `${ok.length} 个同族案例（全部已确认：${who}）` }
    },
    act() {
      return { ran: false }
    },
  },
  {
    id: 'blueprint',
    label: '蓝图',
    probe(ctx) {
      const dir = path.join(ctx.packDir, 'blueprints')
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'index.md') : []
      if (!files.length) return { status: 'blocked', detail: '包里没有蓝图', need: '生成骨架（本流程会做），再人填不变量与验收' }
      const bp = scanBlueprints(ctx.lib).families.find((f) => f.family === ctx.state.family)
      if (!bp) return { status: 'blocked', detail: `包里没有族 ${ctx.state.family} 的蓝图`, need: '生成骨架' }
      const fails = bp.issues.filter((i) => i.level === 'FAIL')
      if (fails.length) {
        return {
          status: 'blocked',
          detail: `蓝图有 ${fails.length} 个硬错`,
          need: `${fails[0].code}：${fails[0].message}`,
          artifacts: [`${bp.rel}`],
        }
      }
      // lint 过了还不算"能施工"：每个槽的不变量/验收得有人逐条认过。
      // 判据看"确认记录"而不是字符串：schema 的 isConfirmedDoc 对 stable/旧写法 confirmed 一视同仁
      const status = String(bp.status ?? 'draft').trim() || 'draft'
      if (!['stable', 'confirmed'].includes(status)) {
        return {
          status: 'blocked',
          detail: `蓝图还是 ${status}：${bp.slots.length} 槽、${bp.values} 个取值、${bp.failures} 条失败史`,
          need: '逐槽确认不变量与验收（面板里点「确认」，或 blueprint confirm --blueprint <文件> --all）',
          artifacts: [bp.rel],
        }
      }
      let who = ''
      try {
        const doc = parseCase(fs.readFileSync(path.join(ctx.packDir, 'blueprints', `${ctx.state.family}.md`), 'utf8')).doc
        const vs = Array.isArray(doc?.verified) ? doc.verified : []
        const ai = vs.filter((v) => /^ai:/.test(String(v?.by ?? ''))).length
        who = ai ? `，人签 ${vs.length - ai} / AI 对账签 ${ai}` : vs.length ? '，人签' : ''
      } catch {
        who = ''
      }
      return { status: 'pass', detail: `${bp.slots.length} 槽、${bp.values} 个取值、${bp.failures} 条失败史（已确认${who}）` }
    },
    act(ctx) {
      // 已有蓝图绝不重建：人补过的不变量会被草稿盖掉。只有在文件不存在时才生成骨架。
      const file = path.join(ctx.packDir, 'blueprints', `${ctx.state.family}.md`)
      if (fs.existsSync(file)) return { ran: false, note: `蓝图已存在，等人工确认：${path.relative(ctx.lib, file)}` }
      const r = runTool('build.mjs', ['--pack', ctx.packDir, '--family', ctx.state.family, '--write'])
      const built = fs.existsSync(file)
      return {
        ran: built,
        code: built ? 0 : r.status,
        note: built ? '已生成骨架（契约/不变量/验收留空，待人填）' : r.stderr.split('\n').filter(Boolean).slice(-1)[0] ?? '',
      }
    },
  },
  {
    id: 'fill',
    label: '找填料',
    probe(ctx) {
      const stateFile = path.join(ctx.lib, 'packs', '.scribe', ctx.packSlug, 'slot-index.json')
      const st = readJson(stateFile, null)
      if (!st) return { status: 'blocked', detail: '还没跑过找填料', need: '跑一次（本流程会做）' }
      const bp = scanBlueprints(ctx.lib).families.find((f) => f.family === ctx.state.family)
      if (!bp) return { status: 'blocked', detail: '找不到蓝图', need: '先修蓝图' }
      // 缺口真的会挡开工：可选槽允许空，必选槽空着就不许进策划。
      // 以前这里无条件 pass，只把缺口写在说明里——等于没有闸。
      const gaps = bp.slots.filter((s) => s.gap && s.variant !== 'optional')
      const optional = bp.slots.filter((s) => s.gap && s.variant === 'optional')
      if (gaps.length) {
        // 只说"缺 X"不解决问题：写一份能照做的补料清单，查词从失败史里抽
        let list = ''
        try {
          list = path.relative(ctx.dir, writeShoppingList(ctx, bp, gaps, st))
        } catch {
          list = ''
        }
        return {
          status: 'blocked',
          detail: `${bp.slots.length - gaps.length - optional.length}/${bp.slots.length} 个槽有填料（≥${FILL_MIN}）`,
          need: `补材料或缩小范围：${gaps.map((s) => s.id).join('、')}${optional.length ? `；可选槽没料：${optional.map((s) => s.id).join('、')}` : ''}${list ? `（清单见 ${list}）` : ''}`,
          artifacts: list ? [list] : [],
        }
      }
      return {
        status: 'pass',
        detail: `${bp.slots.length - optional.length}/${bp.slots.length} 个必选槽有填料${optional.length ? `（${optional.length} 个可选槽空着）` : ''}`,
        need: '',
      }
    },
    act(ctx) {
      const r = runTool('fill.mjs', ['--pack', ctx.packDir, '--family', ctx.state.family, '--lib', ctx.lib, '--write'])
      return { ran: r.status === 0, code: r.status, note: r.status === 0 ? '已写入 slot-index' : r.stderr.split('\n').filter(Boolean).slice(-1)[0] ?? '' }
    },
  },
  {
    id: 'plan',
    label: '出策划',
    probe(ctx) {
      const plan = path.join(ctx.dir, 'plan.json')
      if (fs.existsSync(plan)) {
        const p = readJson(plan, null)
        return { status: 'pass', detail: `${p?.slots?.length ?? 0} 槽、${p?.gates ?? 0} 道验收门` }
      }
      return { status: 'blocked', detail: '还没有策划书', need: '跑一次（本流程会做，前提是蓝图没有硬错）' }
    },
    act(ctx) {
      const bpFile = path.join(ctx.packDir, 'blueprints', `${ctx.state.family}.md`)
      const r = runTool('plan.mjs', ['--blueprint', bpFile, '--out', ctx.dir, '--name', ctx.state.name])
      return { ran: r.status === 0, code: r.status, note: r.status === 0 ? '已生成 PLAN.md / plan.json / report.json' : r.stderr.split('\n').filter(Boolean).slice(-1)[0] ?? '' }
    },
  },
  {
    id: 'report',
    label: '填执行结果',
    human: true,
    probe(ctx) {
      const report = readJson(path.join(ctx.dir, 'report.json'), null)
      const slots = Array.isArray(report?.slots) ? report.slots : []
      const filled = slots.filter((s) => s.values && typeof s.values === 'object' && Object.keys(s.values).length)
      if (!filled.length) {
        return { status: 'blocked', detail: 'report.json 还是空的', need: '由执行者按槽填数值（这是人/执行侧的事，流程不代填）' }
      }
      // 数值必须有出处（命令、日志、文件路径），否则验收只是把数字搬过来。
      const noSource = filled.filter((s) => !Array.isArray(s.provenance) || !s.provenance.length)
      if (noSource.length) {
        return {
          status: 'blocked',
          detail: `${filled.length} 个槽有数值，${noSource.length} 个没写出处`,
          need: `给这些槽补 provenance：${noSource.map((s) => s.slot).join('、')}（命令/日志/文件路径）`,
        }
      }
      return { status: 'pass', detail: `${filled.length} 个槽有数值且带出处` }
    },
    act() {
      return { ran: false }
    },
  },
  {
    id: 'check',
    label: '验收',
    probe(ctx) {
      const checkFile = path.join(ctx.dir, 'check.json')
      const check = readJson(checkFile, null)
      if (!check) return { status: 'blocked', detail: '还没验收', need: '跑一次（本流程会做，前提是 report 有数值）' }
      // 报告或蓝图改过，旧结论就作废：不能拿上一次的 pass 当这一次的。
      const mtime = (f) => {
        try {
          return fs.statSync(f).mtimeMs
        } catch {
          return 0
        }
      }
      const bpFile = path.join(ctx.packDir, 'blueprints', `${ctx.state.family}.md`)
      const reportFile = path.join(ctx.dir, 'report.json')
      if (mtime(reportFile) > mtime(checkFile) || mtime(bpFile) > mtime(checkFile)) {
        return { status: 'blocked', detail: '报告或蓝图改过，验收结果已过期', need: '重跑验收（本流程会做）' }
      }
      const c = check.counts ?? {}
      if (c.fail) return { status: 'fail', detail: `${c.fail} 项不通过`, need: '按 check.json 里的判据整改后重跑' }
      return { status: 'pass', detail: `${c.pass ?? 0} 通过 · ${c.unknown ?? 0} 未定` }
    },
    act(ctx) {
      const bpFile = path.join(ctx.packDir, 'blueprints', `${ctx.state.family}.md`)
      const r = runTool('check.mjs', ['--blueprint', bpFile, '--report', path.join(ctx.dir, 'report.json'), '--json'])
      let out = null
      try {
        out = JSON.parse(r.stdout)
      } catch {
        out = null
      }
      if (out) writeJson(path.join(ctx.dir, 'check.json'), out)
      return { ran: Boolean(out), code: r.status, note: out ? '' : r.stderr.split('\n').filter(Boolean).slice(-1)[0] ?? '' }
    },
  },
]

// ── 子命令 ──────────────────────────────────────────────────────────
function loadProject(arg) {
  if (!arg) Die(2, '用法：project.mjs <new|run|status> --project <runs/<slug>>')
  let file = path.resolve(arg)
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'project.json')
  const state = readJson(file, null)
  if (!state) Die(2, `读不到项目状态：${file}`)
  return { state, file, dir: path.dirname(file) }
}

function contextOf(state, dir) {
  const lib = state.lib
  const packDir = state.pack_dir
  return { state, dir, lib, packDir, packSlug: state.pack, slug: state.slug }
}

function newProject() {
  const family = argOf('--family', '').trim()
  if (!family) Die(2, '用法：project.mjs new --family <族> [--pack <包目录>] [--name 名] [--goal 目标]')
  const lib = inferLib(libArg || packArg || process.cwd())
  if (!lib) Die(2, '找不到库根（含 packs/ 的那一层）；用 --lib 指定')
  const pack = resolvePack(lib, packArg)
  if (!pack) Die(2, '找不到包；用 --pack 指定')
  const date = new Date().toISOString().slice(0, 10)
  const baseSlug = `${date}-${family}`
  const runsDir = path.join(lib, 'runs')
  let slug = baseSlug
  for (let i = 2; fs.existsSync(path.join(runsDir, slug)); i++) slug = `${baseSlug}-${i}`
  const dir = path.join(runsDir, slug)
  const state = {
    slug,
    name: argOf('--name', family),
    goal: argOf('--goal', ''),
    family,
    pack: pack.slug,
    pack_dir: pack.dir,
    lib,
    created_at: new Date().toISOString(),
    stage: 'cases',
    stages: [],
    history: [],
  }
  writeJson(path.join(dir, 'project.json'), state)
  if (!json) {
    console.log(`已建项目：${path.relative(lib, dir)}`)
    console.log(`  族 ${family} · 包 ${pack.slug}`)
    console.log(`  下一步：node tools/blueprint/project.mjs run --project ${path.relative(lib, dir)}`)
  } else {
    console.log(JSON.stringify({ ok: true, slug, dir }))
  }
}

function evaluate(ctx) {
  const out = []
  // 闸门是串行的：前一道没过，后面的"通过"没有意义（清单页会把它画成绿点）。
  // 所以第一个非 pass 之后一律标 todo，只保留第一个卡点的详情。
  let stopped = false
  for (const stage of STAGES) {
    if (stopped) {
      out.push({ id: stage.id, label: stage.label, human: Boolean(stage.human), status: 'todo', detail: '等前面的闸门' })
      continue
    }
    let probe
    try {
      probe = stage.probe(ctx)
    } catch (e) {
      probe = { status: 'fail', detail: String(e && e.message ? e.message : e) }
    }
    if (probe.status !== 'pass') stopped = true
    out.push({ id: stage.id, label: stage.label, human: Boolean(stage.human), ...probe })
  }
  return out
}

function runProject() {
  const { state, file, dir } = loadProject(argOf('--project', ''))
  const { unlock } = lockProject(dir)
  try {
  const ctx = contextOf(state, dir)
  const results = []
  // 从当前阶段往后推：通过就继续，停在第一个不通过的闸门。
  for (const stage of STAGES) {
    const probe = stage.probe(ctx)
    if (probe.status === 'pass') {
      results.push({ id: stage.id, label: stage.label, status: 'pass', detail: probe.detail, ran: false })
      continue
    }
    let acted = { ran: false }
    if (!stage.human) {
      acted = stage.act(ctx)
      if (acted.code != null && acted.code !== 0 && !acted.ran) {
        results.push({ id: stage.id, label: stage.label, status: 'fail', detail: acted.note || '这一步失败了', ran: false })
        break
      }
    }
    const after = stage.probe(ctx)
    const rec = {
      id: stage.id,
      label: stage.label,
      status: after.status === 'pass' ? 'pass' : after.status === 'fail' ? 'fail' : 'blocked',
      detail: after.detail,
      need: after.need ?? '',
      ran: Boolean(acted.ran),
    }
    results.push(rec)
    if (rec.status !== 'pass') break
  }
  state.stages = evaluate(ctx)
  state.stage = state.stages.find((s) => s.status !== 'pass')?.id ?? 'done'
  state.last_run_at = new Date().toISOString()
  state.history = [...(state.history ?? []), { at: state.last_run_at, stage: state.stage, steps: results.map((r) => `${r.id}:${r.status}`) }].slice(-20)
  writeJson(file, state)

  if (json) {
    console.log(JSON.stringify({ ok: true, slug: state.slug, stage: state.stage, steps: results }))
    return
  }
  console.log(`项目 ${state.slug}（${state.family}）`)
  for (const r of results) {
    const mark = r.status === 'pass' ? '✓' : r.status === 'fail' ? '✗' : '⏸'
    const ran = r.ran ? '（刚跑）' : ''
    console.log(`  ${mark} ${r.label}${ran}：${r.detail}${r.need ? `\n      缺：${r.need}` : ''}`)
  }
  if (state.stage === 'done') console.log('  全部通过。')
  } finally {
    unlock()
  }
}

function statusProject() {
  const { state, dir } = loadProject(argOf('--project', ''))
  const { unlock, locked } = lockProject(dir, { optional: true })
  try {
  const ctx = contextOf(state, dir)
  const stages = evaluate(ctx)
  state.stages = stages
  state.stage = stages.find((s) => s.status !== 'pass')?.id ?? 'done'
  // 没拿到锁 = 目录只读（沙箱）：照常报状态，但不写回——只读命令不该为了漂亮去改文件
  if (locked) writeJson(path.join(dir, 'project.json'), state)
  if (json) {
    console.log(JSON.stringify({ ok: true, slug: state.slug, stage: state.stage, stages }))
    return
  }
  console.log(`项目 ${state.slug}（${state.family}）· 当前停在：${state.stage}`)
  for (const s of stages) {
    const mark = s.status === 'pass' ? '✓' : s.status === 'fail' ? '✗' : '⏸'
    console.log(`  ${mark} ${s.label}：${s.detail}${s.need ? `\n      缺：${s.need}` : ''}`)
  }
  } finally {
    unlock()
  }
}

if (cmd === 'new') newProject()
else if (cmd === 'run') runProject()
else if (cmd === 'status') statusProject()
else Die(2, '用法：project.mjs <new|run|status> ...')
