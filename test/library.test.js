import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initBundle } from '../src/apply.js'
import { serializeConcept, writeAtomic, buildIndex, rebuildIndex } from '../src/bundle.js'
import { lintDir } from '../src/lint.js'
import {
  resolveLibraryDir,
  libraryPaths,
  ensureLibrary,
  readManifest,
  writeManifest,
  slugify,
  hashDir,
  readVersion,
  listPacks,
  installPack,
  setEnabled,
  collectPack,
  writeLibraryIndex,
  setRecall,
  setRecallDefault,
  migrateLibrary,
  recallOn,
  recallText,
  localSlugOf,
} from '../src/library.js'

function tmp(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `scribe-lib-${name}-`))
}

const concept = (over = {}) => ({
  meta: {
    type: 'Decision',
    title: '一个决定',
    description: '一句话说明。',
    status: 'draft',
    generated: { by: 'dsh-scribe/0.4.0', at: '2026-12-07T11:00:00Z' },
    ...over,
  },
  body: '正文。\n',
})

// 造一个最小的、能过导入闸门的包
function makeBundle(dir, { version = '0.3', title = '测试包' } = {}) {
  initBundle({ root: dir, title })
  if (version === null) {
    // 模拟社区里最常见的那种：根索引没有 version
    const idx = path.join(dir, 'index.md')
    writeAtomic(idx, fs.readFileSync(idx, 'utf8').replace(/^okf_version:.*\n/m, ''))
  }
  const c = concept()
  writeAtomic(path.join(dir, 'decisions/x.md'), serializeConcept(c.meta, c.body))
  return dir
}

test('slugify：中文保留，空格和标点变连字符', () => {
  assert.equal(slugify('Acme Retail!'), 'acme-retail')
  assert.equal(slugify('  okf_bundles '), 'okf-bundles', '下划线并成连字符，全库一种写法')
  assert.equal(slugify('acme_retail'), 'acme-retail')
  assert.equal(slugify('放弃训练集'), '放弃训练集')
  assert.throws(() => slugify('  '), /不能为空/)
})

test('resolveLibraryDir：空值落到 ~/okf-lib（顶层，不藏着），~ 会展开', () => {
  assert.equal(resolveLibraryDir(''), path.join(os.homedir(), 'okf-lib'))
  assert.equal(path.basename(resolveLibraryDir('')).startsWith('.'), false, '库目录不以点开头')
  assert.equal(resolveLibraryDir('~/x'), path.join(os.homedir(), 'x'))
  assert.equal(resolveLibraryDir('/tmp/y'), '/tmp/y')
})

test('hashDir：同样的内容同一个哈希，改一个字节就变', () => {
  const a = makeBundle(path.join(tmp('hash'), 'a'))
  const b = makeBundle(path.join(tmp('hash'), 'b'))
  assert.equal(hashDir(a), hashDir(b))
  fs.appendFileSync(path.join(b, 'decisions/x.md'), '多一行\n')
  assert.notEqual(hashDir(a), hashDir(b))
})

test('装包：从本地目录装进 packs/，账本记下来源和哈希', () => {
  const lib = path.join(tmp('install'), 'lib')
  const src = makeBundle(path.join(tmp('install'), 'src', 'acme'))
  const r = installPack({ root: lib, source: src })
  assert.equal(r.ok, true)
  assert.equal(r.slug, 'acme')
  assert.equal(r.dir, path.join(libraryPaths(lib).packs, 'acme'))

  const m = readManifest(lib)
  assert.equal(m.packs.acme.enabled, true)
  assert.equal(m.packs.acme.okf_version, '0.3')
  assert.match(m.packs.acme.hash, /^sha256:[0-9a-f]{64}$/)
  assert.equal(m.packs.acme.kind, 'local')

  const rows = listPacks(lib)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].enabled, true)
  assert.equal(rows[0].concepts, 1)
  assert.equal(rows[0].tiers.unverified, 1)
  assert.equal(rows[0].mismatch, false)
})

test('装包：过不了导入闸门的包进 disabled/，位置即事实', () => {
  const lib = path.join(tmp('bad'), 'lib')
  const src = makeBundle(path.join(tmp('bad'), 'src', 'broken'))
  // 索引里指向一个不存在的文件
  fs.appendFileSync(path.join(src, 'index.md'), '* [幽灵](nope.md) - 不存在的条目\n')

  const r = installPack({ root: lib, source: src })
  assert.equal(r.ok, false)
  assert.ok(r.findings.some((f) => f.code === 'E_INDEX_LINK'))
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).packs, 'broken')), false)
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).disabled, 'broken')), true)

  const rows = listPacks(lib)
  assert.equal(rows[0].enabled, false)
  assert.equal(readManifest(lib).packs.broken.conformance, 'fail')
})

test('重名：拒绝覆盖，追溯不能断', () => {
  const lib = path.join(tmp('dup'), 'lib')
  const a = makeBundle(path.join(tmp('dup'), 'a', 'same'))
  const b = makeBundle(path.join(tmp('dup'), 'b', 'same'))
  installPack({ root: lib, source: a })
  assert.throws(() => installPack({ root: lib, source: b }), /同名包/)
})

test('弃用/启用：移动目录，账本跟着走，内容不动', () => {
  const lib = path.join(tmp('toggle'), 'lib')
  const src = makeBundle(path.join(tmp('toggle'), 'src', 'p'))
  installPack({ root: lib, source: src })

  const before = fs.readFileSync(path.join(lib, 'packs', 'p', 'decisions/x.md'), 'utf8')
  const off = setEnabled(lib, 'p', false)
  assert.equal(off.changed, true)
  assert.equal(fs.existsSync(path.join(lib, 'packs', 'p')), false)
  assert.equal(readManifest(lib).packs.p.enabled, false)
  assert.equal(fs.readFileSync(path.join(lib, 'disabled', 'p', 'decisions/x.md'), 'utf8'), before)

  const again = setEnabled(lib, 'p', false)
  assert.equal(again.changed, false, '重复弃用不该报错')

  const on = setEnabled(lib, 'p', true)
  assert.equal(on.changed, true)
  assert.equal(fs.existsSync(path.join(lib, 'packs', 'p')), true)

  setEnabled(lib, 'p', false)
  const rows = listPacks(lib)
  assert.equal(rows.find((r) => r.slug === 'p').enabled, false)
})

test('账本和位置不一致时：位置赢，但要说出来', () => {
  const lib = path.join(tmp('mismatch'), 'lib')
  const src = makeBundle(path.join(tmp('mismatch'), 'src', 'p'))
  installPack({ root: lib, source: src })

  // 手改账本，假装它还是启用的
  const m = readManifest(lib)
  m.packs.p.enabled = false
  writeManifest(lib, m)

  const row = listPacks(lib).find((r) => r.slug === 'p')
  assert.equal(row.enabled, true, '真相来自目录')
  assert.equal(row.mismatch, true, '不一致要报出来')
})

test('产回流：复制进库，重复收会被哈希挡住', () => {
  const base = tmp('collect')
  const lib = path.join(base, 'lib')
  const produced = makeBundle(path.join(base, 'okf'))

  const r = collectPack({ root: lib, srcDir: produced, slug: 'mine' })
  assert.equal(r.ok, true)
  assert.equal(fs.existsSync(path.join(lib, 'packs', 'mine', 'decisions/x.md')), true)
  assert.equal(fs.existsSync(produced), true, '复制，不是移动')

  const again = collectPack({ root: lib, srcDir: produced, slug: 'other-name' })
  assert.equal(again.deduped, true)
  assert.equal(again.slug, 'mine')
})

test('产回流：本地状态目录 .scribe 不跟着进库', () => {
  const base = tmp('collect-state')
  const lib = path.join(base, 'lib')
  const produced = makeBundle(path.join(base, 'okf'))
  fs.mkdirSync(path.join(produced, '.scribe'), { recursive: true })
  fs.writeFileSync(path.join(produced, '.scribe', 'state.json'), '{"sessions":{}}')

  collectPack({ root: lib, srcDir: produced, slug: 'mine' })
  assert.equal(fs.existsSync(path.join(lib, 'packs', 'mine', '.scribe')), false)
})

test('产回流：产出目录已经在库里时拒绝', () => {
  const lib = path.join(tmp('collect-in'), 'lib')
  const src = makeBundle(path.join(tmp('collect-in'), 'src', 'p'))
  installPack({ root: lib, source: src })
  // 使用区/下载区里的目录不能再"收"一次；local/ 里的可以（那是产出的快照）
  assert.throws(() => collectPack({ root: lib, srcDir: path.join(lib, "packs", "p") }), /已经在使用区/)
})

test('导入闸门：没声明版本的社区包只给 WARN，交付闸门才 FAIL', () => {
  const dir = makeBundle(path.join(tmp('ver'), 'p'), { version: null })

  const imp = lintDir(dir, { profile: 'import' })
  assert.equal(imp.findings.filter((f) => f.level === 'FAIL').length, 0)
  assert.ok(imp.findings.some((f) => f.code === 'W_INDEX_VERSION'))

  const del = lintDir(dir)
  assert.ok(del.findings.some((f) => f.code === 'E_INDEX_VERSION' && f.level === 'FAIL'))
})

test('导入闸门：不按我们的写作口味拒别人的包', () => {
  const dir = makeBundle(path.join(tmp('taste'), 'p'))
  // 这两个词会让交付闸门报 E_SELF_REF / E_HISTORY——那是我们自己的规矩
  const c = concept()
  writeAtomic(
    path.join(dir, 'decisions/y.md'),
    serializeConcept({ ...c.meta, title: '我们从本项目改成这样' }, '本项目里我们把它改成这样了。\n'),
  )

  const imp = lintDir(dir, { profile: 'import' })
  assert.equal(imp.findings.filter((f) => f.level === 'FAIL').length, 0)

  const del = lintDir(dir)
  assert.ok(del.findings.some((f) => f.code === 'E_SELF_REF'))
})

test('LIBRARY.md：启用的和弃用的分开列，带上版本与信任分布', () => {
  const lib = path.join(tmp('index'), 'lib')
  installPack({ root: lib, source: makeBundle(path.join(tmp('index'), 'a', 'on')) })
  installPack({ root: lib, source: makeBundle(path.join(tmp('index'), 'b', 'off')) })
  setEnabled(lib, 'off', false)
  ensureLibrary(lib)
  const r = writeLibraryIndex(lib)

  assert.equal(r.enabled, 1)
  assert.equal(r.disabled, 1)
  const text = fs.readFileSync(path.join(lib, 'LIBRARY.md'), 'utf8')
  assert.match(text, /## 启用[\s\S]*\* on — 0\.3 · 1 条 · 未核实 1/)
  assert.match(text, /## 弃用[\s\S]*\* off —/)
})

test('readVersion：没有 index.md 或没 frontmatter 都返回 null', () => {
  const dir = tmp('ver-read')
  assert.equal(readVersion(dir), null)
  fs.writeFileSync(path.join(dir, 'index.md'), '# 只有正文\n')
  assert.equal(readVersion(dir), null)
  fs.writeFileSync(path.join(dir, 'index.md'), '---\nokf_version: "0.3"\n---\n\n# x\n')
  assert.equal(readVersion(dir), '0.3')
})

test('召回：默认关，按会话分开，开过再关就清干净', () => {
  const lib = path.join(tmp('recall'), 'lib')
  ensureLibrary(lib)
  assert.equal(recallOn(lib, 's1'), false, '默认必须是关')

  setRecall(lib, 's1', true)
  assert.equal(recallOn(lib, 's1'), true)
  assert.equal(recallOn(lib, 's2'), false, '别的会话不受影响')

  setRecall(lib, 's1', false)
  assert.equal(recallOn(lib, 's1'), false)
  const raw = JSON.parse(fs.readFileSync(path.join(lib, '.state', 'recall.json'), 'utf8'))
  assert.deepEqual(raw.sessions, {}, '关掉就该从文件里删掉，不留 true/false 混合')
})

test('召回文字：只说做什么，不说不要做什么', () => {
  const text = recallText('/home/u/.okf-lib')
  assert.match(text, /index\.md/)
  assert.match(text, /knowledge|知识库|本地/)
  for (const bad of ['不要', '别', '禁止', '不准', '切勿']) {
    assert.ok(!text.includes(bad), `不该出现"${bad}"：${text}`)
  }
})

test('库目录：扫描范围写成肯定句', () => {
  const lib = path.join(tmp('idx-pos'), 'lib')
  installPack({ root: lib, source: makeBundle(path.join(tmp('idx-pos'), 'a')) })
  const text = writeLibraryIndex(lib) && fs.readFileSync(path.join(lib, 'LIBRARY.md'), 'utf8')
  assert.match(text, /扫描范围只有/)
})

test('全局默认：新会话跟着它走，显式设置优先', () => {
  const lib = path.join(tmp('recall-default'), 'lib')
  ensureLibrary(lib)
  assert.equal(recallOn(lib, 'new'), false)

  setRecallDefault(lib, true)
  assert.equal(recallOn(lib, 'new'), true, '没显式设置时跟默认')
  assert.equal(recallOn(lib, 'another'), true)

  setRecall(lib, 'another', false)
  assert.equal(recallOn(lib, 'another'), false, '显式设置压过默认')
  assert.equal(recallOn(lib, 'new'), true)

  const raw = JSON.parse(fs.readFileSync(path.join(lib, '.state', 'recall.json'), 'utf8'))
  assert.equal(raw.default, true)
  assert.deepEqual(raw.sessions, { another: false }, '只有和默认不同的才写下来')
})

test('迁移：自定义库路径时什么都不做', () => {
  const custom = path.join(tmp('migrate'), 'somewhere')
  assert.deepEqual(migrateLibrary(custom), { moved: false })
})

test('同一个产出目录收第二次：就地更新，不撞名', () => {
  const base = tmp('collect-update')
  const lib = path.join(base, 'lib')
  const produced = makeBundle(path.join(base, 'okf'))

  const first = collectPack({ root: lib, srcDir: produced, slug: 'mine' })
  assert.equal(first.ok, true)
  assert.equal(first.updated, false)

  // 产出区多了新概念
  const c = concept()
  writeAtomic(path.join(produced, 'decisions/y.md'), serializeConcept({ ...c.meta, title: '第二条' }, '正文。\n'))

  const second = collectPack({ root: lib, srcDir: produced, slug: 'mine' })
  assert.equal(second.ok, true)
  assert.equal(second.updated, true, '同一个来源 = 新版本')
  assert.equal(second.slug, 'mine')
  assert.equal(fs.existsSync(path.join(lib, 'packs', 'mine', 'decisions/y.md')), true)
  assert.equal(listPacks(lib).filter((r) => r.slug === 'mine').length, 1, '不该多出一个包')
})

test('不同目录用同一个名字：拒绝，别把两个包搅在一起', () => {
  const base = tmp('collect-clash')
  const lib = path.join(base, 'lib')
  collectPack({ root: lib, srcDir: makeBundle(path.join(base, 'a')), slug: 'same' })
  const other = makeBundle(path.join(base, 'b'))
  const c = concept()
  writeAtomic(path.join(other, 'decisions/z.md'), serializeConcept({ ...c.meta, title: '乙' }, '正文。\n'))
  assert.throws(() => collectPack({ root: lib, srcDir: other, slug: 'same' }), /同名包/)
})

test('本地产出声线只有一个包：local-okf，收进库是覆盖同步', () => {
  const base = tmp('line')
  const lib = path.join(base, 'lib')
  const src = path.join(libraryPaths(lib).local, 'local-okf')
  fs.mkdirSync(src, { recursive: true })
  writeAtomic(path.join(src, 'index.md'), buildIndex({ concepts: new Map(), meta: { title: 'Local OKF' } }))

  const first = collectPack({ root: lib, srcDir: src })
  assert.equal(first.slug, 'local-okf')

  // 本地产出改了：加一条，再收一次
  const c = concept()
  fs.mkdirSync(path.join(src, 'decisions'), { recursive: true })
  writeAtomic(path.join(src, 'decisions/x.md'), serializeConcept(c.meta, c.body))
  rebuildIndex(src)
  const second = collectPack({ root: lib, srcDir: src })
  assert.equal(second.slug, 'local-okf')
  assert.equal(second.updated, true, '这是同一个包的同步，不是新包')
  assert.ok(fs.existsSync(path.join(libraryPaths(lib).packs, 'local-okf', 'decisions/x.md')))
  assert.equal(listPacks(lib).filter((r) => r.slug.startsWith('local-')).length, 1, '在用里只有一条本地包')

  // 本地产出删了那条：再收一次，库里也不该留着
  fs.rmSync(path.join(src, 'decisions/x.md'))
  rebuildIndex(src)
  collectPack({ root: lib, srcDir: src })
  assert.equal(fs.existsSync(path.join(libraryPaths(lib).packs, 'local-okf', 'decisions/x.md')), false, '删掉的东西不会在库里复活')
})

test('本地产出的目录名固定，不随工作区变', () => {
  assert.equal(localSlugOf('/tmp/foo'), localSlugOf('/tmp/bar'))
  assert.equal(localSlugOf('/whatever'), 'local-okf')
})

test('点目录不算包：本地状态（.scribe/）不能被列成一条在用', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-dot-'))
  fs.mkdirSync(path.join(root, 'packs', '.scribe'), { recursive: true })
  fs.mkdirSync(path.join(root, 'packs', 'real-pack'), { recursive: true })
  fs.writeFileSync(path.join(root, 'packs', 'real-pack', 'index.md'), '# Real\n')
  const rows = listPacks(root)
  assert.equal(rows.some((r) => r.slug === '.scribe'), false)
  assert.equal(rows.some((r) => r.slug === 'real-pack'), true)
})
