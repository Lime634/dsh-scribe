import test from 'node:test'
import assert from 'node:assert/strict'
import { createAutoRunner } from '../src/autotrigger.js'

function fakeTimer() {
  const timers = []
  return {
    timers,
    set(fn, ms) {
      const t = { fn, ms, cleared: false }
      timers.push(t)
      return t
    },
    clear(t) {
      if (t) t.cleared = true
    },
    lastLive() {
      return [...timers].reverse().find((t) => !t.cleared)
    },
    fire(t) {
      t.fn()
    },
  }
}

test('空闲到点才跑', async () => {
  const timer = fakeTimer()
  let runs = 0
  const r = createAutoRunner({ getIdleMs: () => 1000, run: async () => runs++, timer })
  r.schedule()
  assert.equal(timer.timers.length, 1)
  assert.equal(timer.timers[0].ms, 1000)
  await timer.timers[0].fn()
  assert.equal(runs, 1)
})

test('每次活动都重置计时：只有最后一次之后空闲才触发', async () => {
  const timer = fakeTimer()
  let runs = 0
  const r = createAutoRunner({ getIdleMs: () => 1000, run: async () => runs++, timer })
  r.schedule()
  r.schedule()
  r.schedule()
  assert.equal(timer.timers.filter((t) => !t.cleared).length, 1, '只剩一个计时器')
  await timer.lastLive().fn()
  assert.equal(runs, 1)
})

test('运行中再来活动不叠加', async () => {
  const timer = fakeTimer()
  let runs = 0
  let release
  const gate = new Promise((res) => (release = res))
  const r = createAutoRunner({
    getIdleMs: () => 10,
    run: async () => {
      runs++
      await gate
    },
    timer,
  })
  r.schedule()
  const firing = timer.lastLive().fn()
  r.schedule()
  assert.equal(timer.timers.length, 1, '运行中不再排新的')
  release()
  await firing
  assert.equal(runs, 1)
})

test('跑挂了不影响外面：错误只进 logger', async () => {
  const timer = fakeTimer()
  const seen = []
  const r = createAutoRunner({
    getIdleMs: () => 10,
    run: async () => {
      throw new Error('模型欠费')
    },
    timer,
    logger: (e) => seen.push(String(e.message)),
  })
  r.schedule()
  await timer.lastLive().fn()
  assert.deepEqual(seen, ['模型欠费'])
  assert.equal(r.running, false, '失败后要能再跑')
})

test('dispose 之后不再触发', async () => {
  const timer = fakeTimer()
  let runs = 0
  const r = createAutoRunner({ getIdleMs: () => 10, run: async () => runs++, timer })
  r.schedule()
  const t = timer.lastLive()
  r.dispose()
  assert.equal(t.cleared, true)
  await t.fn()
  assert.equal(runs, 0)
  assert.equal(r.pending, false)
})
