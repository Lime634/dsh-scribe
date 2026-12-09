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

// 每题只关心目标排第几；全量排序不截断，否则"没进 top20"会被算成命中
export function evaluateCases(index, cases, { baseline = false } = {}) {
  return cases.map((c) => {
    const { hits } = search(index, c.q, { all: true, baseline })
    const at = hits.findIndex((x) => x.doc.key === c.target)
    return {
      ...c,
      rank: at < 0 ? null : at + 1,
      total: hits.length,
      top3: hits.slice(0, 3).map((x) => x.doc.key),
    }
  })
}

export function metrics(rows) {
  const n = rows.length || 1
  const at = (k) => rows.filter((r) => r.rank && r.rank <= k).length
  const mrr = rows.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) / n
  return { n: rows.length, top1: at(1), top3: at(3), top5: at(5), mrr }
}

// 分组：jargon / plain 全体 / plain 调参 / plain 留出。
// 只看 plain 全体最容易自欺——调参集涨了、留出集没涨，就说明在拟合那几道题。
export function grouped(rows) {
  const pick = (fn) => rows.filter(fn)
  return [
    ['jargon', pick((r) => r.phrasing === 'jargon')],
    ['plain', pick((r) => r.phrasing === 'plain')],
    ['plain(调参)', pick((r) => r.phrasing === 'plain' && !r.holdout)],
    ['plain(留出)', pick((r) => r.phrasing === 'plain' && r.holdout)],
  ].filter(([, list]) => list.length)
}

export function formatTable(rows) {
  const pct = (a, b) => `${a}/${b} ${((a / Math.max(b, 1)) * 100).toFixed(1)}%`
  const lines = ['| 组 | Top1 | Top3 | Top5 | MRR |', '|---|---|---|---|---|']
  for (const [name, list] of grouped(rows)) {
    const m = metrics(list)
    lines.push(`| ${name} | ${pct(m.top1, m.n)} | ${pct(m.top3, m.n)} | ${pct(m.top5, m.n)} | ${m.mrr.toFixed(4)} |`)
  }
  return lines.join('\n')
}
