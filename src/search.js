// 库检索的**唯一实现**。ask.mjs（CLI）、`/scribe ask`（命令）、评测脚本都走这里，
// 免得三份打分逻辑各自漂移——第 66/67 轮那条教训：改了 ask.mjs 而评测没跟上，
// 量出来的是旧公式。
//
// 打分：idf 加权和 × 查询覆盖率 / sqrt(文档长度)。
// 覆盖率那项是实测调出来的：命中查询词越全越可能是真相关；不加它时，
// 命中一个稀有词就能压过命中三个普通词的文档（第 67 轮）。
//
// 同义表是手写补丁，**只扩查询侧**。第 67 轮留出集证明它的收益 <1 题：
// 自然问法 Top1 仍在 8% 量级。别再往里加词——这是词面匹配的界限，不是词表长度问题。

import fs from 'node:fs'
import path from 'node:path'
import { loadBundle } from './bundle.js'
import { tokens } from './text.js'

export const SYNONYMS = [
  ['省钱', '成本', '费用', '开销', '贵', 'token'],
  ['压缩', '压小', '缩短', '精简', '剪短'],
  ['步骤', '流程', '每一步', '串联'],
  ['评审', '审稿', '裁判', '评分', '打分'],
  ['检索', '查找', '翻库', '搜索', '查询'],
  ['方差', '波动', '不稳定', '飘'],
  ['抽取', '蒸馏', '提炼'],
]

export function expandQuery(list) {
  const out = new Set(list)
  const joined = list.join('')
  for (const group of SYNONYMS) {
    if (group.some((w) => list.includes(w) || joined.includes(w))) for (const w of group) out.add(w)
  }
  return [...out]
}

// 扫 <lib>/packs/<slug>/：只认带 index.md 的目录，和插件其它地方的启用判据一致
export function collectDocs(libRoot) {
  const packsDir = path.join(libRoot, 'packs')
  const docs = []
  if (!fs.existsSync(packsDir)) return docs
  for (const slug of fs.readdirSync(packsDir)) {
    const dir = path.join(packsDir, slug)
    if (!fs.existsSync(path.join(dir, 'index.md'))) continue
    let bundle
    try {
      bundle = loadBundle(dir)
    } catch {
      continue
    }
    for (const [rel, { meta }] of bundle.concepts) {
      docs.push({
        slug,
        rel,
        key: `${slug}/${rel}`,
        title: String(meta.title ?? ''),
        desc: String(meta.description ?? ''),
        tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
        type: String(meta.type ?? ''),
        prior: String(meta.prior ?? ''),
      })
    }
  }
  return docs
}

export function buildIndex(docs) {
  const df = new Map()
  const docTokens = docs.map((d) => {
    const t = tokens(`${d.title} ${d.title} ${d.title} ${d.tags.join(' ')} ${d.tags.join(' ')} ${d.desc}`.toLowerCase())
    for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1)
    return t
  })
  const N = docs.length || 1
  const idf = (w) => Math.log(1 + N / (1 + (df.get(w) ?? 0)))
  // df 也导出去：诊断"这些词库里到底有没有"要用它（第 134 轮：留出集 5/11 题
  // 与目标条目零词面重叠，这不是打分问题，得能当面说清楚）。
  return { docs, docTokens, df, idf, N }
}

// baseline: true 时退回"不带覆盖率、不带同义扩展"的旧公式，只用于改动前后对比
export function search(index, query, { top = 20, min = 0, baseline = false, all = false } = {}) {
  let qs = [...new Set(tokens(String(query ?? '').toLowerCase()))]
  if (!qs.length) return { qs: [], perWord: [], hits: [] }
  const perWord = qs.map((w) => ({ w, hits: index.docTokens.filter((t) => t.includes(w)).length }))
  if (!baseline) qs = expandQuery(qs)
  const scored = index.docs
    .map((d, i) => {
      const set = new Set(index.docTokens[i])
      let s = 0
      let matched = 0
      for (const w of qs) {
        if (set.has(w)) {
          s += index.idf(w)
          matched += 1
        }
      }
      const coverage = baseline ? 1 : qs.length ? matched / qs.length : 0
      // matchedRare：只数"有区分度"的词（df 低于全库 5%）。中文二元组里满是
      // "是什/怎么/的文"这种到处都有的碎片，光数命中个数会把它算成"匹配上了"。
      let matchedRare = 0
      // 阈值带下限 2：小库（几条概念）里没有"占比低"的词，只有绝对出现次数，
      // 不给下限的话 demo 库里任何查询都会被判成"没匹配上"。
      const rareCut = Math.max(2, index.N * 0.05)
      for (const w of qs) if (set.has(w) && (index.df.get(w) ?? 0) <= rareCut) matchedRare += 1
      // matched 带出去：排第一个的命中也可能只对上 1 个词，调用方要能据此说"这不是打分问题"
      return { doc: d, score: (s * coverage) / Math.sqrt(index.docTokens[i].length || 1), matched, matchedRare }
    })
    .filter((x) => x.score > min)
    .sort((a, b) => b.score - a.score)
  return { qs, perWord, hits: all ? scored : scored.slice(0, top) }
}

// 诊断一次查询：哪些词库里根本没有、哪些词太常见（区分度低）、最好的命中对上了几个。
// 只回答"这一问在词面上有没有可能找到"，不做别的判断。
export function diagnose(index, query, hits = []) {
  const base = [...new Set(tokens(String(query ?? '').toLowerCase()))]
  const terms = base.map((w) => ({ w, df: index.df.get(w) ?? 0, idf: index.idf(w) }))
  const oov = terms.filter((t) => t.df === 0).map((t) => t.w)
  const common = terms.filter((t) => t.df > index.docs.length * 0.1).map((t) => t.w)
  const best = hits[0] ?? null
  return {
    terms,
    oov,
    common,
    oovShare: terms.length ? oov.length / terms.length : 0,
    // 最好的命中对上的查询词数：<=1 说明这次检索"撞上了"而不是"匹配上了"
    bestMatched: best?.matched ?? 0,
    bestMatchedRare: best?.matchedRare ?? 0,
    best,
  }
}

// 面板上"对不上"的那一句要不要出、出什么，抽成纯函数：
// 语义层生效时不出（结果本来就不是靠词面命中的，再劝人换词是误导），
// 其余情况只在"查询里过半的词库里没有"或"最好一条一个实词都没对上"时出。
export function askHint(diagnosis, { dense = false } = {}) {
  if (dense) return null
  const bad = diagnosis.bestMatchedRare <= 1 || diagnosis.oovShare >= 0.5
  if (!bad) return null
  return {
    oov: diagnosis.oov.slice(0, 8),
    oovCount: diagnosis.oov.length,
    bestMatched: diagnosis.bestMatchedRare,
    text: '这一问和库里的说法对不上：命中的多半是"上下文/模型"这类泛词。换成库里的说法再问，或点开下面几条借用它们的标题词。',
  }
}
