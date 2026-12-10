// 多个知识库的登记与选择。
//
// 存在的理由：以前 `libraryDir` 是一个值，换库 = 改配置 + 重启。可"库"本来就是一
// 个目录（`packs/` + `local/` + `runs/`），一个人手上同时有工作库和私人库很正常，
// 面板上却只能看一个。
//
// 三层来源，后者不覆盖前者，只做并集（同一个目录只留第一次出现的）：
// 1. 配置里的 `libraries`（字符串或 `{id,name,path}`）——显式声明，优先级最高；
// 2. 登记文件 `<DSH_SCRIBE_LIBS | ~/.local/share/dsh-scribe/libraries.json>`——
//    面板/CLI 都能改，不用重启；
// 3. 默认库 `~/okf-lib`（或在用的 `libraryDir`）——兜底，永远在。
//
// id 是人用来切换的短名（`work`、`personal`），默认取目录名的 slug。

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { slugify, resolveLibraryDir, DEFAULT_LIBRARY_NAME } from './library.js'

export function registryFile() {
  const env = String(process.env.DSH_SCRIBE_LIBS ?? '').trim()
  if (env) return env
  return path.join(os.homedir(), '.local', 'share', 'dsh-scribe', 'libraries.json')
}

export function readRegistry(file = registryFile()) {
  try {
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!Array.isArray(rows)) return []
    return rows.filter((r) => r && typeof r.path === 'string' && r.path.trim())
  } catch {
    return []
  }
}

export function writeRegistry(rows, file = registryFile()) {
  const clean = (Array.isArray(rows) ? rows : [])
    .filter((r) => r && typeof r.path === 'string' && r.path.trim())
    .map((r) => ({ id: String(r.id ?? '').trim(), name: String(r.name ?? '').trim(), path: path.resolve(resolveLibraryDir(r.path)) }))
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file + '.tmp', JSON.stringify(clean, null, 2) + '\n')
  fs.renameSync(file + '.tmp', file)
  return clean
}

// 路径 → 人类可读的名字：最后一段目录名，去扩展/下划线
function nameOf(dir) {
  const base = path.basename(dir) || dir
  return base.replace(/[-_]+/g, ' ').trim() || base
}

function uniqueId(base, used) {
  const root = base || 'lib'
  let id = root
  let n = 2
  while (used.has(id)) id = `${root}-${n++}`
  used.add(id)
  return id
}

// 并集 + 去重 + 补 id/name。order 保留：配置里的排前面，默认库排最后。
export function normalizeLibraries(cfg = {}, { registry = null } = {}) {
  const declared = Array.isArray(cfg.libraries) ? cfg.libraries : []
  const fallback = resolveLibraryDir(cfg.libraryDir)
  const reg = registry ?? readRegistry()
  const explicit = [...declared.map((r) => (typeof r === 'string' ? { path: r } : r ?? {})), ...reg]
  // 只有在没人声明时才补兜底库：声明了多库还硬塞 `~/okf-lib`，会让
  // 测试/演示读到真实用户库，界面上也多出一个不该有的选项。
  const rows = explicit.length ? explicit : fallback ? [{ path: fallback, id: 'default' }] : []
  const seen = new Set()
  const usedIds = new Set()
  const out = []
  for (const r of rows) {
    const raw = String(r.path ?? '').trim()
    if (!raw) continue
    const dir = resolveLibraryDir(raw)
    if (seen.has(dir)) continue
    seen.add(dir)
    const base = String(r.id ?? '').trim() || slugify(path.basename(dir) || DEFAULT_LIBRARY_NAME)
    out.push({ id: uniqueId(base, usedIds), name: String(r.name ?? '').trim() || nameOf(dir), path: dir })
  }
  return out
}

// ref 可以是 id、目录名、绝对/相对路径、或空（取第一个）。
// 找不到就返回第一个——库切换点错不该让整页打不开，但要能在返回值里看出没命中。
export function pickLibrary(list, ref) {
  const rows = Array.isArray(list) && list.length ? list : []
  if (!rows.length) return null
  const want = String(ref ?? '').trim()
  if (!want) return rows[0]
  const exact = rows.find((r) => r.id === want)
  if (exact) return exact
  const byName = rows.find((r) => r.name === want)
  if (byName) return byName
  const asPath = path.resolve(resolveLibraryDir(want))
  const byPath = rows.find((r) => path.resolve(r.path) === asPath)
  if (byPath) return byPath
  return rows[0]
}

// 给 CLI 用：`--lib` 可能给的是 id，也可能是路径。给了不存在的 id 就当路径（可创建）。
export function resolveLibraryRef(ref, cfg = {}) {
  const want = String(ref ?? '').trim()
  if (!want) return resolveLibraryDir(cfg.libraryDir)
  const rows = normalizeLibraries(cfg)
  const hit = rows.find((r) => r.id === want || r.name === want)
  return hit ? hit.path : resolveLibraryDir(want)
}
