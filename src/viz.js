// 把 OKF 包渲染成一个自包含的 HTML 图。
//
// 结构照抄官方 reference_agent 的 visualize（图 + 详情面板 + 反向链接 + 搜索），
// 改了三处：
//   1. Cytoscape.js 和 marked 打进文件里，不走 CDN —— 这台机器访问不了 jsdelivr，
//      而且"自包含、能离线打开、能直接发给别人"才是这个文件的意义；
//   2. 数据用 JSON.stringify 后把 `<` 转义成 \u003c，否则正文里一句 </script>
//      就能把脚本截断（官方 Python 版没有这个处理）；
//   3. 正文不交给 marked 直接 parse：viewer/markdown.js 换掉了它的 renderer，
//      原始 HTML 当文字、链接只认协议白名单。别人发来的包是外部输入，不能当可信。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { splitDocument, parseTimestamp } from './text.js'
import { parseYaml } from './yaml.js'
import { tierOf } from './bundle.js'

const INDEX_NAME = 'index.md'
const LOG_NAME = 'log.md'
// 和 lint 的 E_INDEX_LINK 解析同一套：相对本文件，或以 / 开头从包根算
const LINK_RE = /\]\(([^)\s]+\.md)(?:#[^)\s]*)?\)/g

const KNOWN_COLORS = {
  'BigQuery Dataset': '#8b5cf6',
  'BigQuery Table': '#3b82f6',
  Reference: '#10b981',
  Metric: '#f59e0b',
  Table: '#3b82f6',
  Dataset: '#8b5cf6',
  Policy: '#ef4444',
  Playbook: '#14b8a6',
  Concept: '#0ea5e9',
  // 我们自己产出的五种概念。以前没写进来，走的是哈希色，而哈希色用的
  // `hsl(176 62% 52%)` 是 CSS Color 4 的空格写法——cytoscape 的颜色解析器
  // 只认逗号写法，解析失败就退回默认灰，于是整张图没有颜色。
  Fact: '#0ea5e9',
  Procedure: '#14b8a6',
  Constraint: '#ef4444',
  Decision: '#8b5cf6',
  Preference: '#db2777',
  Note: '#94a3b8',
  Project: '#0d9488',
}

// HSL → #rrggbb。交给 cytoscape 的一律是十六进制：它的解析器不认空格写法的 hsl()。
function hslToHex(h, s, l) {
  const sat = s / 100
  const lig = l / 100
  const k = (n) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const to = (x) => Math.round(x * 255).toString(16).padStart(2, '0')
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`
}

function colorFor(type) {
  const known = KNOWN_COLORS[type]
  if (known) return known
  // 未知类型也要有稳定的颜色：同一个类型在任何一次渲染里颜色一样，
  // 这样两次打开的图能对得上。
  let h = 0
  for (const ch of String(type)) h = (h * 31 + ch.codePointAt(0)) % 360
  return hslToHex(h, 62, 52)
}

function walkMarkdown(root, base = '', out = []) {
  for (const d of fs.readdirSync(path.join(root, base), { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue // §3.2.4：点文件不属于包
    if (d.name === 'node_modules') continue
    const rel = base ? `${base}/${d.name}` : d.name
    if (d.isDirectory()) walkMarkdown(root, rel, out)
    else if (d.name.endsWith('.md')) out.push(rel)
  }
  return out
}

// 正文里的链接 → 概念 id。目标以 / 开头从包根算，否则相对本文件。
export function linksOf(body, conceptId) {
  const dir = conceptId.includes('/') ? conceptId.slice(0, conceptId.lastIndexOf('/')) : ''
  const found = []
  const seen = new Set()
  for (const m of String(body).matchAll(LINK_RE)) {
    let target = m[1]
    try {
      target = decodeURIComponent(target)
    } catch {
      continue
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    const parts = target.startsWith('/') ? [] : dir.split('/').filter(Boolean)
    let escaped = false
    for (const seg of target.split('/')) {
      if (seg === '' || seg === '.') continue
      if (seg === '..') {
        if (!parts.length) {
          escaped = true
          break
        }
        parts.pop()
      } else parts.push(seg)
    }
    if (escaped) continue
    const id = parts.join('/').replace(/\.md$/, '')
    if (!id || id === conceptId || seen.has(id)) continue
    seen.add(id)
    found.push(id)
  }
  return found
}

function isStale(meta, now) {
  const after = String(meta?.stale_after ?? '').trim()
  if (!after) return false
  const at = parseTimestamp(after)
  if (!at) return true // 解析不了就当过期：宁可让人多看一眼
  return now.getTime() >= at.getTime()
}

/**
 * 读一个包，产出渲染器要的图数据。
 * 只有"有 frontmatter 且 type 非空"的 .md 才是概念（§3.1）；
 * index.md / log.md 不参与，它们不是节点。
 */
export function buildGraph(root, { now = new Date() } = {}) {
  const concepts = []
  for (const rel of walkMarkdown(root).sort()) {
    const name = rel.slice(rel.lastIndexOf('/') + 1)
    if (name === INDEX_NAME || name === LOG_NAME) continue
    const content = fs.readFileSync(path.join(root, rel), 'utf8')
    const { frontmatter, body, hasFrontmatter } = splitDocument(content)
    if (!hasFrontmatter) continue
    let meta
    try {
      meta = parseYaml(frontmatter)
    } catch {
      continue
    }
    if (!meta || typeof meta !== 'object' || !meta.type) continue
    const id = rel.replace(/\.md$/, '')
    const tags = Array.isArray(meta.tags) ? meta.tags.map(String) : meta.tags ? [String(meta.tags)] : []
    const verified = Array.isArray(meta.verified) ? meta.verified : meta.verified ? [meta.verified] : []
    const sources = Array.isArray(meta.sources) ? meta.sources : meta.sources ? [meta.sources] : []
    concepts.push({
      id,
      type: String(meta.type),
      title: String(meta.title ?? id.slice(id.lastIndexOf('/') + 1)),
      description: String(meta.description ?? ''),
      resource: String(meta.resource ?? ''),
      tags,
      body,
      status: String(meta.status ?? 'stable'),
      generated: meta.generated && typeof meta.generated === 'object' ? meta.generated : {},
      verified: verified.filter((v) => v && typeof v === 'object'),
      stale_after: String(meta.stale_after ?? ''),
      sources: sources.filter((s) => s && typeof s === 'object'),
      trust_tier: tierOf(meta),
      stale: isStale(meta, now),
      links_to: linksOf(body, id),
    })
  }

  const ids = new Set(concepts.map((c) => c.id))
  const nodes = concepts.map((c) => ({
    data: {
      id: c.id,
      label: c.title || c.id,
      type: c.type,
      description: c.description,
      resource: c.resource,
      tags: c.tags,
      status: c.status,
      generated: c.generated,
      verified: c.verified,
      stale_after: c.stale_after,
      sources: c.sources,
      trust_tier: c.trust_tier,
      stale: c.stale,
      color: colorFor(c.type),
      // 直径 6–12：881 个节点时，30–90px 的圆会糊成一团色块。
      // 大小只用来区分"长条目"和"短条目"，不再承担别的意思。
      size: 6 + Math.min(6, Math.floor(c.body.length / 400)),
    },
  }))

  const edges = []
  const seen = new Set()
  for (const c of concepts) {
    for (const target of c.links_to) {
      // 只连到真实存在的概念：指向缺失文件的链接是"缺的知识"，
      // 不该在图上画成一个通往虚无的箭头。
      if (!ids.has(target) || target === c.id) continue
      const key = `${c.id}\u0000${target}`
      if (seen.has(key)) continue
      seen.add(key)
      edges.push({ data: { id: `${c.id}__${target}`, source: c.id, target } })
    }
  }

  const bodies = {}
  for (const c of concepts) bodies[c.id] = c.body

  return {
    nodes,
    edges,
    bodies,
    types: [...new Set(concepts.map((c) => c.type))].sort(),
    palette: KNOWN_COLORS,
  }
}

// 图数据进 HTML 的唯一通道。JSON 里 `<` 只可能出现在字符串里，
// 全部转成 \u003c 之后，正文写什么都截不断脚本标签。
export function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

let assets = null
function loadAssets(dir) {
  if (assets) return assets
  const read = (p) => fs.readFileSync(p, 'utf8')
  assets = {
    template: read(path.join(dir, 'viz.template.html')),
    css: read(path.join(dir, 'viz.css')),
    js: read(path.join(dir, 'viz.js')),
    markdown: read(path.join(dir, 'markdown.js')),
    // 只剩 marked：关系图已经去掉（881 个概念、出度最多 2，力导向拉不出层次），
    // 页面从 1.5MB 降到 200KB 上下。
    vendor: read(path.join(dir, 'vendor', 'marked.min.js')),
    tree: read(path.join(dir, 'tree.js')),
    tokens: read(path.join(dir, 'tokens.css')),
  }
  return assets
}

/** viewer 目录（viz.css / viz.js / vendor/ 所在），按本文件定位，不依赖 cwd。 */
export function viewerDir() {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'viewer')
}

export function renderHtml(graph, name, { viewer = viewerDir() } = {}) {
  const a = loadAssets(viewer)
  // 用函数做替换：这些代码里有 `$&`、`$'` 一类的序列，
  // 当成替换字符串传进去会被 String.replace 解释成"匹配到的内容"，整段源码悄悄错位。
  const fill = (text) => () => text
  return a.template
    .replace('/*__TOKENS__*/', fill(a.tokens))
    .replace('/*__VIZ_CSS__*/', fill(a.css))
    .replace('/*__MARKDOWN__*/', fill(a.markdown))
    .replace('/*__VIZ_JS__*/', fill(a.js))
    .replace('/*__VENDOR__*/', fill(a.vendor))
    .replace('/*__TREE__*/', fill(a.tree))
    .replace('__BUNDLE_NAME__', fill(safeJson(String(name))))
    .replace('__BUNDLE_DATA__', fill(safeJson(graph)))
}

/**
 * 写一个自包含的 viz.html 到磁盘。
 * 默认落在包外的本地状态目录，避免 500KB 的渲染产物混进要交付的包。
 */
export function writeVizHtml({ root, out, name, viewer } = {}) {
  const graph = buildGraph(root)
  const html = renderHtml(graph, name ?? path.basename(path.resolve(root)), { viewer })
  const target = out ?? path.join(root, '.scribe', 'viz.html')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, html, 'utf8')
  return {
    path: target,
    concepts: graph.nodes.length,
    edges: graph.edges.length,
    bytes: Buffer.byteLength(html, 'utf8'),
    html,
  }
}

/**
 * 允许浏览器打开的目录登记表。
 * 外部拿到的是 12 位哈希，不是路径：URL 里拼不出 ..，也读不到没登记过的目录。
 */
export function createVizRegistry() {
  const roots = new Map()
  return {
    register(dir) {
      const abs = path.resolve(dir)
      const key = crypto.createHash('sha1').update(abs).digest('hex').slice(0, 12)
      roots.set(key, abs)
      return key
    },
    get(key) {
      return roots.get(String(key)) ?? null
    },
    size() {
      return roots.size
    },
  }
}
