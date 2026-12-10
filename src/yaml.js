// 只解析 OKF frontmatter 需要的那一小撮 YAML。
// 故意不做通用解析器：遇到不认识的写法就抛错（fail closed），
// 而不是猜——猜错一个字段，可能把"程序写的"读成"人确认的"。
//
// 支持：标量（可带引号）、行内映射 {a: 1}、行内序列 [a, b]、块序列（- 开头）、嵌套映射。

export class YamlError extends Error {
  constructor(message, line) {
    super(line ? `${message}（第 ${line} 行）` : message)
    this.name = 'YamlError'
    this.line = line ?? null
  }
}

// 去掉行尾注释，但不碰引号里和 URL 里的 #
function stripComment(text) {
  let quote = null
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === quote && text[i - 1] !== '\\') quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd()
    }
  }
  return text.trimEnd()
}

function splitTopLevel(text, sep) {
  const parts = []
  let depth = 0
  let quote = null
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === quote && text[i - 1] !== '\\') quote = null
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '[' || ch === '{' || ch === '(') depth++
    else if (ch === ']' || ch === '}' || ch === ')') depth--
    else if (ch === sep && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

function unquote(s) {
  const t = s.trim()
  if (t.length >= 2 && ((t[0] === '"' && t.at(-1) === '"') || (t[0] === "'" && t.at(-1) === "'"))) {
    return t.slice(1, -1)
  }
  return t
}

export function parseScalar(raw) {
  const t = raw.trim()
  if (t === '') return null
  if (t === 'null' || t === '~') return null
  if (t === 'true') return true
  if (t === 'false') return false
  if (t.startsWith('[')) return parseFlowSequence(t)
  if (t.startsWith('{')) return parseFlowMapping(t)
  return unquote(t)
}

function parseFlowSequence(text) {
  if (!text.endsWith(']')) throw new YamlError('行内序列未闭合')
  const inner = text.slice(1, -1).trim()
  if (inner === '') return []
  return splitTopLevel(inner, ',').map((p) => parseScalar(p))
}

// 键名落在原型链上时，赋值会污染原型而不是写进这个映射。
// frontmatter 来自不受信任的包（社区包、下载下来的文档），一个 __proto__:
// 就能伪造 type/verified 这类信任字段，所以这里直接拒绝，按"解析失败"处理。
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function put(out, key, value, line) {
  if (UNSAFE_KEYS.has(String(key))) throw new YamlError(`不安全的键名：${key}`, line)
  out[key] = value
}

function parseFlowMapping(text) {
  if (!text.endsWith('}')) throw new YamlError('行内映射未闭合')
  const inner = text.slice(1, -1).trim()
  const out = {}
  if (inner === '') return out
  for (const pair of splitTopLevel(inner, ',')) {
    const idx = pair.indexOf(':')
    if (idx < 0) throw new YamlError(`行内映射缺少冒号：${pair.trim()}`)
    put(out, unquote(pair.slice(0, idx)), parseScalar(pair.slice(idx + 1)))
  }
  return out
}

// 把文本变成 {indent, text, line} 的序列，跳过空行与纯注释行
function toLines(text) {
  const out = []
  const raw = text.split(/\r?\n/)
  for (let i = 0; i < raw.length; i++) {
    const withoutComment = stripComment(raw[i])
    if (withoutComment.trim() === '') continue
    const indent = withoutComment.length - withoutComment.trimStart().length
    out.push({ indent, text: withoutComment.trim(), line: i + 1 })
  }
  return out
}

function parseBlock(lines, start, indent) {
  const first = lines[start]
  if (first.text.startsWith('- ')) return parseSequence(lines, start, indent)
  return parseMapping(lines, start, indent)
}

function parseSequence(lines, start, indent) {
  const out = []
  let i = start
  while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith('- ')) {
    const rest = lines[i].text.slice(2).trim()
    if (rest === '') {
      // "- " 后面直接换行：把更深缩进的块当成这一项
      const child = lines[i + 1]
      if (!child || child.indent <= indent) throw new YamlError('序列项为空', lines[i].line)
      const [value, next] = parseBlock(lines, i + 1, child.indent)
      out.push(value)
      i = next
      continue
    }
    if (/^[^:]+:/.test(rest) && !rest.startsWith('"') && !rest.startsWith("'") && !rest.startsWith('{')) {
      // "- k: v" —— 一个映射项，后续同缩进的 k2: v2 属于同一项
      const itemIndent = indent + 2
      const sub = [{ indent: itemIndent, text: rest, line: lines[i].line }]
      i++
      // 这一项后面可能还跟着更深缩进的子块（例如 implements: 下面再挂一层序列），
      // 一律收进来交给 parseMapping 递归，遇到同级或更浅的缩进才收手。
      while (i < lines.length && lines[i].indent > indent) {
        sub.push(lines[i])
        i++
      }
      const [value] = parseMapping(sub, 0, itemIndent)
      out.push(value)
      continue
    }
    out.push(parseScalar(rest))
    i++
  }
  return [out, i]
}

function parseMapping(lines, start, indent) {
  const out = {}
  let i = start
  while (i < lines.length && lines[i].indent === indent) {
    const { text, line } = lines[i]
    if (text.startsWith('- ')) break
    const idx = text.indexOf(':')
    if (idx < 0) throw new YamlError(`缺少冒号：${text}`, line)
    const key = unquote(text.slice(0, idx))
    const rest = text.slice(idx + 1).trim()
    if (rest !== '') {
      put(out, key, parseScalar(rest), line)
      i++
      continue
    }
    const child = lines[i + 1]
    if (!child || child.indent <= indent) {
      put(out, key, null, line)
      i++
      continue
    }
    const [value, next] = parseBlock(lines, i + 1, child.indent)
    put(out, key, value, line)
    i = next
  }
  return [out, i]
}

// 对外入口：解析一段 frontmatter 文本，返回普通对象
export function parseYaml(text) {
  const lines = toLines(String(text ?? ''))
  if (lines.length === 0) return {}
  const baseIndent = lines[0].indent
  const [value, next] = parseBlock(lines, 0, baseIndent)
  if (next !== lines.length) {
    throw new YamlError(`多余的缩进或内容：${lines[next].text}`, lines[next].line)
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new YamlError('frontmatter 必须是一个映射')
  }
  return value
}
