// 把示例知识包渲染成一份可以放上 GitHub Pages 的静态页：demo/index.html。
//
// 用途是"点开就能看"：不用装插件、不用配索引，点一下就能看到 881 条概念
// 按类型/主题铺成的树，以及每条概念的正文与出处。
//
//   node tools/build-demo.mjs                 # 读 examples/agent-engineering，写 demo/index.html
//   node tools/build-demo.mjs --dir examples/agent-engineering --out demo
//
// 产物是自包含 HTML（marked、tree.js、样式、数据全内联），离线也能打开。
// 它和插件里的 /okf/sample 用的是同一份渲染代码，所以线上看到的和装完看到的是同一个东西。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildGraph, renderHtml } from '../src/viz.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const dir = path.resolve(root, argOf('--dir', 'examples/agent-engineering'))
const outDir = path.resolve(root, argOf('--out', 'demo'))

if (!fs.existsSync(path.join(dir, 'index.md'))) {
  console.error(`不是一个 OKF 包（缺 index.md）：${dir}`)
  process.exit(2)
}

const graph = buildGraph(dir)
const html = renderHtml(graph, 'Agent Engineering 示例')
fs.mkdirSync(outDir, { recursive: true })
const target = path.join(outDir, 'index.html')
fs.writeFileSync(target, html, 'utf8')

console.log(`写入 ${path.relative(root, target)}`)
console.log(`  概念 ${graph.nodes.length} 条、关系 ${graph.edges.length} 条、${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`)
