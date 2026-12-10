#!/usr/bin/env node
// 缺口巡检：把所有项目扫一遍，只报"跟上一次比变了什么"。
//
// 为什么不是简单的状态清单：项目状态 `project.mjs status` 已经能看，人不会天天点。
// 真正需要主动通知的是变化——某道门新过了、某个缺口新出现了、补料清单更新了。
// 没有变化就不该打扰（这也是能被挂到定时任务上的前提：不制造噪音）。
//
// 用法：
//   node tools/blueprint/watch.mjs [--lib <库根>] [--json] [--quiet]
//   --refill：先对停在「找填料」的项目重跑一次（本地打分、不调模型），再算差值
//   --quiet：只在有变化时输出（给定时任务用）
// 退出码：0 成功（有不有变化都是 0）· 2 用法错误

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolveLibraryRef } from '../../src/libraries.js'
import { diffProjects, refillTargets } from '../../src/watch.js'

const args = process.argv.slice(2)
const argOf = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const json = args.includes('--json')
const quiet = args.includes('--quiet')
const refill = args.includes('--refill')
const lib = resolveLibraryRef(argOf('--lib', process.env.DSH_OKF_LIB || ''))
const runsDir = path.join(lib, 'runs')
const watchFile = path.join(lib, 'packs', '.scribe', 'watch', 'status.json')
const tool = fileURLToPath(new URL('./project.mjs', import.meta.url))

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function scan() {
  const out = []
  let names = []
  try {
    names = fs
      .readdirSync(runsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch {
    return out
  }
  for (const name of names.sort()) {
    const dir = path.join(runsDir, name)
    if (!fs.existsSync(path.join(dir, 'project.json'))) continue
    const r = spawnSync(process.execPath, [tool, 'status', '--project', dir, '--json'], { encoding: 'utf8' })
    let parsed = null
    try {
      parsed = JSON.parse(String(r.stdout ?? '').trim().split('\n').pop())
    } catch {
      parsed = null
    }
    if (!parsed?.ok) {
      out.push({ slug: name, error: (String(r.stderr ?? '').trim() || 'status 跑不起来').slice(0, 200) })
      continue
    }
    const stages = Array.isArray(parsed.stages) ? parsed.stages : []
    out.push({
      slug: parsed.slug ?? name,
      stage: parsed.stage ?? '',
      // blocked 用 stage id；need 用"这道门缺什么"，来自 status 的 detail/need
      blocked: stages.filter((s) => s.status !== 'pass').map((s) => s.id),
      need: Object.fromEntries(stages.filter((s) => s.status !== 'pass' && s.need).map((s) => [s.id, s.need])),
    })
  }
  return out
}

const prevSnap = readJson(watchFile)
// 定向重试：只碰"停在 fill"的项目。失败不当事故——巡检的职责是报告状态，
// 不是把一次没跑成的重试变成一条吓人的错误。
let refilled = []
if (refill) {
  const before = scan()
  for (const slug of refillTargets(before)) {
    const dir = path.join(runsDir, slug)
    const r = spawnSync(process.execPath, [tool, 'run', '--project', dir, '--json'], { encoding: 'utf8', timeout: 120000 })
    refilled.push({ slug, ok: r.status === 0, note: r.status === 0 ? '' : String(r.stderr ?? '').trim().slice(0, 160) })
  }
}
const projects = scan()
const changes = diffProjects(prevSnap?.projects ?? {}, projects)
const snapshot = { at: new Date().toISOString(), projects: Object.fromEntries(projects.map((p) => [p.slug, p])) }
try {
  fs.mkdirSync(path.dirname(watchFile), { recursive: true })
  fs.writeFileSync(watchFile, JSON.stringify(snapshot, null, 1))
} catch (e) {
  // 只读库也能巡检，只是记不住上一次——那就不说话，别把"记不住"报成"没变化"
  if (!json) console.error(`（快照写不进去：${e?.message ?? e}；下次还会当成首次巡检）`)
}

// 把"上次巡检的结论"单独存一份：面板只要读它就能显示角标，不用每次重扫
const lastFile = path.join(path.dirname(watchFile), 'last.json')
try {
  fs.writeFileSync(lastFile, JSON.stringify({ at: snapshot.at, projects: projects.length, changes, refilled }, null, 1))
} catch {
  /* 只读库：角标就不更新，巡检本身照常 */
}

if (json) {
  console.log(JSON.stringify({ ok: true, at: snapshot.at, projects, changes, refilled }))
} else if (!quiet || changes.length) {
  // 时间说本地：iso 串是 UTC，直接截会给用户看一个差 8 小时的时间
  const at = new Date(snapshot.at).toLocaleString('zh-CN', { hour12: false })
  console.log(`巡检 ${at}：${projects.length} 个项目，${changes.length ? `${changes.length} 处变化` : '没有变化'}${refilled.length ? `（重跑了 ${refilled.map((r) => r.slug).join('、')}）` : ''}`)
  for (const c of changes) console.log(`  · ${c.slug}：${c.text}`)
  // 停在哪儿要一直说：定时任务只报变化的话，"一直卡着没动"反而看不出来
  const stuck = projects.filter((p) => p.blocked?.length)
  if (stuck.length) console.log(`  停在：${stuck.map((p) => `${p.slug}（${p.stage}，缺 ${p.blocked.join('、')}）`).join('；')}`)
}
