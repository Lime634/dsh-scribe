import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readUsage, addUsage, sumUsage, tokensOf, dayKey, humanTokens } from '../src/usage.js'
import { localRoot } from '../src/journal.js'

const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-usage-'))
  const bundle = path.join(d, 'okf')
  fs.mkdirSync(bundle, { recursive: true })
  return bundle
}

test('空账本：今天从 0 开始', () => {
  const root = tmp()
  const u = readUsage(root)
  assert.equal(tokensOf(u.day), 0)
  assert.equal(u.day.date, dayKey())
})

test('记账累加，落在包外的本地状态里', () => {
  const root = tmp()
  addUsage(root, { calls: 1, inputTokens: 1200, outputTokens: 300 })
  addUsage(root, { calls: 1, inputTokens: 800, outputTokens: 200 })
  const u = readUsage(root)
  assert.equal(u.day.calls, 2)
  assert.equal(tokensOf(u.day), 2500)
  assert.equal(u.total.inputTokens, 2000)
  assert.ok(fs.existsSync(path.join(localRoot(root), 'usage.json')))
  assert.ok(!fs.existsSync(path.join(root, 'usage.json')), '账本不进包')
})

// "今天"按本机时区算。用本机时刻造数据，测试在哪个时区跑都成立
const atLocal = (daysAgo, hour) => {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 0, 0, 0)
  return d.getTime()
}

test('跨天自动清零，历史总量保留', () => {
  const root = tmp()
  addUsage(root, { calls: 1, inputTokens: 5000, outputTokens: 0, now: atLocal(1, 10) })
  const u = readUsage(root, atLocal(0, 10))
  assert.equal(tokensOf(u.day), 0, '今天还没花')
  assert.equal(u.total.inputTokens, 5000, '总量不清零')
})

test('"今日"是本地日：凌晨和深夜同一天，差一个时区不该提前清零', () => {
  const early = new Date()
  early.setHours(0, 30, 0, 0)
  const late = new Date()
  late.setHours(23, 30, 0, 0)
  assert.equal(dayKey(early.getTime()), dayKey(late.getTime()), '同一个本地日')
  assert.notEqual(dayKey(early.getTime()), dayKey(early.getTime() - 2 * 3600_000), '凌晨往前两小时是昨天')

  // 用 UTC 分天时，东八区凌晨 0:30 会算成前一天——正是这次修掉的那类错
  const root = tmp()
  addUsage(root, { calls: 1, inputTokens: 700, now: early.getTime() })
  assert.equal(tokensOf(readUsage(root, late.getTime()).day), 700, '同一天不该清零')
})

test('今日额度按整库算：换一个工作区也花的是同一份额度', () => {
  const a = tmp()
  const b = path.join(path.dirname(a), 'another-workspace')
  fs.mkdirSync(b, { recursive: true })
  addUsage(a, { calls: 1, inputTokens: 900, outputTokens: 100 })
  addUsage(b, { calls: 1, inputTokens: 400, outputTokens: 100 })
  assert.equal(tokensOf(sumUsage([a, b])), 1500, '两个产出目录加起来才是"今天花了多少"')
  // 账本不存在的目录直接跳过，不该抛
  assert.equal(tokensOf(sumUsage([a, path.join(path.dirname(a), 'missing')])), 1000)
  assert.equal(tokensOf(sumUsage([])), 0)
})

test('账本坏了当没记过，不挡蒸馏', () => {
  const root = tmp()
  addUsage(root, { calls: 1, inputTokens: 10 })
  fs.writeFileSync(path.join(localRoot(root), 'usage.json'), '{坏')
  assert.equal(tokensOf(readUsage(root).day), 0)
})

test('人读的写法', () => {
  assert.equal(humanTokens(0), '0')
  assert.equal(humanTokens(999), '999')
  assert.equal(humanTokens(1200), '1.2k')
  assert.equal(humanTokens(2_300_000), '2.30M')
})
