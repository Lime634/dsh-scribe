// 把项目产物导成业务方能直接打开的 Word / Excel。
//
// 为什么要这个：`PLAN.md`、`report.json`、`check.json` 是给开发者和 agent 看的；
// 业务方要的是"发过来能打开的文档"和"能贴进汇报的表格"。导出不是新事实，是**同一个
// 事实换一种呈现**——所以这里只做搬运和排版，不新增任何判断。
//
// 两种产物：
// - `<项目>/交付.xlsx`：一张「验收」表（槽 / 判据 / 状态 / 为什么 / 值 / 出处），
//   状态用三态符号。人一眼能看出哪几道门过了、哪几道还空着。
// - `<项目>/交付.docx`：目标、阶段、验收表、出处清单、还缺什么。

import fs from 'node:fs'
import path from 'node:path'
import { xlsx, docx } from './ooxml.js'

const STATE_LABEL = { pass: '✓ 通过', fail: '✗ 失败', unknown: '· 未定' }

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

// Markdown → docx 块。只认 PLAN.md 里真正会出现的几种：标题、表格、列表、段落。
// 代码围栏整段跳过——导出件是给人读的方案，不是把仓库贴进去。
export function markdownBlocks(text) {
  const lines = String(text ?? '').split('\n')
  const blocks = []
  let inFence = false
  let table = null
  const flushTable = () => {
    if (table) {
      blocks.push({ kind: 'table', head: table.head, rows: table.rows })
      table = null
    }
  }
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      flushTable()
      continue
    }
    if (inFence) continue
    if (!line.trim()) {
      flushTable()
      continue
    }
    const t = line.trim()
    if (/^\|/.test(t)) {
      // 表格：第二行是 |---| 分隔行，丢掉
      const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
      if (!table) table = { head: cells, rows: [] }
      else table.rows.push(cells)
      continue
    }
    flushTable()
    const h = t.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      blocks.push({ kind: h[1].length <= 2 ? 'heading' : 'sub', text: h[2] })
      continue
    }
    // 去掉行内 markdown 记号：导出件里不该出现 `**` 这种源码痕迹
    const plain = t
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/^[-*]\s+/, '· ')
      .replace(/^>\s*/, '')
    blocks.push({ text: plain })
  }
  flushTable()
  return blocks
}

// 项目目录 → 两个文件的内容。纯函数（不写盘），CLI/HTTP/测试都走它。
export function buildOffice({ dir, title }) {
  const project = readJson(path.join(dir, 'project.json')) ?? {}
  const report = readJson(path.join(dir, 'report.json')) ?? { slots: [] }
  const check = readJson(path.join(dir, 'check.json')) ?? null
  const planText = readText(path.join(dir, 'PLAN.md'))

  const bySlot = new Map((report.slots ?? []).map((s) => [String(s.slot ?? ''), s]))
  const results = Array.isArray(check?.results) ? check.results : []
  // 以验收结果为主轴：报告里有值但验收没跑过的槽也要列出来（那正是"还没验"）
  const slotNames = [...new Set([...results.map((r) => String(r.slot ?? '')), ...(report.slots ?? []).map((s) => String(s.slot ?? ''))])].filter(Boolean)

  const rows = slotNames.map((name) => {
    const r = results.find((x) => String(x.slot ?? '') === name)
    const slot = bySlot.get(name)
    const values = slot?.values ?? {}
    const valueText =
      Object.entries(values)
        .map(([k, v]) => `${k}=${typeof v === 'number' ? v : JSON.stringify(v)}`)
        .join('；') || '—'
    return {
      slot: name,
      criterion: String(r?.criterion ?? ''),
      state: String(r?.state ?? (slot ? 'unknown' : 'unknown')),
      why: String(r?.why ?? (slot ? '验收没跑过这一槽' : '报告里没有这一槽')),
      values: valueText,
      provenance: (slot?.provenance ?? []).join('；') || '—',
    }
  })

  const counts = { pass: 0, fail: 0, unknown: 0 }
  for (const r of rows) counts[r.state] = (counts[r.state] ?? 0) + 1

  const xlsxData = xlsx({
    sheet: '验收',
    columns: ['槽', '判据', '状态', '为什么', '报告里的值', '出处'],
    rows: rows.map((r) => [r.slot, r.criterion || '—', STATE_LABEL[r.state] ?? r.state, r.why, r.values, r.provenance]),
  })

  const name = String(title ?? project.name ?? path.basename(dir))
  const blocks = [
    { kind: 'sub', text: `阶段：${project.stage ?? '—'}　更新：${project.updatedAt ?? project.createdAt ?? '—'}` },
    { text: `验收：${counts.pass} 通过 · ${counts.fail} 失败 · ${counts.unknown} 未定` },
    { kind: 'heading', text: '验收' },
    {
      kind: 'table',
      head: ['槽', '判据', '状态', '为什么'],
      rows: rows.map((r) => [r.slot, r.criterion || '—', STATE_LABEL[r.state] ?? r.state, r.why]),
    },
  ]
  if (rows.some((r) => r.provenance !== '—')) {
    blocks.push({ kind: 'heading', text: '出处' })
    blocks.push({
      kind: 'table',
      head: ['槽', '报告里的值', '出处'],
      rows: rows.filter((r) => r.provenance !== '—').map((r) => [r.slot, r.values, r.provenance]),
    })
  }
  // 策划书原文照录：导出的文档要能脱离仓库单独读懂
  if (planText.trim()) {
    blocks.push({ kind: 'heading', text: '策划书' })
    blocks.push(...markdownBlocks(planText))
  }
  const docxData = docx({ title: name, blocks })

  return {
    name,
    counts,
    rows,
    files: [
      { file: '交付.xlsx', data: xlsxData, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      { file: '交付.docx', data: docxData, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    ],
  }
}

// 写盘版本：HTTP/CLI 用。返回写出的文件名与规模，不返回二进制（不进 JSON）。
export function writeOffice({ dir, title }) {
  const built = buildOffice({ dir, title })
  const written = []
  for (const f of built.files) {
    const target = path.join(dir, f.file)
    fs.writeFileSync(target, f.data)
    written.push({ file: f.file, bytes: f.data.length, path: target })
  }
  return { name: built.name, counts: built.counts, slots: built.rows.length, files: written }
}
