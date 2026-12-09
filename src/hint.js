// 子 agent 的定向知识提示。
//
// 全局的库地图（约 330 token）告诉每个 agent"库在哪、有什么"，但对子 agent 不够：
// 它的任务通常很短，没余裕先读一张分布表再决定翻哪个包，包一多就干脆不翻。
//
// 这里做的事：拿子 agent 的任务文本，用**现有的 BM25**（src/search.js，零模型调用）
// 在库内找最相关的包，给出"先读哪个 index、从哪三条切入"。
//
// 两条克制：
//   1. 只给入口，不给闸门——写"最相关的是 X，别的主题用 ask.mjs 翻全库"，
//      而不是"只看 X"。匹配错了还给一次自救机会。
//   2. 不额外花 token 调模型。匹配是纯代码，注入的文字算在提示词里，
//      所以要把长度压到 100 token 上下（对比全局地图 330）。

import path from 'node:path'
import { collectDocs, buildIndex, search } from './search.js'

const CANDIDATES = 3

/**
 * 任务文本 → 最相关的包。
 * 返回 { slug, score, titles:[{title,key}] } 或 null（没任务、库里没概念、完全没命中）。
 */
export function matchPack({ lib, task, candidates = CANDIDATES } = {}) {
  const text = String(task ?? '').trim()
  if (!text) return null
  let docs = []
  try {
    docs = collectDocs(lib)
  } catch {
    return null
  }
  if (!docs.length) return null
  const { hits } = search(buildIndex(docs), text, { top: 16 })
  if (!hits.length) return null
  const byPack = new Map()
  for (const { doc, score } of hits) {
    const cur = byPack.get(doc.slug) ?? { slug: doc.slug, score: 0, titles: [] }
    cur.score += Number(score) || 0
    if (cur.titles.length < candidates) cur.titles.push({ title: doc.title, key: doc.key })
    byPack.set(doc.slug, cur)
  }
  return [...byPack.values()].sort((a, b) => b.score - a.score)[0] ?? null
}

/** 给子 agent 的那一小段。没有匹配就返回 null——让全局地图继续负责。 */
export function buildSubagentHint({ lib, task, askPath } = {}) {
  const best = matchPack({ lib, task })
  if (!best) return null
  const dir = path.join(lib, 'packs', best.slug)
  const entries = best.titles.map((t) => `「${t.title}」`).join('、')
  const ask = askPath ? `\`node ${askPath} "关键词" --top 20\`` : '`tools/ask.mjs`'
  const lines = [
    '## 本地知识库（本任务相关）',
    `库在 \`${lib}/packs/\`。这次任务最相关的是 **${best.slug}**：先读 \`${dir}/index.md\`，回答项目外的事实以库内条目为依据。`,
    `可能的切入口：${entries}。`,
    `要别的主题，用 ${ask} 翻全库（零模型调用）。`,
  ]
  return { slug: best.slug, score: best.score, titles: best.titles, text: lines.join('\n') }
}
