/**
 * dsh-scribe：把当前会话里还没总结的部分蒸馏成一份可交付的 OKF 知识包。
 *
 * 只做三件事：读事件、写包、给人看。不注入、不注册工具。
 * 召回是显式开关（默认关）：开着就多一段约 57 token 的库指针，关着返回空串＝0 token。
 * 全部逻辑在 ./src/ 里，这一层只负责把 DSH 的服务接到流程上。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 可选示例包：examples/agent-engineering（如仓库里带了这份数据）。
// 装了就直接静态渲染（不花 token）；精简发布不带示例，面板会隐藏「看示例」。
// 仓库里 examples/ 在包根旁边；本地开发时插件在 plugin/ 子目录，得往上一层找。
function samplePackDir() {
  const pkg = fileURLToPath(new URL('.', import.meta.url))
  const candidates = [
    path.join(pkg, 'examples', 'agent-engineering'),
    path.join(pkg, '..', 'examples', 'agent-engineering'),
  ]
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.md'))) return dir
  }
  return null
}
import { runPipeline } from './src/pipeline.js'
import { buildGraph, renderHtml, createVizRegistry } from './src/viz.js'
import { buildDashboardData, renderDashboardHtml } from './src/dash.js'
import { scanBlueprints } from './src/blueprints.js'
import { parseCase } from './src/blueprint/schema.js'
import { createReadTools } from './src/tools/read-tools.js'
import { createWriteTools } from './src/tools/write-tools.js'
import { preExecuteDecision } from './src/tools/policy.js'
import { appendInfluence, hitBrief, approxTokens } from './src/influence.js'
import { capsOf, perCallOf, planOf, estimateRun, readOverride, writeOverride } from './src/budget.js'
import { ingestDocument, ingestSpan } from './src/ingest.js'
import { loadCatalog, searchCatalog, findCatalogEntry } from './src/catalog.js'
import { spawn, spawnSync } from 'node:child_process'
import { createAutoRunner } from './src/autotrigger.js'
import { turnsFromSession } from './src/session.js'
import { planSegments } from './src/segment.js'
import { buildSubagentHint } from './src/hint.js'
import { rebuildIndex } from './src/bundle.js'
import { lintDir, tierOf } from './src/lint.js'
import { loadBundle, serializeConcept, writeAtomic, appendLog } from './src/bundle.js'
import { readState, cursorOf, localRoot, readProgress, pending } from './src/journal.js'
import { readUsage, addUsage, sumUsage, tokensOf, humanTokens } from './src/usage.js'
import { normalizeProjections, DEFAULT_PROJECTIONS, reconcileNotes } from './src/project.js'
import { listQuarantine } from './src/quarantine.js'
import { collectDocs, buildIndex, search, diagnose, askHint } from './src/search.js'
import { normalizeLibraries, pickLibrary, readRegistry, writeRegistry } from './src/libraries.js'
import { writeOffice } from './src/export-office.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { loadEmbedder, denseScores, hybrid, DEFAULT_ALPHA, DEFAULT_MODEL } from './src/semantic.js'
import { loadCases, evaluateCases, formatTable, grouped as groupedRows, metrics as metricsOf } from './src/retrieval-eval.js'
import { buildMapText, writeMap, libraryMapFile } from './src/map.js'
import { buildIndex as buildSimilarIndex, search as searchSimilar } from './src/similar.js'
import {
  resolveLibraryDir,
  localDirOf,
  localSlugOf,
  libraryPaths,
  listPacks,
  installPack,
  setEnabled,
  collectPack,
  listLocal,
  listDownloads,
  downloadPack,
  adoptDownload,
  removeDownload,
  listTrash,
  restoreTrash,
  writeLibraryIndex,
  readManifest,
  setRecall,
  setRecallDefault,
  readRecall,
  recallOn,
  recallText,
} from './src/library.js'

export const inject = ['commands', 'llm', 'systemPrompt', 'tools']

const DEFAULTS = {
  // 空 = 产出放在 <库>/local/<工作区>/。给出路径则按会话 cwd 解析（老行为）。
  bundleDir: '',
  // 空闲自动蒸馏：默认关。
  // 它以前是"死代码"（订阅错了事件名），所以"默认开"从来没有实际效果；
  // 现在真的会跑，也就真的会花钱（账本实测：一次 9 次调用的运行花掉 124k token，
  // 约 13.8k/次——含推理输出）。后台静默花钱这件事必须由用户显式打开，
  // 而不是升级后突然开始扣费。
  auto: false,
  idleMinutes: 10,
  // 必须与 profile 里 agent-default-model 的 provider 一致（web profile 默认 deepseek-account）
  provider: 'deepseek-account',
  model: 'deepseek-flash',
  // 收不收助手来源的条目（必须带真的公开 URL）。
  allowAssistant: true,
  // 用户自己的观点/事实：默认不收（Agent 的知识库）。用户明确说"记进知识库"的条目才例外。
  includeUserClaims: false,
  // 子 agent 的定向知识提示：拿任务文本匹配最相关的包，替掉那份全库地图。
  // 默认开——它比全库地图短（约 100 vs 330 token），且只作用于子 agent。
  subagentHints: true,
  maxInputTokens: 4000,
  contextTurns: 2,
  maxClaims: 12,
  // 一次提炼，两层召回：okf 是冷层（交付），notes 是热层（自己翻）。记忆不做。
  projections: [...DEFAULT_PROJECTIONS],
  notesDir: 'notes',
  // 0 = 不限。usage 在每次模型调用后到账，所以上限在"下一次调用之前"生效。
  //
  // 这两个数是**刹车，不是目标**：按实测 13.8k/次（含推理输出），50000 只够 3 次调用，
  // 一次 6 段的运行要 96k。所以额度用完是常态，处理方式是"跑完的部分照常落盘、
  // 游标推进、面板一键放宽"（见 src/budget.js 与面板的蒸馏卡片），而不是整次作废。
  // 日上限是真正的刹车：它是库级的，换工作区不会重置。
  maxTokensPerRun: 50000,
  maxTokensPerDay: 100000,
  userName: 'owner',
  // 常驻"库地图"：让 agent 知道库在哪、有什么、怎么翻。默认开；
  // 它注入的是固定的几十字摘要，不是检索结果，也不是记忆。
  map: true,
  // 知识库：多个包住在这里。空 = ~/okf-lib（顶层，不藏着）。
  // 扫描范围只有 <库>/packs/；弃用是挪进 <库>/disabled/，不是开关。
  libraryDir: '',
}

function readConfig(raw) {
  const cfg = { ...DEFAULTS, ...(raw ?? {}) }
  // bundleDir 允许为空：空 = 产出放进 <库>/local/<工作区>
  if (typeof cfg.bundleDir !== 'string') throw new Error('config.bundleDir 必须是字符串')
  for (const key of ['provider', 'model']) {
    if (typeof cfg[key] !== 'string' || !cfg[key].trim()) throw new Error(`config.${key} 必须是非空字符串`)
  }
  cfg.maxInputTokens = Number(cfg.maxInputTokens) || DEFAULTS.maxInputTokens
  cfg.allowAssistant = cfg.allowAssistant !== false
  cfg.includeUserClaims = cfg.includeUserClaims === true
  for (const k of ['maxTokensPerRun', 'maxTokensPerDay']) {
    const v = Number(cfg[k])
    cfg[k] = Number.isFinite(v) && v >= 0 ? v : DEFAULTS[k]
  }
  cfg.idleMinutes = Number(cfg.idleMinutes)
  if (!Number.isFinite(cfg.idleMinutes) || cfg.idleMinutes <= 0) cfg.idleMinutes = DEFAULTS.idleMinutes
  cfg.auto = cfg.auto !== false
  cfg.map = cfg.map !== false
  cfg.subagentHints = cfg.subagentHints !== false
  cfg.projections = normalizeProjections(cfg.projections)
  if (typeof cfg.notesDir !== 'string' || !cfg.notesDir.trim()) cfg.notesDir = DEFAULTS.notesDir
  return cfg
}

// DSH 的 finish.reason 是 { kind: 'stop' | 'tool-calls' | 'max-tokens' | 'aborted' | 'error' }，
// 不是字符串。以前拿它跟 'stop' 直接比，任何正常结束都会被当成异常——报错还是 [object Object]。
export function finishKindOf(reason) {
  if (typeof reason === 'string') return reason
  if (reason && typeof reason === 'object' && typeof reason.kind === 'string') return reason.kind
  return null
}

export function apply(ctx, rawConfig) {
  const cfg = readConfig(rawConfig)

  // 包目录按**会话 cwd** 解析，而不是进程 cwd。
  // 进程 cwd 是服务启动目录（例如 /home/<用户>），
  // 拿它去解析相对路径会把知识写到跟工作区无关的地方。
  // 本地产出统一放在 <库>/local/<工作区>/：所有产出在一个文件夹里，
  // 但每个工作区是独立的 OKF 包。显式配 bundleDir 可以指到别处，或多个会话共用一个包。
  //
  // 迁移只在真写包的那几条路上做（run / ingest）：以前每个命令都顺手搬，
  // 于是 /scribe status 这种只读命令也可能把工作区里一个同名的 okf/ 目录搬走。
  const rootFor = (agent, { migrate = false } = {}) => {
    const cwd = agent?.session?.header?.cwd
    const base = typeof cwd === 'string' && cwd ? cwd : process.cwd()
    if (cfg.bundleDir && cfg.bundleDir.trim()) return path.resolve(base, cfg.bundleDir)
    const dir = localDirOf(currentLib(), base)
    if (migrate) migrateProduce(base, dir)
    return dir
  }

  // 老位置 <工作区>/okf → 新位置 local/<工作区>。只在目标不存在时搬一次。
  const migrateProduce = (base, target) => {
    try {
      const old = path.join(base, 'okf')
      if (fs.existsSync(target) || !fs.existsSync(old) || !fs.statSync(old).isDirectory()) return
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.renameSync(old, target)
    } catch {
      // 搬不动就算了：下一次要么手动搬，要么还在老位置产出（lint 会说清）
    }
  }

  // 本次运行的用量（一次 run 内累加；runOnce 结束时写进 usage.json）
  let runUsage = { calls: 0, inputTokens: 0, outputTokens: 0 }
  // 当前这次运行落在哪个包目录——callModel 也要按它记账
  let activeRoot = null

  // 可视化：哪几个目录可以被浏览器打开。
  // 只认这里登记过的绝对路径——路由参数是 12 位哈希，不是路径，
  // 所以 URL 里塞不进 ..，也读不到登记之外的任何目录。
  // 在文件管理器里打开一个目录。
  // 只包 try/catch 是不够的：ENOENT 是 spawn 之后才以 'error' 事件抛出来的，
  // 没有监听器时 Node 会把它当未捕获错误，直接带走整个 DSH 进程。
  const openInFileManager = (dir) =>
    new Promise((resolve) => {
      let child
      try {
        child = spawn('xdg-open', [dir], { detached: true, stdio: 'ignore' })
      } catch (e) {
        resolve({ ok: false, error: String(e?.message ?? e) })
        return
      }
      child.on('error', (e) => resolve({ ok: false, error: String(e?.message ?? e) }))
      child.on('spawn', () => {
        child.unref()
        resolve({ ok: true })
      })
    })

  const vizRoots = createVizRegistry()
  let webOrigin = null
  // 包名只用来"查表"，不用来拼路径：表里没有就是 404，所以中文包名也能打开看，
  // 而 URL 里塞什么都指不到表外的目录。
  const packDir = (slug) => {
    const lib = currentLib()
    try {
      const row = [...listPacks(lib), ...listLocal(lib), ...listDownloads(lib)].find((r) => r.slug === slug)
      return row ? row.dir : null
    } catch {
      // 库还没建好、或者权限不对：路由回答 404，不要把异常抛给浏览器
      return null
    }
  }

  const vizResponse = (dir, name) => {
    const graph = buildGraph(dir)
    const html = renderHtml(graph, name)
    return new Response(html, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        // 这个页面和 GUI 同源（127.0.0.1:3080），而图里的正文来自可以导入的第三方包。
        // sandbox 给它一个不透明源：渲染照常，但页面里跑起来的脚本拿不到同源 API。
        'content-security-policy':
          "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https:",
      },
    })
  }

  // 面板的数据通道：走 HTTP，不走命令总线。
  // 命令是对 agent 说的，每执行一次都会在对话里留下一条（/scribe …），
  // 侧边栏点一下就在左边刷一屏——那是把"UI 的操作"当成"用户说了话"。
  // 报告读写：resource 路由只答 GET/HEAD，POST 一律 405（宿主路由规定的）。
  // 所以逻辑抽成一份 reportCore，Fetch 资源路和下面的 node handler 都调它。
  // 当前库：一次请求/一次调用一个值，默认回落到配置。用 AsyncLocalStorage 而不是
  // 改 cfg.libraryDir，是因为后者在并发请求下会互相踩（面板同时开两个库的视图就乱了）。
  const libStore = new AsyncLocalStorage()
  const libraries = () => normalizeLibraries(cfg)
  const currentLib = () => libStore.getStore()?.dir ?? resolveLibraryDir(cfg.libraryDir)
  const withLibrary = (ref, fn) => {
    const entry = pickLibrary(libraries(), ref)
    const dir = entry?.path ?? resolveLibraryDir(cfg.libraryDir)
    return libStore.run({ ref: String(ref ?? ''), entry, dir }, fn)
  }

  const reportCore = async ({ method, project, headers, body }) => {
    const lib = currentLib()
    const send = (json, status = 200) => ({ status, json })
      const projSlug = String(project ?? '').trim()
      if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(projSlug)) return send({ ok: false, text: '项目名不合法' }, 400)
      const dir = path.join(lib, 'runs', projSlug)
      const projFile = path.join(dir, 'project.json')
      if (!fs.existsSync(projFile)) return send({ ok: false, text: '没有这个项目' }, 404)
      let meta = {}
      try {
        meta = JSON.parse(fs.readFileSync(projFile, 'utf8'))
      } catch {
        meta = {}
      }
      const family = String(meta.family ?? '')
      const bp = scanBlueprints(lib).families.find((f) => f.family === family)
      const slots = bp?.slots ?? []
      const reportFile = path.join(dir, 'report.json')
      let report = null
      try {
        report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
      } catch {
        report = null
      }

      if (method !== 'POST') {
        const bySlot = new Map((report?.slots ?? []).map((r) => [String(r?.slot ?? ''), r]))
        return send({
          ok: true,
          project: projSlug,
          family,
          stage: String(meta.stage ?? ''),
          file: path.relative(lib, reportFile),
          slots: slots.map((s) => ({
            slot: s.id,
            acceptance: s.acceptance ?? '',
            values: bySlot.get(s.id)?.values ?? {},
            provenance: bySlot.get(s.id)?.provenance ?? [],
          })),
        })
      }

      if (headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
      // body 由调用方解析好传进来（Fetch 走 request.json()，node handler 走流）
      if (!body || !Array.isArray(body.slots)) return send({ ok: false, text: '提交的形状要是 { slots: [...] }' }, 400)
      if (!slots.length) return send({ ok: false, text: '这个族的蓝图里没有槽，没东西可填' }, 400)
      const known = new Set(slots.map((s) => s.id))
      const rows = []
      for (const row of body.slots) {
        const id = String(row?.slot ?? '').trim()
        if (!known.has(id)) return send({ ok: false, text: `蓝图里没有这个槽：${id}` }, 400)
        const values = {}
        if (row.values && typeof row.values === 'object' && !Array.isArray(row.values)) {
          for (const [k, v] of Object.entries(row.values)) {
            const key = String(k).trim()
            if (!key) return send({ ok: false, text: `槽 ${id} 里有空名字的数值` }, 400)
            const num = Number(v)
            if (!Number.isFinite(num)) return send({ ok: false, text: `槽 ${id} 的 ${key} 不是数字：${String(v)}` }, 400)
            values[key] = num
          }
        }
        const provenance = (Array.isArray(row.provenance) ? row.provenance : [])
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 10)
        if (provenance.some((x) => x.length > 300)) return send({ ok: false, text: `槽 ${id} 的出处太长（≤300 字）` }, 400)
        rows.push({ slot: id, values, provenance })
      }
      // 没提交的槽保留原值：表单只填了一部分时，不该把别的槽抹掉
      const prevRows = new Map(
        (Array.isArray(report?.slots) ? report.slots : []).map((r) => [String(r?.slot ?? ''), r]),
      )
      // 顺序跟蓝图走：报告与蓝图对不上时最难查的是"少了一行"，不是"多了一行"
      const ordered = slots
        .map((s) => rows.find((r) => r.slot === s.id) ?? prevRows.get(s.id) ?? { slot: s.id, values: {}, provenance: [] })
        .filter(Boolean)
      const filled = ordered.filter((r) => Object.keys(r.values).length).length
      writeAtomic(reportFile, JSON.stringify({ blueprint: report?.blueprint ?? `${family}.md`, slots: ordered }, null, 2) + '\n')
      return send({ ok: true, text: `已保存 ${ordered.length} 个槽（${filled} 个有数值）`, filled, total: ordered.length })
  }

  // node handler 版：把原始 req/res 转成 reportCore 的入参，再写回去。
  // POST 的 body 自己读（上限 256KB）：以前这条走 resource，405 就是在这里断的。
  const readNodeBody = (req) =>
    new Promise((resolve) => {
      let buf = ''
      let size = 0
      req.on('data', (chunk) => {
        size += chunk.length
        if (size > 262144) {
          resolve(null)
          req.destroy()
          return
        }
        buf += chunk
      })
      req.on('end', () => resolve(buf))
      req.on('error', () => resolve(null))
    })
  const reportHttp = async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    let body = null
    if (req.method === 'POST') {
      const raw = await readNodeBody(req)
      try {
        body = raw ? JSON.parse(raw) : null
      } catch {
        body = null
      }
    }
    let out
    try {
      out = await reportCore({
        method: req.method === 'HEAD' ? 'GET' : String(req.method ?? 'GET'),
        project: url.searchParams.get('project'),
        headers: new Headers(req.headers ?? {}),
        body,
      })
    } catch (e) {
      out = { status: 400, json: { ok: false, text: String(e?.message ?? e) } }
    }
    const text = JSON.stringify(out.json)
    res.writeHead(out.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(req.method === 'HEAD' ? undefined : text)
  }

  // 面板/CLI 都能带 ?library=<id>：一次请求一个库，互不影响。
  const libApi = (request) => {
    const url = new URL(request.url)
    return withLibrary(url.searchParams.get('library'), () => libApiInner(request))
  }
  const libApiInner = async (request) => {
    const url = new URL(request.url)
    const op = url.pathname.replace(/^\/okf\/lib\/?/, '').replace(/\/+$/, '')
    const q = url.searchParams
    const sessionId = String(q.get('session') ?? '')
    const lib = currentLib()
    const send = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      })
    const brief = (r) => ({
      slug: r.slug,
      title: r.title ?? null,
      version: r.version ?? null,
      description: r.description ?? null,
      concepts: r.concepts ?? 0,
      tiers: r.tiers ?? {},
    })
    const findAny = (slug) => [...listPacks(lib), ...listLocal(lib), ...listDownloads(lib)].find((r) => r.slug === slug) ?? null

    try {
      if (op === '' || op === 'state') {
        const recall = readRecall(lib)
        // 侧栏只服务"操作库"：库、来源、召回。蓝图/策划是只读视图，归仪表盘自己算，
        // 不从这里顺带扫——没人用的重活不该让每次开面板都跑一遍。
        // 上次巡检的结果（如果跑过）：面板角标只读这个文件，不在开面板时重扫所有项目
        let watch = null
        try {
          watch = JSON.parse(fs.readFileSync(path.join(lib, 'packs', '.scribe', 'watch', 'last.json'), 'utf8'))
        } catch {
          watch = null
        }
        return send({
          library: lib,
          watch: watch ? { at: watch.at, projects: watch.projects, changes: (watch.changes ?? []).length, items: (watch.changes ?? []).slice(0, 3) } : null,
          // 库列表给前端切换器用：id 是切换时传的 `?library=`，path 只做显示与排错
          libraries: libraries().map((r) => ({ id: r.id, name: r.name, path: r.path, current: r.path === lib })),
          recall: { on: recallOn(lib, sessionId), default: recall.default },
          local: listLocal(lib).filter((r) => r.concepts > 0).map(brief),
          downloads: listDownloads(lib).map(brief),
          packs: listPacks(lib).map((r) => ({ ...brief(r), enabled: r.enabled })),
        })
      }

      if (op === 'show') {
        const row = findAny(String(q.get('slug') ?? ''))
        if (!row) return send({ ok: false, text: '没有这个包' }, 404)
        const { concepts } = loadBundle(row.dir)
        // 蓝图属于包：展开包时按包过滤出来，用来分辨"这是哪个库下的骨架"
        const bp = scanBlueprints(lib)
        // 案例也属于包：确认状态要看得见，否则"人确认"只能靠改 frontmatter。
        const casesDir = path.join(row.dir, 'cases')
        const cases = []
        try {
          for (const name of fs.readdirSync(casesDir).filter((n) => n.endsWith('.md') && n !== 'index.md').sort()) {
            const parsed = parseCase(fs.readFileSync(path.join(casesDir, name), 'utf8'), `cases/${name}`)
            if (!parsed.doc) {
              cases.push({ name, file: `cases/${name}`, title: name, status: 'broken', family: '' })
              continue
            }
            cases.push({
              name,
              file: `cases/${name}`,
              title: String(parsed.doc.title ?? name),
              family: String(parsed.doc.family ?? ''),
              status: String(parsed.doc.status ?? 'draft'),
            })
          }
        } catch {
          /* 没有 cases/ 就是没有案例 */
        }
        return send({
          slug: row.slug,
          dir: row.dir,
          blueprints: bp.families.filter((f) => f.pack === row.slug),
          cases,
          concepts: [...concepts].map(([id, { meta }]) => ({
            id,
            title: String(meta.title ?? id),
            type: String(meta.type ?? ''),
            status: String(meta.status ?? 'stable'),
            tier: tierOf(meta),
          })),
        })
      }

      // 项目：把"命名 → 案例 → 蓝图 → 填料 → 策划 → 执行结果 → 验收"这条链做成可点按的。
      // 用户在这里只做三件事：选库/选蓝图/按下一步；命令留给 agent 与开发者（project.mjs）。
      // 产物预览：策划书、报告、验收结果在面板里直接读，不用去文件系统翻。
      // 只读，白名单四个文件名——这个接口不该能读到 runs/ 下的任意文件。
      if (op === 'artifact') {
        const projSlug = String(q.get('project') ?? '').trim()
        if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(projSlug)) return send({ ok: false, text: '项目名不合法' }, 400)
        const kindOf = new Map([
          ['PLAN.md', 'markdown'],
          ['plan.json', 'json'],
          ['check.json', 'json'],
          ['report.json', 'json'],
          ['补料.md', 'markdown'],
        ])
        const binaryOf = new Map([
          ['交付.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
          ['交付.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        ])
        const name = String(q.get('file') ?? '').trim()
        const dir = path.join(lib, 'runs', projSlug)
        const file = path.join(dir, name)
        if (!fs.existsSync(path.join(dir, 'project.json'))) return send({ ok: false, text: '没有这个项目' }, 404)
        // 导出件是二进制：直接回字节，浏览器才下载得下来（JSON 里塞 base64 是另一种坏味道）
        if (binaryOf.has(name)) {
          if (!fs.existsSync(file)) return send({ ok: false, text: `还没导出 ${name}，先点「导出」` }, 404)
          const buf = fs.readFileSync(file)
          return new Response(buf, {
            status: 200,
            headers: {
              'content-type': binaryOf.get(name),
              'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
              'cache-control': 'no-store',
            },
          })
        }
        const kind = kindOf.get(name)
        if (!kind) return send({ ok: false, text: `只能看这几个文件：${[...kindOf.keys(), ...binaryOf.keys()].join('、')}` }, 400)
        if (!fs.existsSync(file)) return send({ ok: false, text: `还没生成 ${name}` }, 404)
        let text = ''
        try {
          text = fs.readFileSync(file, 'utf8')
        } catch (e) {
          return send({ ok: false, text: String(e?.message ?? e) }, 500)
        }
        // 上限 40KB：面板里是预览，不是把整个文件搬进上下文
        const truncated = text.length > 40000
        return send({ ok: true, project: projSlug, file: name, kind, truncated, text: truncated ? text.slice(0, 40000) : text })
      }

      // 报告：resource 路只接 GET；POST 由同名 node handler 接（见 register 处）。
      if (op === 'report') {
        const parsed = request.method === 'POST' ? await request.json().catch(() => null) : null
        const r = await reportCore({ method: request.method, project: q.get('project'), headers: request.headers, body: parsed })
        return send(r.json, r.status)
      }

      // 缺口巡检：扫所有项目，只回"跟上次比变了什么"。幂等，可挂定时任务。
      if (op === 'watch') {
        const tool = fileURLToPath(new URL('./tools/blueprint/watch.mjs', import.meta.url))
        const argv = [tool, '--lib', lib, '--json']
        // 面板点「巡检」时默认也重跑一次 fill：那是唯一"不调模型还可能自己变好"的一步
        if (String(q.get('refill') ?? '1') !== '0') argv.push('--refill')
        const r = spawnSync(process.execPath, argv, { encoding: 'utf8', timeout: 180000 })
        let out = null
        try {
          out = JSON.parse(String(r.stdout ?? '').trim().split('\n').pop())
        } catch {
          out = null
        }
        if (!out?.ok) return send({ ok: false, text: (r.stderr ?? '').trim() || '巡检跑不起来' }, 500)
        return send({ ok: true, at: out.at, projects: out.projects.length, changes: out.changes, refilled: out.refilled ?? [] })
      }

      // 导出交付件：Word / Excel。只做"同一事实换一种呈现"，不新增判断。
      if (op === 'export') {
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        const projSlug = String(q.get('project') ?? '').trim()
        if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(projSlug)) return send({ ok: false, text: '项目名不合法' }, 400)
        const dir = path.join(lib, 'runs', projSlug)
        if (!fs.existsSync(path.join(dir, 'project.json'))) return send({ ok: false, text: '没有这个项目' }, 404)
        try {
          const r = writeOffice({ dir })
          return send({ ok: true, project: projSlug, slots: r.slots, counts: r.counts, files: r.files.map((f) => f.file) })
        } catch (e) {
          return send({ ok: false, text: String(e?.message ?? e) }, 500)
        }
      }

      if (op === 'project') {
        const action = String(q.get('action') ?? 'list')
        const runsDir = path.join(lib, 'runs')
        const toolPath = fileURLToPath(new URL('./tools/blueprint/project.mjs', import.meta.url))
        const listRuns = () => {
          let names = []
          try {
            names = fs
              .readdirSync(runsDir, { withFileTypes: true })
              .filter((d) => d.isDirectory())
              .map((d) => d.name)
          } catch {
            names = []
          }
          const out = []
          for (const name of names.sort().reverse()) {
            const file = path.join(runsDir, name, 'project.json')
            try {
              const st = JSON.parse(fs.readFileSync(file, 'utf8'))
              out.push({
                slug: st.slug ?? name,
                name: st.name ?? '',
                family: st.family ?? '',
                pack: st.pack ?? '',
                goal: st.goal ?? '',
                stage: st.stage ?? 'cases',
                stages: st.stages ?? [],
                created_at: st.created_at ?? null,
                updated_at: st.last_run_at ?? null,
              })
            } catch {
              /* 没有 project.json 的目录不是项目（旧策划目录），跳过 */
            }
          }
          return out
        }

        if (action === 'list') return send({ ok: true, projects: listRuns() })

        if (action === 'options') {
          const bps = scanBlueprints(lib)
          const packs = listPacks(lib)
            .filter((r) => r.enabled !== false)
            .map((r) => ({
              slug: r.slug,
              title: r.title ?? r.slug,
              blueprints: bps.families
                .filter((f) => f.pack === r.slug)
                .map((f) => ({
                  family: f.family,
                  title: f.title,
                  slots: f.slots.length,
                  gaps: f.gaps.length,
                  fails: f.issues.filter((i) => i.level === 'FAIL').length,
                })),
            }))
            .filter((p) => p.blueprints.length)
          return send({ ok: true, packs })
        }

        // 下面是会写盘的：和别的动作一样，必须带 x-scribe 头。
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        const slug = String(q.get('slug') ?? '').trim()
        const call = (argv) => {
          const r = spawnSync(process.execPath, [toolPath, ...argv], { encoding: 'utf8', timeout: 120000 })
          let out = null
          try {
            out = JSON.parse((r.stdout ?? '').trim().split('\n').pop())
          } catch {
            out = null
          }
          return { code: r.status ?? 1, out, err: (r.stderr ?? '').trim() }
        }
        const projectDir = (s) => {
          if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(s)) return null
          const dir = path.join(runsDir, s)
          return fs.existsSync(path.join(dir, 'project.json')) ? dir : null
        }

        if (action === 'new') {
          const family = String(q.get('family') ?? '').trim()
          const packSlug = String(q.get('pack') ?? '').trim()
          const row = [...listPacks(lib), ...listLocal(lib)].find((r) => r.slug === packSlug)
          if (!family) return send({ ok: false, text: '缺蓝图（family）' }, 400)
          if (!row) return send({ ok: false, text: '没有这个库' }, 404)
          const name = String(q.get('name') ?? '').trim() || family
          const goal = String(q.get('goal') ?? '').trim()
          const made = call(['new', '--family', family, '--lib', lib, '--pack', row.dir, '--name', name, '--goal', goal, '--json'])
          if (made.code !== 0 || !made.out?.dir) {
            return send({ ok: false, text: made.err || '建项目失败' }, 400)
          }
          // 建完立刻推进一步：多数情况会停在"补案例"或"人填不变量"，那正是要看见的下一步。
          const ran = call(['run', '--project', made.out.dir, '--json'])
          return send({ ok: true, slug: made.out.slug, dir: made.out.dir, run: ran.out, error: ran.code === 0 ? null : ran.err })
        }

        if (action === 'run' || action === 'status') {
          const dir = projectDir(slug)
          if (!dir) return send({ ok: false, text: '没有这个项目' }, 404)
          const r = call([action, '--project', dir, '--json'])
          if (!r.out) return send({ ok: false, text: r.err || '跑失败了' }, 400)
          return send({ ok: true, ...r.out })
        }

        // 删项目：不是真删，挪进回收站；撤销就是把目录挪回去。
        // 项目状态是 runs/ 里的文件，丢了要重跑整条链，所以不留硬删除。
        if (action === 'delete') {
          const dir = projectDir(slug)
          if (!dir) return send({ ok: false, text: '没有这个项目' }, 404)
          const trashRoot = path.join(lib, '.state', 'trash')
          fs.mkdirSync(trashRoot, { recursive: true })
          const id = `run-${slug}-${Date.now()}`
          fs.renameSync(dir, path.join(trashRoot, id))
          fs.writeFileSync(
            path.join(trashRoot, `${id}.json`),
            JSON.stringify({ id, slug, from: 'runs', at: new Date().toISOString() }),
          )
          return send({ ok: true, text: `已删除项目 ${slug}（在回收站里，可以撤销）`, undo: { id, label: `撤销删除 ${slug}` } })
        }

        return send({ ok: false, text: `未知 action：${action}` }, 400)
      }

      // 人工确认：面板里点一下，走和 CLI 同一份 confirm.mjs。
      // 确认是写操作，必须带动作头；文件只允许包内的 cases/ 或 blueprints/。
      if (op === 'confirm') {
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        const kind = String(q.get('kind') ?? '')
        const file = String(q.get('file') ?? '')
        const ai = q.get('ai') === '1'
        const row = findAny(String(q.get('slug') ?? ''))
        if (!row) return send({ ok: false, text: '没有这个包' }, 404)
        if (!/^(cases|blueprints)\/[\w.\-\u4e00-\u9fa5]+\.md$/.test(file)) {
          return send({ ok: false, text: `只能确认包内的案例/蓝图：${file}` }, 400)
        }
        if (kind !== 'case' && kind !== 'blueprint') return send({ ok: false, text: 'kind 只能是 case / blueprint' }, 400)
        // AI 签字要先过对账：签的是"这几项对账过了"，不是"AI 觉得不错"。
        // 对账结果落盘（带内容哈希），confirm 用它验证签的是当前这一版内容。
        let by = `human:${cfg.userName}`
        let fromFile = null
        if (ai) {
          const full = path.join(row.dir, file)
          let family = ''
          try {
            family = String(parseCase(fs.readFileSync(full, 'utf8'), file).doc?.family ?? '').trim()
          } catch {
            family = ''
          }
          if (!family) return send({ ok: false, text: '这份文件没有 family，对账不了' }, 400)
          const vTool = fileURLToPath(new URL('./tools/blueprint/verify.mjs', import.meta.url))
          const evDir = path.join(lib, 'packs', '.scribe', row.slug, 'verify')
          fs.mkdirSync(evDir, { recursive: true })
          const evFile = path.join(evDir, `${path.basename(file, '.md').replace(/[^\w.\-\u4e00-\u9fa5]/g, '_')}.json`)
          const vr = spawnSync(process.execPath, [vTool, '--root', row.dir, '--family', family, '--write', evFile, '--json'], {
            encoding: 'utf8',
          })
          let vout = null
          try {
            vout = JSON.parse((vr.stdout ?? '').trim().split('\n').pop())
          } catch {
            vout = null
          }
          if (!vout) return send({ ok: false, text: (vr.stderr ?? '').trim() || '对账跑不起来' }, 400)
          const row2 = kind === 'case' ? (vout.cases ?? []).find((c) => c.file === file) : vout.blueprint
          if (!row2) return send({ ok: false, text: `对账结果里没有 ${file}` }, 400)
          if (!row2.ok) {
            const bad = (row2.checks ?? []).filter((c) => !c.ok && c.hard !== false)
            return send({ ok: false, text: `对账没过：${bad.map((c) => `${c.id}——${c.detail}`).join('；')}` }, 200)
          }
          by = 'ai:scribe'
          fromFile = evFile
        }
        const tool = fileURLToPath(new URL('./tools/blueprint/confirm.mjs', import.meta.url))
        const argv = ['--root', row.dir, kind === 'case' ? '--case' : '--blueprint', file, '--by', by, '--json']
        if (fromFile) argv.push('--from', fromFile)
        if (kind === 'blueprint') {
          if (q.get('all') === '1') argv.push('--all')
          else for (const s of q.getAll('slot')) argv.push('--slot', s)
        }
        const r = spawnSync(process.execPath, [tool, ...argv], { encoding: 'utf8' })
        let out = null
        try {
          out = JSON.parse((r.stdout ?? '').trim().split('\n').pop())
        } catch {
          out = null
        }
        if (r.status !== 0 || !out?.ok) {
          const why = (out?.findings ?? []).map((f) => `${f.code} ${f.message}`).join('；') || (r.stderr ?? '').trim()
          return send({ ok: false, text: why || '确认失败' }, 400)
        }
        return send({ ok: true, text: out.text, status: out.status ?? 'stable', confirmed_slots: out.confirmed_slots ?? [] })
      }

      if (op === 'catalog') {
        const cat = await loadCatalog({ root: lib })
        return send({
          total: cat.total,
          fromCache: cat.fromCache,
          rows: searchCatalog(cat.bundles, String(q.get('q') ?? ''), 12),
        })
      }

      // 翻库：面板里的搜索框打这个（不用记命令、不用手打 /scribe ask）
      if (op === 'ask') {
        const query = String(q.get('q') ?? '').trim()
        const top = Math.min(Math.max(Number(q.get('top')) || 20, 1), 100)
        if (!query) return send({ ok: true, q: '', total: 0, rows: [] })
        const docs = collectDocs(lib)
        const index = buildIndex(docs)
        // 语义层可选：装了就用（混合 α=0.9），`?lexical=1` 强制词面。
        // 面板里第一次查询会等模型加载（约 1–3s，之后常驻），换来的是白话问法能捞到条目。
        let hits = null
        let dense = null
        if (String(q.get('lexical') ?? '') !== '1') {
          const embedder = await loadEmbedder({
            model: String(q.get('model') ?? DEFAULT_MODEL),
            cacheDir: path.join(lib, 'packs', '.scribe', 'models'),
            extraDir: process.env.DSH_SCRIBE_EMBED_DIR,
          })
          if (embedder) {
            try {
              const { scores, stats } = await denseScores(lib, docs, embedder, query)
              const merged = hybrid(index, query, scores, { alpha: DEFAULT_ALPHA, top })
              hits = merged.hits
              dense = { model: embedder.model, alpha: DEFAULT_ALPHA, reused: stats.reused, computed: stats.computed }
            } catch {
              hits = null
            }
          }
        }
        if (!hits) {
          const r = search(index, query, { top })
          hits = r.hits
        }
        // 翻库是"知识真的被查"的地方：查了什么、命中了哪几条，都记下来（正文不记）
        appendInfluence(lib, { kind: 'ask', source: 'panel', q: query, session: String(q.get('session') ?? ''), hits: hits.map((h) => hitBrief(h.doc)) })
        // 词面对不上时要说出来。以前只给 20 条"看起来像"的结果，人和 agent 都会以为
        // "库里有但是排得不好"——实际是查询的词库里没有（第 134 轮：留出集 5/11 题交集为 0）。
        const hint = askHint(diagnose(index, query, hits), { dense: !!dense })
        return send({
          ok: true,
          q: query,
          total: docs.length,
          hits: hits.length,
          dense,
          hint,
          rows: hits.map(({ doc, score }) => ({
            key: doc.key,
            slug: doc.slug,
            rel: doc.rel,
            title: doc.title,
            type: doc.type,
            prior: doc.prior,
            desc: doc.desc,
            score,
          })),
        })
      }

      // 单条正文：搜索结果点开就地展开，不用跳文件管理器
      if (op === 'concept') {
        const key = String(q.get('key') ?? '')
        const cut = key.indexOf('/')
        if (cut < 0) return send({ ok: false, text: 'key 要写成 <包>/<路径>' }, 400)
        const dir = packDir(key.slice(0, cut))
        if (!dir) return send({ ok: false, text: '没有这个包' }, 404)
        const rel = key.slice(cut + 1)
        const { concepts } = loadBundle(dir)
        const row = concepts.get(rel)
        if (!row) return send({ ok: false, text: '没有这条概念' }, 404)
        const title = String(row.meta.title ?? rel)
        const body = String(row.body ?? '').trim()
        // 读过哪条：和召回、翻库并列成一条时间线
        appendInfluence(lib, { kind: 'open', key, title: title.slice(0, 120), slug: key.slice(0, cut), session: sessionId })
        // 相关条目：BM25 候选，只给排序不给阈值——"像不像"由人看，不在这里裁决
        let related = []
        try {
          const others = collectDocs(lib).filter((d) => d.key !== key)
          const byId = new Map(others.map((d) => [d.key, d]))
          const idx = buildSimilarIndex(
            others.map((d) => ({ id: d.key, text: `${d.title} ${d.title} ${d.desc} ${d.tags.join(' ')}` })),
          )
          related = searchSimilar(idx, `${title} ${body.slice(0, 240)}`, 8)
            .slice(0, 4)
            .map((c) => byId.get(c.id))
            .filter(Boolean)
            .map((d) => ({ key: d.key, title: d.title, prior: d.prior }))
        } catch {
          related = []
        }
        return send({
          ok: true,
          key,
          title,
          type: String(row.meta.type ?? ''),
          prior: String(row.meta.prior ?? ''),
          status: String(row.meta.status ?? ''),
          body,
          related,
        })
      }

      // 检索质量：36 题固定用例。改打分前后点一下就知道涨没涨（留出集防自欺）。
      if (op === 'eval') {
        const baseline = q.get('baseline') === '1'
        const cases = loadCases()
        const docs = collectDocs(lib)
        const rows = evaluateCases(buildIndex(docs), cases, { baseline })
        const groups = {}
        for (const [name, list] of groupedRows(rows)) {
          // 失效组的成员本来就不进指标（metrics 会把它们滤掉），这里报条数，
          // 别报成 n:0 那种"看着像零题"的东西。
          if (name.startsWith('失效')) {
            groups[name] = { n: list.length, dead: true }
            continue
          }
          const m = metricsOf(list)
          groups[name] = { n: m.n, top1: m.top1, top3: m.top3, top5: m.top5, mrr: Number(m.mrr.toFixed(4)) }
        }
        // 失效题要单独摆出来：它们不进指标，但"用例指向的条目没了"这件事本身要看得见，
        // 否则停用一个包之后，检索数字会莫名其妙地永久偏低。
        const dead = rows.filter((r) => r.feasible === false).map((r) => ({ target: r.target, q: r.q, phrasing: r.phrasing, holdout: !!r.holdout }))
        return send({ ok: true, total: docs.length, cases: cases.length, feasible: cases.length - dead.length, baseline, groups, dead })
      }

      // 体检：lint 结果 + 来源分布，面板上一行就能看出库里有没有坏东西
      if (op === 'dashboard') {
        // 仪表盘数据。会话视图的标签页按需再收窄（事件里带 session），
        // 服务端不做过滤：切"本会话/全部"不该再打一次请求。
        return send({
          ok: true,
          ...buildDashboardData(lib, { session: String(q.get('session') ?? '') }),
          // 示例包可能没随包安装（精简发布），面板据此决定要不要显示「看示例」
          sample: Boolean(samplePackDir()),
        })
      }
      if (op === 'check') {
        const profile = q.get('profile') === 'deliver' ? 'deliver' : 'local'
        const rows = []
        // 只查"在用"的包：停用的包在 disabled/ 下，体检它们只会平白报一堆无所谓的错
        // 同一个目录只查一次：`local/local-okf` 与 `packs/local-okf` 并存时，
        // 两边各列一行会让体检行数、概念数都翻倍（面板上看着像多了一个包）。
        const seen = new Set()
        for (const r of [...listLocal(lib), ...listPacks(lib).filter((x) => x.enabled !== false)]) {
          if (!r.dir || !fs.existsSync(r.dir)) continue
          const realDir = fs.realpathSync(r.dir)
          if (seen.has(realDir)) continue
          seen.add(realDir)
          const { findings, stats } = lintDir(r.dir, { profile })
          rows.push({
            slug: r.slug,
            concepts: stats.concepts,
            fail: findings.filter((f) => f.level === 'FAIL').length,
            warn: findings.filter((f) => f.level === 'WARN').length,
            first: findings.find((f) => f.level === 'FAIL')?.message ?? null,
          })
        }
        const docs = collectDocs(lib)
        return send({
          ok: true,
          profile,
          packs: rows,
          fail: rows.reduce((a, b) => a + b.fail, 0),
          warn: rows.reduce((a, b) => a + b.warn, 0),
          concepts: docs.length,
          prior: {
            likely: docs.filter((d) => d.prior === 'likely').length,
            unlikely: docs.filter((d) => d.prior === 'unlikely').length,
            unknown: docs.filter((d) => !d.prior).length,
          },
        })
      }

      // 蒸馏预览：先算清"几段、要花多少、今天还剩多少、这次装不装得下"。
      // 旧版只按正文字数估一个数（实测少报约 6 倍），还把"所有消息"当"新消息"报。
      if (op === 'distill-preview') {
        if (!sessionId) return send({ ok: false, text: '缺少会话 id' }, 400)
        const agent = liveAgents.get(sessionId)
        if (!agent) return send({ ok: false, text: '这个会话当前没有活着的 agent（刷新后再试）' }, 409)
        const root = rootFor(agent)
        const todo = pending(turnsFromSession(agent.session), cursorOf(readState(root), sessionId))
        const segments = todo.length
          ? planSegments(todo, { maxTokens: cfg.maxInputTokens, contextTurns: cfg.contextTurns }).length
          : 0
        const ledger = dayLedger(root)
        const used = tokensOf(ledger)
        const perCall = perCallOf(ledger)
        const caps = capsFor(root)
        const plan = planOf({ segments, used, caps, perCall })
        return send({
          ok: true,
          turns: todo.length,
          segments: plan.segments,
          perCall: plan.perCall,
          estTokens: plan.estTokens,
          estCalls: plan.estCalls,
          fit: plan.fit,
          blocked: plan.blocked,
          suggest: plan.suggest,
          budget: {
            used,
            cap: caps.day,
            runCap: caps.run,
            dayLeft: Number.isFinite(plan.dayLeft) ? plan.dayLeft : null,
            runLeft: Number.isFinite(plan.runLeft) ? plan.runLeft : null,
            override: readOverride(overridePath(lib)),
            date: ledger.date,
          },
        })
      }

      // 触发一次增量蒸馏（等价于 /scribe run，但不用打字）
      // max=3 表示"额度只装得下 3 段"：跑完就落盘、推游标，剩下的下次接着跑。
      if (op === 'distill') {
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        if (!sessionId) return send({ ok: false, text: '缺少会话 id' }, 400)
        const agent = liveAgents.get(sessionId)
        if (!agent) return send({ ok: false, text: '这个会话当前没有活着的 agent（刷新后再试）' }, 409)
        const root = rootFor(agent)
        const caps = capsFor(root)
        const budget = { used: tokensOf(dayLedger(root)), cap: caps.day, runCap: caps.run }
        const r = await runOnce(agent, { maxSegments: Number(q.get('max')) || 0 })
        budget.used = tokensOf(dayLedger(root))
        if (r.skipped) return send({ ok: true, text: '没有新内容（游标已到最后）', budget })
        if (r.aborted === 'locked') return send({ ok: false, text: '另一个 scribe 进程正在写这个包，等它跑完', budget })
        if (!r.ok) {
          if (r.aborted === 'budget') {
            const e = r.failures?.[0]?.errors?.[0] ?? {}
            // 一句能照做的话：哪条额度、差多少、什么都没写
            return send({
              ok: false,
              blocked: e.scope ?? null,
              budget,
              text: `${e.message ?? '额度用完'}，这次没开始跑（游标没动，什么都没写）`,
            })
          }
          const first = r.failures?.[0]?.errors?.[0]
          return send({ ok: false, text: `抽取没过闸：${first?.code ?? ''} ${first?.message ?? ''}`, budget })
        }
        const add = r.ops.filter((o) => o.op === 'add').length
        const retire = r.ops.filter((o) => o.op === 'retire').length
        const lines = [`写入 ${add} 条`, retire ? `弃用 ${retire} 条` : ''].filter(Boolean)
        if (r.partial) {
          lines.push(
            `${r.stop === 'budget' ? '额度用完' : '按段数上限'}，还有 ${r.remainingSegments} 段没跑（已写的都在包里）`,
          )
        }
        return send({
          ok: true,
          text: lines.join('，'),
          added: add,
          retired: retire,
          partial: Boolean(r.partial),
          stop: r.stop ?? null,
          remaining: r.remainingSegments ?? 0,
          budget,
        })
      }

      // 进度：长运行最难受的是"没反应"
      if (op === 'distill-progress') {
        if (!sessionId) return send({ ok: false, text: '缺少会话 id' }, 400)
        const agent = liveAgents.get(sessionId)
        if (!agent) return send({ ok: true, running: false })
        const p = readProgress(rootFor(agent))
        return send({ ok: true, running: Boolean(p), progress: p ?? null })
      }

      // 放宽额度：面板上的按钮调这个。不写用户配置，只写 <库>/.state/budget.json。
      // 这是"钱"的开关，所以和别的动作一样要带 x-scribe 头。
      if (op === 'budget') {
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        const which = String(q.get('set') ?? '')
        if (which !== 'day' && which !== 'run') return send({ ok: false, text: '未知额度' }, 400)
        const raw = q.get('value')
        const value = raw === 'default' || raw === null ? null : Number(raw)
        if (value !== null && (!Number.isFinite(value) || value < 0)) {
          return send({ ok: false, text: '额度必须是数字（0 = 不限）' }, 400)
        }
        const next = writeOverride(overridePath(lib), { [which]: value })
        const caps = capsOf(cfg, next)
        const label = which === 'day' ? '今日额度' : '单次运行额度'
        const fallback = which === 'day' ? cfg.maxTokensPerDay : cfg.maxTokensPerRun
        return send({
          ok: true,
          caps,
          override: next,
          text: value === null ? `${label}已恢复默认（${humanTokens(fallback)}）` : `${label}已放宽到 ${humanTokens(value)}`,
        })
      }

      if (op === 'act') {
        // 动作必须带这个头：跨站请求设不了自定义头（会被预检挡住），
        // 所以一个 <img src=...> 或链接没法替你点"停用"。
        if (request.headers.get('x-scribe') !== '1') return send({ ok: false, text: '缺少动作头' }, 403)
        const action = String(q.get('op2') ?? '')
        const slug = String(q.get('slug') ?? '')
        let text = ''
        if (action === 'enable' || action === 'disable') {
          const r = setEnabled(lib, slug, action === 'enable')
          text = `${r.slug} 已${r.enabled ? '启用（packs/）' : '停用（disabled/）'}`
        } else if (action === 'adopt') {
          const r = adoptDownload({ root: lib, slug })
          text = r.ok ? `${r.slug} 已采用，进入扫描范围` : `${r.slug} 没过导入闸门，放进 disabled/`
        } else if (action === 'drop') {
          const r = removeDownload({ root: lib, slug })
          return send({ ok: true, text: r.text, undo: { id: r.trash, label: `撤销删除 ${r.slug}` } })
        } else if (action === 'restore') {
          const id = String(q.get('id') ?? '')
          // 项目删除的撤销走同一颗「撤销」按钮：回收站里是 run-* 就还给 runs/。
          if (id.startsWith('run-')) {
            const bin = path.join(lib, '.state', 'trash')
            const metaFile = path.join(bin, `${id}.json`)
            const target = path.join(lib, 'runs', String(JSON.parse(fs.readFileSync(metaFile, 'utf8')).slug ?? ''))
            if (fs.existsSync(target)) return send({ ok: false, text: 'runs/ 里已经有同名项目，先处理掉它再撤销' }, 400)
            fs.mkdirSync(path.dirname(target), { recursive: true })
            fs.renameSync(path.join(bin, id), target)
            fs.rmSync(metaFile, { force: true })
            text = `项目已放回 ${path.basename(target)}`
          } else {
            const r = restoreTrash({ root: lib, id })
            text = `${r.slug} 已放回下载区`
          }
        } else if (action === 'notes') {
          const row = findAny(slug)
          if (!row) return send({ ok: false, text: `没有这个包：${slug}` }, 404)
          const r = reconcileNotes({ root: row.dir, notesDir: cfg.notesDir, apply: false })
          return send({ ok: true, text: describeNotes(r) })
        } else if (action === 'collect') {
          const r = collectPack({ root: lib, srcDir: path.join(libraryPaths(lib).local, slug), slug })
          text = r.deduped ? `${r.slug} 已经在库里` : `已收进库：${r.slug}`
        } else if (action === 'get') {
          const cat = await loadCatalog({ root: lib })
          const entry = findCatalogEntry(cat.bundles, slug)
          if (!entry) return send({ ok: false, text: `目录里没有：${slug}` }, 404)
          const r = await downloadPack({ root: lib, slug: entry.slug, source: entry.repo })
          text = r.ok ? `已下载 ${r.slug}，在「待采用」里` : `${r.slug} 下载了，但导入检查没过（采用时会被拦下）`
        } else if (action === 'add-git') {
          const url = String(q.get('url') ?? '').trim()
          if (!url) return send({ ok: false, text: '缺少仓库地址' }, 400)
          const r = installPack({ root: lib, source: url })
          text = r.ok ? `已装入 ${r.slug}（在用）` : `装入 ${r.slug} 但没过导入闸门，放进 disabled/`
        } else if (action === 'open') {
          const which = String(q.get('which') ?? 'lib')
          const paths = libraryPaths(lib)
          let dir = { lib: paths.root, local: paths.local, downloads: paths.downloads, packs: paths.packs, disabled: paths.disabled }[which]
          // 项目的产物在 runs/<slug>：只让开已存在的项目目录，不拼任意路径。
          if (which === 'run') {
            if (!/^[\w.\-\u4e00-\u9fa5]+$/.test(slug)) return send({ ok: false, text: '缺项目 id' }, 400)
            dir = path.join(lib, 'runs', slug)
            if (!fs.existsSync(path.join(dir, 'project.json'))) return send({ ok: false, text: '没有这个项目' }, 404)
          }
          if (!dir) return send({ ok: false, text: '未知目录' }, 400)
          const opened = await openInFileManager(dir)
          text = opened.ok ? `已打开 ${dir}` : `打不开文件管理器：${opened.error}（目录：${dir}）`
        } else if (action === 'recall') {
          const on = q.get('on') === '1'
          if (!sessionId) return send({ ok: false, text: '缺少会话 id' }, 400)
          setRecall(lib, sessionId, on)
          text = on ? '召回：开（每次请求多约 57 token）' : '召回：关（0 token）'
        } else {
          return send({ ok: false, text: `未知动作：${action}` }, 400)
        }
        return send({ ok: true, text })
      }

      return send({ ok: false, text: `未知路径：${op}` }, 404)
    } catch (e) {
      return send({ ok: false, text: String(e?.message ?? e) }, 500)
    }
  }

  // 没有 web 宿主（纯 CLI）时这段就不存在：ctx.inject 是可选依赖的标准写法，
  // 服务缺席不会拦住插件加载。测试里的假 ctx 没有这个方法，所以判一下。
  ctx.inject?.(['webServer'], (webCtx) => {
    // 面板的动作需要按 session 找回活着的 agent；随 web 层一起装上、一起卸掉。
    webCtx.effect(() => {
      const offCreated = ctx.on?.('agent/created', ({ agent } = {}) => {
        if (!agent?.session || isSubagent(agent)) return
        liveAgents.set(sessionIdOf(agent), agent)
      })
      const offGone = ctx.on?.('agent/disposed', ({ agent } = {}) => {
        const sid = sessionIdOf(agent)
        if (sid) liveAgents.delete(sid)
      })
      return () => {
        offCreated?.()
        offGone?.()
        liveAgents.clear()
      }
    })
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: '/okf/viz',
        resource: async (request) => {
          const url = new URL(request.url)
          const key = url.pathname.replace(/^\/okf\/viz\/?/, '').replace(/\/+$/, '')
          // 两种寻址：库里的包用包名（slug 是 kebab-case，拼不出 ..），
          // 对话产出用登记过的哈希——它没有名字，也不该让 URL 带路径。
          // 多库时地址要带 `?library=`，否则看的是另一个库里的同名包。
          return withLibrary(url.searchParams.get('library'), () => {
            const dir = vizRoots.get(key) ?? packDir(key)
            if (!dir) {
              return new Response('这个目录没有登记过可视化', {
                status: 404,
                headers: { 'content-type': 'text/plain; charset=utf-8' },
              })
            }
            return vizResponse(dir, path.basename(dir))
          })
        },
      }),
    )
    // 示例包：装完就能看的那份，不经过库、不花 token。
    // 单独一条路由而不是塞进 /okf/viz/<slug>：slug 是库里的包名，用户完全可能
    // 就叫 demo；把保留名塞进同一个命名空间，等于替用户占了一个名字。
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: '/okf/sample',
        resource: async () => {
          const dir = samplePackDir()
          if (!dir) {
            return new Response('没有随包安装的示例知识库', {
              status: 404,
              headers: { 'content-type': 'text/plain; charset=utf-8' },
            })
          }
          return vizResponse(dir, 'Agent Engineering 示例')
        },
      }),
    )
    // 仪表盘：库的构成 + "知识被用过"的记录。和示例页一样是独立页面：
    // 侧边栏那一条窄栏放不下这些，也不该把面板挤成信息墙。
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: '/okf/dash',
        resource: async (request) => {
          const lib = currentLib()
          const session = String(new URL(request.url).searchParams.get('session') ?? '')
          const html = renderDashboardHtml(buildDashboardData(lib, { session }))
          return new Response(html, {
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
              'x-content-type-options': 'nosniff',
              'content-security-policy':
                "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https:",
            },
          })
        },
      }),
    )
    // 设计令牌：GUI 里的面板与独立页面共用同一份变量表，免得三套皮肤各走各的。
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: '/okf/tokens.css',
        resource: async () =>
          new Response(fs.readFileSync(path.join(fileURLToPath(new URL('./viewer', import.meta.url)), 'tokens.css'), 'utf8'), {
            headers: {
              'content-type': 'text/css; charset=utf-8',
              'cache-control': 'no-store',
            },
          }),
      }),
    )
    // 面板的数据/动作通道（见 libApi）：写操作要带 x-scribe 头
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: '/okf/lib',
        resource: libApi,
      }),
    )
    // 宿主规定 resource 路由只答 GET/HEAD，POST 一律 405（"任何其他方法收到 405 且不读 body"）。
    // 报告要写，所以单挂一条 exact 的 node handler：GET 读、POST 写，body 自己读流。
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'exact',
        path: '/okf/lib/report',
        handler: reportHttp,
      }),
    )
    try {
      webOrigin = webCtx.webServer.getOrigin()
    } catch {
      webOrigin = null
    }
  })

  // 今日额度的口径：库级，不是包级。
  // 账本按产出目录记（每个工作区一份），但"今天花了多少"要把库里所有产出目录加起来——
  // 否则换个工作区就又能花满一份，上限等于没有。
  const insideOf = (child, parent) => {
    const rel = path.relative(path.resolve(parent), path.resolve(child))
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
  }
  // 产出目录在库里的 local/ 下 → 今日额度按整库算；在库外（bundleDir 指到别处）→ 只算它自己。
  // 后一种情况是测试和"产出放在任意目录"的用法，不该被用户库的历史用量牵连。
  const ledgerRoots = (extra) => {
    const lib = currentLib()
    if (!extra || !insideOf(extra, libraryPaths(lib).local)) return extra ? [extra] : []
    const local = libraryPaths(lib).local
    const out = []
    try {
      for (const e of fs.readdirSync(local, { withFileTypes: true })) {
        if (e.isDirectory() && !e.name.startsWith('.')) out.push(path.join(local, e.name))
      }
    } catch {
      // 库还没建：没有账本，也就没有已用量
    }
    if (!out.includes(extra)) out.push(extra)
    return out
  }
  const dayLedger = (extra) => sumUsage(ledgerRoots(extra))
  // 放宽过的上限存在 <库>/.state/budget.json：用户的配置文件不该被插件改。
  // 只有产出在库里时才读它——库外的产出（测试、临时目录）读的是另一套库，串味没道理。
  const overridePath = (lib) => libraryPaths(lib).state
  const capsFor = (bundleDir) => {
    const lib = currentLib()
    // 库是显式配的，或者产出就在这个库里 → 认这个库的放宽记录。
    // 两者都不是（测试、临时目录）→ 不读，免得把真实用户库的额度串进来。
    const explicit = typeof cfg.libraryDir === 'string' && cfg.libraryDir.trim() !== ''
    const inside = insideOf(bundleDir, libraryPaths(lib).root)
    return capsOf(cfg, explicit || inside ? readOverride(overridePath(lib)) : {})
  }

  // 预算错误要带"哪个额度、用了多少、上限多少"。
  // 以前只抛一句"预算已用完"，面板只能说"预算用完，这次停下了"——
  // 用户既不知道是哪条上限，也不知道差多少、该放宽到多少。
  const budgetError = ({ scope, used, cap, hint }) => {
    const e = new Error(hint)
    e.code = 'E_BUDGET'
    e.scope = scope
    e.used = used
    e.cap = cap
    return e
  }

  const callModel = async (prompt) => {
    const caps = capsFor(activeRoot)
    const today = dayLedger(activeRoot)
    const usedToday = tokensOf(today)
    if (caps.day > 0 && usedToday >= caps.day) {
      // E_BUDGET：调用方据此"整次运行停下"，而不是当成这一段有毒去重试。
      throw budgetError({
        scope: 'day',
        used: usedToday,
        cap: caps.day,
        hint: `今日额度已用完（${humanTokens(usedToday)}/${humanTokens(caps.day)}，${today.date} 内不再调用模型）`,
      })
    }

    let text = ''
    let usage = null
    let finishKind = null
    for await (const chunk of ctx.llm.stream({
      provider: cfg.provider,
      model: cfg.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    })) {
      if (chunk?.type === 'text-delta') text += chunk.text ?? ''
      else if (chunk?.type === 'usage' && chunk.usage) usage = chunk.usage
      else if (chunk?.type === 'finish') {
        finishKind = finishKindOf(chunk.reason)
        if (finishKind === 'error' || finishKind === 'aborted') {
          const f = chunk.reason?.failure
          const detail = f ? `（${f.code ?? ''} ${f.message ?? ''}）` : ''
          throw new Error(`模型调用结束于 ${finishKind}${detail}`)
        }
      }
    }

    // 没有 usage 块也要计数：至少知道这一次运行调了几次模型
    runUsage.calls++
    if (usage) {
      runUsage.inputTokens += Number(usage.inputTokens ?? 0)
      runUsage.outputTokens += Number(usage.outputTokens ?? 0)
    }
    if (caps.run > 0 && tokensOf(runUsage) > caps.run) {
      throw budgetError({
        scope: 'run',
        used: tokensOf(runUsage),
        cap: caps.run,
        hint: `单次运行额度用完（${humanTokens(tokensOf(runUsage))}/${humanTokens(caps.run)}）`,
      })
    }
    if (!text.trim()) throw new Error(`模型没有返回文本${finishKind ? `（结束于 ${finishKind}）` : ''}`)
    return text
  }

  // 命令与自动触发共用同一条路，唯一区别是"结果给谁看"
  const sessionIdOf = (agent) => String(agent?.session?.id ?? agent?.sessionId ?? 'default')

  // 子代理也会触发 agent/created，它们的讨论不该进包。
  // 权威位置是会话头里的 delegationDepth（持久化过，重启/恢复后仍是子代理），
  // 不是 session.delegationDepth——那个字段不存在，以前读它等于永远判断成"不是子代理"。
  const delegationDepthOf = (agent) =>
    Number(agent?.session?.header?.delegationDepth ?? agent?.session?.delegationDepth ?? 0) || 0

  const isSubagent = (agent) => delegationDepthOf(agent) > 0

  // 子 agent 的定向提示：DSH 允许按 agent 作用域注册提示词段（同名会遮蔽全局段），
  // 所以每个子 agent 看到的库入口可以不一样，而不用改 DSH 本身。
  //
  // 为什么在 agent/created 里注册：那一刻能拿到 agent.ctx，且注册会随 agent 销毁一起撤掉。
  // 为什么匹配要缓存：系统提示词是稳定前缀，内容每步都变会把前缀缓存全废掉。
  ctx.effect(() => {
    // 关掉这个功能时连监听都不挂：订阅本身也是成本（每个 agent 创建都要过一遍回调）
    if (cfg.subagentHints === false) return () => {}
    const off = ctx.on?.('agent/created', ({ agent } = {}) => {
      if (!agent || !isSubagent(agent)) return
      const actx = agent.ctx
      if (!actx?.systemPrompt?.section || typeof actx.effect !== 'function') return
      let hintText = null
      let attempts = 0
      const text = () => {
        if (hintText) return hintText
        // 头几次组装时任务消息可能还没落进会话：试几次，之后认命用全局地图
        if (attempts >= 5) return ''
        attempts += 1
        try {
          const turns = turnsFromSession(agent.session)
          const task = turns.find((x) => x.role === 'user')?.text ?? ''
          const lib = currentLib()
          const askPath = path.join(fileURLToPath(new URL('./tools/ask.mjs', import.meta.url)))
          const hint = buildSubagentHint({ lib, task, askPath })
          if (hint) hintText = hint.text
        } catch {
          // 匹配失败就当没有：宁可回退到全局地图，也不要给子 agent 一段错的入口
        }
        return hintText ?? ''
      }
      actx.effect(() => {
        const offHint = actx.systemPrompt.section({
          name: 'scribe:library',
          order: 900,
          interpolate: false,
          text,
        })
        // 命中之后全库地图就是重复信息：330 token 换一句"库有哪些包"不值。
        // 没命中时保持原样（返回 mapText），子 agent 至少还知道库在哪。
        const offMap = actx.systemPrompt.section({
          name: 'scribe:library-map',
          order: 899,
          interpolate: false,
          text: () => (hintText ? '' : mapText),
        })
        return () => {
          try { offHint?.() } catch { /* 已经撤过 */ }
          try { offMap?.() } catch { /* 已经撤过 */ }
        }
      })
    })
    return () => off?.()
  })

  // 面板触发蒸馏需要 live agent：命令路径拿得到 agent，HTTP 路径只有 sessionId。
  // 只给"有面板"的场景建这张表——没有 web 宿主就没有面板，也就不该为此订阅会话事件。
  const liveAgents = new Map()

  // 锁文件跟着库走：配置同一个库的两个进程，锁也在同一个地方。
  const lockRootOf = () => path.join(libraryPaths(currentLib()).state, 'locks')

  const notesHint = (r) => {
    const notes = r.projection?.ok?.find((p) => p.name === 'notes')?.detail
    if (!notes) return ''
    const more = []
    if (notes.updated) more.push(`${notes.updated} 条冷层变了（笔记没被动过，已更新）`)
    if (notes.edited) more.push(`${notes.edited} 条你改过（没动）`)
    if (notes.gone) more.push(`${notes.gone} 条冷层已移除（笔记保留）`)
    return `\n笔记 ${notes.written} 条新写、${notes.kept} 条保留原样 → ${notes.dir}${more.length ? `\n${more.join('；')}` : ''}`
  }

  // 冷热对账的说人话版本。命令和面板共用一份，避免两处口径不一样。
  const LABELS = [
    ['written', '待补', '笔记里还没有，下次运行补上'],
    ['updated', '冷层变了', '笔记没被动过，下次运行更新'],
    ['edited', '你改过', '内容和记录不一致，程序不碰'],
    ['gone', '冷层已移除', '笔记保留，删不删你定'],
    ['claimed', '认领', '内容正好是我们会写的，收进记录'],
  ]
  const describeNotes = (r) => {
    const head = '笔记对账（只看不写）'
    const lines = []
    for (const [key, label, why] of LABELS) {
      const list = r.states?.[key] ?? []
      if (!list.length) continue
      lines.push(`${label} ${list.length} 条（${why}）`)
      for (const rel of list.slice(0, 8)) lines.push(`  · ${rel}`)
      if (list.length > 8) lines.push(`  · …还有 ${list.length - 8} 条`)
    }
    if (!lines.length) lines.push('冷层和笔记一致，没有要处理的。')
    return `${head}\n${lines.join('\n')}\n目录：${r.dir}`
  }

  const runOnce = async (agent, { maxSegments = 0 } = {}) => {
    if (isSubagent(agent)) return { ok: false, reason: 'subagent' }
    const root = rootFor(agent, { migrate: true })
    const turns = turnsFromSession(agent?.session)
    if (!turns.length) return { ok: false, reason: 'no-messages' }
    runUsage = { calls: 0, inputTokens: 0, outputTokens: 0 }
    activeRoot = root
    try {
      const result = await runPipeline({
        events: turns,
        bundleDir: root,
        callModel,
        sessionId: sessionIdOf(agent),
        runId: `run-${Date.now()}`,
        config: { ...cfg, bundleTitle: path.basename(root), maxSegments },
        // 锁放在库的状态目录里：同一台机器上的两个 dsh 进程看的是同一个地方
        lockRoot: lockRootOf(),
      })
      // 成果记录：这次蒸馏从本会话里产出了哪几条。
      // 召回是"花掉的钱"，这里是"做出来的东西"——标签页默认只给人看后者。
      if (result?.ok && !result.skipped) {
        const written = Array.isArray(result.applied?.written) ? result.applied.written : []
        appendInfluence(currentLib(), {
          kind: 'distill',
          session: sessionIdOf(agent),
          segments: result.segments ?? 0,
          partial: Boolean(result.partial),
          written: written.map((p) => String(p).replace(/\.md$/, '')).slice(0, 60),
        })
      }
      return result
    } finally {
      // 失败了也要记账：钱已经花了
      if (runUsage.calls) addUsage(root, runUsage)
    }
  }

  const commands = {
    async run(agent) {
      const root = rootFor(agent, { migrate: true })
      const turns = turnsFromSession(agent?.session)
      if (!turns.length) return { kind: 'error', text: '这个会话里没有可蒸馏的消息。' }
      const r = await runOnce(agent)
      if (r.skipped) return { kind: 'success', text: `没有新内容（游标已到最后）。` }
      if (r.aborted === 'locked') {
        return { kind: 'error', text: `另一个 dsh-scribe 进程正在写这个包（${root}），这次没动游标。等它跑完再试。` }
      }
      if (!r.ok) {
        if (r.aborted === 'budget') {
          const e = r.failures?.[0]?.errors?.[0] ?? {}
          return {
            kind: 'error',
            text: `${e.message ?? '额度用完'}，这次没开始跑（游标没动，什么都没写）。\n侧边栏「知识库 → 蒸馏本会话」里可以直接放宽额度，不用改配置。`,
          }
        }
        const first = r.failures?.[0]?.errors?.[0]
        return {
          kind: 'error',
          text: `抽取没过闸，本次未落盘：${first?.code ?? ''} ${first?.message ?? ''}\n草稿留在 ${path.join(localRoot(root), 'quarantine')}`,
        }
      }
      const add = r.ops.filter((o) => o.op === 'add').length
      const retire = r.ops.filter((o) => o.op === 'retire').length
      const lost = r.unportable?.count
        ? `\n${r.unportable.count} 条证据读者打不开，未进包（原文留在本地隔离区）：${r.unportable.titles.slice(0, 3).join('、')}`
        : ''
      const partial = r.partial
        ? `\n${r.stop === 'budget' ? '额度用完' : '按段数上限'}，还有 ${r.remainingSegments} 段没跑：再跑一次会接着往下走，不会重跑已过的段。`
        : ''
      return {
        kind: 'success',
        text: `写入 ${add} 条、弃用 ${retire} 条 → ${root}${partial}${notesHint(r)}${r.todos?.length ? `\n有 ${r.todos.length} 条冲突未裁决，见 log.md` : ''}${r.dropped ? `\n本次超出上限丢弃 ${r.dropped} 条（原文进了隔离区，不会自动重抽）` : ''}${lost}${r.failures?.length ? `\n${r.failures.length} 段没过闸，已按段提交` : ''}`,
      }
    },

    lint(agent, rest) {
      const root = rootFor(agent)
      const profile = String(rest ?? '').trim() === 'deliver' ? 'deliver' : 'local'
      const { findings, stats } = lintDir(root, { profile })
      if (!findings.length) return { kind: 'success', text: `0 FAIL / 0 WARN，${stats.concepts} 个概念。` }
      const lines = findings.slice(0, 10).map((f) => `[${f.level}] ${f.file}: ${f.message}`)
      return { kind: findings.some((f) => f.level === 'FAIL') ? 'error' : 'success', text: lines.join('\n') }
    },

    // 翻库：agent/人都不用记路径。实现在 src/search.js，与 tools/ask.mjs、评测同一份。
    ask(agent, rest) {
      const q = String(rest ?? '').trim()
      if (!q) return { kind: 'error', text: '用法：/scribe ask <主题或问题>' }
      const docs = collectDocs(libDir)
      if (!docs.length) return { kind: 'error', text: `库里没有概念：${libDir}/packs` }
      const { hits } = search(buildIndex(docs), q, { top: 20 })
      // 命令路径也记一笔：面板、CLI、命令三条入口都要进同一本账，
      // 否则"翻库次数"只反映其中一条路，看板会长期偏低。
      appendInfluence(libDir, { kind: 'ask', source: 'command', session: sessionIdOf(agent), q, hits: hits.map((h) => hitBrief(h.doc)) })
      if (!hits.length) return { kind: 'success', text: `「${q}」没有命中。库里 ${docs.length} 条，换个更具体的词（方法名、任务名、约束名）。` }
      const lines = hits.map(({ doc }) => {
        const tag = doc.prior === 'unlikely' ? '实测 ' : doc.prior === 'likely' ? '先验·档案 ' : ''
        return `· ${tag}[${doc.type}] ${doc.title}  —  ${doc.key}`
      })
      return { kind: 'success', text: `「${q}」→ 命中 ${hits.length}/${docs.length} 条\n${lines.join('\n')}` }
    },

    // 检索质量：固定 36 题，改打分后跑这个就能看出涨跌，留出集防自欺。
    eval(agent, rest) {
      const verbose = String(rest ?? '').includes('--verbose')
      const baseline = String(rest ?? '').includes('--baseline')
      const cases = loadCases()
      const index = buildIndex(collectDocs(libDir))
      const rows = evaluateCases(index, cases, { baseline })
      const table = formatTable(rows)
      const dead = rows.filter((r) => r.feasible === false)
      const missed = verbose ? rows.filter((r) => r.feasible !== false && (!r.rank || r.rank > 5)) : []
      return {
        kind: 'success',
        text:
          `检索评测：${cases.length - dead.length}/${cases.length} 题有效 / ${index.docs.length} 条概念${baseline ? '（旧公式）' : ''}\n${table}` +
          (dead.length ? `\n\n失效用例（目标已不在库里，不计入指标；包里改过名或停用过就重写这几题）：\n` + dead.map((r) => `- ${r.target}  ←「${r.q}」`).join('\n') : '') +
          (missed.length ? `\n\n未进 Top5：${missed.length} 题\n` + missed.map((r) => `- rank=${r.rank ?? 'MISS'} ${r.q}`).join('\n') : ''),
      }
    },

    // 重建库地图（加了包、改了条目之后；插件启动时也会自动重建一次）
    map() {
      const r = writeMap({ lib: libDir, askPath, file: mapFile })
      return { kind: 'success', text: `库地图已重建（${r.text.length} 字符）→ ${r.file}\n${r.text.split('\n')[2] ?? ''}` }
    },

    status(agent) {
      const root = rootFor(agent)
      const s = readState(root)
      const cur = cursorOf(s, sessionIdOf(agent))
      const prog = readProgress(root)
      const { concepts } = loadBundle(root)
      const q = listQuarantine(root)
      const u = dayLedger(root)
      const caps = capsFor(root)
      const cap = (n) => (n > 0 ? humanTokens(n) : '不限')
      return {
        kind: 'success',
        text: [
          `${concepts.size} 个概念；本会话游标 ${cur}；累计运行 ${s.runs} 次；上次 ${s.updatedAt ?? '—'}`,
          // 长运行最难受的是"没反应"：这一段说明它在第几段，以及中断之后会不会接上。
          prog && Number.isFinite(Number(prog.segment))
            ? `正在跑：第 ${prog.segment}/${prog.of} 段（${String(prog.at ?? '').slice(11, 19)}）。中途被中断也不用重头：抽到的段已经存了断点。`
            : null,
          // 跳过是静默的，只有这里能看见：不显示的话，用户不知道丢了哪一段
          s.failStreak
            ? `连续失败：从 seq ${s.failStreak.fromSeq} 起 ${s.failStreak.count} 次（第 3 次起跳过这一段）`
            : '连续失败：无',
          `隔离区 ${q.count} 份草稿`,
          `今日 token ${humanTokens(tokensOf(u))}（上限 ${cap(caps.day)}）· 单次运行上限 ${cap(caps.run)} · 模型 ${cfg.provider}/${cfg.model}`,
          `自动蒸馏：${cfg.auto ? `开（空闲 ${cfg.idleMinutes} 分钟后跑一次）` : '关（开 auto: true 才后台跑）'}`,
          `包目录：${root}`,
          `召回：${recallOn(libDir, sessionIdOf(agent)) ? '开（每请求约 57 token）' : '关（0 token）'}`,
          `本地状态：${localRoot(root)}（不在包里，不随包交付）`,
        ]
          .filter(Boolean)
          .join('\n'),
      }
    },

    // 知识库：装包、弃用、把本地产出收进库。
    // 这里不解释"怎么用"——用是 agent 自己读 packs/ 里的事实，不该经过这个命令。
    async lib(agent, rest) {
      const parts = String(rest ?? '').trim().split(/\s+/).filter(Boolean)
      const [op = 'list', ...args] = parts
      const lib = currentLib()
      const root = rootFor(agent)

      if (op === 'list') {
        const rows = listPacks(lib)
        const pointer = readManifest(lib).pointer
        if (!rows.length) {
          return { kind: 'success', text: `库是空的：${lib}\n/scribe lib add <git 地址> [仓库内子目录] 装一个。` }
        }
        const line = (r) => {
          const mark = r.enabled ? '✔' : '✘'
          const ver = r.version ? `v${r.version}` : '未声明版本'
          const t = Object.entries(r.tiers)
            .filter(([, n]) => n > 0)
            .map(([k, n]) => `${k} ${n}`)
            .join(' / ')
          return `${mark} ${r.slug}  ${ver}  ${r.concepts} 条  ${t || '空包'}${r.mismatch ? '  [账本与位置不一致]' : ''}`
        }
        return {
          kind: 'success',
          text: [
            `库：${lib}`,
            ...rows.map(line),
            '',
            `扫描范围只有 ${path.join(lib, 'packs')}；弃用的在 disabled/，物理上读不到。`,
            pointer ? `指针：${pointer}` : '指针：未设置（下一个会话不知道库在哪，跑 /scribe lib pointer）',
          ].join('\n'),
        }
      }

      if (op === 'add') {
        const [source, subpath] = args
        if (!source) return { kind: 'error', text: '用法：/scribe lib add <git 地址或本地目录> [仓库内子目录]' }
        const r = installPack({ root: lib, source, subpath: subpath ?? '' })
        if (r.ok) return { kind: 'success', text: `已装入 ${r.slug} → ${r.dir}\n它已经在扫描范围里，agent 读得到。` }
        const first = r.findings.slice(0, 3).map((f) => `[${f.level}] ${f.file}: ${f.message}`)
        return {
          kind: 'error',
          text: `装入 ${r.slug} 但没过导入闸门，已放进 disabled/（不会被扫到）：\n${first.join('\n')}`,
        }
      }

      if (op === 'enable' || op === 'disable') {
        const [slug] = args
        if (!slug) return { kind: 'error', text: `用法：/scribe lib ${op} <包名>` }
        const r = setEnabled(lib, slug, op === 'enable')
        const where = r.enabled ? 'packs/（扫描范围）' : 'disabled/（物理隔离）'
        return { kind: 'success', text: `${r.slug} 现在在 ${where}${r.changed ? '' : '（本来就在那儿）'}` }
      }

      if (op === 'collect') {
        // 收的是本地产线那一份（<库>/local/local-okf），不是当前工作区。
        // 以前默认 cwd 的 basename，于是包里出现了一条"工作区名"的条目。
        const slug = args[0] ?? localSlugOf()
        const r = collectPack({ root: lib, srcDir: path.join(libraryPaths(lib).local, slug), slug })
        if (r.deduped) return { kind: 'success', text: `这个包已经在库里了：${r.slug}` }
        if (r.ok) return { kind: 'success', text: `已收进库：${r.slug} → ${r.dir}` }
        const first = r.findings[0]
        return {
          kind: 'error',
          text: `收进库没过导入闸门，已放进 disabled/：${first ? `${first.file}: ${first.message}` : ''}`,
        }
      }

      // 冷热对账：只报告。要真补，跑一次 /scribe run（投影本来就是那次运行的一部分）。
      if (op === 'notes') {
        const r = reconcileNotes({ root, notesDir: cfg.notesDir, apply: false })
        return { kind: 'success', text: `${describeNotes(r)}\n\n要补上或更新就再跑一次 /scribe run。` }
      }

      if (op === 'json') {
        // 面板用的结构化视图。和 list 同源，只是给人以外的读者。
        const rows = listPacks(lib)
        const st = readRecall(lib)
        const sid = sessionIdOf(agent)
        const produced = loadBundle(root)
        const stt = readState(root)
        return {
          kind: 'success',
          text: JSON.stringify({
            library: lib,
            recall: { on: recallOn(lib, sid), default: st.default, sessions: st.sessions },
            produce: {
              path: root,
              concepts: produced.concepts.size,
              runs: stt.runs,
              updatedAt: stt.updatedAt,
            },
            packs: rows.map((r) => ({
              slug: r.slug,
              version: r.version,
              concepts: r.concepts,
              tiers: r.tiers,
              enabled: r.enabled,
              description: r.description ?? null,
              title: r.title ?? null,
            })),
            local: listLocal(lib).map((r) => ({
              slug: r.slug,
              version: r.version,
              concepts: r.concepts,
              tiers: r.tiers,
              description: r.description ?? null,
              title: r.title ?? null,
            })),
            downloads: listDownloads(lib).map((r) => ({
              slug: r.slug,
              version: r.version,
              concepts: r.concepts,
              tiers: r.tiers,
              description: r.description ?? null,
              title: r.title ?? null,
            })),
          }),
        }
      }

      if (op === 'recall') {
        const sid = sessionIdOf(agent)
        const arg = String(args[0] ?? '').toLowerCase()
        if (arg === 'default') {
          const v = String(args[1] ?? '').toLowerCase()
          if (v !== 'on' && v !== 'off') return { kind: 'error', text: '用法：/scribe lib recall default on|off' }
          setRecallDefault(lib, v === 'on')
          return { kind: 'success', text: `全局默认召回：${v === 'on' ? '开' : '关'}（新会话按这个走）` }
        }
        if (arg === 'on' || arg === 'off') {
          setRecall(lib, sid, arg === 'on')
          return {
            kind: 'success',
            text:
              arg === 'on'
                ? '召回：开。之后每次请求多约 57 token（缓存命中），模型能看到库的位置。'
                : '召回：关。这一段不再进上下文，本会话 0 token。',
          }
        }
        const st = readRecall(lib)
        return {
          kind: 'success',
          text: `本会话召回：${recallOn(lib, sid) ? '开' : '关'}（全局默认 ${st.default ? '开' : '关'}）\n用法：/scribe lib recall on|off · /scribe lib recall default on|off`,
        }
      }

      // ---- 目录：发现 → 下载 → 采用，三个显式动作 ----
      if (op === 'catalog') {
        const q = args.join(' ')
        const cat = await loadCatalog({ root: lib })
        const rows = searchCatalog(cat.bundles, q, 12)
        return {
          kind: 'success',
          text: JSON.stringify({
            total: cat.total,
            cachedAt: cat.at,
            fromCache: cat.fromCache,
            query: q,
            rows: rows.map((b) => ({
              slug: b.slug,
              name: b.name,
              description: b.description,
              stars: b.stars,
              version: b.version,
              license: b.license,
              conformant: b.conformant,
              repo: b.repo,
            })),
          }),
        }
      }

      if (op === 'get') {
        const [slug, subpath] = args
        if (!slug) return { kind: 'error', text: '用法：/scribe lib get <目录里的 slug> [仓库内子目录]' }
        const cat = await loadCatalog({ root: lib })
        const entry = findCatalogEntry(cat.bundles, slug)
        if (!entry) return { kind: 'error', text: `目录里没有：${slug}` }
        try {
          const r = downloadPack({ root: lib, slug: entry.slug, source: entry.repo, subpath: subpath ?? '' })
          const msg = [
            `已下载 ${r.slug} → downloads/（还没启用）`,
            `${r.concepts ?? ''}${r.findings?.length ? `，导入检查有 ${r.findings.length} 条提示` : ''}`,
          ]
            .filter(Boolean)
            .join('')
          return { kind: r.ok ? 'success' : 'error', text: msg }
        } catch (e) {
          return { kind: 'error', text: `下载失败：${String(e?.message ?? e)}（有些仓库的包在子目录里，用 /scribe lib get ${slug} <子目录> 再试）` }
        }
      }

      if (op === 'adopt') {
        const [slug] = args
        if (!slug) return { kind: 'error', text: '用法：/scribe lib adopt <下载区里的包名>' }
        const r = adoptDownload({ root: lib, slug })
        return {
          kind: r.ok ? 'success' : 'error',
          text: r.ok
            ? `${r.slug} 已启用（packs/），在扫描范围里了`
            : `${r.slug} 没过导入闸门，放进 disabled/：${r.fails?.[0]?.message ?? ''}`,
        }
      }

      if (op === 'drop') {
        const [slug] = args
        if (!slug) return { kind: 'error', text: '用法：/scribe lib drop <下载区里的包名>' }
        const r = removeDownload({ root: lib, slug })
        return { kind: 'success', text: `${r.text}；撤销：/scribe lib undo ${r.trash}` }
      }

      // 删除进回收站，撤销是一次移动。列出来是为了"手滑之后还找得到那个 id"。
      if (op === 'trash') {
        const rows = listTrash({ root: lib })
        if (!rows.length) return { kind: 'success', text: '回收站是空的' }
        const lines = rows.map((r) => `- ${r.id}（${r.slug}，删于 ${r.at.slice(0, 16).replace('T', ' ')}）`)
        return { kind: 'success', text: `回收站里 ${rows.length} 项：\n${lines.join('\n')}\n\n放回去：/scribe lib undo <id>` }
      }

      if (op === 'undo' || op === 'restore') {
        const [id] = args
        if (!id) return { kind: 'error', text: '用法：/scribe lib undo <回收站里的 id>（用 /scribe lib trash 看 id）' }
        const r = restoreTrash({ root: lib, id })
        return { kind: 'success', text: `${r.slug} 已放回下载区，点「采用」才会进扫描范围` }
      }

      // 展开一个包看细节：概念清单 + 信任层。面板的"详情"用它，避免一次传整个库。
      if (op === 'show') {
        const [slug] = args
        if (!slug) return { kind: 'error', text: '用法：/scribe lib show <包名>' }
        const all = [...listPacks(lib), ...listLocal(lib), ...listDownloads(lib)]
        const row = all.find((r) => r.slug === slug)
        if (!row) return { kind: 'error', text: `没有这个包：${slug}` }
        const loaded = loadBundle(row.dir)
        const concepts = [...loaded.concepts].map(([id, { meta }]) => ({
          id,
          title: String(meta.title ?? id),
          type: String(meta.type ?? ''),
          status: String(meta.status ?? 'stable'),
          tier: tierOf(meta),
          description: String(meta.description ?? ''),
        }))
        return {
          kind: 'success',
          text: JSON.stringify({
            slug: row.slug,
            dir: row.dir,
            folder: row.folder ?? 'packs',
            version: row.version,
            title: row.title ?? null,
            description: row.description ?? null,
            concepts,
          }),
        }
      }

      // 在文件管理器里打开：用户想自己往里扔文件
      if (op === 'open') {
        const which = String(args[0] ?? 'packs')
        const p = libraryPaths(lib)
        const dir = { local: p.local, downloads: p.downloads, packs: p.packs, disabled: p.disabled, lib: p.root }[which]
        if (!dir) return { kind: 'error', text: `用法：/scribe lib open [local|downloads|packs|disabled|lib]` }
        const opened = await openInFileManager(dir)
        return opened.ok
          ? { kind: 'success', text: `已打开：${dir}` }
          : { kind: 'error', text: `打不开文件管理器：${opened.error}（目录：${dir}）` }
      }

      return { kind: 'error', text: `未知操作：${op}（可用：list / json / show / catalog / get / adopt / drop / open / add / enable / disable / collect / recall）` }
    },

    // 可视化：把一个包渲染成一张图（图 + 详情 + 反向链接 + 搜索）。
    // 有 web 宿主时给一个同源 URL，面板点一下就在浏览器里开一页；
    // 没有宿主（CLI）或者显式要文件时，落一个自包含的 HTML——离线能开，能直接发人。
    viz(agent, rest) {
      const parts = String(rest ?? '').trim().split(/\s+/).filter(Boolean)
      let out = ''
      const target = []
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] === '--out') out = parts[++i] ?? ''
        else target.push(parts[i])
      }
      const name = target.join(' ')
      const produce = !name || name === 'produce'
      const lib = currentLib()
      let dir
      let outPath
      let label
      if (produce) {
        dir = rootFor(agent)
        label = '对话产出'
        outPath = out || path.join(localRoot(dir), 'viz.html')
      } else {
        const row = [...listPacks(lib), ...listLocal(lib), ...listDownloads(lib)].find((r) => r.slug === name)
        if (!row) return { kind: 'error', text: `库里没有这个包：${name}（/scribe lib list 看现有包）` }
        dir = row.dir
        label = row.slug
        outPath = out || path.join(lib, '.state', 'viz', `${row.slug}.html`)
      }
      if (!fs.existsSync(dir)) return { kind: 'error', text: `目录不存在：${dir}` }
      const graph = buildGraph(dir)
      if (!graph.nodes.length) {
        return { kind: 'error', text: `${label} 里还没有概念，先把内容写进去。` }
      }

      if (out || !webOrigin) {
        fs.mkdirSync(path.dirname(outPath), { recursive: true })
        fs.writeFileSync(outPath, renderHtml(graph, label), 'utf8')
        return { kind: 'success', text: outPath }
      }
      // 库里的包直接按包名寻址，URL 可读、能分享给同一台机器上的自己；
      // 对话产出没有名字，登记一个哈希。
      if (!produce) return { kind: 'success', text: `${webOrigin}/okf/viz/${name}` }
      return { kind: 'success', text: `${webOrigin}/okf/viz/${vizRoots.register(dir)}` }
    },

    // 文档 → 包。这是除会话之外的第二个来源：
    //   /scribe ingest <文件或网址> [--export] [--title 名字] [--out 目录]
    // 默认只引用、不复制：包里写的是这份文档的路径或 URL，文件留在原地。
    async ingest(agent, rest) {
      const parts = String(rest ?? '').trim().split(/\s+/).filter(Boolean)
      let exportAsset = false
      let span = false
      let title = null
      let out = ''
      const input = []
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]
        if (p === '--export') exportAsset = true
        else if (p === '--span') span = true
        else if (p === '--title') title = parts[++i] ?? null
        else if (p === '--out') out = parts[++i] ?? ''
        else input.push(p)
      }
      const source = input.join(' ')
      if (!source) {
        return { kind: 'error', text: '用法：/scribe ingest <文件或网址> [--span] [--export] [--title 名字] [--out 目录]' }
      }
      const root = out ? path.resolve(out) : rootFor(agent, { migrate: true })
      activeRoot = root
      // 抽取文档同样要记账：以前这里不重置、也不写回 usage，
      // 于是 ingest 的调用不计入日预算，还会把上一次运行的计数接着往上加。
      runUsage = { calls: 0, inputTokens: 0, outputTokens: 0 }
      let r
      try {
        r = span
          ? await ingestSpan({ root, input: source, callModel, title })
          : await ingestDocument({ root, input: source, callModel, title, exportAsset })
      } finally {
        if (runUsage.calls) addUsage(root, runUsage)
      }
      const line = r.skipped
        ? `${r.resource}\n内容没变，之前抽过（${r.hash}），这次没有调用模型。`
        : [
            `${r.title} → ${r.resource}`,
            `${r.sections} 段 → 新增 ${r.written.length} 条${r.duplicates ? `，跳过重复 ${r.duplicates} 条` : ''}${span ? '（抽取式：引文由代码切）' : ''}`,
            r.written.length ? r.written.map((w) => `  ${w}`).join('\n') : '  这一段没有值得留下的知识（空数组是合法答案）',
          ].join('\n')
      const failNote = r.failures?.length ? `\n有 ${r.failures.length} 段没过闸：${r.failures[0].code} ${r.failures[0].message}` : ''
      return { kind: 'success', text: line + failNote }
    },

    verify(agent, rest) {
      const root = rootFor(agent)
      const rel = String(rest ?? '').trim()
      if (!rel) return { kind: 'error', text: '用法：/scribe verify <包内路径>' }
      const { concepts } = loadBundle(root)
      const found = concepts.get(rel)
      if (!found) return { kind: 'error', text: `包里没有这个概念：${rel}` }
      const at = new Date().toISOString()
      const verified = Array.isArray(found.meta.verified) ? [...found.meta.verified] : []
      verified.push({ by: `human:${cfg.userName}`, at })
      const meta = { ...found.meta, verified }
      if (String(meta.status ?? '') === 'draft') meta.status = 'stable'
      writeAtomic(path.join(root, rel), serializeConcept(meta, found.body))
      rebuildIndex(root)

      // 人的确认要留痕：日志是"这个包发生过什么"的唯一地方。
      // 只改 frontmatter 的话，读者得逐条打开文件才知道谁确认过。
      const logPath = path.join(root, 'log.md')
      const prevLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : ''
      const day = at.slice(0, 10)
      writeAtomic(logPath, appendLog(prevLog, day, [`确认「${found.meta.title ?? rel}」（human:${cfg.userName}）`]))

      return { kind: 'success', text: `已由 human:${cfg.userName} 确认：${rel}\n索引里这条会标成「人已确认」。` }
    },

    why(agent, rest) {
      const root = rootFor(agent)
      const rel = String(rest ?? '').trim()
      if (!rel) return { kind: 'error', text: '用法：/scribe why <包内路径>' }
      const dir = path.join(localRoot(root), 'ops')
      if (!fs.existsSync(dir)) return { kind: 'error', text: `还没有运行记录：${dir}` }
      const hits = []
      for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
        try {
          const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
          for (const op of rec.ops ?? []) {
            if (op.path === rel && op.quote) hits.push(`${rec.at} ${rec.runId}\n原文：${op.quote}\n断言：${op.meta?.title ?? ''} ${op.meta?.description ?? ''}`)
          }
        } catch {
          // 坏记录跳过，不影响别的
        }
      }
      if (!hits.length) return { kind: 'success', text: `${rel} 没有引用记录（可能是人写的，或来自更早的运行）。` }
      return { kind: 'success', text: hits.slice(-3).join('\n\n') }
    },
  }

  // 召回：一段常驻文字，按会话开关。
  // 关着返回空串——DSH 的约定是"空文本不贡献"，所以关就是真的 0。
  // 位置在提示词里，是稳定前缀：内容不随库变化，缓存不会被它冲掉。
  const libDir = currentLib()
  // 笔记是热层，放库根下（不是产出目录的兄弟）：否则每个工作区的产出旁边都会多一个 notes/，
  // 而且它会被当成一个"没有 index.md 的包"出现在面板里。
  if (!path.isAbsolute(cfg.notesDir)) cfg.notesDir = path.join(libDir, cfg.notesDir)
  ctx.effect(() =>
    ctx.systemPrompt.section({
      name: 'scribe:library',
      order: 900,
      interpolate: false,
      // 每注入一次就记一条：这就是"知识有没有被喂进去"的原始证据。
      // 估算 token 而不是报"约 57"：库变了这句话也可能变，写死会骗人。
      text: (context) => {
        const sid = sessionIdOf(context?.agent)
        if (!recallOn(libDir, sid)) return ''
        const text = recallText(libDir)
        appendInfluence(libDir, { kind: 'recall', session: sid, tokens: approxTokens(text) })
        return text
      },
    }),
  )

  // 库地图：固定前缀，不随会话变化（缓存不会被冲掉）。
  // 为什么自动而不是 /ask：用户不该为了"让 agent 想起有库"多打一条命令。
  // 这里只放"库在哪、有什么、怎么翻"，不塞任何条目内容——那是翻库时的事。
  const pluginDir = fileURLToPath(new URL('.', import.meta.url))
  const mapFile = libraryMapFile(pluginDir)
  const askPath = path.join(pluginDir, 'tools', 'ask.mjs')
  // 插件装到哪，地图里那条命令就指到哪：以前靠工作区脚本生成，换目录就 ENOENT（第 56 轮）
  let mapText = ''
  try {
    mapText = buildMapText({ lib: libDir, askPath })
    writeMap({ lib: libDir, askPath, file: mapFile })
  } catch (e) {
    console.warn('[dsh-scribe] 生成库地图失败：', String(e?.message ?? e))
    try {
      mapText = fs.readFileSync(mapFile, 'utf8').trim()
    } catch {
      mapText = ''
    }
  }
  ctx.effect(() =>
    ctx.systemPrompt.section({
      name: 'scribe:library-map',
      order: 899,
      interpolate: false,
      text: () => (cfg.map === false ? '' : mapText),
    }),
  )

  // 模型能调的工具（只读组）：一动词一工具，与 CLI 同一实现。
  // 为什么不是一个带 action 的大工具，见 docs/tool-contracts.md 的推导。
  if (ctx.tools?.register) {
    try {
      const getLib = () => currentLib()
      // 每个工具都加一个可选 `library`：不传就是当前库，传了按 id 切。
      // 在这里统一包一层，而不是改 13 个工具定义——改一处、语义一致、不会漏。
      const withLibParam = (tool) => ({
        ...tool,
        parameters: {
          ...tool.parameters,
          properties: {
            ...(tool.parameters?.properties ?? {}),
            library: {
              type: 'string',
              description: '可选：库的 id（多库时用，见 scribe_list 返回的 library 字段）。不传就是当前库',
            },
          },
        },
        execute: (args) => withLibrary(args?.library, () => tool.execute(args)),
      })
      for (const tool of [...createReadTools({ getLib }), ...createWriteTools({ getLib })]) {
        ctx.tools.register(withLibParam(tool))
      }
    } catch (e) {
      // 工具注册失败不该拖垮插件：面板、命令、蒸馏都不依赖它
      console.warn('[dsh-scribe] 注册工具失败：', String(e?.message ?? e))
    }
  }

  // 许可策略：可重算/只新建/可撤销的放行，改知识本体的 ask。
  // 只问那几件不可逆的事——按类别例行打扰会把用户练成一挥手放过（SAFETY SENTRY）。
  if (ctx.on) {
    ctx.on('tools/pre-execute', async (exec, next) => {
      const d = preExecuteDecision(exec?.name, exec?.arguments)
      return d.kind === 'allow' ? next() : d
    })
  }

  // 一个 skill，两条路共用同一份写法：人/agent 手写，或者读图。
  // 常驻成本只有目录里那一行描述；正文等模型真要用时才进上下文。
  // 官方 okf-generate / okf-consume 是给别人的工具写的，这里只留 DSH 里会踩到的部分，
  // 校验也从他们的 validate.py（要 Python + PyYAML）换成本插件自己的 lint。
  ctx.inject?.(['skills'], (skillCtx) => {
    const skill = (name, description, file) => ({
      name,
      description,
      invocation: { modelInvocable: true, userInvocable: true },
      provider: 'dsh-scribe',
      source: 'bundled',
      rank: 600,
      locator: fileURLToPath(new URL(`./skills/${file}`, import.meta.url)),
    })
    // 两个 skill 共用同一个 provider：okf 讲"怎么记知识"，blueprint 讲"怎么把一族项目的做法与事故变成骨架"。
    // 常驻成本各只有一行描述；正文按需加载。
    const candidates = [
      skill(
        'okf',
        '把笔记、文档或对话整理成 OKF 知识包（Markdown + frontmatter）：写概念、记出处、写索引，或从本地知识库按信任层回答问题。',
        'okf.md',
      ),
      skill(
        'blueprint',
        '把一类项目的施工知识沉淀成可填充的实施蓝图（槽骨架 + 分叉取值 + 失败事故），或从知识库给蓝图逐槽找填料、跑验收。',
        'blueprint.md',
      ),
    ]
    const provider = {
      name: 'dsh-scribe',
      list: async () => candidates.map((c) => ({ ...c })),
      get: async (candidate) => {
        const c = candidate ?? candidates[0]
        return {
          ...c,
          // 文件里带 frontmatter 是为了能直接拷进 ~/.dsh/skills/<name>/SKILL.md 用；
          // 程序注册时那一段不该混进正文。
          content: fs.readFileSync(c.locator, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, ''),
        }
      },
    }
    return skillCtx.effect(() => skillCtx.skills.registerProvider(() => provider))
  })

  // 自动触发：每个会话一个空闲计时器，一轮结束后重置它。
  // 计时器只写文件，不叫醒 agent（不调 followup）——静默的意思就是不出声。
  //
  // 两个形状以前都写错了，于是这段从来没生效过：
  //   1. agent/created 的载荷是 { agent, source, signal }，不是 agent 本身；
  //   2. 宿主不会单独发 turn/end，它是 session/event 里 event.type 的一个值。
  if (cfg.auto) {
    ctx.effect(() => {
      const runners = new Map() // sessionId → runner
      const offCreated = ctx.on?.('agent/created', ({ agent } = {}) => {
        if (!agent?.session) return
        if (isSubagent(agent)) return
        const sid = sessionIdOf(agent)
        if (runners.has(sid)) return
        runners.set(
          sid,
          createAutoRunner({
            getIdleMs: () => cfg.idleMinutes * 60_000,
            run: () => runOnce(agent),
            logger: (e) => console.warn('[dsh-scribe] 自动蒸馏失败：', String(e?.message ?? e)),
          }),
        )
      })
      // 会话事件是全局广播的：按 session id 找回那个会话的计时器。
      const offEvent = ctx.on?.('session/event', (session, event) => {
        if (event?.type !== 'turn/end') return
        if (Number(session?.header?.delegationDepth ?? 0) > 0) return
        runners.get(String(session?.id ?? ''))?.schedule()
      })
      const offGone = ctx.on?.('agent/disposed', ({ agent } = {}) => {
        const sid = String(agent?.session?.id ?? '')
        const runner = runners.get(sid)
        if (!runner) return
        runner.dispose()
        runners.delete(sid)
      })
      return () => {
        offCreated?.()
        offEvent?.()
        offGone?.()
        for (const r of runners.values()) r.dispose()
        runners.clear()
      }
    })
  }

  ctx.effect(() =>
    ctx.commands.register({
      name: 'scribe',
      description: '把这个会话蒸馏进 OKF 知识包',
      input: { hint: 'run | ingest <文件|网址> [--span] | ask <主题> | eval [--verbose|--baseline] | map | lint | status | viz [包名] | lib list|add|enable|disable|collect|drop|trash|undo|notes | verify <路径> | why <路径>' },
      async handler({ agent, rawInput }) {
        const [sub = 'run', ...rest] = String(rawInput ?? '').trim().split(/\s+/).filter(Boolean)
        const fn = commands[sub]
        if (!fn) return { kind: 'error', text: `未知子命令：${sub}（可用：${Object.keys(commands).join(' / ')}）` }
        try {
          return await fn(agent, rest.join(' '))
        } catch (e) {
          return { kind: 'error', text: `scribe 出错：${String(e?.message ?? e)}` }
        }
      },
    }),
  )

  // 蓝图层：命令面板与命令行共用同一份实现（tools/blueprint/*.mjs），
  // 这里只做"找到包 + 转发参数 + 把退出码翻成 success/error"。
  // 子命令有上限：每多一个，agent 就多一次选错的机会（docs/blueprint-agent-spec.md §11）。
  // 现在是 6 个：多出的 `plan` 是"拿蓝图去策划一个项目"，与 build（造骨架）不同层。
  ctx.effect(() =>
    ctx.commands.register({
      name: 'blueprint',
      description: '从同族案例抽蓝图、校验、逐槽找填料、策划一个项目、跑验收；project 把这几步串成一条带闸门的路',
      input: {
        hint: 'case <文件> [--kind paper] [--family 族] | build --family <族> [--write] | lint [包] | fill --family <族> [--write] | plan --blueprint <文件> --out <run 目录> [--name 项目名] | check --blueprint <文件> [--report 报告.json] | verify --root <包> (--case <文件> | --family <族>) | confirm --root <包> (--case <文件> | --blueprint <文件> --all | --family <族> --auto-ai [--by ai:verifier --from <verify.json>]) | project new --family <族> [--name 名] / project run|status --project <runs/<slug>>',
      },
      async handler({ agent, rawInput }) {
        const [sub = 'lint', ...rest] = String(rawInput ?? '').trim().split(/\s+/).filter(Boolean)
        const tools = {
          case: 'case.mjs',
          build: 'build.mjs',
          lint: 'lint.mjs',
          fill: 'fill.mjs',
          plan: 'plan.mjs',
          check: 'check.mjs',
          confirm: 'confirm.mjs',
          verify: 'verify.mjs',
          project: 'project.mjs',
        }
        const script = tools[sub]
        if (!script) return { kind: 'error', text: `未知子命令：${sub}（可用：${Object.keys(tools).join(' / ')}）` }
        const argv = [...rest]
        const lib = currentLib()
        const valueOf = (name) => {
          const i = argv.indexOf(name)
          return i >= 0 ? String(argv[i + 1] ?? '') : ''
        }
        // 族在库里住哪个包：先找有 blueprints/<族>.md 的，再找案例里写着 family 的。
        // 以前这里直接把会话产出目录当 --pack，build/fill 必然找不到 cases/。
        const packForFamily = (family) => {
          if (!family) return null
          const packs = listPacks(lib).filter((p) => p.enabled !== false)
          const withBp = packs.find((p) => fs.existsSync(path.join(p.dir, 'blueprints', `${family}.md`)))
          if (withBp) return withBp
          for (const p of packs) {
            let names = []
            try {
              names = fs.readdirSync(path.join(p.dir, 'cases')).filter((n) => n.endsWith('.md'))
            } catch {
              continue
            }
            for (const n of names) {
              try {
                const text = fs.readFileSync(path.join(p.dir, 'cases', n), 'utf8')
                if (new RegExp(`^family:\\s*["']?${family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\s*$`, 'm').test(text)) return p
              } catch {
                /* 读不出的案例交给 lint 报 */
              }
            }
          }
          return null
        }
        if (sub === 'lint' && !argv.length) argv.push(lib)
        const needsPack = sub === 'build' || sub === 'fill' || (sub === 'project' && valueOf('--family'))
        if (needsPack && !valueOf('--pack')) {
          const family = valueOf('--family')
          if (!family) return { kind: 'error', text: '缺 --family：先选族（/blueprint lint 看库里有哪些）' }
          const pack = packForFamily(family)
          if (!pack) {
            return {
              kind: 'error',
              text: `库里没有族 ${family} 的案例或蓝图：先补案例（cases/），或用 --pack <包目录> 指定`,
            }
          }
          argv.push('--pack', pack.dir)
        }
        const file = fileURLToPath(new URL(`./tools/blueprint/${script}`, import.meta.url))
        const r = spawnSync(process.execPath, [file, ...argv], { encoding: 'utf8' })
        const out = [r.stdout, r.stderr].filter(Boolean).join('\n').trim()
        return { kind: r.status === 0 ? 'success' : 'error', text: out || `退出码 ${r.status}` }
      },
    }),
  )
}

export { readConfig }
