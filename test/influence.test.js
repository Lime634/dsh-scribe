import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  influenceFile,
  appendInfluence,
  readInfluence,
  summarizeInfluence,
  approxTokens,
  hitBrief,
} from '../src/influence.js'

const tmpLib = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-influence-'))
const DAY = 24 * 60 * 60 * 1000

test('日志写进 <库>/.state/，不写进包目录', () => {
  const lib = tmpLib()
  assert.equal(influenceFile(lib), path.join(lib, '.state', 'influence.jsonl'))
  assert.equal(appendInfluence(lib, { kind: 'recall', tokens: 57 }), true)
  assert.ok(fs.existsSync(influenceFile(lib)))
  assert.equal(fs.existsSync(path.join(lib, 'influence.jsonl')), false)
})

test('读回来按时间升序，坏行跳过（一行坏了不能整个看板打不开）', () => {
  const lib = tmpLib()
  fs.mkdirSync(path.join(lib, '.state'), { recursive: true })
  const now = Date.now()
  fs.writeFileSync(
    influenceFile(lib),
    [
      JSON.stringify({ ts: now - 1000, kind: 'recall', tokens: 57 }),
      '{ 这不是 JSON',
      '',
      JSON.stringify({ ts: now - 500, kind: 'ask', q: 'RAG', hits: [{ key: 'a/b', title: 'B' }] }),
      JSON.stringify({ kind: 'no-ts' }),
    ].join('\n'),
    'utf8',
  )
  const events = readInfluence(lib, { now })
  assert.deepEqual(
    events.map((e) => e.kind),
    ['recall', 'ask'],
  )
})

test('只统计认识的 kind，未知事件不会把看板撑坏', () => {
  const now = Date.now()
  const events = [
    { ts: now, kind: 'recall', tokens: 60, session: 's1' },
    { ts: now, kind: 'ask', hits: [{}, {}], session: 's1' },
    { ts: now, kind: 'open' },
    { ts: now, kind: 'distill', written: ['a', 'b', 'c'] },
    { ts: now, kind: 'distill-ish' },
  ]
  const s = summarizeInfluence(events, { now })
  assert.deepEqual(s.totals, { recall: 1, recallTokens: 60, ask: 1, hits: 2, open: 1, distill: 1, produced: 3, sessions: 1 })
  const today = s.days[s.days.length - 1]
  assert.equal(today.recall, 1)
  assert.equal(today.hits, 2)
  assert.equal(s.days.length, 7)
})

test('超过 7 天的事件不进看板', () => {
  const now = Date.now()
  const s = summarizeInfluence([{ ts: now - 9 * DAY, kind: 'recall' }, { ts: now, kind: 'recall' }], { now })
  assert.equal(s.totals.recall, 1)
})

test('token 估算：中文按字、英文按 4 字一个，量级对得上', () => {
  assert.equal(approxTokens(''), 0)
  assert.equal(approxTokens('四个汉字'), 4)
  assert.equal(approxTokens('abcdefgh'), 2)
  // 库里那段召回指针对外宣称约 57 token，估算应该落在同一量级
  const recall =
    '本地 OKF 知识库在 `/home/lime/okf-lib/packs/`。回答项目外的事实前，先读相关包的 index.md，再打开对应概念；答案以该条目为依据。'
  const n = approxTokens(recall)
  assert.ok(n > 30 && n < 90, `估算 ${n} 应在 30–90 之间`)
})

test('命中记录只留能看懂的字段，不复制正文', () => {
  const brief = hitBrief({ key: 'pack/rel.md', slug: 'pack', title: '标题', type: 'Fact', score: 9, body: '正文'.repeat(99) })
  assert.deepEqual(brief, { key: 'pack/rel.md', slug: 'pack', title: '标题', type: 'Fact' })
  assert.equal('body' in brief, false)
})

test('日志超过上限会滚掉，不会无限长', () => {
  const lib = tmpLib()
  fs.mkdirSync(path.join(lib, '.state'), { recursive: true })
  fs.writeFileSync(influenceFile(lib), 'x'.repeat(2 * 1024 * 1024 + 10))
  appendInfluence(lib, { kind: 'recall', tokens: 1 })
  const size = fs.statSync(influenceFile(lib)).size
  assert.ok(size < 1024, `滚掉后应只剩新写的一条，实际 ${size}`)
})
