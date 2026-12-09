import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { appendEvents, readEvents, readState, commitCursor, pending, cursorOf, localRoot, JOURNAL_FILE, migrateState } from '../src/journal.js'

// 包目录是 mkdtemp 下的子目录：本地状态会落到 <mkdtemp>/.scribe/<包名>/
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-journal-'))
  const bundle = path.join(d, 'okf')
  fs.mkdirSync(bundle, { recursive: true })
  return bundle
}
const ev = (seq, text = `第${seq}轮`) => ({ seq, role: 'user', text, ts: '2026-12-07T10:00:00Z' })

test('追加后能读回，游标跟着走', () => {
  const root = tmp()
  const r = appendEvents(root, [ev(1), ev(2)])
  assert.equal(r.appended, 2)
  assert.equal(cursorOf(readState(root), '*'), 2)
  const { events, bad } = readEvents(root)
  assert.deepEqual(events.map((e) => e.seq), [1, 2])
  assert.equal(bad, 0)
})

test('同一个 seq 不重复写', () => {
  const root = tmp()
  appendEvents(root, [ev(1), ev(2)])
  const r = appendEvents(root, [ev(2), ev(3)])
  assert.equal(r.appended, 1)
  assert.equal(r.skipped, 1)
  assert.deepEqual(readEvents(root).events.map((e) => e.seq), [1, 2, 3])
})

test('空文本不写进来', () => {
  const root = tmp()
  const r = appendEvents(root, [ev(1), { seq: 2, role: 'user', text: '   ' }])
  assert.equal(r.appended, 1)
})

test('坏行不炸，只是计数', () => {
  const root = tmp()
  appendEvents(root, [ev(1)])
  fs.appendFileSync(path.join(localRoot(root), JOURNAL_FILE), '{坏的 JSON\n')
  const { events, bad } = readEvents(root)
  assert.equal(events.length, 1)
  assert.equal(bad, 1)
})

test('pending 只返回游标之后的', () => {
  const events = [ev(1), ev(2), ev(3)]
  assert.deepEqual(pending(events, 1).map((e) => e.seq), [2, 3])
  assert.deepEqual(pending(events, 3), [])
})

test('游标只增不减，runs 递增', () => {
  const root = tmp()
  commitCursor(root, { lastSeq: 5 })
  commitCursor(root, { lastSeq: 3 })
  const s = readState(root)
  assert.equal(cursorOf(s, '*'), 5)
  assert.equal(s.runs, 2)
})

test('状态文件坏了当没跑过（宁可重跑）', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, '.scribe'), { recursive: true })
  fs.writeFileSync(path.join(root, '.scribe/state.json'), '{坏')
  const s = readState(root)
  assert.equal(cursorOf(s, '*'), 0)
  assert.equal(s.corrupt, true)
})

test('两个会话互不干扰', () => {
  const root = tmp()
  commitCursor(root, { sessionId: 'A', lastSeq: 900 })
  commitCursor(root, { sessionId: 'B', lastSeq: 40 })
  const s = readState(root)
  assert.equal(cursorOf(s, 'A'), 900)
  assert.equal(cursorOf(s, 'B'), 40)
  assert.equal(cursorOf(s, 'C'), 0, '没见过的会话从 0 开始')
})

test('旧格式（单个 lastSeq）会被迁移到 * 名下', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, '.scribe'), { recursive: true })
  fs.writeFileSync(path.join(root, '.scribe/state.json'), JSON.stringify({ lastSeq: 696, runs: 1 }))
  assert.equal(cursorOf(readState(root), '*'), 696)
})

test('本地状态不在包里（交付整个目录也带不走会话）', () => {
  const root = tmp()
  commitCursor(root, { sessionId: 'A', lastSeq: 7 })
  assert.ok(!fs.existsSync(path.join(root, '.scribe')), '包里不该有 .scribe')
  assert.ok(fs.existsSync(path.join(localRoot(root), 'state.json')), '状态在包外')
})

test('旧版本把状态写在包里的 .scribe，会搬出来且内容不丢', () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, '.scribe'), { recursive: true })
  fs.writeFileSync(path.join(root, '.scribe/state.json'), JSON.stringify({ sessions: { A: 42 }, runs: 3 }))
  const r = migrateState(root)
  assert.equal(r.moved, true)
  assert.ok(!fs.existsSync(path.join(root, '.scribe')), '包里那份已删除')
  const s = readState(root)
  assert.equal(cursorOf(s, 'A'), 42)
  assert.equal(s.runs, 3)
})

test('已经搬过就不会再搬（幂等）', () => {
  const root = tmp()
  commitCursor(root, { lastSeq: 1 })
  assert.equal(migrateState(root).moved, false)
  assert.equal(cursorOf(readState(root), '*'), 1)
})
