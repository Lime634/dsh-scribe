// 包的文件层：读、写、序列化 frontmatter、重建索引、追加日志。
// 所有写入都是"临时文件 + rename"：写到一半崩掉，包也不会变成半个。

import fs from 'node:fs'
import path from 'node:path'
import { splitDocument, parseTimestamp } from './text.js'
import { parseYaml } from './yaml.js'

const FIELD_ORDER = [
  'type', 'title', 'description', 'status', 'superseded_by',
  'generated', 'verified', 'stale_after', 'sources',
]

const GROUP_LABEL = {
  preferences: '偏好',
  constraints: '约束',
  decisions: '决定',
  procedures: '做法',
  facts: '事实',
  notes: '笔记',
  projects: '项目',
  cases: '案例',
  blueprints: '蓝图',
}

function needsQuote(v) {
  if (v === '') return true
  // §4.1：看起来像数字/布尔的必须加引号，否则 okf_version: 0.3 会被读成浮点数
  if (/^(?:[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|\.inf|\.nan|true|false|null|~)$/i.test(v)) return true
  // 含冒号的值一律加引号，除非它是真正的 URL（human:owner 不加引号在 flow 里容易歧义）
  if (v.includes(':')) return !/^[a-z][a-z0-9+.-]*:\/\//i.test(v)
  if (/[#\[\]{},]/.test(v)) return true
  if (/^[-?:,\[\]{}#&*!|>'"%@`]/.test(v)) return true
  if (v.trim() !== v) return true
  return false
}

// §6：链接目标和路径字段里，空格与保留字符必须百分号编码。
// 但 OKF 的首要目标是"人能直接 cat 读"，所以中日韩等字母/数字保持原样（IRI 写法）：
// 我们的文件名本来就是中文，全编码会让索引变成一串 %E6%94%BE，谁也不想读。
const SAFE_CH = /[\p{L}\p{N}._~\-]/u
// encodeURIComponent 不会转义 !'()*，而括号会截断 Markdown 链接目标，所以手动转
const pct = (ch) =>
  [...new TextEncoder().encode(ch)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`).join('')

export function encodePath(rel) {
  return String(rel)
    .split('/')
    .map((seg) => [...seg].map((ch) => (SAFE_CH.test(ch) ? ch : pct(ch))).join(''))
    .join('/')
}

export function decodePath(value) {
  try {
    return decodeURIComponent(String(value))
  } catch {
    return String(value)
  }
}

function scalar(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  const s = String(v)
  return needsQuote(s) ? `"${s.replace(/"/g, '\\"')}"` : s
}

// 嵌套必须递归：案例的 parts[].implements 是"数组里套对象"，以前这里只调 scalar，
// 写出来就是实现件全变成字符串 "[object Object]"——确认一次，件层信息就永久丢了
// （validateCase 对 implements 只看 Array，丢了也不报错，所以静默损坏）。
function flow(v) {
  if (v == null) return 'null'
  if (Array.isArray(v)) return `[ ${v.map(flow).join(', ')} ]`
  if (typeof v === 'object') return flowMap(v)
  return scalar(v)
}

function flowKey(k) {
  const s = String(k)
  return /^[A-Za-z_][\w.-]*$/.test(s) ? s : `"${s.replace(/"/g, '\\"')}"`
}

function flowMap(obj) {
  const body = Object.entries(obj)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${flowKey(k)}: ${flow(v)}`)
    .join(', ')
  return `{ ${body} }`
}

export function serializeFrontmatter(meta) {
  const keys = [...FIELD_ORDER.filter((k) => k in meta), ...Object.keys(meta).filter((k) => !FIELD_ORDER.includes(k))]
  const lines = []
  for (const key of keys) {
    const v = meta[key]
    if (v == null) continue
    if (Array.isArray(v) && v.length === 0) continue
    lines.push(`${key}: ${flow(v)}`)
  }
  return `---\n${lines.join('\n')}\n---\n`
}

export function serializeConcept(meta, body) {
  return serializeFrontmatter(meta) + '\n' + String(body ?? '').replace(/^\n+/, '').trimEnd() + '\n'
}

export function writeAtomic(file, content) {
  const tmp = `${file}.tmp-${process.pid}`
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(tmp, content)
  fs.renameSync(tmp, file)
}

function walk(dir, base = '') {
  const out = []
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${d.name}` : d.name
    const full = path.join(dir, d.name)
    if (d.isDirectory()) {
      if (d.name === '.git' || d.name === 'node_modules' || d.name === '.scribe') continue
      out.push(...walk(full, rel))
    } else if (d.name.endsWith('.md')) {
      out.push({ rel, full })
    }
  }
  return out
}

// 读出包里所有 concept（有 frontmatter 且带 type 的 .md）
export function loadBundle(root) {
  const concepts = new Map()
  const raw = new Map()
  if (!fs.existsSync(root)) return { concepts, raw }
  for (const { rel, full } of walk(root)) {
    const content = fs.readFileSync(full, 'utf8')
    raw.set(rel, content)
    const { frontmatter, body, hasFrontmatter } = splitDocument(content)
    if (!hasFrontmatter) continue
    let meta
    try {
      meta = parseYaml(frontmatter)
    } catch {
      continue
    }
    if (!meta?.type) continue
    concepts.set(rel, { meta, body })
  }
  return { concepts, raw }
}

const TRUST_LABEL = { 'human-reviewed': '人确认', 'machine-confirmed': '机器确认', unverified: '未核实' }
// 索引里直接标出可信层：否则 /scribe verify 之后，读者得逐条打开文件才知道谁确认过。
const TRUST_SUFFIX = {
  'human-reviewed': '（人已确认）',
  'machine-confirmed': '（机器确认）',
  unverified: '（未核实）',
}

function tierOf(meta) {
  const gen = parseTimestamp(String(meta?.generated?.at ?? ''))
  const cur = (Array.isArray(meta?.verified) ? meta.verified : []).filter((v) => {
    const at = parseTimestamp(String(v?.at ?? ''))
    return at && gen && at.getTime() >= gen.getTime()
  })
  if (cur.some((v) => String(v.by ?? '').startsWith('human:'))) return 'human-reviewed'
  if (cur.length) return 'machine-confirmed'
  return 'unverified'
}

// 一个概念在索引里占的那一行。relOverride 给子目录索引用（相对子目录的路径）。
function indexEntry(rel, fm, body) {
  return {
    rel,
    title: String(fm.title ?? path.posix.basename(rel, '.md')),
    desc: String(fm.description ?? firstLine(body)),
    status: String(fm.status ?? 'stable'),
    tier: tierOf(fm),
  }
}

function byRel(a, b) {
  return a.rel < b.rel ? -1 : 1
}

function entryLine(e, relOverride) {
  const rel = relOverride ?? e.rel
  const suffix = e.status === 'deprecated' ? '（已弃用）' : TRUST_SUFFIX[e.tier] ?? ''
  return `* [${e.title}](${encodePath(rel)}) - ${e.desc}${suffix}\n`
}

// 一层目录的可信度摘要：不用点进去就知道有几条、几条被人确认过。
function summarize(entries) {
  const live = entries.filter((e) => e.status !== 'deprecated')
  const human = live.filter((e) => e.tier === 'human-reviewed').length
  const machine = live.filter((e) => e.tier === 'machine-confirmed').length
  const parts = [`${live.length} 条`]
  if (human) parts.push(`人确认 ${human}`)
  if (machine) parts.push(`机器确认 ${machine}`)
  if (live.length - human - machine) parts.push(`未核实 ${live.length - human - machine}`)
  if (entries.length > live.length) parts.push(`已弃用 ${entries.length - live.length}`)
  return parts.join(' · ')
}

// 每个目录自己的索引。形状照 acme_retail 的 tables/index.md：H1 标题 + 条目列表。
// 目录索引不是概念（没有 type），所以不写 frontmatter。
export function buildDirIndexes(concepts) {
  const groups = new Map()
  for (const [rel, { meta, body }] of concepts) {
    const dir = path.posix.dirname(rel)
    if (dir === '.' || dir === '') continue
    if (!groups.has(dir)) groups.set(dir, [])
    groups.get(dir).push(indexEntry(rel, meta, body))
  }
  const out = []
  for (const [dir, entries] of groups) {
    let md = `# ${GROUP_LABEL[dir] ?? dir}\n\n`
    for (const e of entries.sort(byRel)) md += entryLine(e, e.rel.slice(dir.length + 1))
    out.push({ dir, rel: `${dir}/index.md`, content: md })
  }
  return out
}

// 重建根索引：只列子目录和弃用项，条目明细在各目录自己的 index.md 里（同 acme_retail）。
export function buildIndex({ concepts, meta = {} }) {
  const groups = new Map()
  const top = []
  const retired = []
  for (const [rel, { meta: fm, body }] of concepts) {
    const entry = indexEntry(rel, fm, body)
    if (entry.status === 'deprecated') retired.push(entry)
    const dir = path.posix.dirname(rel)
    if (dir === '.' || dir === '') top.push(entry)
    else {
      const key = dir.split('/')[0]
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(entry)
    }
  }

  // §8.1：包根 index.md 的 frontmatter 由调用方保留，这里只补默认值
  const front = {
    okf_version: '0.3',
    title: '知识包',
    description: 'dsh-scribe 从会话里沉淀的、agent 与专家可复用的知识。',
    license: 'CC-BY-4.0',
    ...meta,
  }

  // §8：正文按小节分组，每组标题下一个条目一行。标题用 H1，和规范示例一致。
  let md = serializeFrontmatter(front)
  const live = top.filter((e) => e.status !== 'deprecated')
  if (live.length) {
    md += '\n# 概念\n'
    for (const e of live.sort(byRel)) md += entryLine(e)
  }
  if (groups.size) {
    md += '\n# 子目录\n'
    for (const key of [...groups.keys()].sort()) {
      md += `* [${GROUP_LABEL[key] ?? key}](${encodePath(`${key}/index.md`)}) - ${summarize(groups.get(key))}\n`
    }
  }
  if (!live.length && !groups.size) md += '\n（还没有概念。）\n'
  if (retired.length) {
    md += '\n# 已弃用\n'
    for (const e of retired.sort(byRel)) md += entryLine(e)
  }
  return md
}

// 重建包根索引：保留原有 frontmatter（§8.1 要求 MUST 保留，含扩展键）。
export function rebuildIndex(root) {
  const { concepts } = loadBundle(root)
  const p = path.join(root, 'index.md')
  let prev = {}
  if (fs.existsSync(p)) {
    const { frontmatter, hasFrontmatter } = splitDocument(fs.readFileSync(p, 'utf8'))
    if (hasFrontmatter) {
      try {
        const parsed = parseYaml(frontmatter)
        if (parsed && typeof parsed === 'object') prev = parsed
      } catch {
        prev = {}
      }
    }
  }
  writeAtomic(p, buildIndex({ concepts, meta: prev }))
  for (const d of buildDirIndexes(concepts)) writeAtomic(path.join(root, d.dir, 'index.md'), d.content)
  return 'index.md'
}

function firstLine(body) {
  const line = String(body ?? '')
    .split('\n')
    .map((s) => s.trim())
    .find((s) => s && !s.startsWith('#') && !s.startsWith('>'))
  return (line ?? '').slice(0, 60)
}

// 日志：最新在上；同一天就追加到今天那节的开头
export function appendLog(existing, today, lines) {
  const head = '## ' + today
  const body = String(existing ?? '').trim()
  if (!body) return `${head}\n${lines.map((l) => `- ${l}`).join('\n')}\n`
  const idx = body.indexOf(head)
  if (idx === 0) {
    const rest = body.slice(head.length).replace(/^\n/, '')
    return `${head}\n${lines.map((l) => `- ${l}`).join('\n')}\n${rest}`.replace(/\n{3,}/g, '\n\n')
  }
  return `${head}\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${body}`.replace(/\n{3,}/g, '\n\n')
}

export { tierOf, TRUST_LABEL }
