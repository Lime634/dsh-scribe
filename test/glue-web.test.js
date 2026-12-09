import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.js'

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

test('注册两条前缀路由：看图页 + 面板数据', () => {
  const { routes } = setup({})
  assert.deepEqual(routes.map((r) => r.path).sort(), ['/okf/dash', '/okf/lib', '/okf/sample', '/okf/tokens.css', '/okf/viz'])
  assert.ok(routes.every((r) => r.kind === 'prefix'))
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

test('示例包路由：随包安装，直接渲染，不花 token', async () => {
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

test('注册 okf skill，正文去掉 frontmatter', async () => {
  const { providers } = setup({})
  assert.equal(providers.length, 1)
  assert.equal(providers[0].name, 'dsh-scribe')
  const list = await providers[0].list({})
  assert.equal(list.length, 1)
  assert.equal(list[0].name, 'okf')
  assert.equal(list[0].rank, 600)
  const body = await providers[0].get(list[0], {})
  assert.doesNotMatch(body.content, /^---/)
  assert.match(body.content, /六条硬规则/)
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
