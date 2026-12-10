import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { docText, textHash, modelTag, loadEmbedder, ensureVectors, denseScores, hybrid, vectorsDir } from '../src/semantic.js'
import { buildIndex, search } from '../src/search.js'

// 假嵌入器：把"白话"映射到"库里的说法"，只为证明接线和缓存是对的——
// 模型本身好不好不在这里测（那个是 evals/exp-dense.mjs 的事）。
const SYN = [
  ['机器开销', '注意力'],
  ['没联网', '参数化记忆'],
  ['涨得凶', '二次'],
]
const VOCAB = ['注意力', '长度', '参数化记忆', '猫']
function fakeEmbedder({ counter } = {}) {
  let calls = 0
  return {
    model: 'fake-model',
    dtype: 'q8',
    get calls() {
      return calls
    },
    async embed(texts) {
      calls += 1
      if (counter) counter.calls = calls
      return texts.map((raw) => {
        let t = String(raw)
        for (const [plain, lib] of SYN) if (t.includes(plain)) t += ` ${lib}`
        const v = new Float32Array(VOCAB.length)
        for (const [i, w] of VOCAB.entries()) if (t.includes(w)) v[i] = 1
        const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
        for (let i = 0; i < v.length; i++) v[i] /= norm
        return v
      })
    },
  }
}

const DOC_A = { slug: 'p', rel: 'facts/a.md', key: 'p/facts/a.md', title: '注意力代价随长度二次增长', desc: '注意力代价随输入长度二次增长。', tags: [], type: 'Fact', prior: '' }
const DOC_B = { slug: 'p', rel: 'facts/b.md', key: 'p/facts/b.md', title: '猫的饲养', desc: '喂猫。', tags: [], type: 'Fact', prior: '' }

const tmpLib = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-sem-'))

test('docText 拼标题与描述并截到 300', () => {
  const long = { title: '标'.repeat(200), desc: '述'.repeat(200) }
  assert.equal(docText(long).length, 300)
  assert.ok(docText(DOC_A).startsWith('注意力代价随长度二次增长。'))
})

test('modelTag 把模型名里的斜杠压平（否则会当成子目录）', () => {
  assert.equal(modelTag('Xenova/bge-small-zh-v1.5', 'q8'), 'Xenova_bge-small-zh-v1.5-q8')
  assert.doesNotMatch(modelTag('a/b', 'q8'), /\//)
})

test('textHash 对同文稳定、对改文变化', () => {
  assert.equal(textHash('甲'), textHash('甲'))
  assert.notEqual(textHash('甲'), textHash('乙'))
})

test('没有可选依赖时 loadEmbedder 返回 null，不抛错', async () => {
  const got = await loadEmbedder({
    loader: async () => {
      throw new Error('Cannot find module @huggingface/transformers')
    },
  })
  assert.equal(got, null)
})

test('零词面重叠的问题：混合检索能把它排到第一，纯词面排不到', async () => {
  const docs = [DOC_B, DOC_A]
  const index = buildIndex(docs)
  const lib = tmpLib()
  const embedder = fakeEmbedder()

  const lex = search(index, '机器开销涨得凶吗', { all: true })
  assert.equal(lex.hits[0]?.doc.key, undefined, '词面本就找不到（前提条件）')

  const { scores } = await denseScores(lib, docs, embedder, '机器开销涨得凶吗')
  const { hits } = hybrid(index, '机器开销涨得凶吗', scores, { alpha: 0.9 })
  assert.equal(hits[0].doc.key, 'p/facts/a.md')
})

test('向量落盘后复用：第二条相同文本不再重算', async () => {
  const docs = [DOC_A, DOC_B]
  const lib = tmpLib()
  const embedder = fakeEmbedder()
  const first = await ensureVectors(lib, docs, embedder)
  assert.equal(first.stats.computed, 2)
  const second = await ensureVectors(lib, docs, embedder)
  assert.equal(second.stats.computed, 0)
  assert.equal(second.stats.reused, 2)
  assert.ok(fs.existsSync(second.stats.file + '.bin'))
})

test('条目改了才重算那一条（按文本哈希复用）', async () => {
  const lib = tmpLib()
  const embedder = fakeEmbedder()
  await ensureVectors(lib, [DOC_A, DOC_B], embedder)
  const changed = { ...DOC_A, desc: '注意力代价随输入长度二次增长，且长上下文被反复复用时更贵。' }
  const again = await ensureVectors(lib, [changed, DOC_B], embedder)
  assert.equal(again.stats.computed, 1)
  assert.equal(again.stats.reused, 1)
})

test('缓存里的向量是归一化的：点积就是余弦', async () => {
  const lib = tmpLib()
  const embedder = fakeEmbedder()
  const { vectors } = await ensureVectors(lib, [DOC_A], embedder)
  const v = vectors[0].vec
  let norm = 0
  for (let i = 0; i < v.length; i++) norm += v[i] * v[i]
  assert.ok(Math.abs(Math.sqrt(norm) - 1) < 1e-5)
})

test('向量缓存写在包外状态目录，不进包', async () => {
  const lib = tmpLib()
  assert.equal(vectorsDir(lib), path.join(lib, 'packs', '.scribe', 'vectors'))
})

test('hybrid 的 alpha 可调：0 时等价词面，1 时只信语义', async () => {
  const docs = [DOC_B, DOC_A]
  const index = buildIndex(docs)
  const lib = tmpLib()
  const embedder = fakeEmbedder()
  const q = '机器开销涨得凶吗'
  const { scores } = await denseScores(lib, docs, embedder, q)
  const lexOnly = hybrid(index, q, scores, { alpha: 0 })
  assert.equal(lexOnly.hits[0]?.doc.key ?? null, null, 'alpha=0 时分数全来自词面，词面为 0 就没有结果')
  const semOnly = hybrid(index, q, scores, { alpha: 1 })
  assert.equal(semOnly.hits[0].doc.key, 'p/facts/a.md')
})

// RRF 的要点：词面 0 分不再是"一票否决"，只要语义榜上有名次就有分
test('RRF：只在语义榜上的条目也能进结果，且排在无词面命中的条目之前', async () => {
  const docs = [DOC_B, DOC_A]
  const index = buildIndex(docs)
  const lib = tmpLib()
  const embedder = fakeEmbedder()
  const q = '机器开销涨得凶吗'
  const { scores } = await denseScores(lib, docs, embedder, q)
  const { hits } = hybrid(index, q, scores, { alpha: 0.7, k: 30 })
  assert.equal(hits[0].doc.key, 'p/facts/a.md')
  assert.ok(hits[0].score > 0)
})

test('RRF：k 越小，名次差距被放大（第 1 名更占优）', () => {
  const docs = [DOC_A, DOC_B]
  const index = buildIndex(docs)
  const dense = new Map([['p/facts/a.md', 1], ['p/facts/b.md', 0.9]])
  const small = hybrid(index, '注意力', dense, { alpha: 0.7, k: 1 })
  const large = hybrid(index, '注意力', dense, { alpha: 0.7, k: 1000 })
  const gap = (r) => r.hits[0].score - (r.hits[1]?.score ?? 0)
  assert.ok(gap(small) > gap(large))
})
