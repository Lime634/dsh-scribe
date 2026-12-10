#!/usr/bin/env node
// 把旧写法 `status: confirmed` 迁到 `status: stable`（案例/蓝图）。
//
// 为什么要迁：`status` 是 OKF 的词（draft/stable/deprecated），"人签过"这件事由
// `verified[]` 表达。我们一度用 confirmed 兼职两件事，结果是库体检（lint）把自家
// 写出来的文件判成"未知 status"——红字抵消了对功能的信任。
//
// 只改"已经是 confirmed 且有 verified"的案例/蓝图：没 verified 的那是脏数据，
// 交给人看，不替它补证据。
//
// 用法：
//   node tools/blueprint/migrate-status.mjs [--lib <库根>] [--pack <包>] [--write] [--json]
// 不加 --write 只预览。

import fs from 'node:fs'
import path from 'node:path'
import { loadBundle } from '../../src/bundle.js'
import { splitDocument } from '../../src/text.js'
import { resolveLibraryRef } from '../../src/libraries.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const write = args.includes('--write')
const json = args.includes('--json')
const lib = resolveLibraryRef(argOf('--lib', process.env.DSH_OKF_LIB || ''))
const only = argOf('--pack', '')
const packsDir = path.join(lib, 'packs')

const rows = []
let names = []
try {
  names = fs.readdirSync(packsDir)
} catch {
  console.error(`没有这个库：${packsDir}`)
  process.exit(1)
}
for (const slug of names.sort()) {
  if (only && slug !== only) continue
  const dir = path.join(packsDir, slug)
  if (!fs.existsSync(path.join(dir, 'index.md'))) continue
  let bundle
  try {
    bundle = loadBundle(dir)
  } catch {
    continue
  }
  for (const [rel, { meta }] of bundle.concepts) {
    const status = String(meta.status ?? '').trim()
    const type = String(meta.type ?? '')
    if (status !== 'confirmed') continue
    if (type !== 'Case' && type !== 'Blueprint') continue
    const verified = Array.isArray(meta.verified) ? meta.verified : []
    rows.push({ slug, rel, type, verified: verified.length })
    if (!write) continue
    if (!verified.length) continue
    const file = path.join(dir, rel)
    const src = fs.readFileSync(file, 'utf8')
    const { frontmatter, body } = splitDocument(src)
    if (!frontmatter) continue
    // 只改 status 那一行：其它字段一个字都不动（缩进、顺序、注释都保留）
    const next = frontmatter.replace(/^(status:\s*)confirmed(\s*)$/m, '$1stable$2')
    if (next === frontmatter) continue
    fs.writeFileSync(file, `---\n${next}\n---\n${body}`)
    rows[rows.length - 1].wrote = true
  }
}

const fixed = rows.filter((r) => r.verified > 0)
const dirty = rows.filter((r) => !r.verified)
if (json) {
  console.log(JSON.stringify({ ok: true, lib, write, migrated: fixed.length, skipped: dirty.length, rows }))
} else {
  console.log(`${write ? '迁移' : '预览'}：${fixed.length} 个案例/蓝图（${dirty.length} 个没有 verified，跳过不补证据）`)
  for (const r of fixed) console.log(`  ${r.wrote ? '✓' : '·'} ${r.slug}/${r.rel}  confirmed → stable`)
  for (const r of dirty) console.log(`  ! ${r.slug}/${r.rel}  status: confirmed 但没有 verified：需要人核过再签，不自动改`)
  if (!write && fixed.length) console.log('加 --write 才落盘')
}
