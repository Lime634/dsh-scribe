// 检索质量的评测：36 题固定用例（12 目标 × 行话版 / 口语版调参 / 口语版留出）。
//
// 为什么固化在插件里：第 66 轮之前，"翻库好不好用"只能靠临时脚本量，
// 改一次打分就得重搓一次评测，量出来的还可能是旧公式。现在用例和打分同源（search.js），
// 改完重跑这一份就能看出涨跌，也能一眼看出是不是过拟合（留出集）。
//
// 用例格式：{ target: "<包>/<路径>", phrasing: "jargon"|"plain", q: "...", holdout?: true }

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { search } from './search.js'

export const CASES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'evals', 'retrieval-cases.json')

export function loadCases(file = CASES_FILE) {
  const cases = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!Array.isArray(cases) || !cases.length) throw new Error('检索用例必须是非空数组')
  for (const [i, c] of cases.entries()) {
    if (!c?.target?.includes('/')) throw new Error(`用例 ${i} 的 target 应写成 <包>/<路径>：${c?.target}`)
    if (!c?.q) throw new Error(`用例 ${i} 缺 q`)
    if (c.phrasing !== 'jargon' && c.phrasing !== 'plain') throw new Error(`用例 ${i} 的 phrasing 只能是 jargon 或 plain`)
  }
  return cases
}

// 每题只关心目标排第几；全量排序不截断，否则"没进 top20"会被算成命中。
//
// feasible：目标条目还在不在库里。以前不查这一项，于是包被停用/条目改名之后，
// 那几题永远 rank=null，却被算进分母——量出来的不是"检索差"，是"用例坏"。
// 第 134 轮实测：36 题里 7 题的目标在一个已停用的包里，留出集实际最多只有 11 题能命中，
// 报出来的 1/12 是拿坏量具量的。现在失效题单独计数，不进准确性指标。
export function evaluateCases(index, cases, { baseline = false } = {}) {
  const have = new Set(index.docs.map((d) => d.key))
  return cases.map((c) => {
    const feasible = have.has(c.target)
    if (!feasible) return { ...c, feasible, rank: null, total: index.docs.length, top3: [] }
    const { hits } = search(index, c.q, { all: true, baseline })
    const at = hits.findIndex((x) => x.doc.key === c.target)
    return {
      ...c,
      feasible,
      rank: at < 0 ? null : at + 1,
      total: hits.length,
      top3: hits.slice(0, 3).map((x) => x.doc.key),
    }
  })
}

// 新增字段 feasible 是后加的：外部直接构造的行（测试、临时脚本）没有这个字段，
// 一律当有效，不然老用法会静默变成 0 题。
const usable = (r) => r.feasible !== false

export function metrics(rows) {
  const list = rows.filter(usable)
  const n = list.length || 1
  const at = (k) => list.filter((r) => r.rank && r.rank <= k).length
  const mrr = list.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) / n
  return { n: list.length, top1: at(1), top3: at(3), top5: at(5), mrr, dead: rows.length - list.length }
}

// 分组：jargon / plain 全体 / plain 调参 / plain 留出。
// 只看 plain 全体最容易自欺——调参集涨了、留出集没涨，就说明在拟合那几道题。
// 失效题（目标已不在库里）单独成组，只报条数，不进任何准确性指标。
export function grouped(rows) {
  const pick = (fn) => rows.filter(fn).filter(usable)
  const dead = rows.filter((r) => !usable(r))
  return [
    ['jargon', pick((r) => r.phrasing === 'jargon')],
    ['plain', pick((r) => r.phrasing === 'plain')],
    ['plain(调参)', pick((r) => r.phrasing === 'plain' && !r.holdout)],
    ['plain(留出)', pick((r) => r.phrasing === 'plain' && r.holdout)],
    ['失效（目标已不在库里）', dead],
  ].filter(([, list]) => list.length)
}

export function formatTable(rows) {
  const pct = (a, b) => `${a}/${b} ${((a / Math.max(b, 1)) * 100).toFixed(1)}%`
  const lines = ['| 组 | Top1 | Top3 | Top5 | MRR |', '|---|---|---|---|---|']
  for (const [name, list] of grouped(rows)) {
    if (!list.length) continue
    if (list.every((r) => !usable(r))) {
      lines.push(`| ${name} | ${list.length} 题 | — | — | — |`)
      continue
    }
    const m = metrics(list)
    lines.push(`| ${name} | ${pct(m.top1, m.n)} | ${pct(m.top3, m.n)} | ${pct(m.top5, m.n)} | ${m.mrr.toFixed(4)} |`)
  }
  return lines.join('\n')
}
