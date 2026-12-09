import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { matchPack, buildSubagentHint } from '../src/hint.js'

const concept = (title, type = 'Fact') => `---
type: ${type}
title: ${title}
description: 一句话。
generated:
  by: "process:test"
  at: "2026-12-01T00:00:00Z"
---

正文。
`

function libOf(packs) {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-hint-'))
  for (const [slug, files] of Object.entries(packs)) {
    const dir = path.join(lib, 'packs', slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'index.md'), `# ${slug}\n`, 'utf8')
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body, 'utf8')
  }
  return lib
}

test('按任务文本挑包：命中哪包就给哪包', () => {
  const lib = libOf({
    'agent-engineering': { 'a.md': concept('函数调用的三项能力'), 'b.md': concept('工具误用代价') },
    'local-okf': { 'c.md': concept('番茄工作法') },
  })
  const m = matchPack({ lib, task: '函数调用和工具误用怎么权衡' })
  assert.equal(m.slug, 'agent-engineering')
  assert.ok(m.titles.length > 0)
  assert.ok(m.titles.some((t) => /函数调用|工具误用/.test(t.title)))
})

test('没有任务、没有概念、完全没命中：一律返回 null（回退全局地图）', () => {
  const lib = libOf({ p: { 'a.md': concept('函数调用') } })
  assert.equal(matchPack({ lib, task: '' }), null)
  assert.equal(matchPack({ lib, task: '   ' }), null)
  assert.equal(matchPack({ lib: fs.mkdtempSync(path.join(os.tmpdir(), 'empty-')), task: '函数调用' }), null)
  assert.equal(matchPack({ lib, task: '番茄工作法' }), null)
})

test('提示给的是入口不是闸门：包含 index.md、切入口、以及"翻全库"的退路', () => {
  const lib = libOf({ 'agent-engineering': { 'a.md': concept('函数调用的三项能力') } })
  const hint = buildSubagentHint({ lib, task: '函数调用', askPath: '/opt/ask.mjs' })
  assert.equal(hint.slug, 'agent-engineering')
  assert.match(hint.text, /index\.md/)
  assert.match(hint.text, /\/packs\/agent-engineering/)
  assert.match(hint.text, /翻全库/)
  assert.match(hint.text, /\/opt\/ask\.mjs/)
  // 只给候选，不下禁令：不能写"只看这个包"
  assert.doesNotMatch(hint.text, /只看|不要翻|禁止/)
})

test('提示本身要比全库地图短：这是选它的理由', () => {
  const lib = libOf({ 'agent-engineering': { 'a.md': concept('函数调用的三项能力') } })
  const hint = buildSubagentHint({ lib, task: '函数调用', askPath: '/opt/ask.mjs' })
  assert.ok(hint.text.length < 400, `实际 ${hint.text.length} 字符`)
})
