// 语义层（可选件）。默认不参与：装不上依赖就返回 null，调用方退回词面检索。
//
// 为什么要有这一层：第 134 轮量到留出集 11 题里 5 题与目标条目**词面交集为 0**，
// 任何词面打分都排不出来。第 135 轮用 bge-small-zh 量了混合检索的结果：
// 留出集召回（Top5）1/11 → 4–5/11，MRR 0.127 → 0.206；Top1 没动（还是 1/11）。
// 所以这里的目标是"把对的条目捞进候选"，不是"直接给答案"——alpha=0.9 是量出来的。
//
// 设计约束：
// - 依赖是可选件：`@huggingface/transformers` 不在 package.json 里，动态 import，
//   失败就当没有。插件默认"装完就能用"，不能因为一个 400MB 的依赖装上不来就崩。
// - 向量落盘在 `<库>/packs/.scribe/vectors/`（包外状态，不进包），按"文本哈希"复用：
//   条目改了才重算那几条。
// - 打分本身不在这里改：词面仍旧是 src/search.js，这里只做归一化加权合并。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { search } from './search.js'

export const DEFAULT_MODEL = 'Xenova/bge-small-zh-v1.5'
export const DEFAULT_ALPHA = 0.7   // 语义侧名次权重（RRF）
// k 在 10–100 之间量下来差不多；取 30 是因为它在留出集每一项都不低于 60（Top5 5 vs 4），
// 但差距只有一道题，别当结论看。
export const DEFAULT_RRF_K = 30
export const DEFAULT_DTYPE = 'q8'

// 文档侧编码什么：量下来"标题+描述"的留出集 Top5（45.5%）比"带正文"（36.4%）更好，
// 因为正文里同族条目互相复述，把邻近条目的相似度拉平了。300 字符够，且省时。
export function docText(doc) {
  return `${doc.title}。${doc.desc}`.slice(0, 300)
}

export function textHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 16)
}

export function vectorsDir(libRoot) {
  return path.join(libRoot, 'packs', '.scribe', 'vectors')
}

// 模型名里带 / 和点，直接当文件名不安全；换成扁平 tag
export function modelTag(model, dtype = DEFAULT_DTYPE) {
  return `${String(model).replace(/[^\w.-]+/g, '_')}-${dtype}`
}

// 动态找可选依赖。找不到就返回 null——这是"没有语义层"的正常状态，不是错误。
// extraDir：允许把依赖装在插件目录之外（例如 /opt/dense），方便不想动插件目录的人。
export async function loadEmbedder({ model = DEFAULT_MODEL, dtype = DEFAULT_DTYPE, cacheDir, extraDir, loader } = {}) {
  let lib = null
  try {
    lib = loader ? await loader() : await import('@huggingface/transformers')
  } catch {
    lib = null
  }
  if (!lib) {
    // 依赖不一定要装在插件目录里：插件目录是只读安装包的情况很常见。
    // 依次试 DSH_SCRIBE_EMBED_DIR、插件旁边的 .dense/、用户数据目录。
    const here = path.dirname(fileURLToPath(import.meta.url))
    const dirs = [
      extraDir,
      process.env.DSH_SCRIBE_EMBED_DIR,
      path.resolve(here, '..', '..', '.dense'),
      path.join(process.env.HOME || '/home', '.local', 'share', 'dsh-scribe', 'embed'),
    ].filter(Boolean)
    for (const dir of dirs) {
      const guess = path.join(dir, 'node_modules', '@huggingface', 'transformers', 'dist', 'transformers.node.mjs')
      if (!fs.existsSync(guess)) continue
      try {
        lib = await import(pathToFileURL(guess).href)
        break
      } catch {
        lib = null
      }
    }
  }
  if (!lib?.pipeline) return null
  try {
    // 这两个开关是本机踩出来的坑：不读 https_proxy 的 fetch 会让模型下载静默超时，
    // onnxruntime 的 CUDA 下载失败会让整包回滚。都写在这里，省得调用方各踩一遍。
    if (cacheDir) {
      lib.env.cacheDir = cacheDir
      fs.mkdirSync(cacheDir, { recursive: true })
    }
    const pipe = await lib.pipeline('feature-extraction', model, { dtype, device: 'cpu' })
    return {
      model,
      dtype,
      async embed(texts) {
        const list = Array.isArray(texts) ? texts : [texts]
        const out = await pipe(list, { pooling: 'mean', normalize: true })
        const dim = out.dims[out.dims.length - 1]
        const vecs = []
        for (let i = 0; i < list.length; i++) {
          vecs.push(Float32Array.from(out.data.slice(i * dim, (i + 1) * dim)))
        }
        return vecs
      },
    }
  } catch {
    return null
  }
}

function readCache(file) {
  try {
    const meta = JSON.parse(fs.readFileSync(file + '.json', 'utf8'))
    const bin = fs.readFileSync(file + '.bin')
    if (!meta?.dim || !Array.isArray(meta?.rows)) return null
    const dim = meta.dim
    const vecs = new Map()
    let offset = 0
    for (const row of meta.rows) {
      const f = new Float32Array(dim)
      for (let i = 0; i < dim; i++) f[i] = bin.readFloatLE(offset + i * 4)
      offset += dim * 4
      vecs.set(row.key, { hash: row.hash, vec: f })
    }
    return vecs
  } catch {
    return null
  }
}

function writeCache(file, dim, rows) {
  const buf = Buffer.alloc(rows.length * dim * 4)
  let offset = 0
  for (const r of rows) {
    for (let i = 0; i < dim; i++) buf.writeFloatLE(r.vec[i], offset + i * 4)
    offset += dim * 4
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file + '.bin.tmp', buf)
  fs.renameSync(file + '.bin.tmp', file + '.bin')
  fs.writeFileSync(
    file + '.json.tmp',
    JSON.stringify({ dim, model: rows.model ?? undefined, rows: rows.map((r) => ({ key: r.key, hash: r.hash })) })
  )
  fs.renameSync(file + '.json.tmp', file + '.json')
}

// 算/复用整库向量。返回值里带 stats，好让调用方说"这次算了几条、复用了几条"。
export async function ensureVectors(libRoot, docs, embedder, { model = embedder.model, dtype = embedder.dtype, batch = 32 } = {}) {
  const file = path.join(vectorsDir(libRoot), `${modelTag(model, dtype)}.vec`)
  const cache = readCache(file)
  const texts = docs.map(docText)
  const hashes = texts.map(textHash)
  const rows = []
  const todo = []
  let reused = 0
  for (const [i, d] of docs.entries()) {
    const hit = cache?.get(d.key)
    if (hit && hit.hash === hashes[i]) {
      rows.push({ key: d.key, hash: hashes[i], vec: hit.vec })
      reused += 1
    } else {
      rows.push(null)
      todo.push(i)
    }
  }
  for (let i = 0; i < todo.length; i += batch) {
    const slice = todo.slice(i, i + batch)
    const vecs = await embedder.embed(slice.map((j) => texts[j]))
    for (const [k, j] of slice.entries()) {
      // 合并后的向量要归一化：缓存里旧的也存归一化后的，否则点积不再是余弦
      const v = vecs[k]
      let norm = 0
      for (let x = 0; x < v.length; x++) norm += v[x] * v[x]
      norm = Math.sqrt(norm) || 1
      const unit = new Float32Array(v.length)
      for (let x = 0; x < v.length; x++) unit[x] = v[x] / norm
      rows[j] = { key: docs[j].key, hash: hashes[j], vec: unit }
    }
  }
  const dim = rows[0]?.vec.length ?? 0
  if (dim) writeCache(file, dim, rows)
  return { vectors: rows, stats: { reused, computed: todo.length, dim, total: rows.length, file } }
}

function cos(a, b) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

// 只算"每篇文章与查询的余弦"，不做排序——排序在 hybrid 里和词面一起做
export async function denseScores(libRoot, docs, embedder, query, { model, dtype } = {}) {
  const { vectors, stats } = await ensureVectors(libRoot, docs, embedder, { model: model ?? embedder.model, dtype: dtype ?? embedder.dtype })
  const [qv] = await embedder.embed([String(query)])
  const scores = new Map()
  for (const row of vectors) scores.set(row.key, cos(qv, row.vec))
  return { scores, stats }
}

// 词面 + 语义的融合。
//
// 默认用 **RRF**（倒数名次融合）而不是线性加权：第 137 轮在 36 题上量过，
// 线性 α=.9 的留出集是 Top1 1/11 · Top5 5/11 · MRR 0.206；RRF k=60（语义权重 .7）
// 是 Top1 2/11 · Top5 4/11 · MRR 0.249，plain Top1 35%→45%、调参 66.7%→77.8%。
// RRF 不依赖两边分数的尺度，也就不需要"归一化到各自最大值"这种脆弱步骤。
//
// alpha 仍然保留：它是**语义侧的名次权重**（alpha=0 只信词面、alpha=1 只信语义），
// 这样老的调用和测试语义不变。mode:'linear' 是留作对照的旧公式。
export function hybrid(index, query, dense, { alpha = DEFAULT_ALPHA, k = DEFAULT_RRF_K, mode = 'rrf', top = 20 } = {}) {
  const { hits, perWord, qs } = search(index, query, { all: true })
  const lex = new Map(hits.map((h) => [h.doc.key, h.score]))
  // 词面的 matched/matchedRare 一并带出：诊断要判断"这次是不是靠泛词撞上的"，
  // 走混合路径时这两个数不该丢。
  const lexRow = new Map(hits.map((h) => [h.doc.key, h]))

  const fused = new Map()
  const put = (key, v) => fused.set(key, (fused.get(key) ?? 0) + v)

  if (mode === 'linear') {
    const maxLex = Math.max(0, ...lex.values()) || 1
    const maxDense = Math.max(0, ...dense.values()) || 1
    for (const d of index.docs) {
      // 语义分可能为负（余弦），按 0 截断：负相关不该靠"比谁更负"排序
      put(d.key, alpha * Math.max(0, (dense.get(d.key) ?? 0) / maxDense) + (1 - alpha) * ((lex.get(d.key) ?? 0) / maxLex))
    }
  } else {
    // 名次从 1 开始：不在词面结果里的文档没有词面名次，拿不到那一份分
    if (alpha < 1) hits.forEach((h, i) => put(h.doc.key, (1 - alpha) / (k + i + 1)))
    if (alpha > 0) {
      const ranked = [...dense.entries()].sort((a, b) => b[1] - a[1])
      ranked.forEach(([key], i) => put(key, alpha / (k + i + 1)))
    }
  }

  const scored = index.docs
    .map((d) => {
      const row = lexRow.get(d.key)
      return {
        doc: d,
        score: fused.get(d.key) ?? 0,
        lexical: lex.get(d.key) ?? 0,
        semantic: Math.max(0, dense.get(d.key) ?? 0),
        matched: row?.matched ?? 0,
        matchedRare: row?.matchedRare ?? 0,
      }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  // total 要带出去：CLI 结尾的"还有 N 条未列出"以前是另算一次，两处容易漂
  return { hits: scored.slice(0, top), perWord, qs, total: scored.length }
}
