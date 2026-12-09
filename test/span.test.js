// 抽取式路径：模型只报句子编号，引文由代码切。
// 这里测的是"构造性"这件事：编号越界、kind 非法、statement 靠上下文，都该在闸门前或闸门里掉。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { splitSentences, isMetaSentence, titleOf, spanClaims, buildSpanPrompt } from '../src/span.js'
import { ingestSpan } from '../src/ingest.js'
import { loadBundle } from '../src/bundle.js'
import { lintDir } from '../src/lint.js'

const A = 'Non-Transformer architectures, such as RWKV and Mamba, still lag behind Transformer by large margins on Ruler.'
const B = 'Yi-34B supports context length of 200K but exhibits large performance drops as the input length increases.'
const C = 'Recent works have mostly focused on retrieval-based synthetic tasks.'

test('切句：短碎片和重复句不要，编号从 1 开始', () => {
  const sents = splitSentences(`标题. ${A} ${A} ${B}`)
  assert.equal(sents.length, 2)
  assert.deepEqual(sents.map((s) => s.id), [1, 2])
  assert.equal(sents[0].text, A)
})

test('文献综述与作者自述会被过滤', () => {
  assert.equal(isMetaSentence(C), true)
  assert.equal(isMetaSentence('In this paper, we propose a new benchmark.'), true)
  assert.equal(isMetaSentence('已有研究多集中在检索任务。'), true)
  assert.equal(isMetaSentence(A), false)
})

test('标题从证据句里机械地取，不交给模型', () => {
  assert.equal(titleOf(A), 'Non-Transformer architectures')
  assert.equal(titleOf(B), 'Yi-34B supports context length of 200K')
  assert.ok(titleOf('The model was trained on 1 trillion tokens and evaluated on 12 tasks.').length > 3)
  assert.ok(titleOf(A).length <= 40)
})

test('引文由编号切出来：模型写什么 statement 都不会改变引文', () => {
  const sentences = splitSentences(`${A} ${B}`)
  const { claims, dropped } = spanClaims(
    [
      { sentence: 1, kind: 'fact', statement: 'Non-Transformer architectures such as RWKV and Mamba lag behind Transformer on Ruler.' },
      { sentence: 9, kind: 'fact', statement: '编号越界' },
      { sentence: 2, kind: 'story', statement: 'kind 非法' },
    ],
    sentences,
    { resource: 'https://example.org/paper' },
  )
  assert.equal(claims.length, 1)
  assert.equal(claims[0].quote, sentences[0].text, '引文就是原文那句')
  assert.equal(claims[0].title, 'Non-Transformer architectures')
  assert.deepEqual(dropped.map((d) => d.code), ['E_SPAN', 'E_KIND'])
})

test('提示词里不放填好值的示例（小模型会照抄）', () => {
  const p = buildSpanPrompt({ docTitle: 'x', sentences: splitSentences(A) })
  assert.equal(p.includes('"sentence":3'), false)
  assert.match(p, /不要写引文/)
})

test('端到端：抽取式写入的 quote 一定能在原文里找到', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-span-'))
  const src = path.join(dir, 'paper.txt')
  fs.writeFileSync(src, `${A}\n\n${B}\n`)

  const callModel = async (prompt) => {
    // 照着提示词里的编号句子回一条（规则里也有 1. 2.，只取"编号句子"之后那段）
    const list = prompt.split('## 编号句子')[1]
    const first = list.split('\n').find((l) => /^1\. /.test(l)).replace(/^1\. /, '')
    return JSON.stringify({ claims: [{ sentence: 1, kind: 'fact', statement: first }] })
  }
  const root = path.join(dir, 'okf')
  const r = await ingestSpan({ root, input: src, callModel })
  assert.equal(r.written.length, 1)
  const { concepts } = loadBundle(root)
  const body = [...concepts.values()][0].body
  assert.ok(body.includes(A), '正文里是原文那句')
  // 本地文件做来源，交付档会照实报"读者打不开"——这是产品规则，不是缺陷。
  const fails = lintDir(root).findings.filter((f) => f.level === 'FAIL' && f.code !== 'E_SOURCE_MISSING')
  assert.deepEqual(fails, [])
  assert.ok(lintDir(root).findings.some((f) => f.code === 'E_SOURCE_MISSING'))

  // 内容没变：第二次不该再调模型
  let called = 0
  const again = await ingestSpan({ root, input: src, callModel: async () => { called += 1; return '{}' } })
  assert.equal(again.skipped, true)
  assert.equal(called, 0)
})
