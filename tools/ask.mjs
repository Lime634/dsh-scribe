#!/usr/bin/env node
// 翻库 CLI（随插件安装）。实现在 src/search.js，`/scribe ask` 与评测脚本共用同一份。
//
// 用法：
//   node <插件目录>/tools/ask.mjs "主题或问题" [--top 20] [--all] [--full]
//   node <插件目录>/tools/ask.mjs "主题" --pack agent-engineering
//   node <插件目录>/tools/ask.mjs "主题" --lib <库根> --baseline
//   node <插件目录>/tools/ask.mjs --slot <族>/<槽>      # 直接看这个槽的填料（不检索、不调模型）
//   node <插件目录>/tools/ask.mjs --family <族>          # 列出这一族每槽的填料状态

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectDocs, buildIndex, search, diagnose } from '../src/search.js'
import { loadEmbedder, denseScores, hybrid, DEFAULT_ALPHA, DEFAULT_MODEL, DEFAULT_RRF_K } from '../src/semantic.js'
import { resolveLibraryRef } from '../src/libraries.js'
import { appendInfluence, hitBrief } from '../src/influence.js'

const args = process.argv.slice(2)
const arg = (name, dflt) => {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt
}
const flag = (name) => args.includes('--' + name)
const q = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? ''
// --lib 认两种：库的 id（登记文件里的短名）或路径。多库时不用记全路径。
const LIB = resolveLibraryRef(arg('lib', process.env.DSH_OKF_LIB || ''), {
  libraryDir: process.env.DSH_OKF_LIB || '',
})
const TOP = Number(arg('top', 20))
const ALL = flag('all')
const FULL = flag('full')
const ONLY = arg('pack', '')
const BASELINE = flag('baseline')
const SLOT = arg('slot', '')
const LEXICAL = flag('lexical')          // 强制走词面（不加载模型）
const ALPHA = Number(arg('alpha', DEFAULT_ALPHA))
const FAMILY = arg('family', '')
const JSONOUT = flag('json')

// 蓝图填料查询：槽索引是 fill.mjs 写的，这里只读。
// 以前规格写了 --slot/--family，实现里没有——agent 只能自己拼路径读 JSON。
if (SLOT || FAMILY) {
  const indexFiles = []
  const stateRoot = path.join(LIB, 'packs', '.scribe')
  try {
    for (const slug of fs.readdirSync(stateRoot)) {
      const f = path.join(stateRoot, slug, 'slot-index.json')
      if (fs.existsSync(f)) indexFiles.push({ slug, file: f })
    }
  } catch {
    /* 没有状态目录就是还没跑过 fill */
  }
  const slots = []
  for (const { slug, file } of indexFiles) {
    let row = null
    try {
      row = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      continue
    }
    for (const [key, value] of Object.entries(row.slots ?? {})) {
      if (SLOT && key !== SLOT) continue
      if (FAMILY && !key.startsWith(`${FAMILY}/`)) continue
      const [family, id] = key.split('/')
      const materials = ['constraints', 'procedures', 'decisions', 'facts']
        .flatMap((k) => (Array.isArray(value[k]) ? value[k].map((m) => ({ ...m, kind: k.slice(0, -1) })) : []))
        .map((m) => ({ ...m, exists: fs.existsSync(path.join(LIB, 'packs', String(m.path ?? ''))) }))
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      slots.push({
        pack: slug,
        family,
        slot: id,
        top: Number.isFinite(Number(value.top_score)) ? Number(value.top_score) : null,
        gap: !Number.isFinite(Number(value.top_score)) || Number(value.top_score) < 0.2,
        materials,
      })
    }
  }
  if (!slots.length) {
    const what = SLOT || `${FAMILY}/*`
    console.error(`库里没有 ${what} 的填料记录：先跑 fill --family <族> --write`)
    process.exit(1)
  }
  if (JSONOUT) {
    console.log(JSON.stringify({ ok: true, slots }))
  } else {
    for (const s of slots) {
      console.log(`${s.gap ? '缺' : '✓'} ${s.family}/${s.slot}（${s.pack}）最高分 ${s.top ?? '—'} · ${s.materials.length} 条候选`)
      for (const m of s.materials.slice(0, 8))
        console.log(`   · [${m.kind}] ${m.title}  ${m.score ?? ''}  ${m.path}${m.exists ? '' : '  （文件已不在：旧填料记录，重跑 fill）'}`)
    }
  }
  process.exit(0)
}

if (!q) {
  console.log('用法：node ask.mjs "主题或问题" [--top 20] [--all] [--full] [--pack <包>] [--lib <库根>] [--baseline] [--lexical] [--alpha 0.9]')
  process.exit(0)
}

let docs = collectDocs(LIB)
if (ONLY) docs = docs.filter((d) => d.slug === ONLY)
if (!docs.length) {
  console.log(`库里没有概念：${path.join(LIB, 'packs')}${ONLY ? `（包 ${ONLY}）` : ''}`)
  process.exit(1)
}

const index = buildIndex(docs)

// 语义层是可选的：装了可选依赖就自动用（混合 α=0.9），没装/加载失败就退回词面。
// 默认"装了就用"是刻意的——愿意花 400MB 装它的人，不会希望它还要再开一次开关。
let dense = null
let hits = null
let perWord = []
let totalHits = 0
if (!LEXICAL && !BASELINE) {
  const modelDir = process.env.DSH_SCRIBE_MODEL_DIR || path.join(LIB, 'packs', '.scribe', 'models')
  const embedder = await loadEmbedder({
    model: arg('model', DEFAULT_MODEL),
    cacheDir: modelDir,
    extraDir: process.env.DSH_SCRIBE_EMBED_DIR,
  })
  if (embedder) {
    try {
      const { scores, stats } = await denseScores(LIB, docs, embedder, q)
      const merged = hybrid(index, q, scores, { alpha: ALPHA, top: ALL ? Infinity : TOP })
      hits = merged.hits
      perWord = merged.perWord
      totalHits = merged.total
      dense = { model: embedder.model, ...stats, alpha: ALPHA, k: DEFAULT_RRF_K }
    } catch {
      dense = null
    }
  }
}
if (!hits) {
  const r = search(index, q, { top: ALL ? Infinity : TOP, all: true, baseline: BASELINE })
  hits = ALL ? r.hits : r.hits.slice(0, TOP)
  perWord = r.perWord
  totalHits = r.hits.length
}

// 每一次翻库都记一笔：这是"知识到底有没有被查"的唯一证据。
// 面板里的「翻库 / 命中」以前只统计 HTTP 接口，agent 走 CLI 翻库完全看不见，
// 看板上于是永远 0 次——那是量具问题，不是使用率。日志失败不影响搜索本身。
try {
  appendInfluence(LIB, {
    kind: 'ask',
    source: 'cli',
    // 会话归因：agent 在会话 shell 里跑这条命令时带 DSH_SESSION_ID，
    // 不带的话只能记成"全局翻库"，面板的"本会话"永远是 0。
    session: String(process.env.DSH_SESSION_ID ?? ''),
    q,
    hits: hits.map((h) => hitBrief(h.doc)),
  })
} catch {
  // 记不上就算了：翻库是只读动作，不能因为日志坏了就不给结果
}

if (!hits.length) {
  console.log(`「${q}」没有命中。库里 ${docs.length} 条，试试换一个更具体的词（方法名、任务名、约束名）。`)
  process.exit(0)
}

const byType = {}
const byTag = {}
const byPrior = {}
for (const { doc } of hits) {
  byType[doc.type] = (byType[doc.type] ?? 0) + 1
  for (const t of doc.tags.length ? doc.tags : ['（无标签）']) byTag[t] = (byTag[t] ?? 0) + 1
  if (doc.prior) byPrior[doc.prior] = (byPrior[doc.prior] ?? 0) + 1
}
const fmt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')

console.log(`「${q}」→ 命中 ${hits.length}/${docs.length} 条`)
console.log(`  类型：${fmt(byType)}`)
console.log(`  标签：${fmt(byTag)}`)
if (Object.keys(byPrior).length) {
  console.log(`  先验：${Object.entries(byPrior).map(([k, v]) => `${k === 'likely' ? '论文档案' : '本项目实测'} ${v}`).join(' · ')}`)
}
if (dense) {
  console.log(
    `  语义：${dense.model}（RRF 语义权重 ${dense.alpha} · k=${dense.k}；向量复用 ${dense.reused} 条 / 新算 ${dense.computed} 条，${dense.dim} 维）`
  )
}
const wide = perWord.filter((p) => p.hits > docs.length * 0.3)
if (wide.length) console.log(`  过宽的词：${wide.map((p) => `${p.w}(${p.hits})`).join(' ')}——加一个更具体的词能收窄`)
console.log()

// 词面匹配找不到的时候要**当场说清楚为什么**，不然调用方（人和 agent）会以为库里没有。
// 第 134 轮实测：留出集 11 题里 5 题与目标条目零词面重叠，这种问题换算式、加正文、
// 伪相关反馈都救不回来——唯一有用的是把问题翻译成库里的说法，或者告诉人"这里没有"。
// 措辞只说自己量到的事：查询里几个词库里没有、最好的一条对上几个有区分度的词；
// 不下"库里没有这条知识"的结论（那是另一回事，而且这一步判断不了）。
{
  const dg = diagnose(index, q, hits)
  // 语义层生效时就不再念这套词面诊断：结果本来就不是靠词面命中的，
  // 再说"主要靠泛词"会把人劝退，而下面这几条恰恰是对分的。
  const bad = !dense && (dg.oovShare >= 0.5 || dg.bestMatchedRare === 0)
  if (bad) {
    const sample = (list, n = 6) => list.slice(0, n).join('、')
    console.log('诊断：这次命中主要靠泛词，不太像真的对上题。')
    if (dg.oov.length) console.log(`  有 ${dg.oov.length} 个词库里一次都没出现：${sample(dg.oov)}${dg.oov.length > 6 ? ' …' : ''}`)
    console.log(`  最好的一条只对上了 ${dg.bestMatchedRare} 个有区分度的词（${dg.best?.doc?.title ?? '—'}）。`)
    const borrowed = [...new Set(hits.slice(0, 3).flatMap((h) => h.doc.tags))].slice(0, 5)
    console.log(
      `  怎么办：换成库里的说法再问一遍${borrowed.length ? `（命中的标签可借用：${borrowed.join('、')}）` : ''}；` +
        '或 `--slot <族>/<槽>` 直接看填料、`--all` 放宽看全部。'
    )
    console.log()
  }
}

const tag = (d) => (d.prior === 'likely' ? '先验·档案 ' : d.prior === 'unlikely' ? '实测 ' : '')
if (ALL) {
  const groups = {}
  for (const { doc } of hits) (groups[doc.type] ??= []).push(doc)
  for (const [type, list] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`## ${type}（${list.length}）`)
    for (const d of list) console.log(`· ${tag(d)}${d.title}  —  ${d.key}`)
    console.log()
  }
} else {
  for (const { doc: d } of hits) {
    if (FULL) console.log(`· ${tag(d)}[${d.type}] ${d.title}\n  ${d.desc.slice(0, 110)}\n  ${d.key}`)
    else console.log(`· ${tag(d)}[${d.type}] ${d.title}  —  ${d.key}`)
  }
  if (totalHits > hits.length) console.log(`\n（还有 ${totalHits - hits.length} 条未列出；--top N 或 --all）`)
}
