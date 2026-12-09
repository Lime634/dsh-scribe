import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initBundle } from '../src/apply.js'
import { serializeConcept, writeAtomic } from '../src/bundle.js'
import { project, normalizeProjections } from '../src/project.js'

function bundleWith(concepts) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-project-'))
  const root = path.join(parent, 'okf')
  initBundle({ root, title: '测试包' })
  for (const [rel, meta, body] of concepts) {
    writeAtomic(path.join(root, rel), serializeConcept(meta, body))
  }
  return { parent, root }
}

const sample = (over = {}) => ({
  meta: {
    type: 'Decision',
    title: '放弃训练集原料',
    description: '训练集原料这个目标不现实。',
    status: 'draft',
    generated: { by: 'dsh-scribe/0.4.0', at: '2026-12-07T11:00:00Z' },
    sources: [{ id: 's1', resource: 'conversation transcript', author: 'human:owner' }],
    ...over,
  },
  body: '训练集原料这个目标不现实，不要了。[^s1]\n\n[^s1]: 用户口述（human:owner），dsh-scribe 转录\n',
})

test('笔记：一条一文件，人读的形状，没有 frontmatter', () => {
  const { parent, root } = bundleWith([['decisions/x.md', sample().meta, sample().body]])
  const r = project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  const notes = r.ok.find((p) => p.name === 'notes').detail
  assert.equal(notes.written, 1)
  const file = path.join(parent, 'notes', 'decisions/x.md')
  const text = fs.readFileSync(file, 'utf8')
  assert.ok(text.startsWith('# 放弃训练集原料'))
  assert.ok(!text.startsWith('---'), '笔记没有 frontmatter，随便改')
  assert.match(text, /来源：用户口述（human:owner）/)
  assert.match(text, /类别：Decision/)
  assert.match(text, /记于：2026-12-07/)
})

test('笔记索引：最近 + 按类别，链接指向笔记', () => {
  const { parent, root } = bundleWith([
    ['decisions/x.md', sample().meta, sample().body],
    ['constraints/y.md', { ...sample().meta, type: 'Constraint', title: '锁文件提交', description: '锁文件必须提交。', generated: { by: 'dsh-scribe/0.4.0', at: '2026-12-06T10:00:00Z' } }, '锁文件必须提交。\n'],
  ])
  project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  const index = fs.readFileSync(path.join(parent, 'notes', 'INDEX.md'), 'utf8')
  assert.match(index, /## 最近/)
  assert.match(index, /## 按类别/)
  assert.match(index, /### decisions/)
  assert.match(index, /\[放弃训练集原料\]\(decisions\/x\.md\)/)
  assert.ok(index.indexOf('放弃训练集原料') < index.indexOf('锁文件提交'), '12-07 的排在 12-06 前面')
})

test('手改过的笔记不会被覆盖', () => {
  const { parent, root } = bundleWith([['decisions/x.md', sample().meta, sample().body]])
  project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  const file = path.join(parent, 'notes', 'decisions/x.md')
  fs.appendFileSync(file, '\n我自己加的一段。\n')
  const r = project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  const notes = r.ok.find((p) => p.name === 'notes').detail
  assert.equal(notes.written, 0)
  assert.equal(notes.kept, 1)
  assert.match(fs.readFileSync(file, 'utf8'), /我自己加的一段/)
})

test('已弃用：笔记末尾追加一行，只追加一次', () => {
  const { parent, root } = bundleWith([
    ['decisions/x.md', sample({ status: 'deprecated', superseded_by: '/decisions/z.md' }).meta, sample().body],
  ])
  project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  project({ root, projections: ['okf', 'notes'], notesDir: 'notes' })
  const text = fs.readFileSync(path.join(parent, 'notes', 'decisions/x.md'), 'utf8')
  assert.equal(text.match(/已弃用/g).length, 1)
  assert.match(text, /见 \/decisions\/z\.md/)
})

test('只要包时，不产生笔记目录', () => {
  const { parent, root } = bundleWith([['decisions/x.md', sample().meta, sample().body]])
  const r = project({ root, projections: ['okf'], notesDir: 'notes' })
  assert.deepEqual(r.ok.map((p) => p.name), ['okf'])
  assert.equal(fs.existsSync(path.join(parent, 'notes')), false)
})

test('未知投影直接报错，不静默忽略', () => {
  assert.throws(() => normalizeProjections(['okf', 'memory']), /未知投影/)
  assert.deepEqual(normalizeProjections(undefined), ['okf', 'notes'])
  assert.deepEqual(normalizeProjections([]), ['okf'])
})
