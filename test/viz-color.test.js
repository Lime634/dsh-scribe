// 图的颜色：cytoscape 的颜色解析器不认 CSS Color 4 的空格写法 hsl(176 62% 52%)，
// 解析失败就退回默认灰——整张图看着像没上色。这里守两件事：
// 1) 我们自己产出的五种类型有固定颜色；2) 未知类型也必须是十六进制，不再用空格写法。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildGraph } from '../src/viz.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-color-'))

function writeConcept(root, rel, type, title) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
  fs.writeFileSync(
    path.join(root, rel),
    `---\ntype: ${type}\ntitle: ${title}\ndescription: ${title}的说明。\nstatus: draft\ngenerated: { by: test/0.0.0, at: 2026-12-08T00:00:00Z }\n---\n${title}。\n`,
  )
}

test('五种产出类型都有固定颜色，且都是十六进制', () => {
  const root = tmp()
  const types = ['Fact', 'Procedure', 'Constraint', 'Decision', 'Preference']
  types.forEach((t, i) => writeConcept(root, `facts/${i}.md`, t, `标题${i}`))
  const g = buildGraph(root)
  const colors = Object.fromEntries(g.nodes.map((n) => [n.data.type, n.data.color]))
  for (const t of types) assert.match(colors[t], /^#[0-9a-f]{6}$/, `${t} 要有颜色`)
  const uniq = new Set(types.map((t) => colors[t]))
  assert.equal(uniq.size, types.length, '五种类型不能撞色')
})

test('未知类型的颜色也是十六进制（空格写法的 hsl 会被 cytoscape 丢掉）', () => {
  const root = tmp()
  writeConcept(root, 'facts/x.md', 'Widget', '一个没见过的类型')
  const color = buildGraph(root).nodes[0].data.color
  assert.match(color, /^#[0-9a-f]{6}$/)
})
