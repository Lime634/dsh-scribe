import test from 'node:test'
import assert from 'node:assert/strict'
import { turnsFromEvents, turnsFromSession, textOf } from '../src/session.js'

test('从各种形状里取文本', () => {
  assert.equal(textOf('直接字符串'), '直接字符串')
  assert.equal(textOf({ content: '字符串内容' }), '字符串内容')
  assert.equal(textOf({ content: [{ type: 'text', text: '甲' }, { type: 'image' }, { type: 'text', text: '乙' }] }), '甲\n乙')
  assert.equal(textOf({ message: { content: [{ type: 'text', text: '丙' }] } }), '丙')
  assert.equal(textOf({}), '')
  assert.equal(textOf(null), '')
})

test('只收三种事件，按 seq 排序', () => {
  const evs = [
    { seq: 3, type: 'tool/result', content: [{ type: 'text', text: '命令输出' }] },
    { seq: 1, type: 'user/message', content: [{ type: 'text', text: '你好' }] },
    { seq: 2, type: 'assistant/message', message: { content: [{ type: 'text', text: '在' }] } },
    { seq: 4, type: 'turn/end' },
  ]
  const turns = turnsFromEvents(evs)
  assert.deepEqual(turns.map((t) => [t.seq, t.role]), [[1, 'user'], [2, 'assistant'], [3, 'tool']])
  assert.equal(turns[2].kind, 'tool')
})

test('没有 seq 或没有文本的事件被跳过', () => {
  const turns = turnsFromEvents([
    { type: 'user/message', content: [{ type: 'text', text: '无 seq' }] },
    { seq: 5, type: 'user/message', content: [] },
    { seq: 6, type: 'user/message', content: [{ type: 'text', text: '好的' }] },
  ])
  assert.deepEqual(turns.map((t) => t.seq), [6])
})

test('真实会话日志的形状：内容在 data 里', () => {
  const evs = [
    { type: 'user/message', seq: 8, data: { content: [{ type: 'text', text: '真人提问' }], source: { kind: 'user' } } },
    { type: 'assistant/message', seq: 19, data: { message: { content: [{ type: 'reasoning', text: '内部推理不算' }, { type: 'text', text: '回答' }] } } },
    { type: 'tool/result', seq: 23, data: { message: { content: [{ type: 'text', text: '错误：找不到文件' }], isError: true } } },
  ]
  const turns = turnsFromEvents(evs)
  assert.deepEqual(turns.map((t) => t.text), ['真人提问', '回答', '错误：找不到文件'])
  assert.equal(turns[2].isError, true)
})

test('系统注入的 user/message 不算人说的话', () => {
  const evs = [
    { type: 'user/message', seq: 1, data: { content: [{ type: 'text', text: '时间上下文' }], source: { kind: 'time-context' } } },
    { type: 'user/message', seq: 2, data: { content: [{ type: 'text', text: '目标轮次' }], source: { kind: 'goal' } } },
    { type: 'user/message', seq: 3, data: { content: [{ type: 'text', text: '真人' }], source: { kind: 'user' } } },
  ]
  assert.deepEqual(turnsFromEvents(evs).map((t) => t.seq), [3])
})

test('活的 Session：走 snapshotEvents，不是 .events', () => {
  const events = [
    { type: 'user/message', seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '用 pnpm' }] } },
    { type: 'assistant/message', seq: 2, data: { message: { content: [{ type: 'reasoning', text: '想' }, { type: 'text', text: '好' }] } } },
  ]
  const session = { snapshotEvents: () => events }
  const turns = turnsFromSession(session)
  assert.equal(turns.length, 2)
  assert.equal(turns[0].text, '用 pnpm')
  assert.equal(turns[1].text, '好')
})

test('没有 snapshotEvents 时退回 surface + eventAt', () => {
  const bySeq = new Map([
    [1, { type: 'user/message', seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '甲' }] } }],
  ])
  const session = { surface: { nodes: [1] }, eventAt: (s) => bySeq.get(s) }
  assert.equal(turnsFromSession(session)[0].text, '甲')
})

test('空对象、null 都不炸', () => {
  assert.deepEqual(turnsFromSession(null), [])
  assert.deepEqual(turnsFromSession({}), [])
  assert.deepEqual(turnsFromSession({ snapshotEvents: () => undefined }), [])
})
