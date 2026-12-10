import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { xlsx, docx, zip } from '../src/ooxml.js'
import { buildOffice, markdownBlocks } from '../src/export-office.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-ooxml-'))

// 用系统的 unzip 解压再读：自己写的 zip 必须能被别人的工具打开，这是硬要求。
// 不拿 `unzip -p` 指定条目——它把参数当通配模式，`[Content_Types].xml` 这种名字会被当成字符类。
const hasUnzip = () => fs.existsSync('/usr/bin/unzip')
const unzipAll = (file) => {
  const dir = tmp()
  execFileSync('unzip', ['-qq', '-o', file, '-d', dir])
  return dir
}
const unzipEntry = (file, entry) => {
  if (!hasUnzip()) return null
  const dir = unzipAll(file)
  return fs.readFileSync(path.join(dir, entry), 'utf8')
}

test('zip 能被 unzip 打开，条目内容一致', () => {
  const dir = tmp()
  const file = path.join(dir, 'a.zip')
  fs.writeFileSync(file, zip([{ name: 'a.txt', data: '你好' }, { name: 'dir/b.txt', data: 'x'.repeat(500) }]))
  if (!hasUnzip()) return
  assert.equal(unzipEntry(file, 'a.txt'), '你好')
  assert.equal(unzipEntry(file, 'dir/b.txt').length, 500)
})

test('同样内容两次 zip 字节相同（时间戳固定，好比对）', () => {
  const a = zip([{ name: 'a.txt', data: 'hello' }])
  const b = zip([{ name: 'a.txt', data: 'hello' }])
  assert.ok(a.equals(b))
})

test('xlsx：表头、文本、数字都进去了，且结构是合法的 OOXML 包', () => {
  const dir = tmp()
  const file = path.join(dir, 'a.xlsx')
  fs.writeFileSync(file, xlsx({ sheet: '验收', columns: ['槽', '值'], rows: [['baseline', 0], ['verify', '通过']] }))
  if (!hasUnzip()) return
  for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) {
    assert.ok(unzipEntry(file, part).length > 0, `缺部件 ${part}`)
  }
  const sheet = unzipEntry(file, 'xl/worksheets/sheet1.xml')
  assert.match(sheet, /baseline/)
  assert.match(sheet, /<v>0<\/v>/)
  assert.match(unzipEntry(file, 'xl/workbook.xml'), /验收/)
})

test('docx：标题、表格、段落都在 document.xml 里，表格带 tblGrid', () => {
  const dir = tmp()
  const file = path.join(dir, 'a.docx')
  fs.writeFileSync(file, docx({ title: '报告', blocks: [{ kind: 'heading', text: '验收' }, { kind: 'table', head: ['槽', '状态'], rows: [['baseline', 'unknown']] }, { text: '正文' }] }))
  if (!hasUnzip()) return
  const body = unzipEntry(file, 'word/document.xml')
  assert.match(body, /报告/)
  assert.match(body, /<w:tblGrid>/)
  assert.match(body, /baseline/)
  assert.match(body, /正文/)
  // 表格没有网格会被 Word 排成一列（第 139 轮踩过）
  assert.equal(body.match(/<w:gridCol /g).length, 2)
})

test('markdownBlocks：标题、表格、列表、代码块各归各位', () => {
  const md = ['# 标题', '', '段落一行', '', '| A | B |', '|---|---|', '| 1 | 2 |', '', '- 列表项', '', '```', 'code', '```'].join('\n')
  const blocks = markdownBlocks(md)
  assert.equal(blocks[0].kind, 'heading')
  assert.ok(blocks.some((b) => b.kind === 'table' && b.rows.length === 1 && b.head.length === 2))
  assert.ok(blocks.some((b) => b.text === '· 列表项'))
  assert.ok(!blocks.some((b) => String(b.text ?? '').includes('code')), '代码块整段跳过')
})

test('markdownBlocks 去掉行内 markdown 记号', () => {
  const blocks = markdownBlocks('这是**计划**，不是 `report.json`')
  assert.equal(blocks[0].text, '这是计划，不是 report.json')
})

test('buildOffice：以 check.json 为主轴拼验收表，缺槽也要列出来', () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ name: '演示项目', stage: 'check', updatedAt: '2026-12-11T00:00:00Z' }))
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ slots: [{ slot: 'a', values: { n: 3 }, provenance: ['src/x'] }] }))
  fs.writeFileSync(path.join(dir, 'check.json'), JSON.stringify({ results: [{ slot: 'a', criterion: 'n == 3', state: 'pass', why: 'n=3' }, { slot: 'b', criterion: 'm == 0', state: 'unknown', why: '没有 m' }] }))
  fs.writeFileSync(path.join(dir, 'PLAN.md'), '# 计划\n\n一段话。\n')
  const built = buildOffice({ dir })
  assert.equal(built.name, '演示项目')
  assert.deepEqual(built.counts, { pass: 1, fail: 0, unknown: 1 })
  assert.deepEqual(built.rows.map((r) => r.slot), ['a', 'b'])
  assert.equal(built.rows[0].values, 'n=3')
  assert.equal(built.files[1].mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
})

test('buildOffice：没有验收结果时只列报告里的槽，状态记未定', () => {
  const dir = tmp()
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ name: 'p' }))
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ slots: [{ slot: 'x', values: { k: 1 } }] }))
  const built = buildOffice({ dir })
  assert.equal(built.rows.length, 1)
  assert.equal(built.rows[0].state, 'unknown')
  assert.match(built.rows[0].why, /没跑过/)
})
