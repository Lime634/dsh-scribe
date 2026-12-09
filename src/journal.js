// 本地状态：游标 + 事件日志。只有一个用途——下次知道从哪里继续。
// 这里不判断、不总结、不调模型：在线路径必须零成本、零阻塞。
// 约定：游标只在"整次运行成功落盘"之后才前移（见 pipeline.js）。
//
// 位置在包**外面**：交付物是包目录整个被打包带走，状态若住在包里，
// 一句 tar 就把"哪次对话"一起送出去了。默认放在 <包的父目录>/.scribe/<包名>/。

import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic } from './bundle.js'

export const STATE_FILE = 'state.json'
export const JOURNAL_FILE = 'journal.jsonl'
const LEGACY_DIR = '.scribe'

// 包目录 → 本地状态目录
export function localRoot(bundleDir) {
  const abs = path.resolve(bundleDir)
  return path.join(path.dirname(abs), LEGACY_DIR, path.basename(abs))
}

// 旧版本把状态写在包里的 .scribe/ 下。搬出来，只搬一次。
export function migrateState(bundleDir) {
  const legacy = path.join(path.resolve(bundleDir), LEGACY_DIR)
  const target = localRoot(bundleDir)
  if (!fs.existsSync(legacy) || fs.existsSync(target)) return { moved: false }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  try {
    fs.renameSync(legacy, target)
  } catch {
    // 跨设备时 rename 会失败：复制再删，宁可慢一点也不能把状态留在包里
    fs.cpSync(legacy, target, { recursive: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
  return { moved: true, from: legacy, to: target }
}

export function readState(root) {
  migrateState(root)
  const p = path.join(localRoot(root), STATE_FILE)
  if (!fs.existsSync(p)) return { sessions: {}, updatedAt: null, runs: 0, failStreak: null }
  try {
    const s = JSON.parse(fs.readFileSync(p, 'utf8'))
    const sessions = s.sessions && typeof s.sessions === 'object' ? { ...s.sessions } : {}
    // 兼容旧格式：以前只有一个数字 lastSeq，迁移到 '*' 名下
    if (Number.isFinite(Number(s.lastSeq))) sessions['*'] = Number(s.lastSeq)
    return {
      sessions,
      updatedAt: s.updatedAt ?? null,
      runs: Number(s.runs) || 0,
      // 连续失败计数必须读回来：以前这一行漏了，于是计数永远从 1 开始，
      // "同一处连续失败 3 次就跳过"这条规则从来没成立过，失败段会一直重跑、一直花钱。
      failStreak: s.failStreak && Number.isFinite(Number(s.failStreak.fromSeq)) ? s.failStreak : null,
    }
  } catch {
    // 状态坏了就当没跑过：宁可重跑，也不要跳过没记过的事件
    return { sessions: {}, updatedAt: null, runs: 0, failStreak: null, corrupt: true }
  }
}

export function cursorOf(state, sessionId = '*') {
  return Number(state?.sessions?.[sessionId]) || 0
}

export function writeState(root, state) {
  writeAtomic(path.join(localRoot(root), STATE_FILE), JSON.stringify(state, null, 2) + '\n')
}

// 事件形状：{ seq, role, text, ts, kind? }
// 只记用户与助手的文本；工具输出由调用方过滤（那属于 segment 的职责）。
export function appendEvents(root, events, { now = Date.now(), sessionId = '*' } = {}) {
  if (!events.length) return { appended: 0, skipped: 0 }
  const state = readState(root)
  const lastSeq = cursorOf(state, sessionId)
  const fresh = events.filter((e) => Number(e.seq) > lastSeq && String(e.text ?? '').trim() !== '')
  if (!fresh.length) return { appended: 0, skipped: events.length }
  const lines = fresh.map((e) => JSON.stringify(e)).join('\n') + '\n'
  const p = path.join(localRoot(root), JOURNAL_FILE)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.appendFileSync(p, lines)
  writeState(root, {
    ...state,
    sessions: { ...state.sessions, [sessionId]: Math.max(...fresh.map((e) => Number(e.seq))) },
    updatedAt: new Date(now).toISOString(),
  })
  return { appended: fresh.length, skipped: events.length - fresh.length }
}

export function readEvents(root) {
  const p = path.join(localRoot(root), JOURNAL_FILE)
  if (!fs.existsSync(p)) return { events: [], bad: 0 }
  const events = []
  let bad = 0
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line)
      if (Number.isFinite(Number(e.seq))) events.push(e)
      else bad++
    } catch {
      bad++
    }
  }
  events.sort((a, b) => Number(a.seq) - Number(b.seq))
  return { events, bad }
}

export function pending(events, lastSeq) {
  return events.filter((e) => Number(e.seq) > Number(lastSeq))
}

// 提交游标：只该在整个运行成功之后调用
// 成功就把连续失败计数清零：那个计数只用来判断"同一处是不是一直过不去"，
// 一旦过去，旧账就该销掉（否则下次换一段失败会接着上一次的数字往上加）。
export function commitCursor(root, { lastSeq, sessionId = '*', now = Date.now() }) {
  const state = readState(root)
  const prev = cursorOf(state, sessionId)
  writeState(root, {
    ...state,
    sessions: { ...state.sessions, [sessionId]: Math.max(Number(lastSeq), prev) },
    updatedAt: new Date(now).toISOString(),
    runs: state.runs + 1,
    failStreak: null,
  })
}

// 失败计数：每失败一次加一，同一个起点才累加
export function bumpFailStreak(root, fromSeq) {
  const state = readState(root)
  const cur = state.failStreak
  const next = cur && Number(cur.fromSeq) === Number(fromSeq) ? { fromSeq, count: Number(cur.count) + 1 } : { fromSeq, count: 1 }
  writeState(root, { ...state, failStreak: next, updatedAt: new Date().toISOString() })
  return next.count
}

// ---- 断点：抽到一半被中止（刷新页面、Ctrl-C、关浏览器）不能白花钱 ----
//
// 一次运行可能十几段、好几分钟。以前所有段都抽完才落盘，于是**中途一句"取消"
// 就等于把已经花掉的调用全扔掉，下一轮从同一个游标再花一遍**。
// 这里按段把"已经抽到的断言"存下来；下次进来先接上它们，再从断点继续。
// 游标已经前移的断点作废（那说明那部分已经落盘了）。

export const STAGING_DIR = 'staging'
export const PROGRESS_FILE = 'progress.json'
const SESSION_SAFE = (id) => String(id ?? '*').replace(/[^A-Za-z0-9._-]+/g, '_') || '_'

function stagingFile(root, sessionId) {
  return path.join(localRoot(root), STAGING_DIR, `${SESSION_SAFE(sessionId)}.json`)
}

export function readStaging(root, sessionId = '*') {
  try {
    const s = JSON.parse(fs.readFileSync(stagingFile(root, sessionId), 'utf8'))
    const fromSeq = Number(s?.fromSeq)
    const toSeq = Number(s?.toSeq)
    if (!Number.isFinite(fromSeq) || !Number.isFinite(toSeq)) return null
    return {
      sessionId: String(s.sessionId ?? sessionId),
      fromSeq,
      toSeq,
      claims: Array.isArray(s.claims) ? s.claims : [],
      segments: Number(s.segments) || 0,
      at: s.at ?? null,
    }
  } catch {
    return null
  }
}

export function writeStaging(root, { sessionId = '*', fromSeq, toSeq, claims = [], segments = 0, now = Date.now() }) {
  writeAtomic(
    stagingFile(root, sessionId),
    JSON.stringify({ sessionId, fromSeq, toSeq, claims, segments, at: new Date(now).toISOString() }, null, 2) + '\n',
  )
}

export function clearStaging(root, sessionId = '*') {
  fs.rmSync(stagingFile(root, sessionId), { force: true })
}

// 进度：只给人看（`/scribe status`）。写这个不花钱，也不影响判断。
export function writeProgress(root, { runId, sessionId = '*', segment, of, lastSeq, now = Date.now() }) {
  writeAtomic(
    path.join(localRoot(root), PROGRESS_FILE),
    JSON.stringify({ runId, sessionId, segment, of, lastSeq, at: new Date(now).toISOString() }, null, 2) + '\n',
  )
}

export function readProgress(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(localRoot(root), PROGRESS_FILE), 'utf8'))
  } catch {
    return null
  }
}

export function clearProgress(root) {
  fs.rmSync(path.join(localRoot(root), PROGRESS_FILE), { force: true })
}
