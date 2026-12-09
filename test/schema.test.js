import test from 'node:test'
import assert from 'node:assert/strict'
import { validateClaims, splitInferred, stripInferred, KINDS } from '../src/schema.js'

const good = {
  kind: 'preference',
  title: '包管理器',
  statement: '依赖安装用 pnpm。',
  quote: '我打算用 pnpm',
  speaker: 'user',
  certainty: 'certain',
}

test('正常输出通过', () => {
  const r = validateClaims({ claims: [good] })
  assert.equal(r.errors.length, 0)
  assert.equal(r.claims.length, 1)
  assert.equal(r.claims[0].certainty, 'certain')
})

test('上层是裸数组也接受', () => {
  const r = validateClaims([good])
  assert.equal(r.claims.length, 1)
})

test('未知 kind 整批拒绝，不跳过坏的那条', () => {
  const r = validateClaims({ claims: [good, { ...good, kind: 'vibe' }] })
  assert.ok(r.errors.some((e) => e.code === 'E_KIND'))
  assert.deepEqual(r.claims, [], '有错就整批放弃')
})

test('助手条目缺 resource 不在结构层拦（留给可交付性闸门按条丢弃）', () => {
  const r = validateClaims({ claims: [{ ...good, speaker: 'assistant' }] })
  assert.deepEqual(r.errors, [])
  assert.equal(r.claims[0].resource, null)
})

test('空字段与超长字段', () => {
  const r = validateClaims({ claims: [{ ...good, title: '' }, { ...good, statement: '啊'.repeat(500) }] })
  const codes = r.errors.map((e) => e.code)
  assert.ok(codes.includes('E_TITLE'))
  assert.ok(codes.includes('E_STATEMENT'))
})

test('方括号标出的是"补的"，不进覆盖率', () => {
  const s = '依赖安装用 pnpm [在 dsh-scribe 仓库里]，不用 npm。'
  assert.deepEqual(splitInferred(s).inferred, ['在 dsh-scribe 仓库里'])
  assert.ok(!stripInferred(s).includes('dsh-scribe'))
})

test('kind 枚举是封闭的', () => {
  assert.deepEqual(KINDS, ['preference', 'constraint', 'decision', 'procedure', 'fact'])
})
