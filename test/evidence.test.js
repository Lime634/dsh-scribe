import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ingestDocument, ingestSpan, readEvidence, EVIDENCE_STATE } from '../src/ingest.js'
import { localRoot } from '../src/journal.js'

// 引文账本：包进不去的东西（逐字引文）要留在本地，否则事后无法核对。
// 第 39 轮教训：412 条里只有 77 条正文恰好是原文子串，其余没法证明出处。

const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'))
const P1 = `第一段讲覆盖率闸门。${'覆盖率以 0.5 为下限，低于它判失败；这条规则由代码执行，不由模型自觉遵守。'.repeat(16)}`
const P2 = `第二段讲逐字引文。${'引用必须逐字连续复制，不允许改写、拼接或补标点；代码会在落盘前重新核对一遍。'.repeat(16)}`

function writeDoc(dir, text) {
  const p = path.join(dir, 'doc.md')
  fs.writeFileSync(p, `# 说明\n\n${text}\n`, 'utf8')
  return p
}

// 假模型：抄本段第一行长句当 quote，断言取它的前缀，保证过闸门
function fakeModel() {
  return async (prompt) => {
    const chunk = String(prompt).split('## 待抽取的这一段')[1] ?? ''
    const line = chunk.split('\n').map((l) => l.trim()).find((l) => l.length > 12 && !l.startsWith('#'))
    if (!line) return JSON.stringify({ claims: [] })
    return JSON.stringify({
      claims: [{ kind: 'fact', title: '闸门行为', statement: line.slice(0, 80), quote: line, speaker: 'document', certainty: 'certain' }],
    })
  }
}

test('文档摄入后，逐字引文留在本地账本里，且能对回原文', async () => {
  const root = tmpRoot()
  const doc = writeDoc(root, `${P1}\n\n${P2}`)
  const res = await ingestDocument({ root, input: doc, callModel: fakeModel(), now: Date.parse('2026-12-08T00:00:00Z') })
  assert.equal(res.ok, true)
  assert.ok(res.written.length > 0)

  const ev = readEvidence(root)
  assert.ok(fs.existsSync(path.join(localRoot(root), EVIDENCE_STATE)))
  const keys = Object.keys(ev)
  assert.deepEqual(keys.sort(), [...res.written].sort(), '账本里的条目应与实际写入的概念一一对应')

  const text = fs.readFileSync(doc, 'utf8')
  for (const rel of res.written) {
    const row = ev[rel]
    assert.ok(row.quote && row.quote.length > 5, `${rel} 应记下引文`)
    assert.ok(text.includes(row.quote), `${rel} 的引文必须能在原文里逐字找到`)
    assert.equal(row.resource, doc)
  }
})

test('引文账本不因重复摄入而丢失，也不给被跳过（重复）的概念记账', async () => {
  const root = tmpRoot()
  const doc = writeDoc(root, `${P1}\n\n${P2}`)
  const first = await ingestDocument({ root, input: doc, callModel: fakeModel(), now: Date.parse('2026-12-08T00:00:00Z') })
  const before = readEvidence(root)
  assert.equal(Object.keys(before).length, first.written.length)

  // 同一份文档再跑一次：全部判重，没有新概念，账本应原样保留
  const again = await ingestDocument({ root, input: doc, callModel: fakeModel(), now: Date.parse('2026-12-08T01:00:00Z') })
  assert.equal(again.written.length, 0)
  const after = readEvidence(root)
  assert.deepEqual(after, before)
})

test('span 抽取式路径同样记账（引文是代码切的句子）', async () => {
  const root = tmpRoot()
  const doc = writeDoc(root, `${P1}\n\n${P2}`)
  // span 模式：模型只报句子编号，代码填引文
  const spanModel = async (prompt) => {
    const numbered = String(prompt).split('## 编号句子')[1] ?? ''
    const nums = [...numbered.matchAll(/^(\d+)\.\s+(.+)$/gm)]
    if (!nums.length) return JSON.stringify({ claims: [] })
    const [n, sentence] = nums[0]
    return JSON.stringify({ claims: [{ sentence: Number(n), kind: 'fact', statement: sentence.slice(0, 70) }] })
  }
  const res = await ingestSpan({ root, input: doc, callModel: spanModel, now: Date.parse('2026-12-08T00:00:00Z') })
  assert.equal(res.ok, true)
  const ev = readEvidence(root)
  const text = fs.readFileSync(doc, 'utf8')
  for (const rel of res.written) assert.ok(text.includes(ev[rel].quote), `${rel} 的引文应逐字出自原文`)
})
