// 模型能调的工具（写入组）+ 许可策略。
//
// 与只读组同样的判据（docs/tool-contracts.md）：一动词一工具、描述三段式、与 CLI 同一实现。
// 不同的是这些会改知识本体，所以走 tools/pre-execute 的 ask，而不是默认放行。
//
// 策略按"能不能重算、能不能撤销"分，不按"是不是写"分：
//   可重算 → allow（fill 的包外索引、verify 的证据文件）
//   不可重算但可撤销 → allow（project delete 进回收站）
//   改知识本体 → ask（build 覆盖蓝图、confirm 签字、case 落盘、plan 落项目）

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { listPacks } from '../library.js'
import { scanBlueprints } from '../blueprints.js'

const TOOLS_DIR = fileURLToPath(new URL('../../tools/blueprint/', import.meta.url))
// 这些文件是流程自己产出的：拿它们当"测量记录"就是自证，挡掉。
const SELF_GENERATED = /^(project\.json|report\.json|plan\.json|check\.json|PLAN\.md)$/
const text = (value) => [{ type: 'text', text: JSON.stringify(value) }]
const OUT_OBJECT = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => text(value),
}

function run(script, argv) {
  const r = spawnSync(process.execPath, [path.join(TOOLS_DIR, script), ...argv], { encoding: 'utf8' })
  const out = String(r.stdout ?? '').trim()
  let parsed = null
  if (argv.includes('--json')) {
    try {
      parsed = JSON.parse(out.split('\n').pop())
    } catch {
      parsed = null
    }
  }
  return { code: r.status ?? 1, out, parsed, stderr: String(r.stderr ?? '').trim() }
}

function packOf(lib, slug) {
  const row = [...listPacks(lib)].find((p) => p.slug === slug)
  if (!row) throw new Error(`E_NO_PACK 没有这个包：${slug}（用 scribe_list 看有哪些）`)
  return row
}

function packByFamily(lib, family) {
  const packs = [...listPacks(lib)]
  for (const p of packs) {
    const dir = path.join(p.dir, 'blueprints')
    try {
      if (fs.readdirSync(dir).includes(`${family}.md`)) return p
    } catch {
      /* 没有 blueprints/ 就看下一个 */
    }
  }
  return null
}

// 写工具失败要把 CLI 的原话带回来：错误码 + 缺什么，比"失败了"有用。
function result(r, fallback = '') {
  if (r.code === 0) return r.parsed ?? { ok: true, text: r.out }
  const why = r.parsed?.findings?.map((f) => `${f.code} ${f.message}`).join('；') || r.stderr || r.out || fallback
  throw new Error(why)
}

export function createWriteTools({ getLib }) {
  return [
    {
      name: 'scribe_case',
      description:
        '从原始材料生成案例骨架，或校验一条现成案例。不用于填数字（骨架里的 parts/failures/checks 要人从原文抄）。输入：材料文件的路径来自用户给的文件，family 来自 scribe_list。给 out 才写盘，不给只校验。',
      parameters: {
        type: 'object',
        properties: {
          file: { type: 'string', description: '材料文件路径，或现成案例的路径' },
          kind: { type: 'string', description: '材料来源类型：paper / oss / commercial / internal / talk / postmortem' },
          family: { type: 'string', description: '抽蓝图的分组键；同族要 ≥2 条案例' },
          out: { type: 'string', description: '要写到的案例路径（包内 cases/x.md）；不传只校验不落盘' },
        },
        required: ['file'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const argv = [String(args.file), '--json']
        if (args.kind) argv.push('--kind', String(args.kind))
        if (args.family) argv.push('--family', String(args.family))
        if (args.out) argv.push('--out', String(args.out))
        return result(run('case.mjs', argv))
      },
    },

    {
      name: 'scribe_build',
      description:
        '把同族 ≥2 条案例机械合并成蓝图骨架（槽、取值、失败、实现件都抄过来，契约/不变量/验收留空）。不用于补写不变量（那是人填）。输入：family 来自 scribe_list。默认只预览，write=true 才落盘——落盘会覆盖同族已有蓝图。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '包名；不传就按 family 找' },
          family: { type: 'string', description: '族名' },
          write: { type: 'boolean', description: 'true 才写盘；默认只预览' },
        },
        required: ['family'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const pack = args.slug ? packOf(lib, String(args.slug)) : packByFamily(lib, String(args.family))
        if (!pack) throw new Error(`E_NO_PACK 库里没有族 ${args.family} 的包`)
        const argv = ['--pack', pack.dir, '--family', String(args.family), '--json']
        if (args.write === true) argv.push('--write')
        return result(run('build.mjs', argv))
      },
    },

    {
      name: 'scribe_fill',
      description:
        '给蓝图每个槽在包里找候选填料，缺的进 gaps（必选槽有缺口会挡住策划）。不用于写知识条目（它只写包外索引）。输入：family 来自 scribe_list。默认只预览，write=true 才写 slot-index（可重算，可反复跑）。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '包名；不传就按 family 找' },
          family: { type: 'string', description: '族名' },
          write: { type: 'boolean', description: 'true 才写 slot-index；默认只预览' },
        },
        required: ['family'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const pack = args.slug ? packOf(lib, String(args.slug)) : packByFamily(lib, String(args.family))
        if (!pack) throw new Error(`E_NO_PACK 库里没有族 ${args.family} 的包`)
        const argv = ['--pack', pack.dir, '--family', String(args.family), '--json']
        if (args.write === true) argv.push('--write')
        return result(run('fill.mjs', argv))
      },
    },

    {
      name: 'scribe_confirm',
      description:
        '签字：把 status: confirmed 与 verified 写进案例/蓝图。不用于判断内容对不对（判断由人做，对账用 scribe_verify）。输入：file 来自 scribe_list/scribe_show；人签传 by=human:<id>，AI 签必须传 by=ai:<id> 且 from=<scribe_verify 写出的证据文件>，否则会被拒绝。成功返回写入后的状态。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '包名' },
          kind: { type: 'string', description: 'case 或 blueprint' },
          file: { type: 'string', description: '包内相对路径，如 cases/x.md 或 blueprints/f.md' },
          by: { type: 'string', description: 'human:<id> 或 ai:<id>；ai 必须带 from' },
          from: { type: 'string', description: 'scribe_verify 的对账结果文件路径（ai 签字必填）' },
          all: { type: 'boolean', description: '蓝图：一次确认全部槽（默认）' },
          slots: { type: 'array', items: { type: 'string' }, description: '蓝图：只确认这些槽' },
          family: { type: 'string', description: '改走整族自动对账签收（confirm --family --auto-ai）' },
        },
        required: ['kind'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        if (args.family && !args.file) {
          const pack = args.slug ? packOf(lib, String(args.slug)) : packByFamily(lib, String(args.family))
          if (!pack) throw new Error(`E_NO_PACK 库里没有族 ${args.family} 的包`)
          return result(run('confirm.mjs', ['--root', pack.dir, '--family', String(args.family), '--auto-ai', '--json']))
        }
        // 先查参数再查包：参数错不该报成"没有这个包"
        const kind = String(args.kind)
        if (kind !== 'case' && kind !== 'blueprint') throw new Error('E_ARGS kind 只能是 case / blueprint')
        const by = String(args.by ?? '')
        if (!/^(human|ai):.+/.test(by)) throw new Error('E_ARGS by 必须是 human:<id> 或 ai:<id>')
        if (by.startsWith('ai:') && !args.from) throw new Error('E_ARGS ai 签字必须带 from（先跑 scribe_verify）')
        if (!args.slug || !args.file) throw new Error('E_ARGS 要给 slug 与 file（或 family）')
        const pack = packOf(lib, String(args.slug))
        const argv = ['--root', pack.dir, kind === 'case' ? '--case' : '--blueprint', String(args.file), '--by', by, '--json']
        if (args.from) argv.push('--from', String(args.from))
        if (kind === 'blueprint') {
          if (Array.isArray(args.slots) && args.slots.length) for (const s of args.slots) argv.push('--slot', String(s))
          else argv.push('--all')
        }
        return result(run('confirm.mjs', argv))
      },
    },

    {
      name: 'scribe_plan',
      description:
        '把蓝图变成项目策划：runs/<日期>-<族>/ 下的 PLAN.md、plan.json 与空 report.json。不用于排期与执行。输入：blueprint 来自 scribe_list；out 是 runs 下的目录。会新建目录，同名目录已存在时拒绝。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '包名；给了就能用包内相对路径' },
          blueprint: { type: 'string', description: '蓝图文件路径（包内相对或绝对）' },
          out: { type: 'string', description: '输出目录，通常是 <库>/runs/<日期>-<族>' },
          name: { type: 'string', description: '项目名，写进 PLAN.md 与 project.json' },
        },
        required: ['blueprint', 'out'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        let bp = String(args.blueprint)
        if (args.slug && !path.isAbsolute(bp)) bp = path.resolve(packOf(lib, String(args.slug)).dir, bp)
        const argv = ['--blueprint', bp, '--out', String(args.out)]
        if (args.name) argv.push('--name', String(args.name))
        const r = run('plan.mjs', argv)
        if (r.code !== 0) throw new Error(r.stderr || r.out || `E_PLAN 退出码 ${r.code}`)
        return { ok: true, out: String(args.out), text: r.out.split('\n').slice(-6).join('\n') }
      },
    },

    {
      name: 'scribe_report',
      description:
        '把实测数值与出处写进 runs/<项目>/report.json，供 scribe_check 验收。不用于"我觉得大概是这个数"：每条出处必须能解析到真实存在的文件，否则拒绝；键名必须是该槽判据里出现过的标识符，否则算了也算不出。输入：slot 来自 scribe_show/表单，values 的键来自该槽的验收判据。会与已有报告合并（没提交的槽保留原值）。',
      parameters: {
        type: 'object',
        properties: {
          project: { type: 'string', description: 'runs 下的项目目录名' },
          slots: {
            type: 'array',
            items: { type: 'object', additionalProperties: true },
            description: '每项 { slot, values: {判据标识符: 数字}, provenance: [存在的文件路径或日志] }',
          },
        },
        required: ['project', 'slots'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const slug = String(args.project ?? '').trim()
        if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(slug)) throw new Error('E_ARGS 项目名只能是 runs 下的目录名')
        const dir = path.join(lib, 'runs', slug)
        const projFile = path.join(dir, 'project.json')
        if (!fs.existsSync(projFile)) throw new Error(`E_NO_PROJECT 没有这个项目：${slug}`)
        const meta = JSON.parse(fs.readFileSync(projFile, 'utf8'))
        const family = String(meta.family ?? '').trim()
        const bp = scanBlueprints(lib).families.find((f) => f.family === family)
        if (!bp) throw new Error(`E_NO_BLUEPRINT 库里没有族 ${family} 的蓝图`)
        const slots = new Map((bp.slots ?? []).map((s) => [s.id, s]))
        const reportFile = path.join(dir, 'report.json')
        let report = null
        try {
          report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
        } catch {
          report = null
        }
        // 出处必须能落地：相对路径按 项目目录 / 库根 / 当前工作目录 依次试
        const bases = [dir, lib, process.cwd()]
        const resolvable = (entry) => (path.isAbsolute(entry) ? fs.existsSync(entry) : bases.some((b) => fs.existsSync(path.resolve(b, entry))))
        const rows = []
        for (const row of Array.isArray(args.slots) ? args.slots : []) {
          const id = String(row?.slot ?? '').trim()
          const slot = slots.get(id)
          if (!slot) throw new Error(`E_ARGS 蓝图里没有这个槽：${id}（有：${[...slots.keys()].join('、')}）`)
          const values = {}
          const crit = String(slot.acceptance ?? '')
          for (const [k, v] of Object.entries(row?.values ?? {})) {
            const key = String(k).trim()
            const num = Number(v)
            if (!key || !Number.isFinite(num)) throw new Error(`E_ARGS 槽 ${id} 的值要写成 { 标识符: 数字 }：${key}=${String(v)}`)
            if (crit && !crit.includes(key)) {
              throw new Error(`E_ARGS 槽 ${id} 的判据里没有 ${key}（判据是「${crit}」）：填了也算不出`)
            }
            values[key] = num
          }
          const provenance = (Array.isArray(row?.provenance) ? row.provenance : []).map((x) => String(x).trim()).filter(Boolean)
          if (Object.keys(values).length && !provenance.length) {
            throw new Error(`E_NO_EVIDENCE 槽 ${id} 有数值但没有出处：每个数都要能指到一份可复核的文件`)
          }
          const missing = provenance.filter((p) => !resolvable(p))
          if (missing.length) {
            throw new Error(`E_NO_EVIDENCE 槽 ${id} 的出处找不到：${missing.join('、')}（相对路径按 项目目录/库根/工作目录 解析）`)
          }
          // 拿流程自己生成的文件当出处 = 自证：策划书/报告/验收结果都不是测量的记录。
          const selfRef = provenance.filter((p) => SELF_GENERATED.test(path.basename(p)))
          if (selfRef.length) {
            throw new Error(`E_NO_EVIDENCE 槽 ${id} 的出处不能是流程自己生成的文件：${selfRef.join('、')}`)
          }
          rows.push({ slot: id, values, provenance, filled_by: 'ai:scribe' })
        }
        if (!rows.length) throw new Error('E_ARGS slots 是空的')
        const prev = new Map((Array.isArray(report?.slots) ? report.slots : []).map((r) => [String(r?.slot ?? ''), r]))
        const merged = (bp.slots ?? []).map((s) => {
          const row = rows.find((r) => r.slot === s.id) ?? prev.get(s.id)
          return row ?? { slot: s.id, values: {}, provenance: [] }
        })
        const filled = merged.filter((r) => Object.keys(r.values ?? {}).length).length
        fs.writeFileSync(reportFile, JSON.stringify({ blueprint: report?.blueprint ?? `${family}.md`, slots: merged }, null, 2) + '\n')
        const unknowns = merged
          .filter((r) => !Object.keys(r.values ?? {}).length)
          .map((r) => r.slot)
        return { ok: true, project: slug, filled, total: merged.length, unknown: unknowns }
      },
    },

    {
      name: 'scribe_project',
      description:
        '项目流程：新建、推进、看状态、删（进回收站可撤）。不用于改案例/蓝图（那是 confirm/build）。输入：family 来自 scribe_list；project 是 runs 下的目录名。推进撞到第一个闸门就停，返回停在哪、缺什么。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['new', 'run', 'status', 'delete'], description: 'new / run / status / delete' },
          project: { type: 'string', description: 'runs/<slug> 目录名（status/run/delete 用）' },
          family: { type: 'string', description: 'new 时的族名' },
          slug: { type: 'string', description: 'new 时的包名' },
          name: { type: 'string', description: 'new 时的项目名' },
          goal: { type: 'string', description: 'new 时的目标一句话' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const action = String(args.action)
        const argv = [action, '--json']
        if (action === 'new') {
          if (!args.family) throw new Error('E_ARGS new 需要 family')
          argv.push('--family', String(args.family), '--lib', lib)
          const pack = args.slug ? packOf(lib, String(args.slug)) : packByFamily(lib, String(args.family))
          if (pack) argv.push('--pack', pack.dir)
          if (args.name) argv.push('--name', String(args.name))
          if (args.goal) argv.push('--goal', String(args.goal))
        } else {
          if (!args.project) throw new Error('E_ARGS 需要 project（runs 下的目录名）')
          if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(String(args.project))) throw new Error('E_ARGS project 只能是 runs 下的目录名')
          argv.push('--project', path.join(lib, 'runs', String(args.project)))
        }
        return result(run('project.mjs', argv))
      },
    },
  ]
}
