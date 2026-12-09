// 把一组操作确定性地写进包里。
// 只做三件事：写新概念、给旧概念加弃用标记、重建索引与日志。
// 概念正文一旦写下去就不再改——这是成本地基，也是"不整包重写"的物理保证。

import fs from 'node:fs'
import path from 'node:path'
import { loadBundle, serializeConcept, writeAtomic, buildIndex, appendLog, rebuildIndex, encodePath } from './bundle.js'
import { PRODUCER } from './prompts.js'
import { priorOf } from './prior.js'
import { localRoot } from './journal.js'

const OPS_DIR = 'ops'

// "相关"是导航，不是断言：只放真实存在、且由归档那一步点过名的条目。
// 链接从当前文件出发写相对路径（§6.2），这样在 GitHub 上也能点。
function relatedSection(fromPath, ids, concepts) {
  const dir = path.posix.dirname(fromPath)
  const lines = []
  for (const id of ids ?? []) {
    const c = concepts.get(id)
    if (!c) continue
    const title = String(c.meta.title ?? path.posix.basename(id, '.md'))
    lines.push(`* [${title}](${encodePath(path.posix.relative(dir, id))})`)
  }
  if (!lines.length) return ''
  return `\n\n## 相关\n\n${lines.join('\n')}\n`
}

function opsFile(root, runId) {
  return path.join(localRoot(root), OPS_DIR, `${runId}.json`)
}

function todayUTC(now) {
  return new Date(now).toISOString().slice(0, 10)
}

// ops: [{ op:'add', path, meta, body }, { op:'retire', target, by }]
export function applyOps({ root, ops, runId, now = Date.now(), producer = PRODUCER }) {
  if (!runId) throw new Error('applyOps 需要 runId（用于幂等）')
  const record = opsFile(root, runId)
  if (fs.existsSync(record)) return { skipped: true, runId, reason: '该 runId 已应用过' }

  const { concepts } = loadBundle(root)
  const at = new Date(now).toISOString()

  // ---- 校验：任何一个前提不成立，整批不落盘 ----
  const adds = ops.filter((o) => o.op === 'add')
  const retires = ops.filter((o) => o.op === 'retire')
  for (const a of adds) {
    if (!a.path || a.path.includes('..')) throw new Error(`add 路径非法：${a.path}`)
    if (concepts.has(a.path)) throw new Error(`add 目标已存在：${a.path}`)
  }
  for (const r of retires) {
    if (adds.some((a) => a.path === r.target)) throw new Error(`同一次运行内不能弃用刚新建的概念：${r.target}`)
    if (!concepts.has(r.target)) throw new Error(`retire 目标不存在：${r.target}`)
    const meta = concepts.get(r.target).meta
    if (String(meta.status ?? 'stable') === 'deprecated') throw new Error(`retire 目标已被弃用：${r.target}`)
    if (r.by && !adds.some((a) => a.path === r.by) && !concepts.has(r.by)) {
      throw new Error(`retire 的 by 不存在：${r.by}`)
    }
    if (r.by === r.target) throw new Error('retire 不能指向自己')
  }

  // ---- 先算，后写：全部成功才动磁盘 ----
  const written = []
  const retired = []

  for (const a of adds) {
    const meta = {
      ...a.meta,
      status: 'draft',
      generated: { by: producer, at },
    }
    // 落盘时打上结构性先验标记：论文来源=引用档案，human: 来源=模型不可能知道
    const prior = priorOf(meta.sources)
    if (prior !== 'unknown') meta.prior = prior
    delete meta.verified
    const body = `${String(a.body ?? '').trimEnd()}${relatedSection(a.path, a.related, concepts)}`
    writeAtomic(path.join(root, a.path), serializeConcept(meta, body))
    written.push(a.path)
  }

  for (const r of retires) {
    const { meta, body } = concepts.get(r.target)
    const next = { ...meta, status: 'deprecated' }
    // §6.2：不带前导 / 的路径按“当前文件所在目录”解析，而 r.by 是包根相对路径，
    // 直接写下去会解析成 decisions/decisions/x.md。所以写根绝对路径，并做百分号编码。
    if (r.by) next.superseded_by = `/${encodePath(r.by)}`
    writeAtomic(path.join(root, r.target), serializeConcept(next, body))
    retired.push({ target: r.target, by: r.by ?? null })
  }

  // ---- 索引与日志 ----
  rebuildIndex(root)

  const logPath = path.join(root, 'log.md')
  const prevLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : ''
  const lines = []
  for (const a of adds) lines.push(`新增「${a.meta?.title ?? a.path}」`)
  for (const r of retires) {
    const who = concepts.get(r.target).meta.title ?? r.target
    // 撤回原话写进日志：弃用是唯一"会推翻别人结论"的动作，凭据必须留在交付物里可查。
    const why = r.retractedBy ? `（撤回原话：${String(r.retractedBy).replace(/\s+/g, ' ').trim()}）` : ''
    lines.push(`弃用「${who}」${r.by ? ` → 由「${r.by}」取代` : ''}${why}`)
  }
  if (lines.length) writeAtomic(logPath, appendLog(prevLog, todayUTC(now), lines))

  // ---- 审计记录（含引用，本地留存，永不进包） ----
  writeAtomic(
    record,
    JSON.stringify({ runId, at, producer, ops: adds.map((a) => ({ op: 'add', path: a.path, meta: a.meta, quote: a.quote ?? null })).concat(retires), written, retired }, null, 2),
  )

  return { skipped: false, runId, written, retired, index: 'index.md', log: lines.length ? 'log.md' : null }
}

// 空包初始化：建 index/log，不写任何概念。
//
// 只补缺的文件，绝不覆盖已有索引。以前这里无条件重写 index.md，于是最常见的三条路径
// （没有新事件、模型返回空、模型失败）都会把交付物的唯一入口清成一个空包，
// 而 lint 仍报 0 FAIL——因为"空索引"在形状上是合法的。
export function initBundle({ root, title = '知识包', description = '由 dsh-scribe 从会话中蒸馏出的知识。', license = 'CC-BY-4.0' }) {
  fs.mkdirSync(root, { recursive: true })
  const indexPath = path.join(root, 'index.md')
  const created = []
  if (!fs.existsSync(indexPath)) {
    writeAtomic(indexPath, buildIndex({ concepts: new Map(), meta: { title, description, license } }))
    created.push('index.md')
  }
  const logPath = path.join(root, 'log.md')
  if (!fs.existsSync(logPath)) {
    writeAtomic(logPath, '')
    created.push('log.md')
  }
  return { root, created }
}
