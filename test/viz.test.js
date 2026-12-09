import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildGraph, renderHtml, linksOf, safeJson, createVizRegistry, writeVizHtml } from '../src/viz.js'

function bundle(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-'))
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content, 'utf8')
  }
  return root
}

const CONCEPT = (type, extra = '', body = '正文。') =>
  `---\ntype: ${type}\ntitle: ${type} 的标题\ndescription: 一句话${extra}\n---\n\n${body}\n`

test('只有带 type 的 .md 是概念，index/log 不参与', () => {
  const root = bundle({
    'index.md': '# 包\n\n* [A](a/x.md)\n',
    'log.md': '## 2026-12-01\n- 建立\n',
    'a/x.md': CONCEPT('Metric'),
    'a/no-type.md': '---\ntitle: 没有 type\n---\n\n不是概念。\n',
    'a/plain.md': '没有 frontmatter。\n',
    '.hidden/y.md': CONCEPT('Metric'),
    'a/readme.txt': 'asset',
  })
  const g = buildGraph(root)
  assert.deepEqual(g.nodes.map((n) => n.data.id), ['a/x'])
})

test('正文链接按 OKF 路径规则解析：相对本文件，/ 开头从包根算', () => {
  assert.deepEqual(linksOf('看 [B](../b/y.md) 和 [C](/c/z.md#节)', 'a/x'), ['b/y', 'c/z'])
  assert.deepEqual(linksOf('[自](x.md)', 'a/x'), [])
  assert.deepEqual(linksOf('[外](https://example.com/a.md)', 'a/x'), [])
  // 跑出包根的相对路径不连：它指向的不是包里的概念
  assert.deepEqual(linksOf('[上](../../out.md)', 'a/x'), [])
})

test('边只连到真实存在的概念，缺文件不画箭头', () => {
  const root = bundle({
    'a.md': CONCEPT('Metric', '', '见 [B](b.md) 与 [缺](missing.md)'),
    'b.md': CONCEPT('Policy'),
  })
  const g = buildGraph(root)
  assert.equal(g.nodes.length, 2)
  assert.deepEqual(g.edges.map((e) => [e.data.source, e.data.target]), [['a', 'b']])
})

test('同一对概念之间只画一条边', () => {
  const root = bundle({
    'a.md': CONCEPT('Metric', '', '[B](b.md) 又一次 [B](b.md)'),
    'b.md': CONCEPT('Policy'),
  })
  assert.equal(buildGraph(root).edges.length, 1)
})

test('stale_after 到期就是过期；解析不了也当过期', () => {
  const root = bundle({
    'old.md': CONCEPT('Metric', '\nstale_after: "2020-01-01T00:00:00Z"'),
    'bad.md': CONCEPT('Metric', '\nstale_after: 不知道'),
    'new.md': CONCEPT('Metric', '\nstale_after: "2999-01-01T00:00:00Z"'),
  })
  const byId = Object.fromEntries(buildGraph(root).nodes.map((n) => [n.data.id, n.data]))
  assert.equal(byId.old.stale, true)
  assert.equal(byId.bad.stale, true)
  assert.equal(byId.new.stale, false)
})

test('信任层照 §5 算：只有不早于 generated.at 的人确认才算数', () => {
  const verified = (by, at) => `\nverified:\n  - by: "${by}"\n    at: "${at}"`
  const root = bundle({
    'human.md': CONCEPT('Metric', `\ngenerated:\n  by: "dsh-scribe/0.6.0"\n  at: "2026-12-01T00:00:00Z"${verified('human:owner', '2026-12-02T00:00:00Z')}`),
    'stale-verify.md': CONCEPT('Metric', `\ngenerated:\n  by: "dsh-scribe/0.6.0"\n  at: "2026-12-05T00:00:00Z"${verified('human:owner', '2026-12-02T00:00:00Z')}`),
    'machine.md': CONCEPT('Metric', `\ngenerated:\n  by: "process:ci"\n  at: "2026-12-01T00:00:00Z"${verified('process:ci', '2026-12-02T00:00:00Z')}`),
    'none.md': CONCEPT('Metric'),
  })
  const tier = Object.fromEntries(buildGraph(root).nodes.map((n) => [n.data.id, n.data.trust_tier]))
  assert.equal(tier.human, 'human-reviewed')
  assert.equal(tier['stale-verify'], 'unverified')
  assert.equal(tier.machine, 'machine-confirmed')
  assert.equal(tier.none, 'unverified')
})

test('渲染出来的页面自包含：不带 CDN，脚本库在里面', () => {
  const root = bundle({ 'a.md': CONCEPT('Metric') })
  const html = renderHtml(buildGraph(root), 'demo')
  assert.doesNotMatch(html, /cdn\.jsdelivr|cdn\./)
  // 只剩 marked：关系图（cytoscape）已经去掉了，树是 SVG 自己画的
  assert.doesNotMatch(html, /cytoscape/i)
  assert.match(html, /OKFTree = \{ buildRings/)
  assert.match(html, /window\.BUNDLE = /)
  // 打开就能看：图数据和样式都在同一个文件里
  assert.match(html, /<style>/)
  assert.match(html, /"a"/)
})

test('正文里的 </script> 截不断脚本', () => {
  const root = bundle({ 'a.md': CONCEPT('Metric', '', '正常 </script><script>alert(1)</script> 结尾') })
  const html = renderHtml(buildGraph(root), 'demo')
  assert.equal(html.match(/<\/script>/g).length, html.match(/<script>/g).length)
  assert.doesNotMatch(html, /<\/script><script>alert/)
})

test('safeJson 转义 < 和行分隔符', () => {
  assert.equal(safeJson({ a: '</script>' }), '{"a":"\\u003c/script>"}')
  assert.equal(safeJson({ a: '\u2028' }), '{"a":"\\u2028"}')
})

test('内联的脚本原样进去，不会被 replace 当成替换模式', () => {
  // 用字符串当替换值会把 `$&`、`$'` 换成匹配到的内容，源码就被改掉了
  assert.match(safeJson({ a: "$& $' $` $$" }), /\$&/)
  const html = renderHtml({ nodes: [], edges: [], bodies: {}, types: [], palette: {} }, 'x')
  // 树和 Markdown 两段源码都要完整出现在页面里（各自取一句独有的串）
  assert.match(html, /root\.OKFTree = \{ buildRings, TAU \}/)
  assert.match(html, /root\.SafeMarkdown = \{ render, rendererFor, safeHref, escapeHtml \}/)
})

test('登记表只认登记过的目录，URL 里的 .. 拼不进去', () => {
  const reg = createVizRegistry()
  const root = bundle({ 'a.md': CONCEPT('Metric') })
  const key = reg.register(root)
  assert.match(key, /^[0-9a-f]{12}$/)
  assert.equal(reg.get(key), path.resolve(root))
  assert.equal(reg.get('../etc'), null)
  assert.equal(reg.get(''), null)
  assert.equal(reg.get('0'.repeat(12)), null)
})

test('writeVizHtml 默认写到本地状态目录，不污染要交付的包', () => {
  const root = bundle({ 'a.md': CONCEPT('Metric') })
  const r = writeVizHtml({ root })
  assert.equal(r.concepts, 1)
  assert.equal(r.path, path.join(root, '.scribe', 'viz.html'))
  assert.ok(r.bytes > 1000)
  assert.ok(fs.existsSync(r.path))
})
