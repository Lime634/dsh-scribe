// 三张表的解析。只认"| 列 | 列 |"这种写法，不做通用 Markdown 解析：
// 表在文件里是给人读的正文，解析只是为了校验与导出，写坏了应当报错而不是猜。
//
// 为什么不用 YAML 数组：蓝图的正文必须人能一眼扫完骨架、分叉、边界；
// 三张表是这份文件"可读"的全部理由（见 docs/blueprint-layer.md §4.3）。

export class TableError extends Error {
  constructor(message, line) {
    super(line ? `${message}（正文第 ${line} 行）` : message)
    this.name = 'TableError'
    this.line = line ?? null
  }
}

// 小节标题 → 表。只认二级标题，"## 槽（骨架）"与"## 槽"等价。
const SECTIONS = {
  槽: 'slots',
  取值: 'values',
  失败: 'failures',
  实现: 'impl',
}

export function splitSections(body) {
  const sections = new Map()
  let current = null
  const lines = String(body ?? '').split(/\r?\n/)
  lines.forEach((line, i) => {
    const m = line.match(/^##\s+(.+?)\s*$/)
    if (m) {
      const head = m[1].replace(/[（(].*$/, '').trim()
      current = SECTIONS[head] ?? null
      if (current) sections.set(current, [])
      return
    }
    if (current) sections.get(current).push({ text: line, line: i + 1 })
  })
  return sections
}

function cells(line) {
  const raw = line.trim()
  if (!raw.startsWith('|')) return null
  const inner = raw.replace(/^\|/, '').replace(/\|$/, '')
  return inner.split('|').map((c) => c.trim())
}

const SEPARATOR = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/

// 返回 { header, rows: [{ cells, line }] }；不是表就抛错，让调用方报"缺表"。
export function parseTable(lines) {
  const start = lines.findIndex((l) => l.text.trim().startsWith('|'))
  if (start < 0) throw new TableError('小节里没有表格')
  const header = cells(lines[start].text)
  if (!header) throw new TableError('表头无法解析', lines[start].line)
  const sep = lines[start + 1]
  if (!sep || !SEPARATOR.test(sep.text.trim())) throw new TableError('表头下缺分隔行', lines[start]?.line)
  const rows = []
  for (let i = start + 2; i < lines.length; i++) {
    const line = lines[i]
    if (!line.text.trim()) continue
    if (!line.text.trim().startsWith('|')) break
    const c = cells(line.text)
    if (!c) throw new TableError('表格行无法解析', line.line)
    // 列数不一致通常是多写了一个 |：宁可报错，不静默截断。
    if (c.length !== header.length) {
      throw new TableError(`列数 ${c.length} 与表头 ${header.length} 不符`, line.line)
    }
    rows.push({ cells: c, line: line.line })
  }
  return { header, rows }
}
