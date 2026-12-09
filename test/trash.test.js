// 删除是可撤销的：移进回收站，撤销是一次移动。
// 这里测"删掉的还在"和"改过的照原样回来"，不测 UI。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  ensureLibrary,
  libraryPaths,
  listDownloads,
  listTrash,
  readManifest,
  removeDownload,
  restoreTrash,
  writeManifest,
} from '../src/library.js'

function lib(name) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), `scribe-trash-${name}-`)), 'lib')
  ensureLibrary(root)
  return root
}

function makeDownload(root, slug, body = '正文。') {
  const dir = path.join(libraryPaths(root).downloads, slug)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.md'), '# 包\n\n* [A](a.md) - 一\n', 'utf8')
  fs.writeFileSync(path.join(dir, 'a.md'), `---\ntype: Metric\ntitle: A\n---\n\n${body}\n`, 'utf8')
  return dir
}

test('删除是把目录移进回收站，不是销毁', () => {
  const root = lib('move')
  const dir = makeDownload(root, 'acme', '原来的内容')
  const r = removeDownload({ root, slug: 'acme' })

  assert.equal(r.ok, true)
  assert.ok(r.trash, '要给一个撤销用的 id')
  assert.equal(fs.existsSync(dir), false, '下载区里不该还留着')
  assert.match(fs.readFileSync(path.join(libraryPaths(root).state, 'trash', r.trash, 'a.md'), 'utf8'), /原来的内容/)
  assert.deepEqual(listDownloads(root), [])
})

test('撤销：目录和账本条目一起回来', () => {
  const root = lib('undo')
  makeDownload(root, 'acme')
  const before = {
    source: 'https://example.com/a.git',
    commit: 'abc123',
    enabled: false,
    state: 'downloads',
    conformance: 'pass',
  }
  const m = readManifest(root)
  m.packs.acme = before
  writeManifest(root, m)

  const r = removeDownload({ root, slug: 'acme' })
  assert.equal(readManifest(root).packs.acme, undefined, '账本条目先删掉')

  const back = restoreTrash({ root, id: r.trash })
  assert.equal(back.slug, 'acme')
  assert.ok(fs.existsSync(path.join(libraryPaths(root).downloads, 'acme', 'a.md')))
  assert.deepEqual(readManifest(root).packs.acme, before, '撤销要把追溯还回去')
  assert.deepEqual(listTrash({ root }), [], '撤销之后回收站里不留副本')
})

test('撤销只认回收站里真有的 id，路径拼不出去', () => {
  const root = lib('id')
  makeDownload(root, 'acme')
  const r = removeDownload({ root, slug: 'acme' })

  assert.throws(() => restoreTrash({ root, id: '不存在的 id' }), /回收站里没有/)
  assert.throws(() => restoreTrash({ root, id: '' }), /回收站里没有/)
  assert.throws(() => restoreTrash({ root, id: '../manifest' }), /回收站里没有/)
  assert.throws(() => restoreTrash({ root, id: `${r.trash}/../../x` }), /回收站里没有/)
  // 这些都不该动到别的东西
  assert.ok(fs.existsSync(path.join(libraryPaths(root).state, 'trash', r.trash)))
})

test('原地已经有同名包时，撤销报错而不是覆盖', () => {
  const root = lib('collide')
  makeDownload(root, 'acme')
  const r = removeDownload({ root, slug: 'acme' })
  makeDownload(root, 'acme', '后来新下的')
  assert.throws(() => restoreTrash({ root, id: r.trash }), /已经有同名包/)
  assert.match(fs.readFileSync(path.join(libraryPaths(root).downloads, 'acme', 'a.md'), 'utf8'), /后来新下的/)
})

test('同名的两个包在同一秒删掉，也各占一个位置', () => {
  const root = lib('twice')
  const at = new Date('2026-12-08T04:00:00Z')
  makeDownload(root, 'acme')
  const a = removeDownload({ root, slug: 'acme', now: at })
  makeDownload(root, 'acme')
  const b = removeDownload({ root, slug: 'acme', now: at })
  assert.notEqual(a.trash, b.trash)
  assert.equal(listTrash({ root }).length, 2)
})

test('回收站只留最近 20 项', () => {
  const root = lib('prune')
  for (let i = 0; i < 22; i++) {
    const slug = `p${String(i).padStart(2, '0')}`
    makeDownload(root, slug)
    removeDownload({ root, slug, now: new Date(Date.UTC(2026, 11, 8, 4, 0, i)) })
  }
  const rows = listTrash({ root })
  assert.equal(rows.length, 20)
  // 最早的两个被清掉了，最新的还在
  assert.equal(rows.some((r) => r.slug === 'p00'), false)
  assert.equal(rows[0].slug, 'p21')
  const bin = path.join(libraryPaths(root).state, 'trash')
  assert.equal(fs.readdirSync(bin).filter((n) => n.endsWith('.json')).length, 20, '边车文件跟着清')
})

test('删除不存在的东西要报错，不能静默成功', () => {
  const root = lib('missing')
  assert.throws(() => removeDownload({ root, slug: 'nope' }), /下载区没有这个包/)
})
