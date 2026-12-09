import test from 'node:test'
import assert from 'node:assert/strict'
import { buildIndex, search } from '../src/similar.js'

const docs = [
  { id: 'preferences/package-manager.md', text: '仓库依赖用 pnpm 安装与锁定；不使用 npm。' },
  { id: 'constraints/lockfile.md', text: '依赖锁文件必须提交进仓库，不得 gitignore。' },
  { id: 'preferences/test-runner.md', text: '单元测试用 Node 内置的 node:test；不引入 jest。' },
  { id: 'constraints/build-output.md', text: 'dist 等构建产物一律 gitignore，不进仓库。' },
  { id: 'notes/ci-pnpm.md', text: 'GitHub Actions 里启用 pnpm 需要 pnpm/action-setup，或用 corepack 手动装。' },
]
const index = buildIndex(docs)
const top = (q) => search(index, q, 3)[0]?.id

test('查询能命中同一主题', () => {
  assert.equal(top('包管理器改用 npm'), 'preferences/package-manager.md')
  assert.equal(top('测试框架选哪个'), 'preferences/test-runner.md')
  assert.equal(top('锁文件要提交吗'), 'constraints/lockfile.md')
})

test('无关查询返回空，不硬凑', () => {
  assert.deepEqual(search(index, '量子色动力学'), [])
})

test('结果按分数降序且不超过 k', () => {
  const r = search(index, 'gitignore 仓库', 2)
  assert.ok(r.length <= 2)
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score)
})
