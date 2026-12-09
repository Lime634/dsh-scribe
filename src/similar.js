// 候选检索：从现有索引里捞出"可能同一主题"的条目，交给模型判定。
// 只用排序，不用阈值——"像不像"由模型判，"可能候选"由代码给。
// 中文不需要分词：字符二元组就够（"包管/管理"这种碎片能把主题捞出来）。

import { tokens } from './text.js'

const K1 = 1.2
const B = 0.75

export function buildIndex(docs) {
  const N = docs.length
  const df = new Map()
  const postings = docs.map((d) => {
    const tf = new Map()
    for (const t of tokens(d.text)) tf.set(t, (tf.get(t) ?? 0) + 1)
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1)
    return { doc: d, tf, len: [...tf.values()].reduce((a, b) => a + b, 0) }
  })
  const avgdl = postings.reduce((a, p) => a + p.len, 0) / Math.max(1, N)
  return { postings, df, avgdl, N }
}

function idf(index, term) {
  const n = index.df.get(term) ?? 0
  return Math.log(1 + (index.N - n + 0.5) / (n + 0.5))
}

// 返回 [{ id, score }]，按分数降序，最多 k 条；分数为 0 的不返回。
export function search(index, query, k = 8) {
  const terms = [...new Set(tokens(query))]
  const scored = index.postings.map(({ doc, tf, len }) => {
    let score = 0
    for (const term of terms) {
      const f = tf.get(term)
      if (!f) continue
      const norm = f + K1 * (1 - B + (B * len) / Math.max(1, index.avgdl))
      score += idf(index, term) * ((f * (K1 + 1)) / norm)
    }
    return { id: doc.id, score }
  })
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
}
