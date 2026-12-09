import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { applyOps, initBundle } from '../src/apply.js'
import { loadBundle } from '../src/bundle.js'
import { lintDir } from '../src/lint.js'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'scribe-apply-'))
const NOW = Date.parse('2026-12-07T10:00:00Z')

// 机器写进包的条目必须带出处（用户说的 → human:<id>；助手说的 → 公开 URL）
const add = (p, title, body = '正文。', resource = 'human:lime') => ({
  op: 'add',
  path: p,
  meta: { type: 'Preference', title, description: `${title}的说明。`, sources: [{ id: 's1', resource }] },
  body,
})

test('新建概念：写成 draft，程序生成，不写 verified', () => {
  const root = tmp()
  initBundle({ root, title: '测试包' })
  applyOps({ root, runId: 'r1', now: NOW, ops: [add('preferences/deps.md', '依赖管理')] })
  const { concepts } = loadBundle(root)
  const c = concepts.get('preferences/deps.md')
  assert.equal(c.meta.status, 'draft')
  assert.match(c.meta.generated.by, /^dsh-scribe\/\d+\.\d+\.\d+$/)
  assert.equal(c.meta.verified, undefined)
  assert.equal(c.meta.type, 'Preference')
})

test('索引重建：分组、条目形状、弃用单列一节', () => {
  const root = tmp()
  initBundle({ root })
  applyOps({
    root,
    runId: 'r1',
    now: NOW,
    ops: [add('preferences/deps.md', '依赖管理'), add('constraints/lock.md', '锁文件')],
  })
  applyOps({
    root,
    runId: 'r2',
    now: NOW,
    ops: [add('preferences/deps2.md', '依赖改用 npm'), { op: 'retire', target: 'preferences/deps.md', by: 'preferences/deps2.md' }],
  })
  const index = fs.readFileSync(path.join(root, 'index.md'), 'utf8')
  // 根索引按目录分组：每个目录一行，明细在目录自己的 index.md 里（同 acme_retail）
  assert.match(index, /^# 子目录$/m)
  assert.match(index, /^\* \[偏好\]\(preferences\/index\.md\) - 1 条 · 未核实 1 · 已弃用 1$/m)
  const prefs = fs.readFileSync(path.join(root, 'preferences/index.md'), 'utf8')
  assert.match(prefs, /^\* \[依赖改用 npm\]\(deps2\.md\) - /m)
  assert.match(prefs, /^\* \[依赖管理\]\(deps\.md\) - .*（已弃用）$/m)
  assert.match(index, /^# 已弃用/m)
  assert.ok(index.indexOf('依赖管理') > index.indexOf('# 已弃用'), '弃用的收在最后')
})

test('弃用只改元数据，正文一字不动', () => {
  const root = tmp()
  initBundle({ root })
  const body = '这一段是正文，\n里面有换行。'
  applyOps({ root, runId: 'r1', now: NOW, ops: [add('a.md', '甲', body)] })
  applyOps({ root, runId: 'r2', now: NOW, ops: [add('b.md', '乙'), { op: 'retire', target: 'a.md', by: 'b.md' }] })
  const { concepts } = loadBundle(root)
  assert.equal(concepts.get('a.md').meta.status, 'deprecated')
  // §6.2：路径字段写根绝对路径，读者才能从任何目录解析到
  assert.equal(concepts.get('a.md').meta.superseded_by, '/b.md')
  assert.equal(concepts.get('a.md').body.trim(), body)
})

test('日志：同一天追加在上，日期倒序', () => {
  const root = tmp()
  initBundle({ root })
  applyOps({ root, runId: 'r1', now: Date.parse('2026-12-05T10:00:00Z'), ops: [add('a.md', '甲')] })
  applyOps({ root, runId: 'r2', now: Date.parse('2026-12-07T10:00:00Z'), ops: [add('b.md', '乙')] })
  applyOps({ root, runId: 'r3', now: Date.parse('2026-12-07T11:00:00Z'), ops: [add('c.md', '丙')] })
  const log = fs.readFileSync(path.join(root, 'log.md'), 'utf8')
  const dates = [...log.matchAll(/^## (\d{4}-\d{2}-\d{2})/gm)].map((m) => m[1])
  assert.deepEqual(dates, ['2026-12-07', '2026-12-05'])
  const head = log.slice(0, log.indexOf('## 2026-12-05'))
  assert.ok(head.includes('丙') && head.includes('乙'), '同一天的在上')
})

test('幂等：同一个 runId 再跑一次不落盘', () => {
  const root = tmp()
  initBundle({ root })
  applyOps({ root, runId: 'r1', now: NOW, ops: [add('a.md', '甲')] })
  const before = fs.readFileSync(path.join(root, 'a.md'), 'utf8')
  const r = applyOps({ root, runId: 'r1', now: NOW, ops: [add('a.md', '甲')] })
  assert.equal(r.skipped, true)
  assert.equal(fs.readFileSync(path.join(root, 'a.md'), 'utf8'), before)
})

test('前提不成立整批不动：目标不存在、路径已存在、自指', () => {
  const root = tmp()
  initBundle({ root })
  applyOps({ root, runId: 'r1', now: NOW, ops: [add('a.md', '甲')] })

  assert.throws(() => applyOps({ root, runId: 'r2', now: NOW, ops: [{ op: 'retire', target: 'nope.md' }] }), /不存在/)
  assert.throws(() => applyOps({ root, runId: 'r3', now: NOW, ops: [add('a.md', '重复')] }), /已存在/)
  assert.throws(
    () => applyOps({ root, runId: 'r4', now: NOW, ops: [add('b.md', '乙'), { op: 'retire', target: 'a.md', by: 'b.md' }, { op: 'retire', target: 'b.md', by: 'a.md' }] }),
    /不能指向自己|已被弃用|刚新建/,
  )
  const { concepts } = loadBundle(root)
  assert.equal(concepts.size, 1, '失败的运行没有留下半成品')
})

test('写出来的包能过自己的 lint', () => {
  const root = tmp()
  initBundle({ root, title: '包' })
  applyOps({
    root,
    runId: 'r1',
    now: NOW,
    ops: [
      add('preferences/deps.md', '依赖管理', '用 uv 管理依赖。'),
      add('constraints/lock.md', '锁文件必须提交', '锁文件必须提交进仓库。'),
    ],
  })
  const r = lintDir(root)
  assert.deepEqual(r.findings, [])
  assert.equal(r.stats.concepts, 2)
})

test('generated.by 里的版本号必须与 package.json 一致', async () => {
  const { PRODUCER } = await import('../src/prompts.js')
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(PRODUCER, `dsh-scribe/${pkg.version}`)
})

test('相关链接：只连包里真实存在的条目，写相对路径并进得了 lint', () => {
  const root = tmp()
  initBundle({ root })
  applyOps({ root, runId: 'r1', now: NOW, ops: [add('procedures/自动蒸馏.md', '自动蒸馏的触发条件')] })
  const withRelated = { ...add('facts/游标.md', '游标按会话走', '游标按会话走。\n'), related: ['procedures/自动蒸馏.md', 'facts/根本不存在的.md'] }
  applyOps({ root, runId: 'r2', now: NOW, ops: [withRelated] })

  const body = loadBundle(root).concepts.get('facts/游标.md').body
  assert.match(body, /^## 相关$/m)
  assert.match(body, /\[自动蒸馏的触发条件\]\(\.\.\/procedures\/自动蒸馏\.md\)/)
  assert.equal(body.includes('根本不存在的'), false, '不存在的 id 要被丢掉')
  assert.deepEqual(lintDir(root).findings, [])
})
