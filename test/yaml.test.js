import test from 'node:test'
import assert from 'node:assert/strict'
import { parseYaml } from '../src/yaml.js'

test('标量、引号、行内映射', () => {
  const out = parseYaml(`
type: Preference
title: "Python 依赖用 uv 管理"
description: 用 uv，不用 poetry。
status: stable
generated: { by: human:lime, at: 2026-12-05T10:12:00Z }
okf_version: "0.3"
license: CC-BY-4.0
`)
  assert.equal(out.type, 'Preference')
  assert.equal(out.title, 'Python 依赖用 uv 管理')
  assert.equal(out.generated.by, 'human:lime')
  assert.equal(out.generated.at, '2026-12-05T10:12:00Z')
  assert.equal(out.okf_version, '0.3')
})

test('block 序列 + 每项是映射', () => {
  const out = parseYaml(`
type: Procedure
sources:
  - id: s1
    resource: https://example.com/spec
    title: 规范
  - id: s2
    resource: docs/a.md
`)
  assert.equal(out.sources.length, 2)
  assert.equal(out.sources[0].resource, 'https://example.com/spec')
  assert.equal(out.sources[1].id, 's2')
})

test('行内序列里放映射', () => {
  const out = parseYaml(`
verified: [{ by: human:lime, at: 2026-12-07T18:00:00Z }]
`)
  assert.equal(out.verified.length, 1)
  assert.equal(out.verified[0].by, 'human:lime')
})

test('注释被剥掉，URL 里的 # 保留', () => {
  const out = parseYaml(`
title: 甲  # 这是注释
resource: https://example.com/a#frag
`)
  assert.equal(out.title, '甲')
  assert.equal(out.resource, 'https://example.com/a#frag')
})

test('不认识的写法要抛错，不能猜', () => {
  assert.throws(() => parseYaml('title: 甲\n  缩进不对: 乙'), /多余的缩进或内容/)
})

test('空输入返回空映射', () => {
  assert.deepEqual(parseYaml(''), {})
})
