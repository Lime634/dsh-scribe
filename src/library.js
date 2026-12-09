// 知识库：把别处的 OKF 包装进本地，并决定"扫描范围里有哪些包"。
//
// 一条铁律：启用/弃用是**目录移动**，不是布尔位。
// 位置即状态——所以哪怕账本写错、UI 坏了、程序被换掉，"关掉"依然是物理事实。
// 记忆插件那套"配置和行为不一致"正是我们不做记忆的理由，这里不能自己犯。
//
// 目录（三层，位置即状态）：
//   <lib>/local/<名>/          本地产出。对话蒸馏就写在这里，每个工作区一个包；
//                              可以显式指到同一个包（多个会话共用一份产出）
//   <lib>/downloads/<slug>/    从目录下载的包。下下来了，但还没进扫描范围
//   <lib>/packs/<slug>/        使用中，唯一的扫描范围
//   <lib>/disabled/<slug>/     停用，物理上不在扫描范围
//   <lib>/.state/manifest.json 账本（只记录事实，不是开关）
//   <lib>/LIBRARY.md           给人看的目录（可以删，删了会重建）
//
// 为什么分 local 和 downloads：它们的"生命周期"不一样。
// local 是一个还在长的产出（收进库时复制快照，再收一次就地刷新）；
// downloads 是拿来的成品（采用时**移动**，不留第二份）。

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeAtomic, loadBundle } from './bundle.js'
import { splitDocument } from './text.js'
import { parseYaml } from './yaml.js'
import { lintDir, tierOf } from './lint.js'

export const LIB_VERSION = 1
export const PACKS = 'packs'
export const DISABLED = 'disabled'
export const LOCAL = 'local'
export const DOWNLOADS = 'downloads'
export const STATE_DIR = '.state'
export const MANIFEST = 'manifest.json'
export const LIB_INDEX = 'LIBRARY.md'
export const TRASH_DIR = 'trash'
const TMP_DIR = 'tmp'

// 空值 → ~/okf-lib；支持 ~/ 展开。
// 顶层而非点开头：库是给人的东西，藏起来就没人打开（这一条被用户当面骂过）。
export const DEFAULT_LIBRARY_NAME = 'okf-lib'
const LEGACY_LIBRARY = '.okf-lib'

export function resolveLibraryDir(dir) {
  const raw = String(dir ?? '').trim()
  if (!raw) return path.join(os.homedir(), DEFAULT_LIBRARY_NAME)
  if (raw === '~') return os.homedir()
  if (raw.startsWith('~/')) return path.join(os.homedir(), raw.slice(2))
  return path.resolve(raw)
}

export function libraryPaths(root) {
  const abs = path.resolve(root)
  return {
    root: abs,
    packs: path.join(abs, PACKS),
    disabled: path.join(abs, DISABLED),
    local: path.join(abs, LOCAL),
    downloads: path.join(abs, DOWNLOADS),
    state: path.join(abs, STATE_DIR),
    manifest: path.join(abs, STATE_DIR, MANIFEST),
    index: path.join(abs, LIB_INDEX),
  }
}

// 旧位置 ~/.okf-lib 搬到 ~/okf-lib。只搬一次，搬不动就算了。
export function migrateLibrary(root) {
  const target = path.join(os.homedir(), DEFAULT_LIBRARY_NAME)
  if (path.resolve(root) !== target) return { moved: false }
  if (fs.existsSync(target)) return { moved: false }
  const legacy = path.join(os.homedir(), LEGACY_LIBRARY)
  if (!fs.existsSync(legacy)) return { moved: false }
  try {
    fs.renameSync(legacy, target)
    return { moved: true, from: legacy, to: target }
  } catch {
    return { moved: false }
  }
}

export function ensureLibrary(root) {
  migrateLibrary(root)
  const p = libraryPaths(root)
  for (const d of [p.packs, p.disabled, p.local, p.downloads, p.state]) fs.mkdirSync(d, { recursive: true })
  return p
}

// 包名就是目录名。允许中文和点，但去掉路径分隔符和空白。
export function slugify(name) {
  const s = String(name ?? '')
    .trim()
    .toLowerCase()
    // 包名只有一种写法：小写、词之间用连字符（acme-retail / local-okf）。
    // 下划线、点、空格、连字符的重复都并成单个连字符——目录名就是身份，别让人猜。
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  if (!s) throw new Error('包名不能为空')
  if (s.length > 64) throw new Error(`包名太长：${s.slice(0, 20)}…`)
  return s
}

export function readManifest(root) {
  const p = libraryPaths(root)
  try {
    const m = JSON.parse(fs.readFileSync(p.manifest, 'utf8'))
    const packs = m?.packs && typeof m.packs === 'object' && !Array.isArray(m.packs) ? m.packs : {}
    const pointer = typeof m?.pointer === 'string' ? m.pointer : null
    return { version: Number(m?.version) || LIB_VERSION, packs, pointer }
  } catch {
    // 账本坏了当空账：位置仍然是事实，重扫一遍就能重建
    return { version: LIB_VERSION, packs: {}, pointer: null }
  }
}

export function writeManifest(root, manifest) {
  const p = libraryPaths(root)
  fs.mkdirSync(p.state, { recursive: true })
  const out = { version: LIB_VERSION, packs: manifest.packs ?? {} }
  if (manifest.pointer) out.pointer = manifest.pointer
  writeAtomic(p.manifest, JSON.stringify(out, null, 2) + '\n')
}

function record(root, slug, entry) {
  const m = readManifest(root)
  m.packs[slug] = { ...(m.packs[slug] ?? {}), ...entry }
  writeManifest(root, m)
  return m.packs[slug]
}

// 内容哈希：用来回答"这个包被人改过没有"，也用来给回流去重。
export function hashDir(dir) {
  const h = crypto.createHash('sha256')
  const walk = (d, base = '') => {
    const names = fs.readdirSync(d).sort()
    for (const name of names) {
      if (name === '.git') continue
      const full = path.join(d, name)
      const rel = base ? `${base}/${name}` : name
      const st = fs.statSync(full)
      if (st.isDirectory()) walk(full, rel)
      else if (st.isFile()) {
        const buf = fs.readFileSync(full)
        h.update(rel)
        h.update('\0')
        h.update(String(buf.length))
        h.update('\0')
        h.update(buf)
      }
    }
  }
  if (!fs.existsSync(dir)) throw new Error(`目录不存在：${dir}`)
  walk(dir)
  return 'sha256:' + h.digest('hex')
}

export function readIndexMeta(dir) {
  const file = path.join(dir, 'index.md')
  const empty = { version: null, title: null, description: null }
  if (!fs.existsSync(file)) return empty
  const { frontmatter, hasFrontmatter } = splitDocument(fs.readFileSync(file, 'utf8'))
  if (!hasFrontmatter) return empty
  try {
    const meta = parseYaml(frontmatter)
    const clean = (v) => String(v ?? '').trim() || null
    return { version: clean(meta.okf_version), title: clean(meta.title), description: clean(meta.description) }
  } catch {
    return empty
  }
}

export function readVersion(dir) {
  return readIndexMeta(dir).version
}

function inspectPack(dir) {
  let concepts = 0
  const tiers = { 'human-reviewed': 0, 'machine-confirmed': 0, unverified: 0 }
  try {
    const loaded = loadBundle(dir)
    concepts = loaded.concepts.size
    for (const { meta } of loaded.concepts.values()) tiers[tierOf(meta)]++
  } catch {
    // 读不了就报 0，让上面那行 lint 去说原因
  }
  const { version, title, description } = readIndexMeta(dir)
  return { concepts, tiers, version, title, description }
}

// 真相来自目录：packs/ 是启用，disabled/ 是弃用。
// 账本里记的 enabled 只用于对照——不一致时位置赢，但要把不一致说出来。
export function listPacks(root) {
  const p = ensureLibrary(root)
  const m = readManifest(root)
  const rows = []
  for (const [folder, enabled] of [
    [PACKS, true],
    [DISABLED, false],
  ]) {
    const base = path.join(p.root, folder)
    for (const name of fs.readdirSync(base).sort()) {
      // 点目录不是包：本地状态（.scribe/）就住在包的父目录里，别把它算成一条"在用"。
      if (name.startsWith('.') || name === 'node_modules') continue
      const full = path.join(base, name)
      if (!fs.statSync(full).isDirectory()) continue
      const rec = m.packs[name] ?? null
      rows.push({
        slug: name,
        enabled,
        dir: full,
        recorded: rec,
        mismatch: Boolean(rec) && Boolean(rec.enabled) !== enabled,
        ...inspectPack(full),
      })
    }
  }
  return rows.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
}

function existsAnywhere(root, slug) {
  const p = libraryPaths(root)
  return [p.packs, p.disabled, p.local, p.downloads].some((d) => fs.existsSync(path.join(d, slug)))
}

function defaultSlug({ source, subpath }) {
  const fromSub = String(subpath ?? '').trim().replace(/\/+$/, '')
  if (fromSub) return slugify(path.posix.basename(fromSub))
  const s = String(source ?? '').trim().replace(/\/+$/, '').replace(/\.git$/, '')
  return slugify(path.posix.basename(s))
}

function isGitSource(source) {
  return /^(https?:\/\/|git@|ssh:\/\/|git:\/\/)/.test(String(source).trim())
}

function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/**
 * 目录里的符号链接（递归）。空数组表示这棵树是自足的。
 * 导入的包是"别人给的文件"，其中一条软链接就能让包里出现 /etc/shadow
 * 这种包外内容，也可能让后面的写入落到包外（Zip Slip 同类问题，CWE-29）。
 */
export function symlinksIn(dir) {
  const found = []
  const walk = (abs, rel) => {
    for (const d of fs.readdirSync(abs, { withFileTypes: true })) {
      const childAbs = path.join(abs, d.name)
      const childRel = rel ? `${rel}/${d.name}` : d.name
      let st
      try {
        st = fs.lstatSync(childAbs)
      } catch {
        continue
      }
      if (st.isSymbolicLink()) found.push(childRel)
      else if (st.isDirectory()) walk(childAbs, childRel)
    }
  }
  walk(path.resolve(dir), '')
  return found
}

/**
 * 装一个包。
 * - 来源是 URL：git clone --depth 1，可以指定 subpath 只取仓库里的一个目录
 * - 来源是本地目录：直接复制（方便离线、也方便测试）
 * 装上后先过"导入闸门"（只看是不是一个 OKF 包）；不过就挪进 disabled/，并如实报原因。
 *
 * 闸门在**暂存区**里过，过了才 rename 进 packs/：检查的对象和启用的对象是同一个
 * （Bishop & Dilger 1996：检查和用之间名字会被换掉），而 rename 是原子的——
 * 任何一步失败，packs/ 里都不会出现半个包。
 */
export function installPack({ root, source, subpath = '', slug, now = new Date() } = {}) {
  const p = ensureLibrary(root)
  if (!source) throw new Error('缺少来源（URL 或本地目录）')
  const name = slug ? slugify(slug) : defaultSlug({ source, subpath })
  if (existsAnywhere(p.root, name)) {
    throw new Error(`库里已有同名包：${name}（改名，或先处理掉那个目录）`)
  }

  const tmp = path.join(p.state, TMP_DIR, `${name}-${Date.now()}`)
  const stage = path.join(tmp, 'pack')
  fs.mkdirSync(stage, { recursive: true })
  try {
    let srcDir = null
    let commit = null
    if (isGitSource(source)) {
      const repo = path.join(tmp, 'repo')
      const cloned = cloneInto(tmp, source)
      commit = cloned.commit
      srcDir = String(subpath).trim() ? path.join(repo, subpath) : repo
    } else {
      srcDir = path.resolve(String(source))
    }
    if (!fs.existsSync(srcDir)) throw new Error(`来源里没有这个子目录：${subpath || '(根目录)'}`)
    if (!isInside(p.root, srcDir) && !fs.statSync(srcDir).isDirectory()) throw new Error(`来源不是目录：${srcDir}`)

    const links = symlinksIn(srcDir)
    if (links.length) throw new Error(linkMessage(links))

    // 库自己也可能是产出来源（回流），排除 .git/.scribe，别把本地状态带进去
    fs.cpSync(srcDir, stage, {
      recursive: true,
      dereference: false,
      filter: (s) => !['.git', '.scribe'].includes(path.basename(s)),
    })

    // 复制之后再查一遍：查的是要启用的那棵树，不是刚才看过的来源
    const copied = symlinksIn(stage)
    if (copied.length) throw new Error(linkMessage(copied))

    const hash = hashDir(stage)
    const { findings } = lintDir(stage, { profile: 'import' })
    const fails = findings.filter((f) => f.level === 'FAIL')
    const common = {
      source: String(source),
      path: String(subpath ?? ''),
      kind: isGitSource(source) ? 'git' : 'local',
      commit,
      added: now.toISOString(),
      okf_version: readVersion(stage),
      hash,
    }

    if (fails.length) {
      // 不合格不是"坏了"，是"不该被扫"。挪进 disabled，位置即事实。
      const off = path.join(p.disabled, name)
      fs.renameSync(stage, off)
      record(p.root, name, { ...common, enabled: false, conformance: 'fail' })
      writeLibraryIndex(p.root)
      return { ok: false, slug: name, dir: off, findings: fails, conformance: 'fail' }
    }

    const target = path.join(p.packs, name)
    fs.renameSync(stage, target)
    record(p.root, name, { ...common, enabled: true, conformance: 'pass' })
    writeLibraryIndex(p.root)
    return { ok: true, slug: name, dir: target, findings, conformance: 'pass' }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

function linkMessage(links) {
  const shown = links.slice(0, 3).join('、')
  return `来源里有符号链接：${shown}${links.length > 3 ? ` 等 ${links.length} 个` : ''}（导入的包必须是自足的文件树，链接可能指向包外）`
}

// 启用/弃用 = 移动目录。不改内容，不删内容。
export function setEnabled(root, slug, enabled) {
  const p = ensureLibrary(root)
  const name = slugify(slug)
  const from = path.join(enabled ? p.disabled : p.packs, name)
  const to = path.join(enabled ? p.packs : p.disabled, name)
  if (!fs.existsSync(from)) {
    if (fs.existsSync(to)) return { ok: true, changed: false, slug: name, enabled, dir: to }
    throw new Error(`库里没有这个包：${name}`)
  }
  if (fs.existsSync(to)) throw new Error(`目标位置已有同名目录：${to}`)
  fs.renameSync(from, to)
  const m = readManifest(root)
  if (m.packs[name]) {
    m.packs[name].enabled = Boolean(enabled)
    writeManifest(root, m)
  }
  writeLibraryIndex(root)
  return { ok: true, changed: true, slug: name, enabled: Boolean(enabled), dir: to }
}

/**
 * 产回流：把本地产出的包收进库。
 * 复制而不是移动——产出区是"这次会话的产物"，库是"长期资产"，移动会断掉追溯。
 */
export function collectPack({ root, srcDir, slug, now = new Date() } = {}) {
  const p = ensureLibrary(root)
  const src = path.resolve(String(srcDir ?? ''))
  if (!srcDir || !fs.existsSync(src)) throw new Error(`产出目录不存在：${srcDir ?? '(空)'}`)
  // 产出区现在就在 <lib>/local/ 里，所以"已经在库里"不再等于"不用收"。
  // 收 = 从 local/ 复制一份快照进 packs/（产出本身继续长）。
  if (isInside(p.root, src) && !isInside(p.local, src)) {
    throw new Error('这个目录已经在使用区或下载区里，不需要再收一次')
  }

  const hash = hashDir(src)
  const dup = listPacks(p.root).find((r) => r.recorded?.hash === hash)
  if (dup) return { ok: true, deduped: true, slug: dup.slug, enabled: dup.enabled, dir: dup.dir }

  // 默认收进 local-okf：同一条产线，收一次就是同步一次，不是新建一条
  const name = slug ? slugify(slug) : LOCAL_SLUG
  const existing = listPacks(p.root).find((r) => r.slug === name)

  // 同名包分两种情形，区别只有一个：来源是不是同一条产线。
  // 同一个目录、或者库里那条本来就是"从本地产出收来的"，都算同一个包的新版本：
  // 覆盖同步。来源确实不同的（比如社区包撞名）才拒绝。
  const prevSource = existing?.recorded?.source
  const isSameSource =
    existing && (prevSource === src || (typeof prevSource === 'string' && isInside(p.local, prevSource)))
  if (existing && !isSameSource) throw new Error(`库里已有同名包：${name}（来源不同，换个名字再收）`)

  const target = isSameSource ? path.join(existing.dir, '') : path.join(p.packs, name)
  if (isSameSource && !existing.enabled) {
    // 之前是停用的：新版本先按启用处理，位置说了算
    const back = path.join(p.packs, name)
    if (fs.existsSync(back)) throw new Error(`目标位置已有同名目录：${back}`)
    fs.renameSync(existing.dir, back)
    fs.rmSync(back, { recursive: true, force: true })
  } else if (isSameSource) {
    fs.rmSync(target, { recursive: true, force: true })
  }

  fs.cpSync(src, path.join(p.packs, name), {
    recursive: true,
    filter: (s) => !['.git', '.scribe'].includes(path.basename(s)),
  })
  const installed = path.join(p.packs, name)

  const { findings } = lintDir(installed, { profile: 'import' })
  const fails = findings.filter((f) => f.level === 'FAIL')
  const base = {
    source: src,
    kind: 'local',
    okf_version: readVersion(installed),
    hash,
    updated: now.toISOString(),
  }
  if (fails.length) {
    const off = path.join(p.disabled, name)
    fs.rmSync(off, { recursive: true, force: true })
    fs.renameSync(installed, off)
    record(p.root, name, { ...base, added: existing?.recorded?.added ?? now.toISOString(), enabled: false, conformance: 'fail' })
    writeLibraryIndex(p.root)
    return { ok: false, slug: name, dir: off, findings: fails, conformance: 'fail', updated: Boolean(isSameSource) }
  }

  record(p.root, name, { ...base, added: existing?.recorded?.added ?? now.toISOString(), enabled: true, conformance: 'pass' })
  writeLibraryIndex(p.root)
  return { ok: true, slug: name, dir: installed, findings, conformance: 'pass', updated: Boolean(isSameSource) }
}

// ---------------------------------------------------------------- local / downloads

// 统一的目录扫描：位置就是状态，所以只有"在哪个目录"这一个事实。
export function listFolder(root, folder) {
  const p = ensureLibrary(root)
  const base = path.join(p.root, folder)
  const m = readManifest(root)
  const rows = []
  for (const name of fs.readdirSync(base).sort()) {
    const full = path.join(base, name)
    if (!fs.statSync(full).isDirectory()) continue
    if (name.startsWith('.')) continue
    rows.push({
      slug: name,
      folder,
      dir: full,
      recorded: m.packs[name] ?? null,
      ...inspectPack(full),
    })
  }
  return rows
}

export function listLocal(root) {
  return listFolder(root, LOCAL)
}

export function listDownloads(root) {
  return listFolder(root, DOWNLOADS)
}

// 本地产出固定放在 local/local-okf/。
//
// 以前按工作区名分目录，于是每换一个工作区就是一个新包；收进库时又按日期起名
// （local-2026-12-07），run 一次收一次就多一条"在用"，前一条留在那儿没人删。
// 现在是**一条产线**：本地只有一个包，改它，收进库就是覆盖同步。
export const LOCAL_SLUG = 'local-okf'

export function localSlugOf(_cwd) {
  return LOCAL_SLUG
}

export function localDirOf(root, cwd) {
  const p = ensureLibrary(root)
  return path.join(p.local, localSlugOf(cwd))
}

// 仓库里哪个目录才是 OKF 包？根目录就是就用根；否则最多往下找两层
// （官方仓库把包放在 bundles/<name>/，社区仓库五花八门）。
export function findBundleRoot(dir) {
  const hasIndex = (d) => {
    const f = path.join(d, 'index.md')
    if (!fs.existsSync(f)) return false
    try {
      return splitDocument(fs.readFileSync(f, 'utf8')).hasFrontmatter
    } catch {
      return false
    }
  }
  if (hasIndex(dir)) return dir
  const walk = (d, depth) => {
    if (depth > 2) return null
    const entries = fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    const named = entries.find((e) => e.name === 'bundles' || e.name === 'okf')
    const ordered = named ? [named, ...entries.filter((e) => e !== named)] : entries
    for (const e of ordered) {
      const full = path.join(d, e.name)
      if (hasIndex(full)) return full
      const found = walk(full, depth + 1)
      if (found) return found
    }
    return null
  }
  return walk(dir, 0)
}

// 用户可能在 ~/.gitconfig 里给 github 配了 per-host 代理（http.<url>.proxy）。
// 代理没开时 git 会直接报 "Failed to connect to 127.0.0.1:xxxx"——那不是仓库的问题，
// 也不该让"从目录下载"整个失败。这里在检测到这种错误时，对这个主机绕开代理重试一次。
function proxyBypassArgs(source) {
  try {
    const u = new URL(String(source))
    const key = `http.${u.protocol}//${u.host}.proxy`
    return ['-c', `${key}=`]
  } catch {
    return []
  }
}

function isProxyRefusal(err) {
  const msg = String(err?.stderr ?? err?.message ?? '')
  return /Failed to connect to (127\.0\.0\.1|localhost)|Proxy CONNECT aborted|Could not resolve proxy/i.test(msg)
}

function gitClone(source, repo) {
  const base = ['clone', '--depth', '1', '--quiet']
  try {
    execFileSync('git', [...base, String(source), repo], { stdio: 'pipe' })
  } catch (e) {
    if (!isProxyRefusal(e)) throw e
    // 第二遍：对这个主机不用代理。仍然失败才把两次的错误合起来报。
    try {
      execFileSync('git', [...base, ...proxyBypassArgs(source), String(source), repo], { stdio: 'pipe' })
    } catch (e2) {
      throw e
    }
  }
}

function cloneInto(tmpBase, source) {
  const repo = path.join(tmpBase, 'repo')
  try {
    gitClone(source, repo)
  } catch (e) {
    const msg = String(e?.stderr ?? e?.message ?? e).trim().split('\n').slice(-2).join(' ')
    throw new Error(`git clone 失败：${msg}`)
  }
  const commit = execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  return { repo, commit }
}

/**
 * 从目录（BundleDex 之类）下载一个包到 downloads/。
 * 只下、不启：下载区不在扫描范围里，采用是另一个显式动作。
 */
export async function downloadPack({ root, slug, source, subpath = "", now = new Date() } = {}) {
  const p = ensureLibrary(root)
  if (!source) throw new Error('缺少仓库地址')
  const name = slugify(slug)
  const target = path.join(p.downloads, name)
  if (fs.existsSync(target)) throw new Error(`下载区已经有：${name}`)
  if (fs.existsSync(path.join(p.packs, name))) throw new Error(`使用区已经有同名包：${name}`)

  const tmp = path.join(p.state, TMP_DIR, `dl-${name}-${Date.now()}`)
  const stage = path.join(tmp, 'pack')
  fs.mkdirSync(stage, { recursive: true })
  try {
    const { repo, commit } = cloneInto(tmp, source)
    const wanted = String(subpath ?? '').trim()
    const srcDir = wanted ? path.join(repo, wanted) : findBundleRoot(repo)
    if (!srcDir || !fs.existsSync(srcDir)) throw new Error('这个仓库里没找到 OKF 包（要有一份带 frontmatter 的 index.md）')
    const links = symlinksIn(srcDir)
    if (links.length) throw new Error(linkMessage(links))
    fs.cpSync(srcDir, stage, { recursive: true, dereference: false, filter: (s) => !['.git', '.scribe'].includes(path.basename(s)) })
    const copied = symlinksIn(stage)
    if (copied.length) throw new Error(linkMessage(copied))

    const { findings } = lintDir(stage, { profile: 'import' })
    const fails = findings.filter((f) => f.level === 'FAIL')
    // 来源钉在包里：位置会变（下载 → 采用 → 停用），账本会坏，但包里这一份跟着走。
    // 点文件，按 §3.2.4 不属于 bundle，不会被当成概念。
    try {
      fs.writeFileSync(
        path.join(stage, '.origin.json'),
        JSON.stringify({ source: String(source), subpath: String(subpath ?? ''), commit, downloaded: now.toISOString() }, null, 2),
      )
    } catch {
      /* 写不了就算了，账本里还有 */
    }
    fs.renameSync(stage, target)
    record(p.root, name, {
      source: String(source),
      path: wanted,
      kind: 'catalog',
      commit,
      added: now.toISOString(),
      okf_version: readVersion(target),
      hash: hashDir(target),
      enabled: false,
      state: 'downloads',
      conformance: fails.length ? 'fail' : 'pass',
    })
    writeLibraryIndex(p.root)
    return { ok: !fails.length, slug: name, dir: target, findings, fails, commit }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * 采用：downloads/ → packs/（或 disabled/）。
 * 移动而不是复制：下载区是暂存，采用之后就不该留第二份。
 */
export function adoptDownload({ root, slug, now = new Date() } = {}) {
  const p = ensureLibrary(root)
  const name = slugify(slug)
  const from = path.join(p.downloads, name)
  if (!fs.existsSync(from)) throw new Error(`下载区没有这个包：${name}`)
  if (fs.existsSync(path.join(p.packs, name))) throw new Error(`使用区已有同名包：${name}`)

  // 结构检查先于 lint：一个只有 readme 的目录不会触发任何 lint 失败，
  // 但它根本不是 OKF 包。采用之前必须确认"根上有带 frontmatter 的 index.md"。
  const isBundle = (() => {
    const f = path.join(from, 'index.md')
    if (!fs.existsSync(f)) return false
    try {
      return splitDocument(fs.readFileSync(f, 'utf8')).hasFrontmatter
    } catch {
      return false
    }
  })()
  const { findings } = lintDir(from, { profile: 'import' })
  const fails = findings.filter((f) => f.level === 'FAIL')
  if (!isBundle) fails.unshift({ level: 'FAIL', code: 'E_NOT_BUNDLE', file: 'index.md', message: '不是 OKF 包：根上缺少带 frontmatter 的 index.md' })
  const to = path.join(fails.length ? p.disabled : p.packs, name)
  fs.renameSync(from, to)
  try {
    const origin = path.join(to, '.origin.json')
    const prev = fs.existsSync(origin) ? JSON.parse(fs.readFileSync(origin, 'utf8')) : {}
    fs.writeFileSync(origin, JSON.stringify({ ...prev, adopted: now.toISOString(), from: 'downloads' }, null, 2))
  } catch {
    /* 可有可无 */
  }
  const rec = readManifest(root).packs[name] ?? {}
  record(p.root, name, {
    ...rec,
    enabled: fails.length === 0,
    state: fails.length ? 'disabled' : 'packs',
    adopted: now.toISOString(),
    conformance: fails.length ? 'fail' : 'pass',
  })
  writeLibraryIndex(p.root)
  return { ok: fails.length === 0, slug: name, dir: to, findings, fails }
}

/**
 * 删除 = 移进回收站，不是 rm -rf。
 *
 * 理由不是"小心一点"，是"确认框没用"：确认框会被肌肉记忆点掉（HPL-2011-96），
 * 而一次目录移动和一次 rm 同样便宜，却让"手滑"变成一个可以回去的状态。
 * 回收站里放的是目录 + 一份边车 json（原来的 slug 和账本条目），撤销就是移回去。
 */
export function removeDownload({ root, slug, now = new Date() } = {}) {
  const p = ensureLibrary(root)
  const name = slugify(slug)
  const dir = path.join(p.downloads, name)
  if (!fs.existsSync(dir)) throw new Error(`下载区没有这个包：${name}`)
  const m = readManifest(root)
  const rec = m.packs[name] ?? null
  const trashed = moveToTrash(p, { dir, slug: name, from: DOWNLOADS, record: rec, now })
  if (rec) {
    delete m.packs[name]
    writeManifest(root, m)
  }
  writeLibraryIndex(p.root)
  return { ok: true, slug: name, trash: trashed.id, text: `已删除 ${name}（在回收站里，可以撤销）` }
}

const TRASH_KEEP = 20

function trashDirOf(root) {
  const p = libraryPaths(root)
  const dir = path.join(p.state, TRASH_DIR)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function trashIdOf(slug, now) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-')
  return `${slug}-${stamp}`
}

function moveToTrash(p, { dir, slug, from, record: rec = null, now = new Date() }) {
  const bin = trashDirOf(p.root)
  const base = trashIdOf(slug, now)
  let id = base
  for (let n = 2; fs.existsSync(path.join(bin, id)) || fs.existsSync(path.join(bin, `${id}.json`)); n++) {
    id = `${base}-${n}`
  }
  const dest = path.join(bin, id)
  fs.renameSync(dir, dest)
  fs.writeFileSync(
    path.join(bin, `${id}.json`),
    JSON.stringify({ id, slug, from, at: now.toISOString(), record: rec }, null, 2) + '\n',
  )
  pruneTrash(bin)
  return { id, dir: dest }
}

// 回收站不无限长：留最近 20 个，够撤销刚才那几次手滑。
function pruneTrash(bin) {
  let ids = []
  try {
    ids = fs
      .readdirSync(bin)
      .filter((n) => !n.endsWith('.json'))
      .map((n) => ({ n, at: fs.statSync(path.join(bin, n)).mtimeMs }))
      .sort((a, b) => b.at - a.at)
      .map((e) => e.n)
  } catch {
    return
  }
  for (const n of ids.slice(TRASH_KEEP)) {
    fs.rmSync(path.join(bin, n), { recursive: true, force: true })
    fs.rmSync(path.join(bin, `${n}.json`), { force: true })
  }
}

/** 回收站内容。只有带同名边车的目录才算数——别人的目录不碰。 */
export function listTrash({ root } = {}) {
  const p = libraryPaths(root)
  const bin = path.join(p.state, TRASH_DIR)
  if (!fs.existsSync(bin)) return []
  const rows = []
  for (const name of fs.readdirSync(bin)) {
    if (name.endsWith('.json')) continue
    const dir = path.join(bin, name)
    let meta
    try {
      meta = JSON.parse(fs.readFileSync(path.join(bin, `${name}.json`), 'utf8'))
    } catch {
      continue
    }
    if (!meta || meta.id !== name || !meta.slug) continue
    rows.push({ id: name, slug: String(meta.slug), from: String(meta.from ?? DOWNLOADS), at: String(meta.at ?? ''), dir, record: meta.record ?? null })
  }
  return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** 撤销一次删除：把目录移回原处，账本条目一起还回去。 */
export function restoreTrash({ root, id } = {}) {
  const p = ensureLibrary(root)
  // 只用"回收站里真有的条目"拼路径：外面传来的 id 不参与拼路径，拼不出 .. 也读不到别处
  const entry = listTrash({ root }).find((e) => e.id === String(id ?? ''))
  if (!entry) throw new Error(`回收站里没有：${id || '(空)'}`)
  const target = path.join(p.downloads, entry.slug)
  if (fs.existsSync(target)) throw new Error(`下载区已经有同名包：${entry.slug}（先处理掉它再撤销）`)
  fs.renameSync(entry.dir, target)
  fs.rmSync(path.join(trashDirOf(p.root), `${entry.id}.json`), { force: true })
  if (entry.record) record(p.root, entry.slug, entry.record)
  writeLibraryIndex(p.root)
  return { ok: true, slug: entry.slug, dir: target }
}

const TIER_LABEL = { 'human-reviewed': '人确认', 'machine-confirmed': '机器确认', unverified: '未核实' }

function trustLine(tiers) {
  const parts = Object.entries(tiers)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${TIER_LABEL[k]} ${n}`)
  return parts.length ? parts.join(' / ') : '空包'
}

// 给人看的库目录。不是 bundle 的 index.md——它是库的清单，不参与 OKF。
export function writeLibraryIndex(root) {
  const p = ensureLibrary(root)
  const rows = listPacks(p.root)
  const on = rows.filter((r) => r.enabled)
  const off = rows.filter((r) => !r.enabled)
  const line = (r) => {
    const v = r.version ? r.version : '未声明版本'
    const src = r.recorded?.source ? ` — ${r.recorded.source}${r.recorded.path ? ` · ${r.recorded.path}` : ''}` : ''
    return `* ${r.slug} — ${v} · ${r.concepts} 条 · ${trustLine(r.tiers)}${src}`
  }
  const body = [
    '# 本地知识库',
    '',
    `启用 ${on.length} 个，弃用 ${off.length} 个。扫描范围只有 \`${PACKS}/\`。`,
    '',
    '## 启用',
    ...(on.length ? on.map(line) : ['（空）']),
    '',
    '## 弃用',
    ...(off.length ? off.map(line) : ['（空）']),
    '',
  ].join('\n')
  fs.mkdirSync(p.root, { recursive: true })
  writeAtomic(p.index, body)
  return { file: p.index, enabled: on.length, disabled: off.length }
}

export const RECALL_FILE = 'recall.json'

// 会话级召回开关。
// 关 = 0 token；开 = 每次请求多一段常量文字。
// 默认关：每个会话由一个明确动作打开，不继承上一次。
export function readRecall(root) {
  const p = path.join(libraryPaths(root).state, RECALL_FILE)
  try {
    const v = JSON.parse(fs.readFileSync(p, 'utf8'))
    const sessions = v?.sessions && typeof v.sessions === 'object' && !Array.isArray(v.sessions) ? v.sessions : {}
    return { default: v?.default === true, sessions }
  } catch {
    return { default: false, sessions: {} }
  }
}

export function writeRecall(root, recall) {
  const p = path.join(libraryPaths(root).state, RECALL_FILE)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  const out = { default: recall.default === true, sessions: recall.sessions ?? {} }
  writeAtomic(p, JSON.stringify(out, null, 2) + '\n')
}

// 会话级的显式设置：和默认一致就把这一条删掉（文件只留有差别的），
// 不一致才写下来。默认是"关"的时候，关 = 删；默认是"开"的时候，关 = 写 false。
export function setRecall(root, sessionId, on) {
  const r = readRecall(root)
  const key = String(sessionId)
  const want = Boolean(on)
  if (want === r.default) delete r.sessions[key]
  else r.sessions[key] = want
  writeRecall(root, r)
  return want
}

// 全局默认。给面板用：它不需要知道当前会话 id，改这一条就够。
export function setRecallDefault(root, on) {
  const r = readRecall(root)
  r.default = Boolean(on)
  writeRecall(root, r)
  return r.default
}

export function recallOn(root, sessionId) {
  const r = readRecall(root)
  const key = String(sessionId)
  return key in r.sessions ? r.sessions[key] === true : r.default
}

// 常驻的那段文字。写成"做什么"，不写"别做什么"：
// 模型照做一个正面指令，比照做一串禁令可靠。
export function recallText(libraryDir) {
  const packs = path.join(libraryDir, PACKS)
  return `本地 OKF 知识库在 \`${packs}/\`。回答项目外的事实前，先读相关包的 index.md，再打开对应概念；答案以该条目为依据。`
}
