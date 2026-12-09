// 影响记录：知识库"被用到"的证据。
//
// 记三件事——召回注入了什么、翻库查了什么命中了什么、哪条概念被打开过。
// 目的是让"知识库到底有没有参与"这件事可查，而不是靠感觉。
//
// 边界（很重要，别把它读成因果）：这里只能证明"喂进去过 / 查过 / 读过"，
// 不能证明"因为这条知识，结论变了"。后者要 A/B 对照，属于评测，不是日志。
//
// 为什么落在 <lib>/.state/ 而不是包目录：这是本机行为日志，不是知识，不该
// 跟着包一起被交付/分发；.state 本来就在 .gitignore 里。

import fs from 'node:fs'
import path from 'node:path'

const FILE = 'influence.jsonl'
// 日志只用来做近期看板，超过这个大小的旧记录直接滚掉，不无限增长
const MAX_BYTES = 2 * 1024 * 1024
const DAY = 24 * 60 * 60 * 1000

export function influenceFile(lib) {
  return path.join(lib, '.state', FILE)
}

/** 追加一条事件。日志写不进去不该影响对话，所以一律吞掉异常。 */
export function appendInfluence(lib, event) {
  try {
    const file = influenceFile(lib)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    try {
      if (fs.statSync(file).size > MAX_BYTES) fs.truncateSync(file, 0)
    } catch {
      // 文件还不存在：正常，第一次写
    }
    fs.appendFileSync(file, JSON.stringify({ ts: Date.now(), ...event }) + '\n', 'utf8')
    return true
  } catch {
    return false
  }
}

/** 读事件。坏行跳过（日志是尽力而为的产物，不能因为一行坏了整个看板打不开）。 */
export function readInfluence(lib, { since = Date.now() - 7 * DAY, now = Date.now() } = {}) {
  let text = ''
  try {
    text = fs.readFileSync(influenceFile(lib), 'utf8')
  } catch {
    return []
  }
  const events = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line)
      if (!e || typeof e.ts !== 'number') continue
      if (e.ts < since || e.ts > now + 60_000) continue
      events.push(e)
    } catch {
      continue
    }
  }
  return events.sort((a, b) => a.ts - b.ts)
}

const dayKey = (ts) => {
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 粗略估 token：中日韩字符按 1 个、其余按 4 字符 1 个。只用来给人一个量级。 */
export function approxTokens(text) {
  const s = String(text ?? '')
  let cjk = 0
  let ascii = 0
  for (const ch of s) {
    if (ch.charCodeAt(0) > 0x2e80) cjk += 1
    else ascii += 1
  }
  return cjk + Math.ceil(ascii / 4)
}

const emptyDay = () => ({ recall: 0, recallTokens: 0, ask: 0, hits: 0, open: 0, distill: 0, produced: 0 })

/**
 * 汇总成看板要的形状：近 N 天逐日计数、总计、最近事件。
 * 只统计认识的 kind，未知事件忽略（以后加新事件不会把老看板撑坏）。
 */
export function summarizeInfluence(events, { now = Date.now(), days = 7 } = {}) {
  const byDay = new Map()
  for (let i = days - 1; i >= 0; i -= 1) {
    byDay.set(dayKey(now - i * DAY), emptyDay())
  }
  const totals = { recall: 0, recallTokens: 0, ask: 0, hits: 0, open: 0, distill: 0, produced: 0, sessions: 0 }
  const sessions = new Set()
  for (const e of events) {
    const d = byDay.get(dayKey(e.ts))
    if (!d) continue
    if (e.kind === 'recall') {
      d.recall += 1
      d.recallTokens += Number(e.tokens) || 0
      totals.recall += 1
      totals.recallTokens += Number(e.tokens) || 0
    } else if (e.kind === 'ask') {
      const n = Array.isArray(e.hits) ? e.hits.length : 0
      d.ask += 1
      d.hits += n
      totals.ask += 1
      totals.hits += n
    } else if (e.kind === 'open') {
      d.open += 1
      totals.open += 1
    } else if (e.kind === 'distill') {
      // "蒸馏了一次、产出几条"——这是用户真正关心的成果，和召回次数量级完全不同
      const n = Array.isArray(e.written) ? e.written.length : 0
      d.distill += 1
      d.produced += n
      totals.distill += 1
      totals.produced += n
    } else {
      continue
    }
    if (e.session) sessions.add(String(e.session))
  }
  totals.sessions = sessions.size
  const list = [...byDay].map(([day, v]) => ({ day, ...v }))
  return { days: list, totals, recent: events.slice(-60).reverse() }
}

/** 记录命中时只留"能看懂是什么"的字段，正文不进来——日志不该复制知识库。 */
export function hitBrief(row) {
  return {
    key: String(row?.key ?? ''),
    slug: String(row?.slug ?? ''),
    title: String(row?.title ?? '').slice(0, 120),
    type: String(row?.type ?? ''),
  }
}
