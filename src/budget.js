// 预算：把"还剩多少、这次要花多少、装不下怎么办"算清楚。
//
// 为什么单独一个模块：这三件事以前分散在预览、模型调用、面板三处，各说各的。
// 预览按正文字数估"约 2,140 token"，实际一次运行花了 124k——差 6 倍。
// 用户看到"约 2,140"然后账户被扣掉一个数量级，这不是估算误差，是骗人。
// 现在统一口径：**一次运行 = 每段一次抽取调用 + 有东西要落盘时一次判重调用**，
// 每次调用的成本用账本里的历史均值（真实数字），没有历史才用保守常数。
//
// 另一件事：上限不能只报错。用户在那里点了个必然失败的按钮，还得去改 YAML 才能继续——
// 那是把配置当界面用。放宽过的上限存在库的状态目录里（不写用户配置），面板上一键恢复。

import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic } from './bundle.js'

const FILE = 'budget.json'

// 账本里还没有历史时的兜底：实测每段约 13.8k（见 docs/decisions.md 第 83 轮），
// 这里取一半，宁可低估让第一次能跑起来，也不要吓人。
export const PER_CALL_FALLBACK = 6000

export function perCallOf(acc = {}) {
  const calls = Number(acc.calls) || 0
  const t = (Number(acc.inputTokens) || 0) + (Number(acc.outputTokens) || 0)
  if (!calls || t <= 0) return PER_CALL_FALLBACK
  // 夹一下：账本被污染时别让预估变成天文数字（也不敢给零）
  return Math.min(200_000, Math.max(800, Math.round(t / calls)))
}

// 0 = 不限。override 里显式给了值（包括 0）就用它，否则用配置。
export function capsOf(cfg = {}, override = {}) {
  const pick = (a, b) => {
    const v = Number(a)
    if (Number.isFinite(v) && v >= 0) return v
    const d = Number(b)
    return Number.isFinite(d) && d >= 0 ? d : 0
  }
  return { day: pick(override?.day, cfg.maxTokensPerDay), run: pick(override?.run, cfg.maxTokensPerRun) }
}

// 一次运行要花多少：段数 × 每次调用 + 判重那一次。
// 判重只在真抽到东西时才发生，所以段数为 0 时不加。
export function estimateRun({ segments = 0, perCall = PER_CALL_FALLBACK, reconcile = true } = {}) {
  const n = Math.max(0, Math.floor(Number(segments) || 0))
  const calls = n + (n > 0 && reconcile ? 1 : 0)
  return { calls, tokens: calls * perCall }
}

// 装得下几段。Infinity 表示额度不限。
// 每段都要留出判重那次的位置：跑到最后一段才发现判重超限，
// 等于抽出来的东西全白抽（判重失败还会退回"全部按新增"）。
export function fitSegments({ remaining = Infinity, runRemaining = Infinity, perCall = PER_CALL_FALLBACK } = {}) {
  const cap = Math.min(Number(remaining), Number(runRemaining))
  if (!Number.isFinite(cap)) return Infinity
  let fit = 0
  for (let k = 1; k <= 200; k++) {
    if (estimateRun({ segments: k, perCall }).tokens > cap) break
    fit = k
  }
  return fit
}

// 面板上那一句话：这个运行处在什么状态。
// blocked 只有一种：一段都装不下——这时候给"开始"按钮就是骗点击。
export function planOf({ segments = 0, used = 0, caps = { day: 0, run: 0 }, perCall = PER_CALL_FALLBACK } = {}) {
  const unlimited = !(caps.day > 0)
  const dayLeft = unlimited ? Infinity : Math.max(0, caps.day - used)
  const runLeft = caps.run > 0 ? caps.run : Infinity
  const est = estimateRun({ segments, perCall })
  const fit = fitSegments({ remaining: dayLeft, runRemaining: runLeft, perCall })
  const cappedFit = Number.isFinite(fit) ? Math.min(fit, segments) : segments
  const blocked = segments > 0 && cappedFit === 0 ? (dayLeft < perCall ? 'day' : 'run') : null
  // 放宽到多少才够这一次：按整次要花的量算，不是按一段
  const need = Math.max(0, est.tokens)
  return {
    segments,
    perCall,
    estTokens: est.tokens,
    estCalls: est.calls,
    dayLeft,
    runLeft,
    fit: cappedFit,
    blocked,
    suggest: { day: used + need, run: Math.max(caps.run, need) },
  }
}

// ---- 放宽的记录：存在 <库>/.state/budget.json，不碰用户配置 ----

export function readOverride(stateDir) {
  try {
    const p = path.join(stateDir, FILE)
    if (!fs.existsSync(p)) return {}
    const data = JSON.parse(fs.readFileSync(p, 'utf8'))
    const out = {}
    for (const k of ['day', 'run']) {
      const v = Number(data?.[k])
      if (Number.isFinite(v) && v >= 0) out[k] = v
    }
    return out
  } catch {
    return {} // 读坏了当没改过：回落到配置值，不挡住蒸馏
  }
}

// patch 只认 day/run；传 null 表示恢复默认（删掉这一项）
export function writeOverride(stateDir, patch = {}) {
  const cur = readOverride(stateDir)
  const next = { ...cur }
  for (const k of ['day', 'run']) {
    if (!(k in patch)) continue
    if (patch[k] === null) delete next[k]
    else {
      const v = Number(patch[k])
      if (Number.isFinite(v) && v >= 0) next[k] = v
    }
  }
  fs.mkdirSync(stateDir, { recursive: true })
  writeAtomic(path.join(stateDir, FILE), JSON.stringify({ ...next, updatedAt: new Date().toISOString() }, null, 2) + '\n')
  return next
}
