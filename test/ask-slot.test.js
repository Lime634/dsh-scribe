import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ask = path.join(here, '..', 'tools', 'ask.mjs')

test('ask --slot：直接报某槽的填料，标出已失效的出处，不检索', () => {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-ask-'))
  const pack = path.join(lib, 'packs', 'demo')
  fs.mkdirSync(path.join(pack, 'facts'), { recursive: true })
  fs.writeFileSync(path.join(pack, 'facts', 'x.md'), '---\ntype: Fact\ntitle: x\n---\n\nx\n')
  const state = path.join(lib, 'packs', '.scribe', 'demo')
  fs.mkdirSync(state, { recursive: true })
  fs.writeFileSync(
    path.join(state, 'slot-index.json'),
    JSON.stringify({
      slots: {
        'f/s': {
          top_score: 0.8,
          facts: [
            { title: '还在', path: 'demo/facts/x.md', score: 0.8 },
            { title: '没了', path: 'gone/facts/y.md', score: 0.7 },
          ],
        },
      },
    }),
  )
  const r = spawnSync(process.execPath, [ask, '--lib', lib, '--slot', 'f/s', '--json'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.slots.length, 1)
  assert.equal(out.slots[0].slot, 's')
  assert.equal(out.slots[0].materials[0].exists, true)
  assert.equal(out.slots[0].materials[1].exists, false)

  const missing = spawnSync(process.execPath, [ask, '--lib', lib, '--slot', 'nope/x'], { encoding: 'utf8' })
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /没有 nope\/x 的填料记录/)
})
