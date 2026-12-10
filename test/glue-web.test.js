import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply } from '../index.js'

// 示例包可能没随包安装（精简发布），此时跳过这条用例
const SAMPLE_INDEX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'examples', 'agent-engineering', 'index.md')

// 接线测试：web 宿主和 skills 服务都是可选的，缺席时插件照常加载。
// 这里给它们假的实现，看注册出去的东西对不对——不测渲染细节（那个在 viz.test.js）。
function makeCtx({ text = '' } = {}) {
  const commands = []
  const routes = []
  const providers = []
  const child = {
    effect: (fn) => {
      fn()
    },
    webServer: {
      register: (route) => {
        routes.push(route)
        return () => {}
      },
      getOrigin: () => 'http://127.0.0.1:3080',
    },
    skills: {
      registerProvider: (create) => {
        providers.push(create({ signal: new AbortController().signal, invalidate: () => {} }))
        return () => {}
      },
    },
  }
  const listeners = new Map()
  const ctx = {
    effect: (fn) => {
      fn()
    },
    // 会话事件：面板的蒸馏接口要按 session 找回活着的 agent
    on: (name, fn) => {
      const list = listeners.get(name) ?? []
      list.push(fn)
      listeners.set(name, list)
      return () => listeners.set(name, (listeners.get(name) ?? []).filter((f) => f !== fn))
    },
    emit: (name, payload) => (listeners.get(name) ?? []).forEach((fn) => fn(payload)),
    commands: {
      register: (d) => {
        commands.push(d)
        return () => {}
      },
    },
    systemPrompt: { section: () => () => {} },
    llm: {
      async *stream() {
        if (text) yield { type: 'text-delta', text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    inject: (deps, cb) => cb(child),
  }
  return { ctx, commands, routes, providers, emit: ctx.emit }
}

function tmpLibrary(packs = {}) {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-web-'))
  for (const [slug, files] of Object.entries(packs)) {
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(lib, 'packs', slug, rel)
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, content, 'utf8')
    }
  }
  return lib
}

const CONCEPT = `---
type: Metric
title: 毛利率
description: 一句话。
generated:
  by: "process:test"
  at: "2026-12-01T00:00:00Z"
---

正文见 [另一条](../b.md)。
`

function setup(packs) {
  const lib = tmpLibrary(packs)
  const { ctx, commands, routes, providers } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  return { lib, commands, routes, providers }
}

test('注册前缀资源路由 + 报告写入的 exact handler', () => {
  const { routes } = setup({})
  assert.deepEqual(routes.map((r) => r.path).sort(), [
    '/okf/dash',
    '/okf/lib',
    '/okf/lib/report',
    '/okf/sample',
    '/okf/tokens.css',
    '/okf/viz',
  ])
  // 只有 /okf/lib/report 是 exact handler：POST 必须落在这里，resource 只答 GET
  assert.deepEqual(
    routes.filter((r) => r.kind === 'prefix').map((r) => r.path).sort(),
    ['/okf/dash', '/okf/lib', '/okf/sample', '/okf/tokens.css', '/okf/viz'],
  )
  const report = routes.find((r) => r.path === '/okf/lib/report')
  assert.equal(report.kind, 'exact')
  assert.equal(typeof report.handler, 'function')
})

test('库里的包按包名取图：200 + HTML + 同源隔离头', async () => {
  const { routes } = setup({ demo: { 'a.md': CONCEPT, 'b.md': CONCEPT.replace('毛利率', '另一条') } })
  const res = await routes[0].resource(new Request('http://127.0.0.1:3080/okf/viz/demo'))
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/html/)
  const csp = res.headers.get('content-security-policy')
  assert.match(csp, /sandbox/)
  assert.doesNotMatch(csp, /allow-same-origin/)
  const html = await res.text()
  assert.match(html, /毛利率/)
})

test('示例包路由：随包安装，直接渲染，不花 token', async (t) => {
  if (!fs.existsSync(SAMPLE_INDEX)) return t.skip('没有随包安装的示例包')
  const { routes } = setup({})
  const route = routes.find((r) => r.path === '/okf/sample')
  assert.ok(route, '应注册 /okf/sample')
  const res = await route.resource(new Request('http://127.0.0.1:3080/okf/sample'))
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/html/)
  const html = await res.text()
  assert.match(html, /Agent Engineering/)
  // 示例里那 881 条概念确实渲染出来了（抽一条标题核对，防的是"路由通了但读错目录"）
  assert.match(html, /HNSW/)
  // 和库里的图一样：不同源，脚本拿不到同源 API
  assert.match(res.headers.get('content-security-policy'), /sandbox/)
})

test('仪表盘：能打开，含包名；翻库会留下影响记录', async () => {
  // 仪表盘要扫库（collectDocs 只认带 index.md 的包），所以这份夹具比其他用例多一个索引
  const { lib, routes } = setup({
    demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'b.md': CONCEPT.replace('毛利率', '另一条') },
  })
  const dash = routes.find((r) => r.path === '/okf/dash')
  const res = await dash.resource(new Request('http://127.0.0.1:3080/okf/dash'))
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /<title>知识库/)
  assert.match(html, /demo/)
  // 页面里写清了边界：记录能证明"参与"，不能证明"因果"
  assert.match(html, /不能/)
  assert.match(res.headers.get('content-security-policy'), /sandbox/)
  assert.doesNotMatch(res.headers.get('content-security-policy'), /allow-same-origin/)

  const api = routes.find((r) => r.path === '/okf/lib')
  const ask = await api.resource(new Request('http://127.0.0.1:3080/okf/lib/ask?q=毛利率&top=5'))
  assert.equal(ask.status, 200)
  const log = fs.readFileSync(path.join(lib, '.state', 'influence.jsonl'), 'utf8')
  assert.match(log, /"kind":"ask"/)
  assert.match(log, /"q":"毛利率"/)
  // 命中的是标题与 key，不复制正文
  assert.match(log, /"key":"demo\/a.md"/)
  assert.doesNotMatch(log, /正文/)
})

test('仪表盘数据接口：给会话视图的标签页用，带包构成与停用区计数', async () => {
  const { routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT } })
  const api = routes.find((r) => r.path === '/okf/lib')
  const res = await api.resource(new Request('http://127.0.0.1:3080/okf/lib/dashboard'))
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.ok, true)
  assert.equal(data.packs.length, 1)
  assert.equal(data.packs[0].slug, 'demo')
  assert.deepEqual(data.packs[0].types, [{ type: 'Metric', count: 1 }])
  assert.ok(data.kpi && typeof data.kpi.todayRecall === 'number')
  assert.ok(Array.isArray(data.days) && data.days.length === 7)
})

test('子 agent 拿到定向入口；命中后全库地图让位，非子 agent 不受影响', async () => {
  const lib = tmpLibrary({ pkg: { 'index.md': '# pkg\n', 'a.md': CONCEPT.replace('毛利率', '函数调用') } })
  const { ctx, emit } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-hint-out-')), libraryDir: lib, auto: false })

  const fakeAgentCtx = () => {
    const sections = {}
    return {
      sections,
      ctx: {
        effect: (fn) => {
          fn()
          return () => {}
        },
        systemPrompt: {
          section: (def) => {
            sections[def.name] = def
            return () => {
              delete sections[def.name]
            }
          },
        },
      },
    }
  }
  const sessionOf = (depth) => ({
    id: `s-${depth}`,
    header: { delegationDepth: depth },
    // seq 是必填的：turnsFromEvents 只认带序号的事件（真实日志里 seq 由宿主分配）
    snapshotEvents: () => [{ type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: '函数调用怎么用' }] } }],
  })

  const child = fakeAgentCtx()
  emit('agent/created', { agent: { session: sessionOf(1), ctx: child.ctx } })
  assert.ok(child.sections['scribe:library'], '子 agent 应注册定向段')
  const text = child.sections['scribe:library'].text()
  assert.match(text, /pkg/)
  assert.match(text, /index\.md/)
  // 命中之后地图不再重复占上下文
  assert.equal(child.sections['scribe:library-map'].text(), '')

  // 主 agent 不进这条路：它走全局段
  const main = fakeAgentCtx()
  emit('agent/created', { agent: { session: sessionOf(0), ctx: main.ctx } })
  assert.equal(main.sections['scribe:library'], undefined)
})

test('没登记的名字一律 404，路径拼不进来', async () => {
  const { routes } = setup({ demo: { 'a.md': CONCEPT } })
  for (const p of ['/okf/viz/nope', '/okf/viz/', '/okf/viz/..%2f..%2fetc', '/okf/viz/..', '/okf/viz/%2e%2e']) {
    const res = await routes[0].resource(new Request(`http://127.0.0.1:3080${p}`))
    assert.equal(res.status, 404, p)
  }
})

test('停用的包也能看：图是读，不是召回', async () => {
  const lib = tmpLibrary({ demo: { 'a.md': CONCEPT } })
  // 挪进 disabled/
  fs.mkdirSync(path.join(lib, 'disabled'))
  fs.renameSync(path.join(lib, 'packs', 'demo'), path.join(lib, 'disabled', 'demo'))
  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const res = await routes[0].resource(new Request('http://127.0.0.1:3080/okf/viz/demo'))
  assert.equal(res.status, 200)
})

test('/scribe viz 回同源 URL；--out 回文件路径', async () => {
  const { commands } = setup({ demo: { 'a.md': CONCEPT } })
  const handler = commands[0].handler
  const r = await handler({ agent: {}, rawInput: 'viz demo' })
  assert.equal(r.kind, 'success')
  assert.equal(r.text, 'http://127.0.0.1:3080/okf/viz/demo')

  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'viz-out-')), 'x.html')
  const r2 = await handler({ agent: {}, rawInput: `viz demo --out ${out}` })
  assert.equal(r2.text, out)
  assert.ok(fs.existsSync(out))
})

test('viz 对不存在的包/空的产出给错误，不抛', async () => {
  const { commands } = setup({})
  const handler = commands[0].handler
  const r = await handler({ agent: {}, rawInput: 'viz 不存在的包' })
  assert.equal(r.kind, 'error')
  const r2 = await handler({ agent: {}, rawInput: 'viz' })
  assert.equal(r2.kind, 'error')
  assert.match(r2.text, /还没有概念/)
})

test('注册 okf 与 blueprint 两个 skill，正文去掉 frontmatter', async () => {
  const { providers } = setup({})
  assert.equal(providers.length, 1)
  assert.equal(providers[0].name, 'dsh-scribe')
  const list = await providers[0].list({})
  assert.deepEqual(
    list.map((c) => c.name),
    ['okf', 'blueprint'],
  )
  assert.equal(list[0].rank, 600)
  const okf = await providers[0].get(list[0], {})
  assert.doesNotMatch(okf.content, /^---/)
  assert.match(okf.content, /六条硬规则/)
  const bp = await providers[0].get(list[1], {})
  assert.equal(bp.name, 'blueprint')
  assert.doesNotMatch(bp.content, /^---/)
  assert.match(bp.content, /四张表/)
})

test('/scribe ingest 走通：读文件、写概念、说清楚写了几条', async () => {
  const lib = tmpLibrary({})
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-'))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-'))
  const doc = path.join(dir, 'note.md')
  const line = '覆盖率闸门以 0.5 为下限，低于它判失败，这条规则由代码执行。'
  fs.writeFileSync(doc, `# 说明\n\n${line}${'补充说明。'.repeat(80)}\n`, 'utf8')
  const claim = {
    kind: 'fact',
    title: '闸门下限',
    statement: line,
    quote: line,
    speaker: 'document',
    certainty: 'certain',
  }
  const { ctx, commands } = makeCtx({ text: JSON.stringify({ claims: [claim] }) })
  apply(ctx, { bundleDir: root, libraryDir: lib, auto: false })

  const r = await commands[0].handler({ agent: {}, rawInput: `ingest ${doc}` })
  assert.equal(r.kind, 'success', r.text)
  assert.match(r.text, /新增 1 条/)
  assert.ok(fs.existsSync(path.join(root, 'facts', '闸门下限.md')))
})

// ---- 面板的数据通道：HTTP，不走命令总线（走命令会在对话里留记录）

function libRoute(packs = {}) {
  const lib = tmpLibrary(packs)
  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const route = routes.find((r) => r.path === '/okf/lib')
  assert.ok(route, '应当注册 /okf/lib')
  const call = (path, headers = {}) => route.resource(new Request(`http://127.0.0.1:3080${path}`, { headers }))
  return { lib, route, call }
}

test('面板：state 一次给出四处结构', async () => {
  const { call } = libRoute({ demo: { 'a.md': CONCEPT, 'b.md': CONCEPT.replace('毛利率', '另一条') } })
  const res = await call('/okf/lib?session=abc')
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.ok(Array.isArray(body.local))
  assert.ok(Array.isArray(body.downloads))
  assert.equal(body.packs.length, 1)
  assert.equal(body.packs[0].enabled, true)
  assert.equal(body.recall.on, false)
})

test('面板：show 给概念清单，未知包 404', async () => {
  const { call } = libRoute({ demo: { 'a.md': CONCEPT } })
  const body = await (await call('/okf/lib/show?slug=demo')).json()
  assert.equal(body.concepts.length, 1)
  assert.equal(body.concepts[0].tier, 'unverified')
  const missing = await call('/okf/lib/show?slug=nope')
  assert.equal(missing.status, 404)
})

test('面板：写动作必须带 x-scribe 头（跨站请求设不了自定义头）', async () => {
  const { call } = libRoute({ demo: { 'a.md': CONCEPT } })
  const denied = await call('/okf/lib/act?op2=disable&slug=demo')
  assert.equal(denied.status, 403)
  const ok = await call('/okf/lib/act?op2=disable&slug=demo', { 'x-scribe': '1' })
  assert.equal(ok.status, 200)
  assert.equal((await ok.json()).ok, true)
})

test('面板：停用/启用通过 HTTP 也是挪目录', async () => {
  const { lib, call } = libRoute({ demo: { 'a.md': CONCEPT } })
  await call('/okf/lib/act?op2=disable&slug=demo', { 'x-scribe': '1' })
  assert.ok(!fs.existsSync(path.join(lib, 'packs', 'demo')))
  assert.ok(fs.existsSync(path.join(lib, 'disabled', 'demo')))
  await call('/okf/lib/act?op2=enable&slug=demo', { 'x-scribe': '1' })
  assert.ok(fs.existsSync(path.join(lib, 'packs', 'demo')))
})

test('面板：目录搜索走缓存，不联网也能答', async () => {
  const { lib, call } = libRoute({})
  fs.mkdirSync(path.join(lib, '.state'), { recursive: true })
  fs.writeFileSync(
    path.join(lib, '.state', 'catalog.json'),
    JSON.stringify({ at: Date.now(), total: 1, bundles: [{ slug: 'demo', name: 'demo', description: '一句话', stars: 5, repo: 'https://github.com/x/demo', tags: [], version: '0.3', license: 'MIT' }] }),
  )
  const body = await (await call('/okf/lib/catalog?q=demo')).json()
  assert.equal(body.rows.length, 1)
  assert.equal(body.rows[0].slug, 'demo')
})

test('面板：删除返回回收站 id，撤销把它放回去', async () => {
  const { lib, call } = libRoute({ demo: { 'a.md': CONCEPT } })
  // 把包挪进下载区：面板只允许删下载区的东西
  fs.mkdirSync(path.join(lib, 'downloads'), { recursive: true })
  fs.renameSync(path.join(lib, 'packs', 'demo'), path.join(lib, 'downloads', 'demo'))

  const dropped = await (await call('/okf/lib/act?op2=drop&slug=demo', { 'x-scribe': '1' })).json()
  assert.equal(dropped.ok, true)
  assert.ok(dropped.undo?.id, '删除要带回撤销用的 id')
  assert.equal(fs.existsSync(path.join(lib, 'downloads', 'demo')), false)

  const back = await (await call(`/okf/lib/act?op2=restore&id=${encodeURIComponent(dropped.undo.id)}`, { 'x-scribe': '1' })).json()
  assert.equal(back.ok, true)
  assert.ok(fs.existsSync(path.join(lib, 'downloads', 'demo', 'a.md')))
})

test('面板：对账只看不写', async () => {
  const { lib, call } = libRoute({ demo: { 'a.md': CONCEPT } })
  // 让这个包在配置的笔记目录里有一条笔记
  const notes = path.join(lib, 'notes')
  fs.mkdirSync(path.join(notes, 'concepts'), { recursive: true })
  fs.writeFileSync(path.join(notes, 'a.md'), '# 我自己写的\n', 'utf8')

  const body = await (await call('/okf/lib/act?op2=notes&slug=demo', { 'x-scribe': '1' })).json()
  assert.equal(body.ok, true)
  assert.match(body.text, /笔记对账/)
  assert.match(body.text, /你改过/)
  assert.equal(fs.readFileSync(path.join(notes, 'a.md'), 'utf8'), '# 我自己写的\n', '对账不写文件')
})

// ---- 面板放宽额度：不用改配置文件，也不让跨站请求替你放宽 ----

test('放宽额度要动作头：没头的请求一律拒绝', async () => {
  const { routes } = setup({})
  const api = routes.find((r) => r.path === '/okf/lib')
  const res = await api.resource(new Request('http://127.0.0.1:3080/okf/lib/budget?set=day&value=200000'))
  assert.equal(res.status, 403)
  const body = await res.json()
  assert.match(body.text, /动作头/)
})

test('放宽额度写进 <库>/.state，不进用户配置', async () => {
  const { lib, routes } = setup({})
  const api = routes.find((r) => r.path === '/okf/lib')
  const call = (query) =>
    api.resource(
      new Request(`http://127.0.0.1:3080/okf/lib/budget?${query}`, { headers: { 'x-scribe': '1' } }),
    )

  const res = await call('set=day&value=200000')
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.match(body.text, /今日额度已放宽到 200\.0k/)
  assert.equal(body.caps.day, 200000)

  const file = path.join(lib, '.state', 'budget.json')
  assert.ok(fs.existsSync(file), '放宽记录落在库的状态目录')
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).day, 200000)

  // 恢复默认：删掉这一项，回落到配置值
  const back = await (await call('set=day&value=default')).json()
  assert.match(back.text, /已恢复默认/)
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).day, undefined)
})

test('放宽额度只认 day/run，值必须是数字', async () => {
  const { routes } = setup({})
  const api = routes.find((r) => r.path === '/okf/lib')
  const call = (query) =>
    api.resource(new Request(`http://127.0.0.1:3080/okf/lib/budget?${query}`, { headers: { 'x-scribe': '1' } }))
  assert.equal((await call('set=bogus&value=1')).status, 400)
  assert.equal((await call('set=day&value=abc')).status, 400)
  assert.equal((await call('set=day&value=-5')).status, 400)
})

// ---- 面板上的蒸馏：额度用完时不能给一个必然失败的"开始" ----
// 这一组直接复现用户遇到的那一幕：点按钮 → "预算用完，游标没动"。

function distillSetup({ bundleUsage } = {}) {
  const lib = tmpLibrary({})
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-distill-'))
  const { ctx, routes, emit } = makeCtx({ text: '{"claims":[]}' })
  apply(ctx, { bundleDir: out, libraryDir: lib, auto: false, maxTokensPerDay: 5000, maxTokensPerRun: 5000 })
  const session = {
    id: 'S-distill',
    header: { cwd: out },
    events: [
      { type: 'user/message', seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '第一件事：用 pnpm，别用 npm。' }] } },
      { type: 'user/message', seq: 2, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '第二件事：发布前跑测试。' }] } },
    ],
  }
  emit('agent/created', { agent: { session } })
  const api = routes.find((r) => r.path === '/okf/lib')
  const get = (path) => api.resource(new Request(`http://127.0.0.1:3080/okf/lib/${path}`))
  const act = (path) =>
    api.resource(new Request(`http://127.0.0.1:3080/okf/lib/${path}`, { headers: { 'x-scribe': '1' } }))
  return { lib, out, get, act, bundleUsage: bundleUsage ?? {} }
}

test('预览给的是真数：段数 × 账本均值，而且只算新消息', async () => {
  const { out, get } = distillSetup()
  const { addUsage } = await import('../src/usage.js')
  addUsage(out, { calls: 1, inputTokens: 1000, outputTokens: 0 })
  const body = await (await get('distill-preview?session=S-distill')).json()
  assert.equal(body.ok, true)
  assert.equal(body.turns, 2, '两条新消息')
  assert.equal(body.segments, 1)
  assert.equal(body.perCall, 1000, '账本均值：1000 / 1')
  assert.equal(body.estTokens, 2000, '一段 + 一次判重 = 2 次调用')
  assert.equal(body.blocked, null)
  assert.equal(body.fit, 1)
})

test('额度用完：预览标 blocked=day 并给出该放宽到多少，distill 一个 token 都不花', async () => {
  const { out, get, act } = distillSetup()
  const { addUsage } = await import('../src/usage.js')
  addUsage(out, { calls: 1, inputTokens: 5000, outputTokens: 0 })
  const body = await (await get('distill-preview?session=S-distill')).json()
  assert.equal(body.blocked, 'day')
  assert.equal(body.budget.used, 5000)
  assert.equal(body.budget.cap, 5000)
  assert.ok(body.suggest.day > body.budget.cap, '放宽的目标要比现在的上限大')

  const r = await (await act('distill?session=S-distill')).json()
  assert.equal(r.ok, false)
  assert.equal(r.blocked, 'day')
  assert.match(r.text, /今日额度已用完（5\.0k\/5\.0k/)
  assert.match(r.text, /什么都没写/)

  // 放宽之后同一个预览就能跑了。两条额度都要够：日额度管"今天还能花多少"，
  // 单次额度管"这一次最多花多少"——只放宽一条，另一条会接着挡。
  const raised = await (await act(`budget?set=day&value=${body.suggest.day}`)).json()
  assert.equal(raised.ok, true)
  assert.equal(raised.caps.day, body.suggest.day)
  await act(`budget?set=run&value=${body.suggest.run}`)
  const after = await (await get('distill-preview?session=S-distill')).json()
  assert.equal(after.blocked, null, '放宽之后不该再说"跑不了"')
  assert.equal(after.fit, 1)
})

test('放宽只影响额度，不改用户配置；恢复默认后回到配置值', async () => {
  const { lib, get, act } = distillSetup()
  await act('budget?set=day&value=50000')
  const on = await (await get('distill-preview?session=S-distill')).json()
  assert.equal(on.budget.cap, 50000)
  assert.equal(on.budget.override.day, 50000)
  await act('budget?set=day&value=default')
  const off = await (await get('distill-preview?session=S-distill')).json()
  assert.equal(off.budget.cap, 5000, '回到配置里的上限')
  assert.equal(off.budget.override.day, undefined)
  const raw = JSON.parse(fs.readFileSync(path.join(lib, '.state', 'budget.json'), 'utf8'))
  assert.equal(raw.day, undefined)
})

// 蓝图夹具：两张槽、一组取值、一条失败记录。验收列必须是判据（不是一句愿望）。
const BLUEPRINT = `---
type: Blueprint
title: 测试族
family: demo-family
status: draft
roles: [a, b]
derived_from: [../cases/c1.md, ../cases/c2.md]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| a | artifact | — | 源码 | 清单 | 清单能落到代码位置 | unlocated_items == 0 | 必选 |
| b | role | a | 清单 | 结论 | 结论必须带数字 | stable_without_prerelease == 0 | 必选 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| a | c1 | 清单 3 条 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| a | 假绿 | 吞异常 | 审计 | 返工 |
`

test('展开包就能看到它下面的蓝图：蓝图属于包，不单独占一块', async () => {
  const { routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'blueprints/f.md': BLUEPRINT } })
  const body = await (await routes.find((r) => r.path === '/okf/lib').resource(new Request('http://127.0.0.1:3080/okf/lib/show?slug=demo'))).json()
  assert.equal(body.blueprints.length, 1, '蓝图挂在这个包下')
  assert.equal(body.blueprints[0].family, 'demo-family')
  assert.equal(body.blueprints[0].slots.length, 2)
  // 没跑过填充：全算缺口，不编分数
  assert.deepEqual(body.blueprints[0].gaps, ['a', 'b'])
  assert.equal(body.blueprints[0].slots[0].fill, null)
})
test('仪表盘把蓝图收进包卡片：不再单独占一块，点开才看', async () => {
  const { routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'blueprints/f.md': BLUEPRINT } })
  const html = await (await routes.find((r) => r.path === '/okf/dash').resource(new Request('http://127.0.0.1:3080/okf/dash'))).text()
  // 卡片是浏览器侧画的，服务端只吐数据：核对数据里有这个包的蓝图
  assert.match(html, /"blueprints":\[/, '包数据里带上蓝图')
  assert.match(html, /测试族/, '展开区里有蓝图的标题')
  assert.doesNotMatch(html, /id="bp-card"/, '不再有独立的蓝图分区')
})
test('包展开带上材料与失败史：点开槽才看得到', async () => {
  const { lib, routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'blueprints/f.md': BLUEPRINT } })
  const stateDir = path.join(lib, 'packs', '.scribe', 'demo')
  fs.mkdirSync(stateDir, { recursive: true })
  // 材料路径要真的存在，否则会被当作"出处已不在"过滤掉
  fs.writeFileSync(path.join(lib, 'packs', 'x.md'), '# x\n')
  fs.writeFileSync(path.join(lib, 'packs', 'z.md'), '# z\n')
  fs.writeFileSync(
    path.join(stateDir, 'slot-index.json'),
    JSON.stringify({
      family: 'demo-family',
      slots: { 'demo-family/a': { top_score: 0.85, constraints: [{ title: '相关约束', path: 'x.md', score: 0.85 }], facts: [{ title: '噪声', path: 'z.md', score: 0.3 }] } },
    }),
  )
  const body = await (await routes.find((r) => r.path === '/okf/lib').resource(new Request('http://127.0.0.1:3080/okf/lib/show?slug=demo'))).json()
  const a = body.blueprints[0].slots[0]
  assert.equal(a.materials.length, 1)
  assert.equal(a.materials[0].title, '相关约束')
  assert.equal(a.weak, 1, '低分候选只报个数')
  assert.equal(a.failures.length, 1, '失败史按槽归位')
})
test('仪表盘时间线：本会话注入/翻库按时间排出来，别的会话不混进来', async () => {
  const { lib, routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT } })
  fs.mkdirSync(path.join(lib, '.state'), { recursive: true })
  const now = Date.now()
  fs.writeFileSync(
    path.join(lib, '.state', 'influence.jsonl'),
    [
      { ts: now - 60000, kind: 'recall', session: 'S', tokens: 57 },
      { ts: now, kind: 'ask', session: 'S', q: '蓝图', hits: [{ key: 'demo/a.md', title: '毛利率' }] },
      { ts: now, kind: 'ask', session: 'OTHER', q: '别人的', hits: [] },
    ].map((e) => JSON.stringify(e)).join('\n') + '\n',
  )
  const html = await (await routes.find((r) => r.path === '/okf/dash').resource(new Request('http://127.0.0.1:3080/okf/dash?session=S'))).text()
  assert.match(html, /本会话时间线/)
  assert.match(html, /系统提示词注入 · 1 次 · 约 57 token/)
  assert.match(html, /「蓝图」→ 命中 1/)
  assert.doesNotMatch(html, /「别人的」/)
})


// ── 项目接口：UI 上"新建 → 推进 → 看见停在哪儿"的数据通道 ──────────────
const CASE_X = (id) => `---
type: Case
title: 案例 ${id}
family: legacy
status: draft
source: { kind: paper, resource: https://example.org/${id}, verifiability: public }
envelope: { wall_clock: 1h }
parts:
  - id: ${id}
    role: source-inventory
    impl: { human: 1 }
failures:
  - { where: ${id}, symptom: 坏, cause: 因, detection: 怎么发现, cost: 代价 }
checks:
  - { claim: x, criterion: ">= 1" }
sources: [ { id: s1, resource: https://example.org/${id} } ]
---

正文[^s1]

[^s1]: https://example.org/${id}
`

const BP_X = `---
type: Blueprint
title: 存量系统改造
family: legacy
status: draft
derived_from: [../cases/c1.md, ../cases/c2.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| source-inventory | artifact | — | 源码 | 清单 | 清单要能落到代码位置 | unlocated_items == 0 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
| source-inventory | 清单 | data | inventory/清单.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| source-inventory | c1 | 清单 3 条 |
| source-inventory | c2 | 清单 5 条 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 清单没落点 | 只抄 README | 逐条对账 | 返工 |
`

function projectLib() {
  return setup({
    demo: {
      'index.md': '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n',
      'cases/c1.md': CASE_X('c1'),
      'cases/c2.md': CASE_X('c2'),
      'blueprints/legacy.md': BP_X,
    },
  })
}

const projRoute = (routes) => routes.find((r) => r.path === '/okf/lib')

test('项目选项接口：只报"有蓝图的包"，蓝图带槽数/缺口，UI 才能只让人选、不用打字', async () => {
  const { routes } = projectLib()
  const res = await projRoute(routes).resource(new Request('http://127.0.0.1:3080/okf/lib/project?action=options'))
  const out = await res.json()
  assert.equal(out.ok, true)
  assert.equal(out.packs.length, 1)
  assert.equal(out.packs[0].slug, 'demo')
  assert.equal(out.packs[0].blueprints[0].family, 'legacy')
  assert.equal(out.packs[0].blueprints[0].slots, 1)
})

test('建项目要动作头：没带 x-scribe 就是 403，不许从只读请求里写盘', async () => {
  const { routes } = projectLib()
  const res = await projRoute(routes).resource(
    new Request('http://127.0.0.1:3080/okf/lib/project?action=new&pack=demo&family=legacy'),
  )
  assert.equal(res.status, 403)
})

test('建项目：建完立刻推进，停在需要人的那一步，并把项目列出来', async () => {
  const { lib, routes } = projectLib()
  const route = projRoute(routes)
  const res = await route.resource(
    new Request('http://127.0.0.1:3080/okf/lib/project?action=new&pack=demo&family=legacy&name=试点', {
      headers: { 'x-scribe': '1' },
    }),
  )
  const made = await res.json()
  assert.equal(made.ok, true, made.text)
  assert.match(made.slug, /^\d{4}-\d{2}-\d{2}-legacy$/)
  assert.ok(fs.existsSync(path.join(lib, 'runs', made.slug, 'project.json')))
  assert.ok(made.run.steps.length >= 1, '推进结果要一起回来，UI 才看得见停在哪儿')

  const listRes = await route.resource(new Request('http://127.0.0.1:3080/okf/lib/project?action=list'))
  const list = await listRes.json()
  assert.equal(list.projects.length, 1)
  assert.equal(list.projects[0].name, '试点')
  assert.ok(['cases', 'blueprint', 'fill', 'plan', 'report', 'check', 'done'].includes(list.projects[0].stage))
})

test('推进接口：给 slug 就跑一步；没有这个项目就 404', async () => {
  const { routes } = projectLib()
  const route = projRoute(routes)
  const made = await (
    await route.resource(
      new Request('http://127.0.0.1:3080/okf/lib/project?action=new&pack=demo&family=legacy', { headers: { 'x-scribe': '1' } }),
    )
  ).json()
  const runRes = await route.resource(
    new Request(`http://127.0.0.1:3080/okf/lib/project?action=run&slug=${made.slug}`, { headers: { 'x-scribe': '1' } }),
  )
  const out = await runRes.json()
  assert.equal(out.ok, true)
  assert.ok(out.steps.length >= 1)

  const bad = await route.resource(
    new Request('http://127.0.0.1:3080/okf/lib/project?action=run&slug=nope', { headers: { 'x-scribe': '1' } }),
  )
  assert.equal(bad.status, 404)
})

test('确认接口：没动作头 403；带头发写 status/verified，面板与 CLI 走同一份', async () => {
  const { lib, routes } = projectLib()
  const route = projRoute(routes)
  const denied = await route.resource(new Request('http://127.0.0.1:3080/okf/lib/confirm?kind=case&slug=demo&file=cases/c1.md'))
  assert.equal(denied.status, 403)

  const res = await route.resource(
    new Request('http://127.0.0.1:3080/okf/lib/confirm?kind=case&slug=demo&file=cases/c1.md', { headers: { 'x-scribe': '1' } }),
  )
  const out = await res.json()
  assert.equal(out.ok, true, out.text)
  const text = fs.readFileSync(path.join(lib, 'packs', 'demo', 'cases', 'c1.md'), 'utf8')
  assert.match(text, /^status: stable$/m)
  assert.match(text, /human:owner/)
})

test('确认接口：蓝图 --all 逐槽确认；确认后 show 能看见状态', async () => {
  const { routes } = projectLib()
  const route = projRoute(routes)
  for (const f of ['cases/c1.md', 'cases/c2.md']) {
    const r = await route.resource(new Request(`http://127.0.0.1:3080/okf/lib/confirm?kind=case&slug=demo&file=${f}`, { headers: { 'x-scribe': '1' } }))
    assert.equal((await r.json()).ok, true)
  }
  const bp = await route.resource(
    new Request('http://127.0.0.1:3080/okf/lib/confirm?kind=blueprint&slug=demo&file=blueprints/legacy.md&all=1', {
      headers: { 'x-scribe': '1' },
    }),
  )
  const out = await bp.json()
  assert.equal(out.ok, true, out.text)
  assert.equal(out.status, 'stable')

  const body = await (await route.resource(new Request('http://127.0.0.1:3080/okf/lib/show?slug=demo'))).json()
  assert.equal(body.blueprints[0].status, 'stable')
  assert.deepEqual(body.cases.map((c) => c.status).sort(), ['stable', 'stable'])
})

test('删除项目：挪进回收站，列出为空；撤销后回到 runs/', async () => {
  const { lib, routes } = projectLib()
  const route = projRoute(routes)
  const made = await (
    await route.resource(
      new Request('http://127.0.0.1:3080/okf/lib/project?action=new&pack=demo&family=legacy', { headers: { 'x-scribe': '1' } }),
    )
  ).json()
  const del = await (
    await route.resource(
      new Request(`http://127.0.0.1:3080/okf/lib/project?action=delete&slug=${made.slug}`, { headers: { 'x-scribe': '1' } }),
    )
  ).json()
  assert.equal(del.ok, true)
  assert.ok(del.undo?.id)
  assert.ok(!fs.existsSync(path.join(lib, 'runs', made.slug)))

  const undo = await (
    await route.resource(
      new Request(`http://127.0.0.1:3080/okf/lib/act?op2=restore&id=${encodeURIComponent(del.undo.id)}`, { headers: { 'x-scribe': '1' } }),
    )
  ).json()
  assert.equal(undo.ok, true, undo.text)
  assert.ok(fs.existsSync(path.join(lib, 'runs', made.slug, 'project.json')))
})

// 报告填写：项目停在 report 阶段时，人按槽填数值与出处。
// 判据：只认蓝图里真有的槽、数值必须是数字、顺序跟蓝图走、写盘是原子的。
const REPORT_BP = `---
type: Blueprint
title: 报告测试
family: report-probe
status: confirmed
derived_from: [../cases/a.md, ../cases/b.md]
evidence_mix: { paper: 2 }
roles: [source-inventory]
confirmed_slots: [source-inventory]
---

## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| source-inventory | artifact | — | 源码 | 清单 | 能落到位置 | unlocated_items == 0 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
| source-inventory | 清单 | data | inventory/a.md | 收 源码 → 给 清单 | 可替换: 人工 / 脚本 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| source-inventory | a | 3 |
| source-inventory | b | 5 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| source-inventory | 没落点 | 只抄 README | 逐条对账 | 返工 |
`

function reportSetup() {
  const lib = tmpLibrary({
    demo: {
      'index.md': '---\ntitle: demo\nokf_version: "0.3"\n---\n\n# demo\n',
      'blueprints/report-probe.md': REPORT_BP,
    },
  })
  const run = path.join(lib, 'runs', 'proj-1')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(
    path.join(run, 'project.json'),
    JSON.stringify({ slug: 'proj-1', name: '探针', family: 'report-probe', pack: 'demo', stage: 'report' }),
  )
  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const route = routes.find((r) => r.path === '/okf/lib')
  const call = (url, init) => route.resource(new Request(url, init))
  return { lib, run, call }
}

test('报告：读出蓝图槽与验收判据（空报告也能填）', async () => {
  const { call } = reportSetup()
  const res = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1')
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.family, 'report-probe')
  assert.deepEqual(body.slots.map((s) => s.slot), ['source-inventory'])
  assert.equal(body.slots[0].acceptance, 'unlocated_items == 0')
  assert.deepEqual(body.slots[0].values, {})
})

test('报告：填数值与出处后落盘，顺序跟蓝图走', async () => {
  const { run, call } = reportSetup()
  const res = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'x-scribe': '1', 'content-type': 'application/json' },
    body: JSON.stringify({
      slots: [
        { slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['inventory/a.md 第 12 行'] },
      ],
    }),
  })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.filled, 1)
  const saved = JSON.parse(fs.readFileSync(path.join(run, 'report.json'), 'utf8'))
  assert.equal(saved.blueprint, 'report-probe.md')
  assert.deepEqual(saved.slots, [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['inventory/a.md 第 12 行'] }])
})

test('报告：写操作要动作头；没头 403', async () => {
  const { call } = reportSetup()
  const res = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ slots: [] }),
  })
  assert.equal(res.status, 403)
})

test('报告：蓝图里没有的槽、非数字的值都拒绝，且不写盘', async () => {
  const { run, call } = reportSetup()
  const bad = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'x-scribe': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ slots: [{ slot: 'nope', values: {}, provenance: [] }] }),
  })
  assert.equal(bad.status, 400)
  const notNum = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'x-scribe': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ slots: [{ slot: 'source-inventory', values: { unlocated_items: '零' }, provenance: [] }] }),
  })
  assert.equal(notNum.status, 400)
  assert.equal(fs.existsSync(path.join(run, 'report.json')), false, '拒绝了就不许写盘')
})

// 405 回归：resource 路由只答 GET/HEAD，POST 必须由 exact 的 node handler 接。
// 用户报"保存时候 HTTP 405"就是这个断点。
test('报告：POST 走 exact 的 node handler，不经过只答 GET 的 resource', async () => {
  const { EventEmitter } = await import('node:events')
  const { lib, run } = reportSetup()
  const made = makeCtx()
  apply(made.ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const routes = made.routes
  const route = routes.find((r) => r.path === '/okf/lib/report')
  assert.ok(route, '应注册 /okf/lib/report 的 handler 路由')
  assert.equal(route.kind, 'exact')
  assert.equal(typeof route.handler, 'function')

  const req = new EventEmitter()
  req.method = 'POST'
  req.url = '/okf/lib/report?project=proj-1'
  req.headers = { 'x-scribe': '1', 'content-type': 'application/json' }
  const out = { status: 0, headers: null, body: '' }
  const res = {
    writeHead(status, headers) {
      out.status = status
      out.headers = headers
    },
    end(body) {
      out.body = body ?? ''
    },
  }
  const done = route.handler(req, res)
  req.emit('data', Buffer.from(JSON.stringify({ slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['inventory/a.md'] }] })))
  req.emit('end')
  await done
  assert.equal(out.status, 200, out.body)
  assert.match(out.body, /已保存 1 个槽/)
  const saved = JSON.parse(fs.readFileSync(path.join(run, 'report.json'), 'utf8'))
  assert.deepEqual(saved.slots[0].values, { unlocated_items: 0 })

  // GET 也走同一个 handler（exact 优先于 prefix），读回来是蓝图槽而不是 404
  const greq = new EventEmitter()
  greq.method = 'GET'
  greq.url = '/okf/lib/report?project=proj-1'
  greq.headers = {}
  const gout = { status: 0, body: '' }
  await route.handler(greq, {
    writeHead(status) {
      gout.status = status
    },
    end(body) {
      gout.body = body ?? ''
    },
  })
  assert.equal(gout.status, 200)
  const read = JSON.parse(gout.body)
  assert.equal(read.slots[0].slot, 'source-inventory')
  assert.deepEqual(read.slots[0].values, { unlocated_items: 0 })
})

test('报告：没提交的槽保留原值（表单填一半不能把别的槽抹掉）', async () => {
  const { run, call } = reportSetup()
  const first = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'x-scribe': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ slots: [{ slot: 'source-inventory', values: { unlocated_items: 0 }, provenance: ['inventory/a.md'] }] }),
  })
  assert.equal(first.status, 200)
  // 再提交一个空列表：等于什么都没改，已有数值必须还在
  const again = await call('http://127.0.0.1:3080/okf/lib/report?project=proj-1', {
    method: 'POST',
    headers: { 'x-scribe': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ slots: [] }),
  })
  assert.equal(again.status, 200)
  const saved = JSON.parse(fs.readFileSync(path.join(run, 'report.json'), 'utf8'))
  assert.deepEqual(saved.slots[0].values, { unlocated_items: 0 })
  assert.deepEqual(saved.slots[0].provenance, ['inventory/a.md'])
})

// 产物预览：白名单四个文件，只读，读不到就说清是"还没生成"还是"没这个项目"
test('产物：白名单内的文件能读，缺失/越界/无项目分别报错', async () => {
  const { run, call } = reportSetup()
  fs.writeFileSync(path.join(run, 'PLAN.md'), '# 策划\n\n第一段。\n')
  fs.writeFileSync(path.join(run, 'check.json'), JSON.stringify({ counts: { pass: 1, fail: 0, unknown: 3 } }))

  const plan = await call('http://127.0.0.1:3080/okf/lib/artifact?project=proj-1&file=PLAN.md')
  assert.equal(plan.status, 200)
  const p = await plan.json()
  assert.equal(p.kind, 'markdown')
  assert.match(p.text, /第一段/)

  const check = await call('http://127.0.0.1:3080/okf/lib/artifact?project=proj-1&file=check.json')
  assert.equal((await check.json()).kind, 'json')

  const missing = await call('http://127.0.0.1:3080/okf/lib/artifact?project=proj-1&file=report.json')
  assert.equal(missing.status, 404)
  assert.match((await missing.json()).text, /还没生成 report\.json/)

  const outside = await call('http://127.0.0.1:3080/okf/lib/artifact?project=proj-1&file=../../project.json')
  assert.equal(outside.status, 400)

  const noProj = await call('http://127.0.0.1:3080/okf/lib/artifact?project=nope&file=PLAN.md')
  assert.equal(noProj.status, 404)
})

test('产物预览：补料清单也在白名单里', async () => {
  const { run, call } = reportSetup()
  fs.writeFileSync(path.join(run, '补料.md'), '# 补料清单\n\n- source-inventory\n')
  const res = await call('http://127.0.0.1:3080/okf/lib/artifact?project=proj-1&file=' + encodeURIComponent('补料.md'))
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.kind, 'markdown')
  assert.match(body.text, /source-inventory/)
})

test('翻库：词面对不上时返回 hint，说得清"这不是排序问题"', async () => {
  // 包目录必须带 index.md，collectDocs 才认（和插件其它地方的启用判据一致）
  const { routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'b.md': CONCEPT.replace('毛利率', '另一条') } })
  const lib = routes.find((r) => r.path === '/okf/lib')
  const ask = async (query) => {
    // op 取自路径，不是 query（/okf/lib?op=ask 会被当成 state 首页）
    const res = await lib.resource(new Request(`http://127.0.0.1:3080/okf/lib/ask?q=${encodeURIComponent(query)}&top=5`))
    return res.json()
  }
  // 命中得上的：不该提示
  const good = await ask('毛利率')
  assert.ok((good.rows ?? []).length > 0)
  assert.equal(good.hint, null)
  // 零重叠的一问：给 hint，并列出库里没有的词
  const bad = await ask('为什么把终端直接交给它敲命令会出事')
  assert.ok(bad.hint, '零重叠的查询应返回 hint')
  assert.ok(bad.hint.oovCount > 0)
  assert.match(bad.hint.text, /对不上/)
})

test('翻库：装了语义层就用混合，且 ?lexical=1 能退回词面', async () => {
  const { routes } = setup({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT, 'b.md': CONCEPT.replace('毛利率', '另一条') } })
  const lib = routes.find((r) => r.path === '/okf/lib')
  const ask = async (qs) => (await lib.resource(new Request(`http://127.0.0.1:3080/okf/lib/ask?${qs}`))).json()
  // 测试环境没装可选依赖：dense 必须是 null，不能因为缺席就报错
  const plain = await ask('q=' + encodeURIComponent('毛利率'))
  assert.equal(plain.dense, null)
  assert.ok((plain.rows ?? []).length > 0)
  const forced = await ask('lexical=1&q=' + encodeURIComponent('毛利率'))
  assert.equal(forced.dense, null)
  assert.ok((forced.rows ?? []).length > 0)
})

test('多库：一个进程里按 ?library= 切库，互不影响', async () => {
  const libA = tmpLibrary({ demo: { 'index.md': '# a\n', 'a.md': CONCEPT } })
  const libB = tmpLibrary({ work: { 'index.md': '# b\n', 'b.md': CONCEPT.replace('毛利率', '周转率') } })
  const { ctx, routes } = makeCtx()
  apply(ctx, {
    bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')),
    libraries: [
      { id: 'alpha', name: '甲库', path: libA },
      { id: 'beta', name: '乙库', path: libB },
    ],
    auto: false,
  })
  const route = routes.find((r) => r.path === '/okf/lib')
  const call = (qs) => route.resource(new Request(`http://127.0.0.1:3080/okf/lib${qs}`)).then((r) => r.json())

  const a = await call('?library=alpha')
  assert.equal(a.library, libA)
  assert.deepEqual(a.libraries.map((l) => l.id), ['alpha', 'beta'])
  assert.deepEqual(a.packs.map((p) => p.slug), ['demo'])
  assert.equal(a.libraries.find((l) => l.current).id, 'alpha')

  const b = await call('?library=beta')
  assert.equal(b.library, libB)
  assert.deepEqual(b.packs.map((p) => p.slug), ['work'])

  // 不带参数 = 第一个库；认不出的 id 也回第一个，不该整页报错
  const none = await call('')
  assert.equal(none.library, libA)
  const bogus = await call('?library=不存在')
  assert.equal(bogus.library, libA)
})

test('导出交付件：写盘后能按二进制下载，未导出时给的是"先导出"', async () => {
  const lib = tmpLibrary({
    demo: {
      'index.md': '# demo\n',
      'cases/x.md': CONCEPT,
      'blueprints/x.md': CONCEPT.replace('毛利率', '蓝图'),
    },
  })
  const runs = path.join(lib, 'runs', 'proj-9')
  fs.mkdirSync(runs, { recursive: true })
  fs.writeFileSync(path.join(runs, 'project.json'), JSON.stringify({ name: '导出测试', stage: 'check' }))
  fs.writeFileSync(path.join(runs, 'report.json'), JSON.stringify({ slots: [{ slot: 'a', values: { n: 1 }, provenance: ['src/a'] }] }))
  fs.writeFileSync(path.join(runs, 'check.json'), JSON.stringify({ results: [{ slot: 'a', criterion: 'n == 1', state: 'pass', why: 'n=1' }] }))

  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const route = routes.find((r) => r.path === '/okf/lib')
  const call = (qs, headers = {}) => route.resource(new Request(`http://127.0.0.1:3080/okf/lib${qs}`, { headers }))

  // 没导出的下载请求：404 + 明确下一步
  const before = await call('/artifact?project=proj-9&file=' + encodeURIComponent('交付.xlsx'))
  assert.equal(before.status, 404)
  assert.match((await before.json()).text, /先点「导出」/)

  // 缺动作头不给导（和别的写操作一致）
  const noHeader = await call('/export?project=proj-9')
  assert.equal(noHeader.status, 403)

  const made = await call('/export?project=proj-9', { 'x-scribe': '1' })
  const body = await made.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.files, ['交付.xlsx', '交付.docx'])
  assert.equal(body.slots, 1)

  const xlsxRes = await call('/artifact?project=proj-9&file=' + encodeURIComponent('交付.xlsx'))
  assert.equal(xlsxRes.status, 200)
  assert.match(xlsxRes.headers.get('content-type'), /spreadsheetml/)
  assert.match(xlsxRes.headers.get('content-disposition'), /attachment/)
  const bytes = Buffer.from(await xlsxRes.arrayBuffer())
  assert.equal(bytes.subarray(0, 2).toString(), 'PK')

  const docxRes = await call('/artifact?project=proj-9&file=' + encodeURIComponent('交付.docx'))
  assert.equal(docxRes.status, 200)
  assert.match(docxRes.headers.get('content-type'), /wordprocessingml/)
})

test('巡检接口：回项目数与变化数组（没变化就是空数组）', async () => {
  const lib = tmpLibrary({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT } })
  fs.mkdirSync(path.join(lib, 'runs', 'p1'), { recursive: true })
  fs.writeFileSync(path.join(lib, 'runs', 'p1', 'project.json'), JSON.stringify({ name: 'p1', stage: 'fill' }))
  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const route = routes.find((r) => r.path === '/okf/lib')
  const call = () => route.resource(new Request('http://127.0.0.1:3080/okf/lib/watch')).then((r) => r.json())
  const first = await call()
  assert.equal(first.ok, true)
  assert.equal(first.projects, 1)
  assert.ok(Array.isArray(first.changes))
  // 第二次：快照已写，没变化就不该再报
  const second = await call()
  assert.deepEqual(second.changes, [])
})

test('巡检：state 里带上次巡检的结论（面板角标靠它，不重扫）', async () => {
  const lib = tmpLibrary({ demo: { 'index.md': '# demo\n', 'a.md': CONCEPT } })
  fs.mkdirSync(path.join(lib, 'packs', '.scribe', 'watch'), { recursive: true })
  fs.writeFileSync(
    path.join(lib, 'packs', '.scribe', 'watch', 'last.json'),
    JSON.stringify({ at: '2026-12-11T00:00:00Z', projects: 2, changes: [{ slug: 'p1', kind: 'gap', text: '新缺 fill' }] }),
  )
  const { ctx, routes } = makeCtx()
  apply(ctx, { bundleDir: fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-out-')), libraryDir: lib, auto: false })
  const route = routes.find((r) => r.path === '/okf/lib')
  const state = await (await route.resource(new Request('http://127.0.0.1:3080/okf/lib'))).json()
  assert.equal(state.watch.changes, 1)
  assert.equal(state.watch.projects, 2)
  assert.match(state.watch.items[0].text, /fill/)
})
