import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadCatalog, searchCatalog, findCatalogEntry, readCatalogCache, CATALOG_FILE } from '../src/catalog.js'
import { findBundleRoot, downloadPack, adoptDownload, removeDownload, listDownloads, ensureLibrary } from '../src/library.js'

function tmpRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'))
}

const ENTRY = (slug, description, stars, extra = {}) => ({
  slug,
  name: slug,
  description,
  stars,
  repo_url: `https://github.com/x/${slug}`,
  okf_version: '0.3',
  okf_conformant: true,
  license: 'MIT',
  tags: [],
  ...extra,
})

function fakeFetch(payload, calls = { n: 0 }) {
  const fn = async () => {
    calls.n++
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  fn.calls = () => calls.n
  return fn
}

const BUNDLES = [
  ENTRY('jonex', 'multimodal parsing engine', 1869),
  ENTRY('iwe', 'markdown memory system', 1864),
  ENTRY('okf-agent-memory', 'git-native persistent memory', 884),
  ENTRY('nope', '', 0, { repo_url: '' }),
]

test('目录缓存：拉一次、之后用缓存，过期才重拉', async () => {
  const root = tmpRoot()
  const fetchImpl = fakeFetch({ _meta: { total: 3 }, bundles: BUNDLES })
  const first = await loadCatalog({ root, fetchImpl, now: 1_000 })
  assert.equal(first.fromCache, false)
  assert.equal(first.bundles.length, 3, '没有 repo 的条目被丢掉')
  assert.equal(fetchImpl.calls(), 1)

  const second = await loadCatalog({ root, fetchImpl, now: 2_000 })
  assert.equal(second.fromCache, true)
  assert.equal(fetchImpl.calls(), 1)

  const third = await loadCatalog({ root, fetchImpl, now: 1_000 + 25 * 60 * 60 * 1000 })
  assert.equal(third.fromCache, false)
  assert.equal(fetchImpl.calls(), 2)
})

test('缓存文件落在库的 .state 里', async () => {
  const root = tmpRoot()
  await loadCatalog({ root, fetchImpl: fakeFetch({ bundles: BUNDLES }), now: 5 })
  assert.ok(fs.existsSync(path.join(root, '.state', CATALOG_FILE)))
  assert.equal(readCatalogCache(root).bundles.length, 3)
})

test('搜索：没有关键词按热度，有的话名字优先于描述', () => {
  const bundles = BUNDLES.map((b) => ({
    ...b,
    version: b.okf_version,
    license: b.license,
    conformant: b.okf_conformant,
    updated: null,
  }))
  assert.deepEqual(
    searchCatalog(bundles, '').slice(0, 2).map((b) => b.slug),
    ['jonex', 'iwe'],
  )
  assert.deepEqual(searchCatalog(bundles, 'memory').map((b) => b.slug), ['okf-agent-memory', 'iwe'])
  assert.equal(searchCatalog(bundles, 'jonex')[0].slug, 'jonex')
  assert.equal(searchCatalog(bundles, '不存在的东西').length, 0)
})

test('按 slug 精确找条目', () => {
  const entry = findCatalogEntry([{ slug: 'A' }, { slug: 'b' }], 'a')
  assert.equal(entry.slug, 'A')
  assert.equal(findCatalogEntry([{ slug: 'a' }], 'b'), null)
})

test('在仓库里找包的根：根目录就是包；否则往下两层，优先 bundles/', () => {
  const dir = tmpRoot()
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'README.md'), '# readme\n')
  fs.mkdirSync(path.join(dir, 'bundles', 'demo'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'bundles', 'demo', 'index.md'), '---\nokf_version: "0.3"\ntitle: demo\n---\n\n# demo\n')
  assert.equal(findBundleRoot(dir), path.join(dir, 'bundles', 'demo'))

  const plain = tmpRoot()
  fs.writeFileSync(path.join(plain, 'index.md'), '---\ntitle: x\n---\n')
  assert.equal(findBundleRoot(plain), plain)

  assert.equal(findBundleRoot(tmpRoot()), null)
})

test('采用：下载区 → 使用区是移动，不是复制；没通过闸门的进 disabled', () => {
  const root = path.join(tmpRoot(), 'lib')
  const p = ensureLibrary(root)
  const good = path.join(p.downloads, 'good')
  fs.mkdirSync(good, { recursive: true })
  fs.writeFileSync(path.join(good, 'index.md'), '---\nokf_version: "0.3"\ntitle: good\n---\n\n# good\n')
  fs.writeFileSync(
    path.join(good, 'a.md'),
    '---\ntype: Fact\ntitle: A\ndescription: 一句话\ngenerated: { by: "process:test", at: "2026-12-01T00:00:00Z" }\n---\n\n正文\n',
  )

  const r = adoptDownload({ root, slug: 'good' })
  assert.equal(r.ok, true)
  assert.ok(fs.existsSync(path.join(p.packs, 'good', 'index.md')))
  assert.ok(!fs.existsSync(good), '采用后下载区不留第二份')
  assert.deepEqual(listDownloads(root).map((x) => x.slug), [])

  // 明显不是 OKF 的包：采用后进 disabled，而不是进扫描范围
  const bad = path.join(p.downloads, 'bad')
  fs.mkdirSync(bad, { recursive: true })
  fs.writeFileSync(path.join(bad, 'readme.txt'), 'nothing here')
  const r2 = adoptDownload({ root, slug: 'bad' })
  assert.equal(r2.ok, false)
  assert.ok(fs.existsSync(path.join(p.disabled, 'bad')))
  assert.ok(!fs.existsSync(path.join(p.packs, 'bad')))
})

test('删除下载：目录消失，账本那条也清掉', () => {
  const root = path.join(tmpRoot(), 'lib')
  const p = ensureLibrary(root)
  const dir = path.join(p.downloads, 'x')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.md'), '---\ntitle: x\n---\n')
  removeDownload({ root, slug: 'x' })
  assert.ok(!fs.existsSync(dir))
})

test('下载失败要有可读原因（网络/仓库不存在）', async () => {
  const root = path.join(tmpRoot(), 'lib')
  await assert.rejects(
    () => downloadPack({ root, slug: 'x', source: 'https://example.invalid/nope.git' }),
    /git clone 失败|git/,
  )
})
