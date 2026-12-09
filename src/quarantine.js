// 隔离区：抽取没过闸时，把"模型说了什么、卡在哪"原样留下来。
// 不写包（那会污染交付物），但也不让用户觉得"什么都没发生"。
// 30 天后自动删——这是草稿，不是档案。

import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic } from './bundle.js'
import { localRoot } from './journal.js'

const DIR = 'quarantine'
const TTL_DAYS = 30

function dirOf(root) {
  return path.join(localRoot(root), DIR)
}

export function writeQuarantine(root, { runId, failures, claims = [], now = Date.now() }) {
  const file = path.join(dirOf(root), `${runId}.json`)
  writeAtomic(
    file,
    JSON.stringify({ runId, at: new Date(now).toISOString(), failures, claims }, null, 2) + '\n',
  )
  // 把 mtime 对齐到逻辑时间：否则 TTL 只能按"写文件的物理时刻"算，回放和测试都不准
  try {
    const secs = now / 1000
    fs.utimesSync(file, secs, secs)
  } catch {
    /* 改不了时间就按物理时间算，不是错误 */
  }
  return file
}

export function listQuarantine(root) {
  const dir = dirOf(root)
  if (!fs.existsSync(dir)) return { count: 0, files: [] }
  const files = fs.readdirSync(dir).filter((n) => n.endsWith('.json'))
  const stat = files
    .map((n) => ({ name: n, mtime: fs.statSync(path.join(dir, n)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  return { count: files.length, files: stat.map((s) => s.name), newest: stat[0]?.mtime ?? null }
}

export function pruneQuarantine(root, { now = Date.now(), days = TTL_DAYS } = {}) {
  const dir = dirOf(root)
  if (!fs.existsSync(dir)) return 0
  const cutoff = now - days * 24 * 60 * 60 * 1000
  let removed = 0
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue
    const full = path.join(dir, name)
    if (fs.statSync(full).mtimeMs < cutoff) {
      fs.rmSync(full)
      removed++
    }
  }
  return removed
}
