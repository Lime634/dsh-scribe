import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { normalizeLibraries, pickLibrary, readRegistry, writeRegistry, resolveLibraryRef, registryFile } from '../src/libraries.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-libs-'))

test('配置里的 libraries 支持字符串和对象两种写法，都补出 id/name', () => {
  const a = path.join(tmp(), 'work-lib')
  const b = path.join(tmp(), 'personal')
  const rows = normalizeLibraries({ libraries: [a, { id: 'me', name: '我的', path: b }], libraryDir: path.join(tmp(), 'x') }, { registry: [] })
  assert.equal(rows[0].id, 'work lib'.replace(' ', '-'))
  assert.equal(rows[0].path, a)
  assert.equal(rows[1].id, 'me')
  assert.equal(rows[1].name, '我的')
})

test('同一个目录只出现一次，配置优先于登记文件', () => {
  const dir = path.join(tmp(), 'shared')
  const rows = normalizeLibraries({ libraries: [{ id: 'from-config', path: dir }], libraryDir: dir }, { registry: [{ id: 'from-registry', path: dir }] })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 'from-config')
})

test('id 冲突时自动加后缀，不静默覆盖', () => {
  const base = tmp()
  const rows = normalizeLibraries({ libraries: [path.join(base, 'a', 'lib'), path.join(base, 'b', 'lib')] }, { registry: [] })
  assert.deepEqual(rows.map((r) => r.id).slice(0, 2), ['lib', 'lib-2'])
})

test('没人声明时才补默认库（声明了就不硬塞 ~/okf-lib）', () => {
  const rows = normalizeLibraries({ libraryDir: path.join(tmp(), 'only') }, { registry: [] })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 'default')
  const declared = normalizeLibraries({ libraries: [path.join(tmp(), 'a')], libraryDir: '/home/x/okf-lib' }, { registry: [] })
  assert.equal(declared.length, 1, '声明了库就不该再塞默认库')
})

test('pickLibrary 认 id / 名字 / 路径，认不出就回第一个', () => {
  const rows = [
    { id: 'work', name: '工作库', path: '/tmp/w' },
    { id: 'me', name: '私人', path: '/tmp/m' },
  ]
  assert.equal(pickLibrary(rows, 'me').path, '/tmp/m')
  assert.equal(pickLibrary(rows, '工作库').id, 'work')
  assert.equal(pickLibrary(rows, '/tmp/m').id, 'me')
  assert.equal(pickLibrary(rows, '不存在的').id, 'work')
  assert.equal(pickLibrary(rows, '').id, 'work')
})

test('登记文件读写出得来回，坏文件当空表而不是崩', () => {
  const file = path.join(tmp(), 'libraries.json')
  writeRegistry([{ id: 'work', name: '工作', path: '/tmp/work' }], file)
  const back = readRegistry(file)
  assert.equal(back.length, 1)
  assert.equal(back[0].id, 'work')
  fs.writeFileSync(file, '{ 坏 json')
  assert.deepEqual(readRegistry(file), [])
})

test('registryFile 可由环境变量改（测试与多机共用一套库时要用）', () => {
  const old = process.env.DSH_SCRIBE_LIBS
  process.env.DSH_SCRIBE_LIBS = '/tmp/x-libs.json'
  try {
    assert.equal(registryFile(), '/tmp/x-libs.json')
  } finally {
    if (old === undefined) delete process.env.DSH_SCRIBE_LIBS
    else process.env.DSH_SCRIBE_LIBS = old
  }
})

test('resolveLibraryRef 给 id 走登记表，给路径就当路径', () => {
  const dir = path.join(tmp(), 'named')
  const rows = normalizeLibraries({ libraries: [{ id: 'named', path: dir }] }, { registry: [] })
  assert.ok(rows.some((r) => r.id === 'named'))
  // 用环境变量把登记文件指到临时表，避免碰到真实用户表
  const file = path.join(tmp(), 'libs.json')
  writeRegistry([{ id: 'named', name: 'named', path: dir }], file)
  const old = process.env.DSH_SCRIBE_LIBS
  process.env.DSH_SCRIBE_LIBS = file
  try {
    assert.equal(resolveLibraryRef('named'), dir)
    assert.equal(resolveLibraryRef(''), path.join(os.homedir(), 'okf-lib'))
  } finally {
    if (old === undefined) delete process.env.DSH_SCRIBE_LIBS
    else process.env.DSH_SCRIBE_LIBS = old
  }
})
