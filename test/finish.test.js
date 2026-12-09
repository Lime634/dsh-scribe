import test from 'node:test'
import assert from 'node:assert/strict'
import { finishKindOf } from '../index.js'

// DSH 的 finish.reason 是对象 { kind }，不是字符串。
// 之前拿对象和 'stop' 比，永远不等，于是每一次正常结束都被当成异常。
test('finish 原因：对象、字符串、缺失都能读出 kind', () => {
  assert.equal(finishKindOf({ kind: 'stop' }), 'stop')
  assert.equal(finishKindOf({ kind: 'tool-calls' }), 'tool-calls')
  assert.equal(finishKindOf({ kind: 'max-tokens' }), 'max-tokens')
  assert.equal(finishKindOf('length'), 'length')
  assert.equal(finishKindOf(undefined), null)
  assert.equal(finishKindOf({}), null)
  assert.equal(finishKindOf(null), null)
})

test('finish 原因：error 带着 failure 也能读出 kind', () => {
  const reason = { kind: 'error', failure: { code: 'EMPTY_RESPONSE', message: '空回复' } }
  assert.equal(finishKindOf(reason), 'error')
})
