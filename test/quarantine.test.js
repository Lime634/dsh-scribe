import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeQuarantine, listQuarantine, pruneQuarantine } from '../src/quarantine.js'
import { buildRepairPrompt } from '../src/prompts.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-q-'))
const NOW = Date.parse('2026-12-07T10:00:00Z')

test('失败时写下草稿：模型说了什么、卡在哪', () => {
  const root = tmp()
  const file = writeQuarantine(root, {
    runId: 'r1',
    failures: [{ segment: [1, 9], errors: [{ code: 'E_QUOTE_MISS', message: '引用对不上' }] }],
    claims: [{ title: '甲' }],
    now: NOW,
  })
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(rec.runId, 'r1')
  assert.equal(rec.failures[0].errors[0].code, 'E_QUOTE_MISS')
  assert.equal(rec.claims.length, 1)
  assert.equal(listQuarantine(root).count, 1)
})

test('过期草稿会被删掉，新鲜的留着', () => {
  const root = tmp()
  writeQuarantine(root, { runId: 'old', failures: [], now: NOW - 40 * 86400_000 })
  writeQuarantine(root, { runId: 'new', failures: [], now: NOW })
  assert.equal(pruneQuarantine(root, { now: NOW }), 1)
  const left = listQuarantine(root)
  assert.equal(left.count, 1)
  assert.match(left.files[0], /^new/)
})

test('空目录也能列', () => {
  assert.deepEqual(listQuarantine(tmp()), { count: 0, files: [] })
})

test('修复提示词对"引用不支持"给出两种改法', () => {
  const p = buildRepairPrompt('BASE', [{ code: 'E_QUOTE_UNSUPPORTED', message: '覆盖率 0.26' }])
  assert.match(p, /方括号/)
  assert.match(p, /删掉它/)
  assert.match(p, /复读/)
})

test('别的错误不加这段提示', () => {
  const p = buildRepairPrompt('BASE', [{ code: 'E_KIND', message: 'kind 非法' }])
  assert.ok(!p.includes('复读'))
})
