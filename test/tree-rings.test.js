import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 树的几何在浏览器里算（要能一层层钻进去），所以用和 markdown.js 同一套办法测：
// eval 那个文件，直接调它挂到全局的函数。
const viewer = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'viewer')
const loadInline = (file, expression) => {
  const src = fs.readFileSync(path.join(viewer, file), 'utf8')
  return new Function(`${src}\n;return ${expression}`)()
}
const OKFTree = loadInline('tree.js', 'globalThis.OKFTree')

const leaf = (id, type, tag) => ({ id, label: id, type, tags: tag ? [tag] : [], color: '#0ea5e9' })

test('三层环的角度恒好绕满一圈，且没有缝', () => {
  const leaves = [
    leaf('a/1', 'Fact', 'x'), leaf('a/2', 'Fact', 'x'), leaf('a/3', 'Fact', 'y'),
    leaf('b/1', 'Procedure', 'z'),
  ]
  const r = OKFTree.buildRings(leaves)
  assert.equal(r.total, 4)
  assert.equal(r.types.length, 2)
  assert.equal(r.tags.length, 3)
  assert.equal(r.leaves.length, 4)
  const sum = r.types.reduce((s, t) => s + t.span, 0)
  assert.ok(Math.abs(sum - Math.PI * 2) < 1e-6, `类型环要满圈：${sum}`)
  const tags = r.tags.reduce((s, t) => s + t.span, 0)
  assert.ok(Math.abs(tags - Math.PI * 2) < 1e-6, '主题环也要满圈')
  // 相邻扇区首尾相接
  const sorted = r.types.slice().sort((a, b) => a.angle - b.angle)
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(Math.abs(sorted[i - 1].angle + sorted[i - 1].span - sorted[i].angle) < 1e-6)
  }
})

test('扇区角度 ∝ 条数：568 条的类型就该占 568/881 圈', () => {
  const leaves = []
  for (let i = 0; i < 30; i++) leaves.push(leaf(`a/${i}`, 'Fact', 'x'))
  for (let i = 0; i < 10; i++) leaves.push(leaf(`b/${i}`, 'Procedure', 'y'))
  const r = OKFTree.buildRings(leaves)
  const fact = r.types.find((t) => t.key === 'Fact')
  assert.ok(Math.abs(fact.span - (30 / 40) * Math.PI * 2) < 1e-6)
  assert.equal(fact.count, 30)
})

test('确定性：同一份输入两次一模一样', () => {
  const make = () => [leaf('b/1', 'Procedure', 'z'), leaf('a/1', 'Fact', 'x'), leaf('a/2', 'Fact', 'y')]
  assert.deepEqual(OKFTree.buildRings(make()), OKFTree.buildRings(make()))
})

test('没有主题的条目落到"未分类"，不会丢', () => {
  const r = OKFTree.buildRings([leaf('a', 'Fact', ''), leaf('b', 'Fact', 'x')])
  assert.equal(r.total, 2)
  assert.ok(r.tags.some((t) => t.label === '未分类'))
  assert.equal(r.leaves.length, 2)
})

test('空输入不抛：三个环都是空的', () => {
  const r = OKFTree.buildRings([])
  assert.equal(r.total, 0)
  assert.deepEqual([r.types.length, r.tags.length, r.leaves.length], [0, 0, 0])
})
