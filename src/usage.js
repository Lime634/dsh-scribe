// 用量账本：只记 token，不记对话。放在本地状态目录里，永不进包。
// 为什么需要：蒸馏是"每次空闲都可能花钱"的东西，用户必须能看见自己花了多少、能不能设上限。
// 只记 token 不换算成钱——价格会变，换算写在文档里，账本只留可验证的数字。

import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic } from './bundle.js'
import { localRoot } from './journal.js'

const FILE = 'usage.json'
const EMPTY = () => ({ calls: 0, inputTokens: 0, outputTokens: 0 })

// "今天"按本机时区算，不按 UTC。
// 以前用 toISOString() 切片，等于按 UTC 分天：东八区用户的额度在早上 8 点才清零，
// 面板写着"今日"却在跨夜后还满着——这不是配额问题，是"今日"这个词用错了。
export function dayKey(now = Date.now()) {
  const d = new Date(now)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// 直接读一个账本文件（路径已知时用；跨包汇总要用）
export function readUsageFile(dir, now = Date.now()) {
  const p = path.join(dir, FILE)
  let data = {}
  try {
    if (fs.existsSync(p)) data = JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    data = {}
  }
  const key = dayKey(now)
  const total = { ...EMPTY(), ...(data.total ?? {}) }
  const day = data.day && data.day.date === key ? { ...EMPTY(), ...data.day } : { date: key, ...EMPTY() }
  return { updatedAt: data.updatedAt ?? null, total, day }
}

// 今日额度是**库级**的，不是包级的。
// 账本按包记（每个产出目录各自的 usage.json），但"今天花了多少"必须把所有产出目录加起来：
// 否则换一个工作区就又能花满一份，上限形同虚设。
// roots 传包目录（和 readUsage 同一个口径），不存在账本的直接跳过。
export function sumUsage(roots, now = Date.now()) {
  const acc = { ...EMPTY() }
  const key = dayKey(now)
  for (const root of roots ?? []) {
    const { day } = readUsageFile(localRoot(root), now)
    acc.calls += Number(day.calls) || 0
    acc.inputTokens += Number(day.inputTokens) || 0
    acc.outputTokens += Number(day.outputTokens) || 0
  }
  return { date: key, ...acc }
}

// 返回 { updatedAt, total, day }，day 一定是今天的（跨天自动清零）
// 账本坏了就当从零记（readUsageFile 里兜住）：绝不能因为账本挡住蒸馏。
export function readUsage(root, now = Date.now()) {
  return readUsageFile(localRoot(root), now)
}

export function addUsage(root, { calls = 0, inputTokens = 0, outputTokens = 0, now = Date.now() }) {
  const cur = readUsage(root, now)
  const bump = (acc) => ({
    ...acc,
    calls: (acc.calls ?? 0) + calls,
    inputTokens: (acc.inputTokens ?? 0) + inputTokens,
    outputTokens: (acc.outputTokens ?? 0) + outputTokens,
  })
  const next = { updatedAt: new Date(now).toISOString(), total: bump(cur.total), day: { ...bump(cur.day), date: cur.day.date } }
  writeAtomic(path.join(localRoot(root), FILE), JSON.stringify(next, null, 2) + '\n')
  return next
}

export function tokensOf(acc) {
  return (acc?.inputTokens ?? 0) + (acc?.outputTokens ?? 0)
}

// 只给人看的一行：1.2k 这种写法比 1234 好扫
export function humanTokens(n) {
  const v = Number(n) || 0
  if (v < 1000) return String(v)
  if (v < 1_000_000) return `${(v / 1000).toFixed(1)}k`
  return `${(v / 1_000_000).toFixed(2)}M`
}
