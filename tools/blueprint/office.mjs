#!/usr/bin/env node
// 把项目导出成业务方能直接打开的 Word / Excel。
//
// 用法：
//   node tools/blueprint/office.mjs --project <项目目录或 runs 下的名字> [--lib <库根>] [--json]
// 退出码：0 写出 · 1 没有这个项目 · 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { writeOffice } from '../../src/export-office.js'
import { resolveLibraryRef } from '../../src/libraries.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const project = argOf('--project', '')
if (!project) {
  console.error('用法：node office.mjs --project <项目目录或名字> [--lib <库根>] [--json]')
  process.exit(2)
}
const lib = resolveLibraryRef(argOf('--lib', process.env.DSH_OKF_LIB || ''))
const dir = path.isAbsolute(project) ? project : path.join(lib, 'runs', project)
if (!fs.existsSync(path.join(dir, 'project.json'))) {
  console.error(`没有这个项目：${dir}（先跑 project.mjs plan 建项目）`)
  process.exit(1)
}
const r = writeOffice({ dir })
if (args.includes('--json')) {
  console.log(JSON.stringify({ ok: true, ...r }))
} else {
  console.log(`${r.name}：${r.slots} 个槽（${r.counts.pass} 通过 · ${r.counts.fail} 失败 · ${r.counts.unknown} 未定）`)
  for (const f of r.files) console.log(`  ${f.file}  ${(f.bytes / 1024).toFixed(1)}KB  ${f.path}`)
}
