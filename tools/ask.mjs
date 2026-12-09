#!/usr/bin/env node
// 翻库 CLI（随插件安装）。实现在 src/search.js，`/scribe ask` 与评测脚本共用同一份。
//
// 用法：
//   node <插件目录>/tools/ask.mjs "主题或问题" [--top 20] [--all] [--full]
//   node <插件目录>/tools/ask.mjs "主题" --pack agent-engineering
//   node <插件目录>/tools/ask.mjs "主题" --lib <库根> --baseline

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectDocs, buildIndex, search } from '../src/search.js'
import { appendInfluence, hitBrief } from '../src/influence.js'

const args = process.argv.slice(2)
const arg = (name, dflt) => {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt
}
const flag = (name) => args.includes('--' + name)
const q = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? ''
const LIB = path.resolve(arg('lib', process.env.DSH_OKF_LIB || path.join(process.env.HOME || '/home', 'okf-lib')))
const TOP = Number(arg('top', 20))
const ALL = flag('all')
const FULL = flag('full')
const ONLY = arg('pack', '')
const BASELINE = flag('baseline')

if (!q) {
  console.log('用法：node ask.mjs "主题或问题" [--top 20] [--all] [--full] [--pack <包>] [--lib <库根>] [--baseline]')
  process.exit(0)
}

let docs = collectDocs(LIB)
if (ONLY) docs = docs.filter((d) => d.slug === ONLY)
if (!docs.length) {
  console.log(`库里没有概念：${path.join(LIB, 'packs')}${ONLY ? `（包 ${ONLY}）` : ''}`)
  process.exit(1)
}

const index = buildIndex(docs)
const { hits, perWord } = search(index, q, { top: TOP, all: ALL, baseline: BASELINE })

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
const wide = perWord.filter((p) => p.hits > docs.length * 0.3)
if (wide.length) console.log(`  过宽的词：${wide.map((p) => `${p.w}(${p.hits})`).join(' ')}——加一个更具体的词能收窄`)
console.log()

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
  const all = search(index, q, { all: true, baseline: BASELINE }).hits.length
  if (all > hits.length) console.log(`\n（还有 ${all - hits.length} 条未列出；--top N 或 --all）`)
}
