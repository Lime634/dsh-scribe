import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildMapText, writeMap, libraryMapFile } from '../src/map.js'
import { initBundle, applyOps } from '../src/apply.js'

function makeLib() {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-map-'))
  const pack = path.join(lib, 'packs', 'demo')
  initBundle({ root: pack, title: '示例包' })
  applyOps({
    root: pack,
    ops: [
      {
        op: 'add',
        path: 'facts/一条.md',
        meta: { type: 'Fact', title: '一条', description: '示例', sources: [{ id: 's1', resource: 'human:lime' }], tags: ['demo'] },
        body: '一条。',
      },
    ],
    runId: 'map-test-1',
  })
  return lib
}

test('地图文本带库路径、绝对命令路径与数量', () => {
  const lib = makeLib()
  const askPath = '/opt/plugin/tools/ask.mjs'
  const text = buildMapText({ lib, askPath })
  assert.ok(text.includes(`${lib}/packs/`))
  assert.ok(text.includes(askPath))
  assert.ok(text.includes('1 个启用的包'))
  assert.ok(text.includes('共 1 条概念'))
  assert.ok(text.includes('本项目实测'))
})

test('地图里不会出现相对路径的命令（换目录就 ENOENT 的那个坑）', () => {
  const text = buildMapText({ lib: makeLib(), askPath: '/opt/plugin/tools/ask.mjs' })
  const line = text.split('\n').find((l) => l.includes('tools/ask.mjs'))
  assert.ok(line.trim().startsWith('node /'), `命令必须是绝对路径：${line}`)
})

test('writeMap 落盘内容与 buildMapText 一致', () => {
  const lib = makeLib()
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-mapfile-')), 'library-map.txt')
  const { text } = writeMap({ lib, askPath: '/opt/plugin/tools/ask.mjs', file })
  assert.equal(fs.readFileSync(file, 'utf8'), text)
})

test('libraryMapFile 固定在插件上一级 .state', () => {
  const p = libraryMapFile('/opt/plugin')
  assert.equal(p, path.join('/opt/plugin', '..', '.state', 'library-map.txt'))
})
