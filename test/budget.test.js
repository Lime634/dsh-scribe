import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  PER_CALL_FALLBACK,
  perCallOf,
  capsOf,
  estimateRun,
  fitSegments,
  planOf,
  readOverride,
  writeOverride,
} from '../src/budget.js'

// 预算这件事有三处口径（预览、模型调用、面板），以前各说各的。
// 这个文件守的是"同一套算术"：段数怎么换成 token、装得下几段、什么情况下一段都装不下。

test('每次调用成本：有账本就取均值，没账本就保守兜底', () => {
  assert.equal(perCallOf({}), PER_CALL_FALLBACK)
  assert.equal(perCallOf({ calls: 0, inputTokens: 0, outputTokens: 0 }), PER_CALL_FALLBACK)
  // 实测形状：9 次调用、21k 输入、103k 输出 → 13.8k/次
  assert.equal(perCallOf({ calls: 9, inputTokens: 21194, outputTokens: 103017 }), 13801)
  // 账本被污染也夹在合理区间里：不想要天文数字，也不敢给零
  assert.equal(perCallOf({ calls: 1, inputTokens: 90_000_000, outputTokens: 0 }), 200_000)
  assert.equal(perCallOf({ calls: 100, inputTokens: 1, outputTokens: 0 }), 800)
})

test('上限：放宽的记录优先于配置，0 = 不限', () => {
  const cfg = { maxTokensPerDay: 100_000, maxTokensPerRun: 50_000 }
  assert.deepEqual(capsOf(cfg, {}), { day: 100_000, run: 50_000 })
  assert.deepEqual(capsOf(cfg, { day: 165_000 }), { day: 165_000, run: 50_000 })
  assert.deepEqual(capsOf(cfg, { day: 0 }), { day: 0, run: 50_000 }, '显式给 0 是不限，不是"没设"')
  assert.deepEqual(capsOf({}, {}), { day: 0, run: 0 }, '配置缺省 = 不限')
})

test('一次运行 = 每段一次抽取 + 一次判重', () => {
  assert.deepEqual(estimateRun({ segments: 0 }), { calls: 0, tokens: 0 })
  assert.deepEqual(estimateRun({ segments: 1, perCall: 500 }), { calls: 2, tokens: 1000 })
  assert.deepEqual(estimateRun({ segments: 3, perCall: 500 }), { calls: 4, tokens: 2000 })
})

test('装得下几段：判重那次也要留下位置', () => {
  // 1000 的额度、每次 500：1 段要 1000（含判重），2 段要 1500 → 只装得下 1 段
  assert.equal(fitSegments({ remaining: 1000, perCall: 500 }), 1)
  assert.equal(fitSegments({ remaining: 1500, perCall: 500 }), 2)
  assert.equal(fitSegments({ remaining: 400, perCall: 500 }), 0, '连判重都放不下就别开了')
  assert.equal(fitSegments({ remaining: Infinity, runRemaining: Infinity, perCall: 500 }), Infinity)
  // 单次上限比今日额度更紧时，按更紧的那个算
  assert.equal(fitSegments({ remaining: 10_000, runRemaining: 1000, perCall: 500 }), 1)
})

test('planOf：额度用完时明确说"一段都跑不了"，并给出该放宽到多少', () => {
  const p = planOf({ segments: 2, used: 1000, caps: { day: 1000, run: 50_000 }, perCall: 500 })
  assert.equal(p.blocked, 'day')
  assert.equal(p.fit, 0)
  assert.equal(p.suggest.day, 1000 + 1500, '放宽到刚好够这一次')

  const r = planOf({ segments: 1, used: 0, caps: { day: 100_000, run: 400 }, perCall: 500 })
  assert.equal(r.blocked, 'run', '今日够、单次不够 → 报单次')
  assert.equal(r.suggest.run, 1000)
})

test('planOf：额度只够一部分 → 部分跑，而不是不给跑', () => {
  const p = planOf({ segments: 10, used: 0, caps: { day: 3000, run: 50_000 }, perCall: 500 })
  assert.equal(p.blocked, null)
  assert.equal(p.fit, 5)
  assert.equal(p.estTokens, 5500)
  // 不限额度时不该出现 fit 被截断
  const u = planOf({ segments: 10, used: 0, caps: { day: 0, run: 0 }, perCall: 500 })
  assert.equal(u.fit, 10)
  assert.equal(u.blocked, null)
  assert.equal(u.dayLeft, Infinity)
})

test('planOf：没有新消息时不给"额度不够"的假警报', () => {
  const p = planOf({ segments: 0, used: 9999, caps: { day: 100, run: 100 }, perCall: 500 })
  assert.equal(p.blocked, null)
  assert.equal(p.segments, 0)
})

test('放宽的记录落在状态目录里，可改可恢复，坏了也不挡蒸馏', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-budget-'))
  assert.deepEqual(readOverride(dir), {})
  writeOverride(dir, { day: 165_000 })
  assert.deepEqual(readOverride(dir), { day: 165_000 })
  writeOverride(dir, { run: 90_000 })
  assert.deepEqual(readOverride(dir), { day: 165_000, run: 90_000 })
  writeOverride(dir, { day: null })
  assert.deepEqual(readOverride(dir), { run: 90_000 }, 'null = 恢复默认')
  fs.writeFileSync(path.join(dir, 'budget.json'), '{坏')
  assert.deepEqual(readOverride(dir), {}, '读坏了回落到配置值')
  // 非数字不写进去
  writeOverride(dir, { day: 'abc' })
  assert.deepEqual(readOverride(dir), {})
})
