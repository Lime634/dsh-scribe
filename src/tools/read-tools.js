// 模型能调的工具（只读组）。
//
// 为什么是 6 个而不是 1 个带 action 的大工具：docs/tool-contracts.md 有推导。
// 一句话：DSH 的参数根是一张属性表，动作级必填只能靠运行时校验，
// 而"工具抽象需谨慎设计"恰恰要求参数在 schema 里就说清。
//
// 这一组全是只读：不写包、不改状态、可重复调用。

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { listPacks } from '../library.js'
import { scanBlueprints } from '../blueprints.js'
import { collectDocs, buildIndex, search } from '../search.js'
import { loadBundle } from '../bundle.js'
import { parseCase } from '../blueprint/schema.js'

// 工具与 CLI 同一实现：这里只做"找对路径 + 起进程 + 收 JSON"，不另写逻辑。
const TOOLS_DIR = fileURLToPath(new URL('../../tools/blueprint/', import.meta.url))

const text = (value) => [{ type: 'text', text: JSON.stringify(value) }]

function run(script, argv) {
  const r = spawnSync(process.execPath, [path.join(TOOLS_DIR, script), ...argv], { encoding: 'utf8' })
  let out = null
  if (argv.includes('--json')) {
    const last = String(r.stdout ?? '').trim().split('\n').pop()
    try {
      out = JSON.parse(last)
    } catch {
      out = null
    }
  }
  return { code: r.status ?? 1, out, stderr: String(r.stderr ?? '').trim() }
}

function packOf(lib, slug) {
  const row = [...listPacks(lib)].find((p) => p.slug === slug)
  if (!row) throw new Error(`E_NO_PACK 没有这个包：${slug}（用 scribe_list 看有哪些）`)
  return row
}

function casesOf(packDir) {
  const dir = path.join(packDir, 'cases')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.md') && n !== 'index.md')
    .map((n) => {
      const parsed = parseCase(fs.readFileSync(path.join(dir, n), 'utf8'), `cases/${n}`)
      return {
        file: `cases/${n}`,
        title: String(parsed.doc?.title ?? n),
        family: String(parsed.doc?.family ?? '').trim(),
        status: String(parsed.doc?.status ?? 'draft').trim() || 'draft',
      }
    })
}

// 输出统一是对象：模型不必从自然语言里再解析。
// 注册表要求 output.schema + output.render：规范值给程序，文本给模型。
const OUT_OBJECT = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => text(value),
}

export function createReadTools({ getLib }) {
  return [
    {
      name: 'scribe_ask',
      description:
        '在本地知识库里按词面检索，返回命中的标题与包内路径。不用于读某一条正文（那用 scribe_show）。输入：用户问句里真正要核实的主题词，不是整段需求。只读；没有命中就返回 0 条，不要据此编造条目。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '要检索的主题（词面匹配，写关键词比写整句命中高）' },
          top: { type: 'number', description: '最多返回几条，默认 20，上限 100' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const query = String(args.query ?? '').trim()
        if (!query) throw new Error('E_EMPTY_QUERY query 不能为空')
        const top = Math.min(Math.max(Number(args.top) || 20, 1), 100)
        const docs = collectDocs(lib)
        const { hits } = search(buildIndex(docs), query, { top })
        return {
          total: docs.length,
          hits: hits.map((h) => ({
            pack: String(h.doc.slug ?? ''),
            file: String(h.doc.rel ?? ''),
            title: String(h.doc.title ?? ''),
            type: String(h.doc.type ?? ''),
          })),
        }
      },
    },

    {
      name: 'scribe_list',
      description:
        '列出知识库里的包、每个包的族与案例/蓝图状态。不用于读某份文件的内容（那用 scribe_show）。输入：不带参数就看全部；要收窄就传 slug 或 family。只读。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '只看这个包（包名来自上一次 scribe_list 的 slug 字段）' },
          family: { type: 'string', description: '只看这个族（蓝图与案例按 family 对应）' },
        },
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const families = scanBlueprints(lib).families
        const rows = [...listPacks(lib)]
          .filter((p) => !args.slug || p.slug === args.slug)
          .map((p) => {
            const bs = families.filter((f) => f.pack === p.slug)
            const cases = casesOf(p.dir)
            return {
              slug: p.slug,
              title: p.title,
              enabled: p.enabled !== false,
              concepts: p.concepts,
              dir: p.dir,
              blueprints: bs.map((b) => ({
                family: b.family,
                status: b.status,
                slots: b.slots.length,
                gaps: b.gaps.length,
                file: b.rel,
              })),
              cases: cases.filter((c) => !args.family || c.family === args.family),
            }
          })
          .filter((p) => !args.family || p.cases.length || p.blueprints.some((b) => b.family === args.family))
        // 带上是哪个库：多库之后，"这条结果来自哪个库"是调用方要判断的事
        return { library: lib, packs: rows }
      },
    },

    {
      name: 'scribe_show',
      description:
        '读一份具体对象：某个包、某个族的蓝图、某条案例、某个项目。不用于搜索（那用 scribe_ask）。输入：slug 来自 scribe_list；file 是包内相对路径（如 cases/x.md），不传就返回包的结构摘要。只读，长文件只给前 40 行并标注截断。',
      parameters: {
        type: 'object',
        properties: {
          slug: { type: 'string', description: '包名' },
          file: { type: 'string', description: '包内相对路径；不传就返回包摘要' },
          family: { type: 'string', description: '只看这个族的蓝图' },
        },
        required: ['slug'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const row = packOf(lib, String(args.slug))
        const families = scanBlueprints(lib).families.filter(
          (f) => f.pack === row.slug && (!args.family || f.family === args.family),
        )
        if (!args.file) {
          return {
            slug: row.slug,
            dir: row.dir,
            blueprints: families.map((b) => ({
              family: b.family,
              status: b.status,
              slots: b.slots.length,
              gaps: b.gaps.length,
              file: b.rel,
            })),
            cases: casesOf(row.dir),
          }
        }
        const rel = String(args.file)
        const full = path.resolve(row.dir, rel)
        if (!full.startsWith(path.resolve(row.dir))) throw new Error(`E_OUTSIDE_PACK 只能读包内文件：${rel}`)
        if (!fs.existsSync(full)) throw new Error(`E_NOT_FOUND 包里没有这个文件：${rel}`)
        const bundle = loadBundle(row.dir)
        const concept = bundle.concepts.get(rel)
        const lines = fs.readFileSync(full, 'utf8').split('\n')
        return {
          file: rel,
          frontmatter: concept?.meta ?? null,
          body: lines.slice(0, 40).join('\n'),
          truncated: lines.length > 40,
          totalLines: lines.length,
        }
      },
    },

    {
      name: 'scribe_lint',
      description:
        '检查案例/蓝图能不能被 build/fill/check 使用：四张表结构、frontmatter 字段、族是否成立、判据语法。不用于判断内容好不好（那要人看）。输入：包目录或库根，不传就检查整个库。只读；0 个对象是错误而不是通过。',
      parameters: {
        type: 'object',
        properties: {
          target: { type: 'string', description: '包目录或库根；不传就检查整个库' },
        },
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const target = args.target ? path.resolve(String(args.target)) : lib
        const r = run('lint.mjs', [target, '--json'])
        if (!r.out) throw new Error(r.stderr || `E_LINT 跑不起来（退出码 ${r.code}）`)
        return r.out
      },
    },

    {
      name: 'scribe_verify',
      description:
        '对账：数字有没有出处、验收式能不能算、失败点是不是真部件、槽有没有案例支撑、结构有没有被写坏。签 confirm 之前跑它。不用于判断案例值不值得学。输入：family（整族）或 file（单份）。只读，结果带内容哈希，内容一改就作废。',
      parameters: {
        type: 'object',
        properties: {
          family: { type: 'string', description: '要核的族' },
          file: { type: 'string', description: '包内单份文件（cases/x.md 或 blueprints/x.md）；给了就只核它' },
          slug: { type: 'string', description: '包名；不传就按族在库里找' },
        },
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        const pack = args.slug
          ? packOf(lib, String(args.slug))
          : [...listPacks(lib)].find((p) =>
              scanBlueprints(lib).families.some((f) => f.pack === p.slug && f.family === args.family),
            ) ?? [...listPacks(lib)].find((p) => casesOf(p.dir).some((c) => c.family === args.family))
        if (!pack) throw new Error(`E_NO_PACK 库里找不到族 ${String(args.family ?? args.file ?? '')} 对应的包`)
        const argv = ['--root', pack.dir, '--json']
        if (args.file) argv.push('--case', String(args.file))
        else if (args.family) argv.push('--family', String(args.family))
        else throw new Error('E_ARGS 要给 family 或 file')
        const r = run('verify.mjs', argv)
        if (!r.out) throw new Error(r.stderr || `E_VERIFY 跑不起来（退出码 ${r.code}）`)
        return r.out
      },
    },

    {
      name: 'scribe_check',
      description:
        '拿执行报告对蓝图里的验收门，给 pass/fail/unknown 三态。不用于判断蓝图写得对不对。输入：蓝图的包内路径与 report.json 的路径。只读；unknown 是正常结果，不是待办。',
      parameters: {
        type: 'object',
        properties: {
          blueprint: { type: 'string', description: '蓝图文件路径（绝对路径或包内相对路径）' },
          report: { type: 'string', description: 'report.json 路径' },
          slug: { type: 'string', description: '包名；给了就能用包内相对路径' },
        },
        required: ['blueprint', 'report'],
        additionalProperties: false,
      },
      output: OUT_OBJECT,
      execute(args) {
        const lib = getLib()
        let bp = String(args.blueprint)
        if (args.slug && !path.isAbsolute(bp)) bp = path.resolve(packOf(lib, String(args.slug)).dir, bp)
        const r = run('check.mjs', ['--blueprint', bp, '--report', String(args.report), '--json'])
        if (!r.out) throw new Error(r.stderr || `E_CHECK 跑不起来（退出码 ${r.code}）`)
        return r.out
      },
    },
  ]
}
