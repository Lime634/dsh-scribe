import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { splitSections, htmlToText, contentHash, ingestDocument, readIngestState } from '../src/ingest.js'
import { loadBundle } from '../src/bundle.js'
import { lintDir } from '../src/lint.js'
import { tierOf } from '../src/bundle.js'

function tmpRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-'))
}

function writeDoc(dir, name, text) {
  const p = path.join(dir, name)
  fs.writeFileSync(p, text, 'utf8')
  return p
}

// 假模型：把"待抽取的这一段"里的第一行长句抄成 quote，保证逐字命中。
// 需要测坏引用时传 badQuote: true。
function fakeModel({ claimsPerSection = 1, badQuote = false, onCall } = {}) {
  let calls = 0
  const model = async (prompt) => {
    calls++
    if (onCall) onCall(calls, prompt)
    const chunk = String(prompt).split('## 待抽取的这一段')[1] ?? ''
    const line = chunk
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 12 && !l.startsWith('#'))
    if (!line) return JSON.stringify({ claims: [] })
    const claims = []
    for (let i = 0; i < claimsPerSection; i++) {
      claims.push({
        kind: 'fact',
        title: `第 ${i + 1} 条：${line.slice(0, 8)}`,
        // 断言要短（上限 400 字），引用可以长——断言是原文的一个前缀，覆盖率自然够
        statement: line.slice(0, 80),
        quote: badQuote ? '这段原文里根本没有的一句话' : line,
        speaker: 'document',
        certainty: 'certain',
      })
    }
    return JSON.stringify({ claims })
  }
  model.calls = () => calls
  return model
}

// 每段都要够长：短于 MIN_CHARS 的段会被并进上一段（那是刻意的，省调用）
const P1 = `这一段讲的是第一件事。${'覆盖率闸门以 0.5 为下限，低于它判失败；这条规则由代码执行。'.repeat(18)}`
const P2 = `这一段讲第二件事。${'引用必须逐字连续复制，不允许改写、拼接或补标点。'.repeat(18)}`
const DOC = `# 说明

${P1}

## 第二段

${P2}
`

test('按标题切段；短段并进上一段', () => {
  const secs = splitSections(DOC)
  assert.equal(secs.length, 2)
  // 一段只有几十字时不该单独调一次模型
  const tiny = splitSections('# A\n\n短。\n\n# B\n\n也很短。')
  assert.equal(tiny.length, 1)
  assert.ok(secs.every((s) => s.text.length <= 2600 * 1.5))
  assert.equal(secs[0].ordinal, 1)
  assert.equal(secs.at(-1).ordinal, secs.length)
})

test('没有标题的纯文本按空行切并合并', () => {
  const text = Array.from({ length: 12 }, (_, i) => `第 ${i} 段。${'填充内容'.repeat(60)}`).join('\n\n')
  const secs = splitSections(text)
  assert.ok(secs.length > 1)
  assert.ok(secs.every((s) => s.text.length <= 2600 * 1.5))
})

test('超长小节被切开，不丢内容', () => {
  const text = `# 大节\n\n${Array.from({ length: 20 }, () => '一句话。'.repeat(80)).join('\n\n')}`
  const secs = splitSections(text)
  assert.ok(secs.length > 1)
  const joined = secs.map((s) => s.text).join('\n')
  assert.match(joined, /一句话。/)
})

test('网页去标签：脚本样式不进来，标题变成 #', () => {
  const html = '<html><head><style>b{}</style><script>alert(1)</script></head><body><h1>标题</h1><p>正文&amp;内容</p></body></html>'
  const text = htmlToText(html)
  assert.doesNotMatch(text, /alert|b\{\}/)
  assert.match(text, /# 标题/)
  assert.match(text, /正文&内容/)
})

test('内容哈希只随内容变', () => {
  assert.equal(contentHash('abc'), contentHash('abc'))
  assert.notEqual(contentHash('abc'), contentHash('abd'))
})

test('文件 → 包：写概念、记出处、状态是草稿、索引重建', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  const model = fakeModel()
  const r = await ingestDocument({ root, input: file, callModel: model })

  assert.equal(r.ok, true)
  assert.equal(r.skipped, false)
  assert.ok(r.written.length >= 2)
  const { concepts } = loadBundle(root)
  assert.ok(concepts.size >= 2)
  for (const [id, { meta, body }] of concepts) {
    assert.equal(meta.status, 'draft')
    assert.match(meta.generated.by, /^dsh-scribe\//)
    assert.equal(meta.sources[0].resource, path.resolve(file))
    assert.equal(meta.sources[0].id, 's1')
    assert.match(body, /\[\^s1\]/)
    assert.equal(tierOf(meta), 'unverified')
  }
  assert.ok(fs.existsSync(path.join(root, 'index.md')))
  assert.ok(fs.existsSync(path.join(root, 'log.md')))
})

test('同一份文档再喂一次：不调模型、不重复写', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  const model = fakeModel()
  await ingestDocument({ root, input: file, callModel: model })
  const callsAfterFirst = model.calls()
  const before = fs.readdirSync(root).length

  const r2 = await ingestDocument({ root, input: file, callModel: model })
  assert.equal(r2.skipped, true)
  assert.equal(model.calls(), callsAfterFirst)
  assert.equal(fs.readdirSync(root).length, before)
})

test('文档改了才重跑；内容重复的条目不再写第二个文件', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  const model = fakeModel()
  await ingestDocument({ root, input: file, callModel: model })
  const first = loadBundle(root).concepts.size

  fs.writeFileSync(file, DOC + '\n## 第三段\n\n这一段是新加的。第三条结论在这里。\n', 'utf8')
  const callsBefore = model.calls()
  const r2 = await ingestDocument({ root, input: file, callModel: model })
  assert.ok(model.calls() > callsBefore)
  assert.equal(r2.skipped, false)
  // 老的两条是近似重复，不该再写一遍
  assert.ok(r2.duplicates >= 2)
  assert.ok(loadBundle(root).concepts.size >= first)
})

test('引用对不上原文：不落盘，但记录失败原因', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  const r = await ingestDocument({ root, input: file, callModel: fakeModel({ badQuote: true }) })
  assert.equal(r.written.length, 0)
  assert.ok(r.failures.length > 0)
  assert.match(r.failures[0].code, /E_QUOTE/)
})

test('--export：文件复制进 assets/，出处变成包内路径', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  const r = await ingestDocument({ root, input: file, callModel: fakeModel(), exportAsset: true })
  assert.equal(r.resource, '/assets/note.md')
  assert.ok(fs.existsSync(path.join(root, 'assets', 'note.md')))
  const { concepts } = loadBundle(root)
  const meta = [...concepts.values()][0].meta
  assert.equal(meta.sources[0].resource, '/assets/note.md')
})

test('网址来源：抓取 + 去标签 + 出处是 URL', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const fetchImpl = async () => new Response('<html><body><h1>远程文档</h1><p>远程文档里的第一句结论，长度够用。</p></body></html>', {
    status: 200,
    headers: { 'content-type': 'text/html' },
  })
  const r = await ingestDocument({ root, input: 'https://example.com/doc', callModel: fakeModel(), fetchImpl })
  assert.equal(r.skipped, false)
  assert.equal(r.resource, 'https://example.com/doc')
  const { concepts } = loadBundle(root)
  const meta = [...concepts.values()][0].meta
  assert.equal(meta.sources[0].resource, 'https://example.com/doc')
})

test('抓取失败给清楚的错，不静默', async () => {
  const dir = tmpRoot()
  const fetchImpl = async () => new Response('nope', { status: 404 })
  await assert.rejects(
    () => ingestDocument({ root: path.join(dir, 'okf'), input: 'https://example.com/x', callModel: fakeModel(), fetchImpl }),
    /抓取失败：HTTP 404/,
  )
})

test('状态记在包外', async () => {
  const dir = tmpRoot()
  const root = path.join(dir, 'okf')
  const file = writeDoc(dir, 'note.md', DOC)
  await ingestDocument({ root, input: file, callModel: fakeModel() })
  const state = readIngestState(root)
  assert.equal(Object.keys(state.sources).length, 1)
  assert.ok(fs.existsSync(path.join(dir, '.scribe', 'okf', 'ingest.json')))
  assert.ok(!fs.existsSync(path.join(root, '.scribe')))
})

test('交付前那道尺子：只引用过不了 deliver，--export 之后 0 发现', async () => {
  const mk = async (exportAsset) => {
    const dir = tmpRoot()
    const root = path.join(dir, 'okf')
    const file = writeDoc(dir, 'note.md', DOC)
    await ingestDocument({ root, input: file, callModel: fakeModel(), exportAsset })
    return lintDir(root, { profile: 'deliver' }).findings ?? []
  }
  const referenced = await mk(false)
  assert.ok(referenced.some((f) => f.code === 'E_SOURCE_MISSING'))
  const exported = await mk(true)
  assert.deepEqual(exported, [])
})
