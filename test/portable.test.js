import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyResource, partitionClaims, sourcesOf, TRANSCRIPT } from '../src/portable.js'

const files = new Set(['facts/a.md', 'facts/b.md'])

test('公开 URL 算可交付', () => {
  for (const r of ['https://example.com/spec', 'http://example.com', 'doi:10.1145/1234', 'urn:isbn:9780306406157']) {
    assert.equal(classifyResource(r).portable, true, r)
  }
})

test('human:<id> 算可交付（证据就是那个人）', () => {
  const v = classifyResource('human:owner')
  assert.equal(v.portable, true)
  assert.equal(v.kind, 'human')
})

test('包内文件算可交付', () => {
  assert.equal(classifyResource('facts/a.md', { bundleFiles: files }).portable, true)
  assert.equal(classifyResource('./facts/a.md', { bundleFiles: files }).portable, true)
  // 相对当前概念所在目录
  assert.equal(classifyResource('b.md', { bundleFiles: files, baseDir: 'facts' }).portable, true)
})

test('路径字段以 / 开头是从包根算，不是本机绝对路径（§6）', () => {
  assert.equal(classifyResource('/facts/a.md', { bundleFiles: files }).portable, true)
  assert.equal(classifyResource('/assets/paper.pdf', { bundleFiles: new Set(['assets/paper.pdf']) }).portable, true)
  const missing = classifyResource('/assets/nope.pdf', { bundleFiles: files })
  assert.equal(missing.portable, false)
  assert.match(missing.reason, /包内没有这个文件/)
  // 本机绝对路径仍然不算
  assert.equal(classifyResource('/home/me/paper.pdf', { bundleFiles: files }).portable, false)
})

test('仓库路径不算：读者手里没有那个文件', () => {
  for (const r of ['dsh-scribe/docs/architecture.png', 'docs/decisions.md', 'architecture.svg', '../outside.md']) {
    const v = classifyResource(r, { bundleFiles: files })
    assert.equal(v.portable, false, r)
    assert.equal(v.kind, 'unportable')
    assert.ok(v.reason.length > 0)
  }
})

test('本机绝对路径与私有协议不算', () => {
  for (const r of ['/home/someone/x.md', '~/x.md', 'C:\\\\x.md', 'file:///tmp/x.md', 'dsh://session/abc']) {
    assert.equal(classifyResource(r).portable, false, r)
  }
})

test('空 resource 不算', () => {
  for (const r of ['', '   ', null, undefined]) {
    assert.equal(classifyResource(r).portable, false)
    assert.equal(classifyResource(r).kind, 'empty')
  }
})

test('用户条目记成"会话记录 + 作者"，助手条目记成外部证据', () => {
  assert.deepEqual(sourcesOf({ speaker: 'user' }), { id: 's1', resource: TRANSCRIPT, author: 'human:owner' })
  assert.deepEqual(sourcesOf({ speaker: 'user' }, { userName: 'lime' }), {
    id: 's1',
    resource: TRANSCRIPT,
    author: 'human:lime',
  })
  assert.deepEqual(sourcesOf({ speaker: 'assistant', resource: 'https://x.test' }), {
    id: 's1',
    resource: 'https://x.test',
  })
  assert.equal(sourcesOf({ speaker: 'assistant' }), null)
})

test('会话记录是合法来源（§5.1 允许跟不动的范围描述）', () => {
  assert.equal(classifyResource(TRANSCRIPT).portable, true)
})

test('分流：能交付的留下，留不下的带理由交给调用方', () => {
  const { kept, dropped } = partitionClaims([
    { title: '偏好', speaker: 'user', statement: '用 pnpm。' },
    { title: '外部规范', speaker: 'assistant', statement: '……', resource: 'https://example.com/spec' },
    { title: '自家文档', speaker: 'assistant', statement: '……', resource: 'dsh-scribe/docs/architecture.png' },
    { title: '没证据', speaker: 'assistant', statement: '……' },
  ], { sourceText: '参考 https://example.com/spec 这份规范。' })
  assert.deepEqual(kept.map((c) => c.title), ['偏好', '外部规范'])
  assert.deepEqual(dropped.map((d) => d.claim.title), ['自家文档', '没证据'])
  assert.ok(dropped.every((d) => d.code === 'D_UNPORTABLE' && d.message))
  assert.equal(dropped[0].resource, 'dsh-scribe/docs/architecture.png')
  assert.equal(kept[0].resolvedSource, undefined, '用户条目的出处落盘时才定（human:<userName>）')
  assert.equal(kept[1].resolvedSource, 'https://example.com/spec')
})
