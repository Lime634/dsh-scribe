// 正文渲染的安全边界：别人发来一个包，你不该因为点开它而执行脚本或回连服务器。
// 这里不测"消毒器有多好"，测的是"正文里的 HTML 根本进不了 DOM"。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildGraph, renderHtml } from '../src/viz.js'

const viewer = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'viewer')

// 页面里是内联脚本，node 这边用同样的方式加载：不引第三方测试依赖，
// 测的就是真正打进 viz.html 的那份文件。
function loadInline(file, expression) {
  const src = fs.readFileSync(path.join(viewer, file), 'utf8')
  return new Function(`${src}\n;return ${expression}`)()
}

const marked = loadInline('vendor/marked.min.js', 'globalThis.marked')
const SafeMarkdown = loadInline('markdown.js', 'globalThis.SafeMarkdown')
const render = (md) => SafeMarkdown.render(marked, md)

test('正文里的 HTML 当文字，不变成元素', () => {
  const out = render('<img src=x onerror=alert(1)>')
  assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(out, /<img/)

  const svg = render('前文 <svg onload=alert(1)> 后文')
  assert.doesNotMatch(svg, /<svg/)
  assert.match(svg, /前文 &lt;svg onload=alert\(1\)&gt; 后文/)

  // 块级 HTML 走的是同一个 renderer
  assert.doesNotMatch(render('<div>\n\n块里的话\n\n</div>'), /<div>/)
})

test('合格的结构照常渲染：标题、列表、引用、代码、加粗', () => {
  assert.match(render('# 标题'), /<h1[^>]*>标题<\/h1>/)
  assert.match(render('- 一\n- 二'), /<li>一<\/li>/)
  assert.match(render('> 引用'), /<blockquote>/)
  assert.match(render('**粗**'), /<strong>粗<\/strong>/)
  // 代码里的 < 还是按代码显示，没有被当成标签
  assert.match(render('`a < b`'), /<code>a &lt; b<\/code>/)
})

test('链接只认协议白名单，不合格的只留文字', () => {
  assert.match(render('[ok](https://example.com/a)'), /href="https:\/\/example\.com\/a"/)
  assert.match(render('[mail](mailto:a@b.c)'), /href="mailto:a@b\.c"/)
  assert.match(render('[内部](/concept/b.md)'), /href="\/concept\/b\.md"/)

  for (const bad of [
    '[x](javascript:alert(1))',
    '[x](JavaScript:alert(1))',
    '[x](data:text/html,<script>alert(1)</script>)',
    '[x](vbscript:msgbox(1))',
    '[x](file:///etc/passwd)',
  ]) {
    const out = render(bad)
    assert.doesNotMatch(out, /<a /, `不该生成锚：${bad}`)
    assert.doesNotMatch(out, /javascript:|data:text|vbscript:|file:/i, `不该留下协议：${bad}`)
    assert.match(out, /<p>x<\/p>/, `文字要留着：${bad}`)
  }

  // 中间夹了制表符的 java\tscript: 在浏览器眼里就是 javascript:，
  // marked 连锚都不给它造——这里只要求结果里没有 href。
  const tabbed = render('[x](java\tscript:alert(1))')
  assert.doesNotMatch(tabbed, /href=/)
})

test('safeHref 拆掉空白和控制字符再判断', () => {
  assert.equal(SafeMarkdown.safeHref('java\nscript:alert(1)'), '')
  assert.equal(SafeMarkdown.safeHref('  javascript:alert(1)  '), '')
  assert.equal(SafeMarkdown.safeHref('https://example.com'), 'https://example.com')
  assert.equal(SafeMarkdown.safeHref('./a.md'), './a.md')
  assert.equal(SafeMarkdown.safeHref('#节'), '#节')
  assert.equal(SafeMarkdown.safeHref(''), '')
})

test('图片不加载，只留占位', () => {
  const out = render('![拓扑](https://tracker.example/p.gif)')
  assert.doesNotMatch(out, /<img|tracker\.example/)
  assert.match(out, /\[图\] 拓扑/)
})

test('引号也转义：属性值里塞不进第二个属性', () => {
  const out = render('<a href="x" onclick="alert(1)">点</a>')
  assert.doesNotMatch(out, /onclick="alert/)
  assert.match(out, /&lt;a href=&quot;x&quot; onclick=&quot;alert\(1\)&quot;&gt;/)
})

test('viz.html 带 CSP，而且渲染走 SafeMarkdown', () => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), 'viz-csp-'))
  fs.writeFileSync(path.join(root, 'a.md'), '---\ntype: Metric\ntitle: A\n---\n\n正文。\n', 'utf8')
  const html = renderHtml(buildGraph(root), 'demo')
  assert.match(html, /http-equiv="Content-Security-Policy"/)
  assert.match(html, /default-src 'none'/)
  assert.match(html, /img-src 'none'/)
  // 正文渲染只有这一条通道：页面里不该再出现直通 innerHTML 的 marked.parse
  assert.doesNotMatch(html, /marked\.parse\(/)
  assert.match(html, /SafeMarkdown\.render\(marked, body\)/)
})
