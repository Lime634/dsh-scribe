// 投影：一次提炼，两层召回。
//
// 冷层 okf/   不可变、可核、可交付——"像记忆"，但没有注入，所以没有中毒面。
// 热层 notes/ 可变、可 grep、可链接、可随手改——笔记的灵活召回。
//
// 记忆（自动注入）不做：它的风险不在"记"，在"自动"和"塞"这两个字上。
// 投影全是纯代码、零 token：模型只跑一次（抽取），这里一次都不跑。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { loadBundle, writeAtomic, encodePath, serializeConcept } from './bundle.js'

export const DEFAULT_PROJECTIONS = ['okf', 'notes']

export function normalizeProjections(value) {
  if (value == null) return [...DEFAULT_PROJECTIONS]
  const list = (Array.isArray(value) ? value : [value]).map((s) => String(s).trim()).filter(Boolean)
  if (!list.length) return ['okf']
  const bad = list.filter((x) => !DEFAULT_PROJECTIONS.includes(x))
  if (bad.length) throw new Error(`未知投影：${bad.join(', ')}（可选：${DEFAULT_PROJECTIONS.join(' / ')}）`)
  return [...new Set(list)]
}

function sourceLabel(meta) {
  const s = Array.isArray(meta.sources) ? meta.sources[0] : null
  if (!s) return null
  if (s.author) return `用户口述（${s.author}）`
  return String(s.resource ?? '') || null
}

function statementOf(body) {
  return String(body ?? '')
    .split('\n[^')[0]
    .replace(/\[\^\w+\]/g, '')
    .trim()
}

function day(meta) {
  return String(meta.generated?.at ?? '').slice(0, 10)
}

// ---- 一条一文件：给人读、给人改。已存在就不覆盖 ----
function noteBody(meta, body) {
  const lines = [`# ${String(meta.title ?? '')}`.trim(), '', statementOf(body)]
  const metaLines = []
  const src = sourceLabel(meta)
  if (src) metaLines.push(`- 来源：${src}`)
  if (meta.type) metaLines.push(`- 类别：${meta.type}`)
  if (meta.generated?.at) metaLines.push(`- 记于：${day(meta)}`)
  if (metaLines.length) lines.push('', ...metaLines)
  return lines.join('\n') + '\n'
}

// 已弃用的概念：只在笔记末尾补一行，不动人写的东西
function markDeprecated(file, meta) {
  const text = fs.readFileSync(file, 'utf8')
  if (text.includes('已弃用')) return false
  const note = `\n---\n\n> 已弃用：${meta.superseded_by ? `见 ${String(meta.superseded_by)}` : '没有替代条目'}\n`
  writeAtomic(file, text.trimEnd() + '\n' + note)
  return true
}

const INDEX_HEAD = [
  '# 笔记索引',
  '',
  '> 这个目录是你的：随便改、随便删、随便加链接。',
  '> `INDEX.md` 每次运行重算，改它没用；要改内容就改对应的笔记。',
  '> 交付用的那一份在 `../okf/`（严格、可核、会被人拿走）；这里只为自己好翻。',
  '',
]

export function buildNotesIndex({ concepts }) {
  const items = []
  for (const [rel, { meta, body }] of concepts) {
    items.push({
      rel,
      title: String(meta.title ?? path.posix.basename(rel, '.md')),
      desc: String(meta.description ?? statementOf(body)).slice(0, 80),
      at: day(meta),
      type: String(meta.type ?? '未分类'),
      deprecated: String(meta.status ?? 'stable') === 'deprecated',
    })
  }

  const byDate = [...items].sort((a, b) => (a.at === b.at ? (a.rel < b.rel ? 1 : -1) : a.at < b.at ? 1 : -1))
  const lines = [...INDEX_HEAD, '## 最近', '']
  for (const it of byDate.slice(0, 10)) {
    lines.push(`- ${it.at || '—'} · [${it.title}](${encodePath(it.rel)}) — ${it.desc}${it.deprecated ? '（已弃用）' : ''}`)
  }

  const groups = new Map()
  for (const it of items) {
    const key = path.posix.dirname(it.rel) === '.' ? '根目录' : path.posix.dirname(it.rel).split('/')[0]
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(it)
  }
  lines.push('', '## 按类别', '')
  for (const key of [...groups.keys()].sort()) {
    lines.push(`### ${key}`, '')
    for (const it of groups.get(key).sort((a, b) => (a.rel < b.rel ? -1 : 1))) {
      lines.push(`- [${it.title}](${encodePath(it.rel)}) — ${it.desc}${it.deprecated ? '（已弃用）' : ''}`)
    }
    lines.push('')
  }
  return lines.join('\n').replace(/\n{3,}$/, '\n\n')
}

// ---- 冷热对账：热层是"你的"，所以只报告，不合并、不删除 ----
//
// 每个包的笔记记录单独存一份（.scribe/notes-<hash>.json）：笔记目录是库级别的，
// 两个工作区共用；记录要是也共用，A 包跑一次就会把 B 包的记录当成自己的。
// 记录里两个哈希：写下去时笔记的样子、当时冷层概念的样子。
// 靠这两个哈希区分四种情况，判断不用模型、不用读笔记内容之外的东西。

const NOTE_STORE_DIR = '.scribe'

function shortHash(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 16)
}

function noteStoreFile(notesRoot, root) {
  return path.join(notesRoot, NOTE_STORE_DIR, `notes-${shortHash(path.resolve(root))}.json`)
}

function readNoteStore(notesRoot, root) {
  try {
    const raw = JSON.parse(fs.readFileSync(noteStoreFile(notesRoot, root), 'utf8'))
    const notes = raw?.notes && typeof raw.notes === 'object' && !Array.isArray(raw.notes) ? raw.notes : {}
    return { version: 1, root: path.resolve(root), notes }
  } catch {
    return { version: 1, root: path.resolve(root), notes: {} }
  }
}

function writeNoteStore(notesRoot, root, store) {
  fs.mkdirSync(path.join(notesRoot, NOTE_STORE_DIR), { recursive: true })
  writeAtomic(noteStoreFile(notesRoot, root), JSON.stringify(store, null, 2) + '\n')
}

export function notesDirFor(root, notesDir) {
  return path.resolve(path.dirname(path.resolve(root)), notesDir)
}

/**
 * 对账 + 投影。apply=false 时只看不写（面板上的"对账"用它）。
 *
 * 四种状态：
 *   新增     冷层有、笔记没有 → 写一条（apply 时）
 *   冷层变了 笔记没被人动过、概念变了 → 重写笔记（它本来就是投影）
 *   人改过   笔记内容和记录不一致 → 一个字都不碰，只报告
 *   冷层已移除 记录里有、概念里没了 → 笔记留着，只报告（删除是人的事）
 */
export function reconcileNotes({ root, notesDir, apply = true } = {}) {
  const target = notesDirFor(root, notesDir)
  const { concepts } = loadBundle(root)
  const store = readNoteStore(target, root)
  const report = { written: [], updated: [], edited: [], gone: [], claimed: [] }
  let kept = 0
  let deprecated = 0

  for (const [rel, { meta, body }] of concepts) {
    const file = path.join(target, rel)
    const conceptHash = shortHash(serializeConcept(meta, body))
    const rec = store.notes[rel] ?? null
    const isDeprecated = String(meta.status ?? 'stable') === 'deprecated'

    if (!fs.existsSync(file)) {
      if (!apply) {
        report.written.push(rel)
        continue
      }
      fs.mkdirSync(path.dirname(file), { recursive: true })
      let text = noteBody(meta, body)
      writeAtomic(file, text)
      report.written.push(rel)
      if (isDeprecated && markDeprecated(file, meta)) {
        deprecated++
        text = fs.readFileSync(file, 'utf8')
      }
      store.notes[rel] = { noteHash: shortHash(text), conceptHash, at: meta.generated?.at ?? null }
      continue
    }

    const current = fs.readFileSync(file, 'utf8')
    const noteHash = shortHash(current)

    if (!rec) {
      // 没有记录：内容正好是我们会写的样子就认领，否则当成别人的（或人改过的）笔记
      if (noteHash === shortHash(noteBody(meta, body))) {
        report.claimed.push(rel)
        if (apply) store.notes[rel] = { noteHash, conceptHash, at: meta.generated?.at ?? null }
        continue
      }
      kept++
      report.edited.push(rel)
      continue
    }

    if (noteHash !== rec.noteHash) {
      // 人改过：留着。记录也不动，下次还是"人改过"——不会因为跑了一次就变成我们的
      kept++
      report.edited.push(rel)
      continue
    }

    if (conceptHash === rec.conceptHash) {
      kept++
      if (apply && isDeprecated && markDeprecated(file, meta)) {
        deprecated++
        store.notes[rel] = { ...rec, noteHash: shortHash(fs.readFileSync(file, 'utf8')) }
      }
      continue
    }

    // 笔记没被人动过，冷层变了：重新投影，仍然不碰正文以外的任何东西
    if (!apply) {
      report.updated.push(rel)
      continue
    }
    let text = noteBody(meta, body)
    writeAtomic(file, text)
    report.updated.push(rel)
    if (isDeprecated && markDeprecated(file, meta)) {
      deprecated++
      text = fs.readFileSync(file, 'utf8')
    }
    store.notes[rel] = { noteHash: shortHash(text), conceptHash, at: meta.generated?.at ?? null }
  }

  // 冷层已移除：记录里还在、包里没了。笔记保留——什么时候删是人决定的事。
  for (const rel of Object.keys(store.notes)) {
    if (concepts.has(rel)) continue
    report.gone.push(rel)
    if (apply) delete store.notes[rel] // 记录清掉，免得每轮都报；笔记文件还在原地
  }

  if (apply) {
    writeAtomic(path.join(target, 'INDEX.md'), buildNotesIndex({ concepts }))
    writeNoteStore(target, root, store)
  }

  return {
    dir: target,
    written: report.written.length,
    updated: report.updated.length,
    kept,
    edited: report.edited.length,
    gone: report.gone.length,
    deprecated,
    index: 'INDEX.md',
    states: report,
  }
}

// 投影 = 对账之后的写。两件事用同一段代码，免得"投影"和"报告"各说各话。
export function projectNotes({ root, notesDir }) {
  return reconcileNotes({ root, notesDir, apply: true })
}

// 投影失败不影响已落盘的包（包是主产物）。
export function project({ root, projections = DEFAULT_PROJECTIONS, notesDir = 'notes' }) {
  const out = { ok: [], failed: [] }
  for (const name of projections) {
    try {
      if (name === 'okf') out.ok.push({ name, detail: { dir: root } })
      else if (name === 'notes') out.ok.push({ name, detail: projectNotes({ root, notesDir }) })
    } catch (e) {
      out.failed.push({ name, error: String(e?.message ?? e) })
    }
  }
  return out
}
