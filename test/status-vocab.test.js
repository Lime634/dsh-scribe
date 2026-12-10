import test from 'node:test'
import assert from 'node:assert/strict'
// 状态词统一：确认写 stable，读的时候旧写法 confirmed 仍认
test('确认写 stable，旧写法 confirmed 仍被当成已确认', async () => {
  const { isConfirmedDoc, validateCase } = await import('../src/blueprint/schema.js')
  const ok = { type: 'Case', status: 'stable', verified: [{ by: 'human:x', at: '2026-12-11T00:00:00Z' }] }
  const legacy = { ...ok, status: 'confirmed' }
  const noEvidence = { ...ok, verified: [] }
  assert.equal(isConfirmedDoc(ok), true)
  assert.equal(isConfirmedDoc(legacy), true)
  assert.equal(isConfirmedDoc(noEvidence), false)
  assert.equal(isConfirmedDoc({ ...ok, status: 'deprecated' }), false)
  // 旧写法还给一条迁移提示，不是硬错
  const issues = validateCase({ doc: { ...legacy, title: 'a', type: 'Case', family: 'f', sources: [{ id: 's1', resource: 'https://e.org' }] }, body: '' })
  assert.ok(issues.some((i) => i.code === 'W_LEGACY_STATUS' && i.level === 'WARN'))
})
