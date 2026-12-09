// 冷热对账：笔记是人的，所以只报告、不合并、不删除。
// 四种状态各测一次，外加"看起来一样"和"只看不写"。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initBundle } from '../src/apply.js'
import { serializeConcept, writeAtomic } from '../src/bundle.js'
import { projectNotes, reconcileNotes, notesDirFor } from '../src/project.js'

function setup(concepts) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-rec-'))
  const root = path.join(parent, 'okf')
  initBundle({ root, title: '测试包' })
  const add = (rel, meta, body) => writeAtomic(path.join(root, rel), serializeConcept(meta, body))
  for (const [rel, meta, body] of concepts) add(rel, meta, body)
  return { parent, root, add, notes: path.join(parent, 'notes') }
}

const meta = (over = {}) => ({
  type: 'Decision',
  title: '放弃训练集原料',
  description: '不现实。',
  status: 'draft',
  generated: { by: 'dsh-scribe/0.9.3', at: '2026-12-07T11:00:00Z' },
  ...over,
})
const BODY = '训练集原料这个目标不现实，不要了。\n'

const noteFile = (notes, rel) => path.join(notes, rel)

test('新增：冷层有、笔记没有，写一条并记下来', () => {
  const { root, notes } = setup([['decisions/x.md', meta(), BODY]])
  const r = projectNotes({ root, notesDir: notes })
  assert.equal(r.written, 1)
  assert.deepEqual(r.states.written, ['decisions/x.md'])
  assert.ok(fs.existsSync(noteFile(notes, 'decisions/x.md')))

  // 再跑一次：什么都不用做
  const again = projectNotes({ root, notesDir: notes })
  assert.equal(again.written, 0)
  assert.equal(again.kept, 1)
  assert.equal(again.updated, 0)
})

test('冷层变了、笔记没被动过：重新投影', () => {
  const { root, notes, add } = setup([['decisions/x.md', meta(), BODY]])
  projectNotes({ root, notesDir: notes })
  add('decisions/x.md', meta({ title: '放弃训练集原料（已确认）' }), BODY)

  const r = projectNotes({ root, notesDir: notes })
  assert.equal(r.updated, 1)
  assert.deepEqual(r.states.updated, ['decisions/x.md'])
  assert.match(fs.readFileSync(noteFile(notes, 'decisions/x.md'), 'utf8'), /已确认/)
  // 第二次不再重复更新
  assert.equal(projectNotes({ root, notesDir: notes }).updated, 0)
})

test('人改过：不覆盖，而且下一次还是"人改过"', () => {
  const { root, notes, add } = setup([['decisions/x.md', meta(), BODY]])
  projectNotes({ root, notesDir: notes })
  const file = noteFile(notes, 'decisions/x.md')
  fs.appendFileSync(file, '\n我自己加的一段。\n')

  const first = projectNotes({ root, notesDir: notes })
  assert.equal(first.edited, 1)
  assert.deepEqual(first.states.edited, ['decisions/x.md'])
  assert.equal(first.updated, 0)
  assert.match(fs.readFileSync(file, 'utf8'), /我自己加的一段/)

  // 冷层又变了也不碰它
  add('decisions/x.md', meta({ title: '换了标题' }), BODY)
  const second = projectNotes({ root, notesDir: notes })
  assert.equal(second.edited, 1)
  assert.equal(second.updated, 0)
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /换了标题/)
})

test('冷层已移除：笔记留着，报一次', () => {
  const { root, notes } = setup([['decisions/x.md', meta(), BODY]])
  projectNotes({ root, notesDir: notes })
  fs.rmSync(path.join(root, 'decisions/x.md'))

  const r = projectNotes({ root, notesDir: notes })
  assert.equal(r.gone, 1)
  assert.deepEqual(r.states.gone, ['decisions/x.md'])
  assert.ok(fs.existsSync(noteFile(notes, 'decisions/x.md')), '删除是人的事，程序不动')
  // 记录清掉之后不再反复报同一条
  assert.equal(projectNotes({ root, notesDir: notes }).gone, 0)
})

test('认领：内容正好是我们会写的，就当成自己的', () => {
  const { root, notes } = setup([['decisions/x.md', meta(), BODY]])
  projectNotes({ root, notesDir: notes })
  // 模拟升级前留下的笔记：删掉记录，笔记还在
  const store = path.join(notes, '.scribe')
  for (const f of fs.readdirSync(store)) fs.rmSync(path.join(store, f))

  const r = projectNotes({ root, notesDir: notes })
  assert.deepEqual(r.states.claimed, ['decisions/x.md'])
  assert.equal(r.edited, 0, '认领不该被当成"人改过"')
})

test('没有记录的陌生笔记：不认领、不覆盖，只报告', () => {
  const { root, notes } = setup([['decisions/x.md', meta(), BODY]])
  fs.mkdirSync(path.join(notes, 'decisions'), { recursive: true })
  fs.writeFileSync(noteFile(notes, 'decisions/x.md'), '# 我自己写的笔记\n\n别动它。\n', 'utf8')

  const r = projectNotes({ root, notesDir: notes })
  assert.deepEqual(r.states.edited, ['decisions/x.md'])
  assert.equal(r.written, 0)
  assert.match(fs.readFileSync(noteFile(notes, 'decisions/x.md'), 'utf8'), /别动它/)
})

test('只看不写：报告一样，磁盘上一个字节都不动', () => {
  const { root, notes, add } = setup([['decisions/x.md', meta(), BODY], ['constraints/y.md', meta({ title: 'Y' }), 'Y。\n']])
  projectNotes({ root, notesDir: notes })
  fs.rmSync(path.join(root, 'constraints/y.md'))
  add('decisions/x.md', meta({ title: '改了' }), BODY)
  const before = fs.readFileSync(noteFile(notes, 'decisions/x.md'), 'utf8')

  const r = reconcileNotes({ root, notesDir: notes, apply: false })
  assert.deepEqual(r.states.updated, ['decisions/x.md'])
  assert.equal(r.updated, 1)
  assert.equal(fs.readFileSync(noteFile(notes, 'decisions/x.md'), 'utf8'), before)
  // 干跑不写记录：下一次真跑还要报同样的事
  const real = projectNotes({ root, notesDir: notes })
  assert.equal(real.updated, 1)
})

test('notesDir 相对路径按包目录的上一级算', () => {
  const root = path.join(os.tmpdir(), 'x', 'okf')
  assert.equal(notesDirFor(root, 'notes'), path.join(os.tmpdir(), 'x', 'notes'))
  assert.equal(notesDirFor(root, '/abs/notes'), '/abs/notes')
})
