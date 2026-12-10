// 仪表盘：把库的构成与"知识被用过"的记录画成一页。
//
// 与图视图（viz.js）分开：图回答"包里有什么结构"，仪表盘回答"库整体什么样、最近有没有被用"。
// 两者都是自包含 HTML——不依赖网络、能离线打开、能直接发给别人。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectDocs } from './search.js'
import { listPacks } from './library.js'
import { readInfluence, summarizeInfluence } from './influence.js'
import { scanBlueprints } from './blueprints.js'

export function viewerDir() {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'viewer')
}

/** 库里"在用"的包 + 每个包的类型构成 + 近 7 天的影响记录。 */
export function buildDashboardData(lib, { now = Date.now(), session = '' } = {}) {
  const docs = collectDocs(lib)
  const perSlug = new Map()
  for (const d of docs) {
    const rec = perSlug.get(d.slug) ?? { concepts: 0, types: new Map(), tags: new Map() }
    rec.concepts += 1
    if (d.type) rec.types.set(d.type, (rec.types.get(d.type) ?? 0) + 1)
    const tag = d.tags[0]
    if (tag) rec.tags.set(tag, (rec.tags.get(tag) ?? 0) + 1)
    perSlug.set(d.slug, rec)
  }

  let rows = []
  try {
    rows = listPacks(lib).filter((r) => r.enabled)
  } catch {
    rows = []
  }

  // 蓝图属于包：挂在包卡片里，点开才看，不再单独占一块。
  const bps = (() => {
    try {
      return scanBlueprints(lib)
    } catch {
      return { families: [], stats: {} }
    }
  })()

  const packs = rows.map((r) => {
    const rec = perSlug.get(r.slug) ?? { concepts: 0, types: new Map(), tags: new Map() }
    const types = [...rec.types.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count }))
    const mine = bps.families.filter((f) => f.pack === r.slug)
    return {
      slug: r.slug,
      title: r.title ?? r.slug,
      concepts: rec.concepts || r.concepts || 0,
      types,
      blueprints: mine.map((f) => ({
        family: f.family,
        title: f.title,
        slots: f.slots.map((sl) => ({ id: sl.id, kind: sl.kind, top: sl.fill?.top ?? null, gap: sl.gap })),
        gaps: f.gaps.length,
        impl: f.impl ?? 0,
        collides: f.collides ?? [],
      })),
    }
  })

  // 项目：只读列出（阶段 + 停在哪 + 缺什么）。写操作在面板里，因为这页是沙箱页面
  // （CSP: sandbox，没有 connect-src），界面上的按钮在这里点不动——那就别放按钮。
  const projectList = (() => {
    const runsDir = path.join(lib, 'runs')
    let names = []
    try {
      names = fs
        .readdirSync(runsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    } catch {
      return { rows: [], total: 0 }
    }
    const out = []
    for (const name of names.sort().reverse()) {
      try {
        const st = JSON.parse(fs.readFileSync(path.join(runsDir, name, 'project.json'), 'utf8'))
        out.push({
          slug: st.slug ?? name,
          name: st.name ?? '',
          family: st.family ?? '',
          pack: st.pack ?? '',
          stage: st.stage ?? 'cases',
          stages: st.stages ?? [],
          created_at: st.created_at ?? null,
        })
      } catch {
        /* 没有 project.json 的不是项目 */
      }
    }
    return { rows: out.slice(0, 12), total: out.length }
  })()

  const events = readInfluence(lib, { now })
  const summary = summarizeInfluence(events, { now })
  const today = summary.days[summary.days.length - 1] ?? {
    recall: 0, recallTokens: 0, ask: 0, hits: 0, open: 0, distill: 0, produced: 0,
  }

  // 停用区单独报个数：看板只统计在用的，但"库里还有多少没启用"得有个交代，
  // 否则和面板顶栏那个总数对不上，又变成"这数字哪来的"。
  let disabled = { packs: 0, concepts: 0 }
  try {
    const stopped = listPacks(lib).filter((r) => !r.enabled)
    disabled = { packs: stopped.length, concepts: stopped.reduce((a, r) => a + (r.concepts ?? 0), 0) }
  } catch {
    disabled = null
  }

  // 最常被用到的条目：命中 + 打开各算一次。只统计近 7 天，且只报次数不猜因果。
  const tally = new Map()
  for (const e of events) {
    if (e.kind === 'ask') {
      for (const h of Array.isArray(e.hits) ? e.hits : []) {
        if (!h?.key) continue
        const cur = tally.get(h.key) ?? { key: h.key, title: h.title ?? h.key, type: h.type ?? '', count: 0 }
        cur.count += 1
        tally.set(h.key, cur)
      }
    } else if (e.kind === 'open' && e.key) {
      const cur = tally.get(e.key) ?? { key: e.key, title: e.title ?? e.key, type: '', count: 0 }
      cur.count += 1
      tally.set(e.key, cur)
    }
  }
  const topHits = [...tally.values()].sort((a, b) => b.count - a.count).slice(0, 6)

  // 会话视角：这个会话自己产出了什么、动过几次。
  // 召回只报"次数 + token"，不逐条列——一整列"注入 · 53 token"看起来像在漏钱。
  const mine = session ? events.filter((e) => e.session === session) : []
  const written = []
  let sessionDistill = 0
  let sessionTokens = 0
  let sessionRecall = 0
  const asks = []
  for (const e of mine) {
    if (e.kind === 'distill') {
      sessionDistill += 1
      for (const w of Array.isArray(e.written) ? e.written : []) written.push(String(w))
    } else if (e.kind === 'recall') {
      sessionRecall += 1
      sessionTokens += Number(e.tokens) || 0
    } else if (e.kind === 'ask') {
      asks.push({ q: e.q ?? '', hits: (e.hits ?? []).length })
    }
  }
  // 时间线：本会话里"知识参与过"的每一件事，按发生顺序。
  // 只解释发生了什么，不解释因果——和影响账本本身同一口径。
  // 注入每轮都会记一条，原样铺开会把整块刷成同一行；连续注入合并成一条，翻库/读条目/蒸馏不合并。
  const timeline = []
  for (const e of mine) {
    let item = null
    if (e.kind === 'recall') item = { ts: e.ts, kind: '注入', n: 1, tokens: Number(e.tokens) || 0 }
    else if (e.kind === 'ask') item = { ts: e.ts, kind: '翻库', text: `「${e.q ?? ''}」→ 命中 ${(e.hits ?? []).length}` }
    else if (e.kind === 'open') item = { ts: e.ts, kind: '读条目', text: String(e.title ?? e.key ?? '') }
    else if (e.kind === 'distill') item = { ts: e.ts, kind: '蒸馏', text: `产出 ${(e.written ?? []).length} 条` }
    if (!item) continue
    const last = timeline[timeline.length - 1]
    if (last && last.kind === '注入' && item.kind === '注入') {
      last.ts = item.ts
      last.n += 1
      last.tokens += item.tokens
      continue
    }
    timeline.push(item)
  }
  for (const it of timeline) {
    if (it.kind === '注入') it.text = `系统提示词注入 · ${it.n} 次 · 约 ${it.tokens} token`
  }
  timeline.splice(0, Math.max(0, timeline.length - 12))

  const sessionStats = {
    session,
    distill: sessionDistill,
    produced: written.length,
    written: written.slice(0, 40),
    recall: sessionRecall,
    recallTokens: sessionTokens,
    asks: asks.slice(-8).reverse(),
  }

  return {
    now,
    libName: String(lib),
    sessionStats,
    timeline,
    topHits,
    disabled,
    packs,
    projects: projectList.rows,
    projectsTotal: projectList.total,
    kpi: {
      packs: packs.length,
      concepts: packs.reduce((a, p) => a + p.concepts, 0),
      todayRecall: today.recall,
      todayRecallTokens: today.recallTokens,
      todayAsk: today.ask,
      todayHits: today.hits,
      todayOpen: today.open,
      todayDistill: today.distill,
      todayProduced: today.produced,
    },
    days: summary.days,
    recent: summary.recent,
  }
}

const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c')

export function renderDashboardHtml(data, { viewer = viewerDir() } = {}) {
  const template = fs.readFileSync(path.join(viewer, 'dash.template.html'), 'utf8')
  const js = fs.readFileSync(path.join(viewer, 'dash.js'), 'utf8')
  // 令牌内联：页面要能离线打开、单文件发给别人，外链 CSS 会破坏这个约定
  const tokens = fs.readFileSync(path.join(viewer, 'tokens.css'), 'utf8')
  const fill = (text) => () => text
  return template
    .replace('/*__TOKENS__*/', fill(tokens))
    .replace('/*__DASH_JS__*/', fill(js))
    .replace('__DASH_DATA__', fill(safeJson(data)))
}
