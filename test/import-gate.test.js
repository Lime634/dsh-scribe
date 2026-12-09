// 导入闸门：别人的文件进库之前，先在一个"还没生效"的地方检查完。
// 这里测的不是"检查得多细"，而是"没过检查的东西一件都不许留在库里"。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { installPack, libraryPaths, listPacks, readManifest, symlinksIn } from '../src/library.js'

function tmp(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `scribe-gate-${name}-`))
}

function write(root, rel, content) {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, 'utf8')
}

// 一个最小的合格包：index.md + 一个带 type 的概念 + 索引里链到它
function goodPack(root, name = 'ok') {
  const dir = path.join(root, name)
  write(
    dir,
    'index.md',
    '---\nokf_version: "0.3"\ntitle: 示例\ndescription: 测试包\n---\n\n# 示例\n\n* [决定](decisions/x.md) - 一个决定\n',
  )
  write(
    dir,
    'decisions/x.md',
    '---\ntype: Decision\ntitle: 一个决定\ndescription: 一句话。\ngenerated:\n  by: "test/1"\n  at: "2026-12-01T00:00:00Z"\n---\n\n正文。\n',
  )
  return dir
}

const stagedLeftovers = (lib) => {
  const dir = path.join(libraryPaths(lib).state, 'tmp')
  return fs.existsSync(dir) ? fs.readdirSync(dir) : []
}

test('来源里有符号链接：拒绝，并且库里什么都不留', () => {
  const base = tmp('link')
  const lib = path.join(base, 'lib')
  const src = goodPack(base, 'evil')
  fs.symlinkSync('/etc/hostname', path.join(src, 'decisions', 'leak.md'))

  assert.throws(() => installPack({ root: lib, source: src }), /符号链接/)
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).packs, 'evil')), false, 'packs 里不该有半个包')
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).disabled, 'evil')), false, '不合格的链接不该被当成"包"收进 disabled')
  assert.deepEqual(stagedLeftovers(lib), [], '暂存区要清干净')
})

test('符号链接一律算不合格，哪怕它指向包内', () => {
  const base = tmp('inner')
  const dir = path.join(base, 'p')
  write(dir, 'index.md', '# x\n\n* [A](a.md)\n')
  write(dir, 'a.md', '---\ntype: Decision\ntitle: A\n---\n\n正文。\n')
  fs.symlinkSync('a.md', path.join(dir, 'b.md'))
  assert.deepEqual(symlinksIn(dir), ['b.md'])
})

test('来源根本不是包：进 disabled/，packs/ 里不留东西', () => {
  const base = tmp('bad')
  const lib = path.join(base, 'lib')
  const src = path.join(base, 'broken')
  // 形状合法但指向不存在的文件：这是结构问题，任何档都该拦
  write(src, 'index.md', '# 坏包\n\n* [缺](missing.md) - 一个不存在的概念\n')

  const r = installPack({ root: lib, source: src })
  assert.equal(r.ok, false)
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).packs, 'broken')), false)
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).disabled, 'broken')), true)
  assert.equal(listPacks(lib)[0].enabled, false)
  assert.equal(readManifest(lib).packs.broken.conformance, 'fail')
  assert.deepEqual(stagedLeftovers(lib), [])
})

test('合格的包进 packs/，哈希和版本按实际内容算', () => {
  const base = tmp('good')
  const lib = path.join(base, 'lib')
  const r = installPack({ root: lib, source: goodPack(base) })
  assert.equal(r.ok, true)
  assert.equal(r.dir, path.join(libraryPaths(lib).packs, 'ok'))
  assert.ok(fs.existsSync(path.join(r.dir, 'decisions', 'x.md')))
  const rec = readManifest(lib).packs.ok
  assert.match(rec.hash, /^sha256:[0-9a-f]{64}$/)
  assert.equal(rec.conformance, 'pass')
})

test('来源不存在：报错，库里什么都不留', () => {
  const base = tmp('missing')
  const lib = path.join(base, 'lib')
  assert.throws(() => installPack({ root: lib, source: path.join(base, 'nope') }), /不存在|没有这个子目录/)
  assert.deepEqual(fs.readdirSync(libraryPaths(lib).packs), [])
  assert.deepEqual(fs.readdirSync(libraryPaths(lib).disabled), [])
  assert.deepEqual(stagedLeftovers(lib), [])
})

test('不合格的包到了 disabled/ 里也还是原样，内容不被改', () => {
  const base = tmp('keep')
  const lib = path.join(base, 'lib')
  const src = path.join(base, 'broken')
  const body = '---\ntype: Decision\ntitle: 原文\n---\n\n用户写的东西。\n'
  // 形状合法但指向不存在的文件：这是结构问题，任何档都该拦
  write(src, 'index.md', '# 坏包\n\n* [缺](missing.md) - 一个不存在的概念\n')
  write(src, 'x.md', body)

  installPack({ root: lib, source: src })
  assert.equal(fs.readFileSync(path.join(libraryPaths(lib).disabled, 'broken', 'x.md'), 'utf8'), body)
})
