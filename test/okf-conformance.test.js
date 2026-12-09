// 规范对账：把 OKF v0.3 里"生产者必须/应该做到"的条目变成可执行断言。
// 每条都注明条目号，方便回头查规范原文（SPEC.md 在 §4/§5/§6/§8/§9 各处）。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { applyOps, initBundle } from '../src/apply.js'
import { loadBundle, rebuildIndex, serializeFrontmatter, encodePath, decodePath } from '../src/bundle.js'
import { decideOps } from '../src/reconcile.js'
import { lintDir } from '../src/lint.js'
import { parseYaml } from '../src/yaml.js'
import { splitDocument } from '../src/text.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-okf-'))
const NOW = Date.parse('2026-12-07T10:00:00Z')

const claim = (over = {}) => ({
  kind: 'decision',
  title: '放弃某个目标',
  statement: '训练集原料这个目标不现实，不要了 [在 dsh-scribe 里]。',
  quote: '不要什么训练集',
  speaker: 'user',
  certainty: 'certain',
  ...over,
})

function writeOne(root, c, userName = 'owner') {
  const { ops } = decideOps({ claims: [c], decisions: [], existing: [], userName })
  return applyOps({ root, ops, runId: `r-${Math.random().toString(36).slice(2)}`, now: NOW })
}

test('§4.1：看起来像数字的值必须加引号（okf_version 是字符串，不是浮点）', () => {
  const yaml = serializeFrontmatter({ okf_version: '0.3', title: '2026', type: 'X' })
  const parsed = parseYaml(yaml.replace(/^---\n/, '').replace(/---\n$/, ''))
  assert.equal(typeof parsed.okf_version, 'string')
  assert.equal(parsed.okf_version, '0.3')
  assert.equal(typeof parsed.title, 'string', '标题是纯数字时也要留成字符串')
})

test('§8.1：重建索引必须保留原有 frontmatter（含扩展键）', () => {
  const root = tmp()
  initBundle({ root, title: '包' })
  fs.writeFileSync(
    path.join(root, 'index.md'),
    '---\nokf_version: "0.3"\ntitle: 包\ndescription: 说明。\nlicense: MIT\nx-acme-owner: 数据组\n---\n# 空\n',
  )
  rebuildIndex(root)
  const { frontmatter } = splitDocument(fs.readFileSync(path.join(root, 'index.md'), 'utf8'))
  const meta = parseYaml(frontmatter)
  assert.equal(meta.title, '包')
  assert.equal(meta.license, 'MIT')
  assert.equal(meta['x-acme-owner'], '数据组', '不认识的键必须保留')
})

test('§6：空格与保留字符要编码；中文保持可读（人能 cat）；解码后能定位', () => {
  assert.equal(encodePath('a b.md'), 'a%20b.md')
  assert.equal(encodePath('a(b).md'), 'a%28b%29.md', '括号会截断 Markdown 链接')
  assert.equal(encodePath('a#b.md'), 'a%23b.md')
  assert.equal(encodePath('a%20b.md'), 'a%2520b.md', '百分号本身要转义，否则解码会丢')
  assert.equal(encodePath('decisions/放弃训练集原料目标.md'), 'decisions/放弃训练集原料目标.md', '中文保持原样')
  for (const p of ['a b.md', 'a(b).md', 'x%20y.md', 'decisions/放弃.md']) {
    assert.equal(decodePath(encodePath(p)), p, `往返：${p}`)
  }

  // 索引里生成的链接能被解码回真实文件：根索引指向目录索引，目录索引再指向概念
  const root = tmp()
  initBundle({ root })
  writeOne(root, claim())
  const index = fs.readFileSync(path.join(root, 'index.md'), 'utf8')
  const sub = index.match(/\]\(([^)]+)\)/)[1]
  assert.equal(sub.includes('('), false, '目标里不该有裸括号')
  const subFile = path.join(root, decodePath(sub))
  assert.ok(fs.existsSync(subFile), `目录索引要真实存在：${sub}`)
  const leaf = fs.readFileSync(subFile, 'utf8').match(/\]\(([^)]+)\)/)[1]
  const target = path.posix.join(path.posix.dirname(decodePath(sub)), decodePath(leaf))
  assert.ok(loadBundle(root).concepts.has(target), `目录索引要能定位到概念：${target}`)
  assert.deepEqual(lintDir(root).findings, [])
})

test('§6.2：superseded_by 写成根绝对路径（否则会按文件目录解析成 目录/目录/文件）', () => {
  const root = tmp()
  initBundle({ root })
  const a = writeOne(root, claim({ title: '旧结论' }))
  const oldPath = a.written[0]
  const { ops } = decideOps({
    claims: [claim({ title: '新结论', statement: '训练集原料这个目标不现实，不要了 [在 dsh-scribe 里，改主意了]。' })],
    decisions: [{ index: 1, relation: 'contradiction', target: oldPath, retractedBy: '那个目标不现实' }],
    existing: [{ id: oldPath, title: '旧结论', statement: '旧', status: 'draft' }],
    sourceText: '……那个目标不现实，算了，不要了。',
  })
  applyOps({ root, ops, runId: 'r2', now: NOW })
  const value = loadBundle(root).concepts.get(oldPath).meta.superseded_by
  assert.ok(value.startsWith('/'), `应以 / 开头：${value}`)
  assert.ok(!value.includes('%2F'), '斜杠本身不该被编码')
  assert.deepEqual(lintDir(root).findings, [])
})

test('§5.1：正文用脚注指向 sources 的 id，而不是正文里列引用', () => {
  const root = tmp()
  initBundle({ root })
  const r = writeOne(root, claim())
  const { meta, body } = loadBundle(root).concepts.get(r.written[0])
  assert.equal(meta.sources[0].id, 's1')
  assert.ok(body.includes('[^s1]'), '正文要有脚注标记')
  assert.ok(body.includes('[^s1]:'), '正文要有脚注定义')
  assert.equal(body.includes('来源：'), false, '不要正文里的引用列表')
})

test('§5.1：用户断言的材料是会话记录，作者记在 author 上', () => {
  const root = tmp()
  initBundle({ root })
  const r = writeOne(root, claim(), 'lime')
  const { meta } = loadBundle(root).concepts.get(r.written[0])
  assert.equal(meta.sources[0].resource, 'conversation transcript')
  assert.equal(meta.sources[0].author, 'human:lime')
  assert.equal(meta.generated.by.startsWith('dsh-scribe/'), true, '写文件的是程序')
  assert.equal(meta.status, 'draft', '程序写的只能是 draft')
})

test('§5.3：改过内容之后，旧的 verified 不再算数', async () => {
  const { lintFiles } = await import('../src/lint.js')
  const r = lintFiles([
    {
      path: 'a.md',
      content:
        '---\ntype: X\ntitle: 甲\nstatus: stable\n' +
        'generated: { by: human:lime, at: "2026-12-07T10:00:00Z" }\n' +
        'verified: [ { by: human:lime, at: "2026-12-06T10:00:00Z" } ]\n---\n正文。\n',
    },
  ])
  assert.equal(r.stats.tiers[0], 'unverified', '确认早于内容生成，不算当前确认')
})

test('§3.2.3：非 .md 文件是 asset，不是错误', () => {
  const root = tmp()
  initBundle({ root })
  fs.writeFileSync(path.join(root, 'diagram.png'), 'PNG')
  assert.deepEqual(lintDir(root).findings, [])
})

test('§9：log.md 无 frontmatter，日期倒序', () => {
  const root = tmp()
  initBundle({ root })
  writeOne(root, claim())
  const log = fs.readFileSync(path.join(root, 'log.md'), 'utf8')
  assert.ok(!log.startsWith('---'))
  assert.equal(lintDir(root).findings.filter((f) => f.code.startsWith('E_LOG')).length, 0)
})
