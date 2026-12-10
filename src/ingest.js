// 文档 → OKF 包。和会话蒸馏共用后半条流水线，只换前半截：
//   [读文件/抓网页] → 按标题切段 → 抽取 → 引用闸门 → 判重 → 落盘
//
// 三件事和会话路径不同，都是有意的：
//   1. 出处是**这份文档**（URL 或包内路径），不是"会话记录"；
//   2. 游标换成内容哈希：同一份文档再喂一次不花钱（内容变了才重跑）；
//   3. 引用闸门的原文是"这一段"，不是"这段对话"——所以 quote 必须落在这一段里。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { initBundle, applyOps } from './apply.js'
import { loadBundle, writeAtomic } from './bundle.js'
import { localRoot } from './journal.js'
import { buildDocPrompt, buildDocRepairPrompt, PRODUCER } from './prompts.js'
import { splitSentences, isMetaSentence, buildSpanPrompt, spanClaims } from './span.js'
import { parseJsonLoose } from './extract.js'
import { validateClaims } from './schema.js'
import { checkClaims } from './quotes.js'
import { partitionByValue } from './value.js'
import { dedupeClaims, decideOps, jaccard } from './reconcile.js'
import { tokens } from './text.js'

export const INGEST_STATE = 'ingest.json'
const MAX_CHARS = 2600 // 一段的上限（约 900 token）
const MIN_CHARS = 400 // 比这还短的段并进上一段，免得每个小标题都调一次模型
const NEAR_DUP = 0.9

export function contentHash(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 16)
}

// 按 markdown 标题切段。没有标题的纯文本按空行分段再合并。
// 返回 [{ title, text, ordinal }]
// 句子边界：段再大也不能把一句话切开，否则跨段引文过不了逐字校验
// （第 49 轮实测：2000 字段过闸掉了 61%，2600 字只掉 30%）。
const SENT_END = /[.!?。！？]["'”’)\]]?$/
const HEADING_LINE = /^\d+(?:\.\d+)*\s+[A-Z][^\n]{0,80}$/

function sentencesOf(text) {
  const out = []
  let buf = ''
  let hard = false // 这一句前面是标题 → 必须开新段
  const flush = () => {
    const t = buf.trim()
    if (t) out.push({ text: t, hard })
    buf = ''
    hard = false
  }
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) {
      flush()
      continue
    }
    if (HEADING_LINE.test(line)) {
      flush()
      hard = true
    }
    buf = buf ? `${buf} ${line}` : line
    if (SENT_END.test(line)) flush()
  }
  flush()
  return out
}

export function splitSections(text, { maxChars = MAX_CHARS, minChars = MIN_CHARS } = {}) {
  const src = String(text ?? '').replace(/\r\n/g, '\n').trim()
  if (!src) return []

  const blocks = []
  let title = ''
  let buf = []
  const flush = () => {
    const body = buf.join('\n').trim()
    if (body) blocks.push({ title, text: body })
    buf = []
  }
  for (const line of src.split('\n')) {
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    if (h) {
      flush()
      title = h[2].trim()
      buf.push(line)
    } else {
      buf.push(line)
    }
  }
  flush()

  // 没有标题的输入（纯文本、网页正文）：按空行切，再合并到 maxChars
  if (blocks.length === 1) {
    const paras = src.split(/\n{2,}/)
    const merged = []
    let cur = ''
    for (const p of paras) {
      if (cur && cur.length + p.length > maxChars) {
        merged.push(cur)
        cur = p
      } else {
        cur = cur ? `${cur}\n\n${p}` : p
      }
    }
    if (cur) merged.push(cur)
    if (merged.length > 1) return merged.map((t, i) => ({ title: '', text: t, ordinal: i + 1 }))
  }

  // 合并过短的段；切分超长的段
  const out = []
  for (const b of blocks) {
    const prev = out.at(-1)
    if (prev && prev.text.length < minChars && prev.text.length + b.text.length <= maxChars) {
      prev.text = `${prev.text}\n\n${b.text}`
      if (!prev.title) prev.title = b.title
      continue
    }
    out.push({ title: b.title, text: b.text })
  }

  const final = []
  for (const b of out) {
    if (b.text.length <= maxChars * 1.5) {
      final.push(b)
      continue
    }
    // 纯文本/网页正文常常只有单换行、没有空行段落：按行切，否则整篇会挤成一段，
    // 一次调用塞一万多字，模型只能碎片化输出（第 40 轮踩到的）。
    // 有章节标题时**优先在标题处断**：连续切块会把一段论证切两半（库里「连续切块丢语义」）。
    let pieces = b.text.split(/\n{2,}/)
    if (pieces.length === 1) {
      const lines = b.text.split('\n')
      const HEADING = /^\d+(?:\.\d+)*\s+[A-Z][^\n]{0,80}$/
      if (lines.some((l) => HEADING.test(l.trim()))) {
        const groups = []
        let acc = []
        for (const l of lines) {
          if (HEADING.test(l.trim()) && acc.length) {
            groups.push(acc.join('\n'))
            acc = []
          }
          acc.push(l)
        }
        if (acc.length) groups.push(acc.join('\n'))
        pieces = groups
      } else {
        pieces = lines
      }
    }
    // 单个片段仍超预算就退回按行切，别让一段顶掉整个预算
    const flat = []
    for (const piece of pieces) {
      if (piece.length <= maxChars) {
        flat.push(piece)
        continue
      }
      let acc = ''
      for (const line of piece.split('\n')) {
        if (acc && acc.length + line.length + 1 > maxChars) {
          flat.push(acc)
          acc = line
        } else {
          acc = acc ? `${acc}\n${line}` : line
        }
      }
      if (acc) flat.push(acc)
    }
    // 句子装箱：只在句子之间断开；标题前强制开新段。
    let cur = ''
    for (const sent of sentencesOf(b.text)) {
      if (sent.hard && cur) {
        final.push({ title: b.title, text: cur })
        cur = ''
      }
      if (sent.text.length > maxChars) {
        if (cur) {
          final.push({ title: b.title, text: cur })
          cur = ''
        }
        for (let i = 0; i < sent.text.length; i += maxChars) final.push({ title: b.title, text: sent.text.slice(i, i + maxChars) })
        continue
      }
      if (cur && cur.length + sent.text.length + 1 > maxChars) {
        final.push({ title: b.title, text: cur })
        cur = sent.text
      } else {
        cur = cur ? `${cur} ${sent.text}` : sent.text
      }
    }
    if (cur) final.push({ title: b.title, text: cur })
  }
  return final.map((b, i) => ({ ...b, ordinal: i + 1 }))
}

// 网页 → 文本。只做"够读"的粗略处理：去掉脚本样式，标签换行，解开常见实体。
// 不做 DOM 解析——解析器维护成本和收益不成比例，抽不出来时模型会给空数组。
export function htmlToText(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<h([1-6])[^>]*>/gi, (m, n) => `\n${'#'.repeat(Number(n))} `)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function readIngestState(root) {
  const p = path.join(localRoot(root), INGEST_STATE)
  if (!fs.existsSync(p)) return { sources: {} }
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'))
    return { sources: parsed?.sources && typeof parsed.sources === 'object' ? parsed.sources : {} }
  } catch {
    return { sources: {} }
  }
}

function writeIngestState(root, state) {
  const p = path.join(localRoot(root), INGEST_STATE)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  writeAtomic(p, JSON.stringify(state, null, 2))
}

export const EVIDENCE_STATE = 'evidence.json'

/**
 * 逐字引文的本地账本：概念路径 → 它凭的那句原文。
 *
 * 包是可交付物，引文是审计材料，所以引文不进包（见 quotes.js 头注释）。
 * 但不留就等于事后没人能核对：第 39 轮的 412 条里，只有 77 条正文恰好是原文子串，
 * 其余全是模型自己的措辞，再想判"有没有出处"就只能靠猜。
 * 这个文件让"有没有出处"以后可以离线、免费地重新算一遍。
 */
export function readEvidence(root) {
  const p = path.join(localRoot(root), EVIDENCE_STATE)
  if (!fs.existsSync(p)) return {}
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeEvidence(root, evidence) {
  const p = path.join(localRoot(root), EVIDENCE_STATE)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  writeAtomic(p, JSON.stringify(evidence, null, 2) + '\n')
}

// 能直接读成文本的二进制格式：docx / pptx 是 zip+XML，pdf 走 pdftotext
export const BINARY_EXT = new Set(['.pdf', '.docx', '.pptx'])

const XML_TEXT = (xml) =>
  String(xml)
    // 段落/换行：Office 的正文按段落才读得懂
    .replace(/<w:p\b[^>]*>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<a:p\b[^>]*>/g, '\n')
    .replace(/<w:tab\/?>/g, '\t')
    .replace(/<w:br\/?>/g, '\n')
    // 属性里的文字不算正文
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

function unzipEntry(file, entry) {
  const r = spawnSync('unzip', ['-p', file, entry], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`解不开 ${path.basename(file)}（${entry}）：${String(r.stderr ?? '').trim() || 'unzip 失败'}`)
  return r.stdout.toString('utf8')
}

function unzipList(file) {
  const r = spawnSync('unzip', ['-Z1', file], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`读不出 ${path.basename(file)} 的目录：${String(r.stderr ?? '').trim() || 'unzip 失败'}`)
  return String(r.stdout ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
}

// 纯函数：文件 + 扩展名 → 正文。converters 可注入，测试就不必造真 PDF。
export function convertToText(file, ext, converters = {}) {
  const kind = ext.toLowerCase()
  if (kind === '.pdf') {
    if (converters.pdf) return converters.pdf(file)
    const r = spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    if (r.error?.code === 'ENOENT') {
      throw new Error('本机没有 pdftotext：装 poppler-utils，或先把 PDF 转成 md/txt 再抽')
    }
    if (r.status !== 0) throw new Error(`PDF 转文本失败：${String(r.stderr ?? '').trim() || `退出码 ${r.status}`}`)
    return String(r.stdout ?? '')
  }
  if (kind === '.docx') {
    if (converters.docx) return converters.docx(file)
    return XML_TEXT(unzipEntry(file, 'word/document.xml'))
  }
  if (kind === '.pptx') {
    if (converters.pptx) return converters.pptx(file)
    const slides = unzipList(file)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/(\d+)/)[1]) - Number(b.match(/(\d+)/)[1]))
    if (!slides.length) throw new Error('这个 pptx 里没有幻灯片正文')
    return slides.map((n, i) => `## 第 ${i + 1} 页\n\n${XML_TEXT(unzipEntry(file, n))}`).join('\n\n')
  }
  throw new Error(`不认识的二进制格式：${kind}（支持 .pdf / .docx / .pptx；表格类请另存为 csv/md）`)
}

async function loadSource(input, { fetchImpl = globalThis.fetch } = {}) {
  const s = String(input ?? '').trim()
  if (!s) throw new Error('没给来源')
  if (/^https?:\/\//i.test(s)) {
    if (typeof fetchImpl !== 'function') throw new Error('这个环境没有 fetch，抓不了网址')
    const res = await fetchImpl(s, { redirect: 'follow', headers: { accept: 'text/html,text/plain,text/markdown' } })
    if (!res.ok) throw new Error(`抓取失败：HTTP ${res.status} ${s}`)
    let text = await res.text()
    const type = String(res.headers?.get?.('content-type') ?? '')
    if (/html/i.test(type) || /^\s*<(!doctype|html)/i.test(text)) text = htmlToText(text)
    return { text, resource: s, title: titleOf(s, text) }
  }
  const full = path.resolve(s.replace(/^file:\/\//, ''))
  if (!fs.existsSync(full)) throw new Error(`文件不存在：${full}`)
  if (fs.statSync(full).isDirectory()) throw new Error(`这是一个目录：${full}（文档抽取只收单个文件）`)
  const ext = path.extname(full).toLowerCase()
  // 二进制文档先转文本：docx/pptx 是 zip + XML，自己解；pdf 交给 pdftotext。
  // 转换不调模型、不留中间文件——抽进来的必须是原文，不是"模型转述的原文"。
  const text = BINARY_EXT.has(ext) ? convertToText(full, ext) : fs.readFileSync(full, 'utf8')
  return { text, resource: full, title: path.basename(full, path.extname(full)), file: full }
}

function titleOf(url, text) {
  const h1 = String(text).match(/^#\s+(.+)$/m)
  if (h1) return h1[1].trim().slice(0, 80)
  try {
    return new URL(url).pathname.split('/').filter(Boolean).pop() || url
  } catch {
    return url
  }
}

/**
 * 把一份文档抽进包里。
 * 返回 { ok, skipped, hash, resource, sections, claims, written, dropped, reason }
 */
export async function ingestDocument({
  root,
  input,
  callModel,
  now = Date.now(),
  title = null,
  exportAsset = false,
  maxSections = 24,
  fetchImpl,
  maxRepairs = 1,
}) {
  if (!root) throw new Error('需要包目录')
  const src = await loadSource(input, { fetchImpl })
  if (!src.text.trim()) throw new Error(`文档是空的：${src.resource}`)

  const hash = contentHash(src.text)
  const state = readIngestState(root)
  const known = state.sources[hash]
  if (known && known.resource === src.resource) {
    return { ok: true, skipped: true, hash, resource: src.resource, sections: 0, claims: 0, written: [], reason: '这份文档已经抽过，内容没变' }
  }

  initBundle({ root })

  // 出处：默认只引用（读者点得到 URL，或本机有这个文件）；
  // 显式 export 才复制进包，让包自足、可交付。
  let resource = src.resource
  if (exportAsset && src.file) {
    const assetRel = `assets/${path.basename(src.file)}`
    const dest = path.join(root, assetRel)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(src.file, dest)
    resource = `/${assetRel}`
  }

  const sections = splitSections(src.text).slice(0, maxSections)
  if (!sections.length) throw new Error('切不出段落')

  const docTitle = String(title ?? src.title ?? '文档').slice(0, 80)
  const kept = []
  const failures = []

  for (const sec of sections) {
    const base = buildDocPrompt({
      docTitle,
      resource,
      chunk: sec.text,
      ordinal: sec.ordinal,
      total: sections.length,
    })
    let prompt = base
    let got = null
    for (let attempt = 0; attempt <= maxRepairs; attempt++) {
      let raw
      try {
        raw = await callModel(prompt)
      } catch (e) {
        failures.push({ section: sec.ordinal, code: 'E_CALL', message: String(e?.message ?? e) })
        break
      }
      let parsed
      try {
        parsed = parseJsonLoose(raw)
      } catch (e) {
        failures.push({ section: sec.ordinal, code: 'E_JSON', message: String(e.message) })
        prompt = buildDocRepairPrompt(base, [{ code: 'E_JSON', message: String(e.message) }])
        continue
      }
      const { claims, errors } = validateClaims(parsed)
      if (errors.length) {
        failures.push({ section: sec.ordinal, code: errors[0].code, message: errors[0].message })
        prompt = buildDocRepairPrompt(base, errors)
        continue
      }
      const checked = checkClaims(claims, sec.text)
      if (checked.rejected.length) {
        const failuresOf = checked.rejected.flatMap((r) => r.failures)
        failures.push({ section: sec.ordinal, code: failuresOf[0]?.code ?? 'E_REJECTED', message: failuresOf[0]?.message ?? '未通过校验' })
        if (attempt < maxRepairs) {
          prompt = buildDocRepairPrompt(base, failuresOf)
          continue
        }
        // 最后一次：留下过得去的，丢掉不合格的（和会话路径同一套粒度）
      }
      got = checked.accepted
      break
    }
    if (got?.length) {
      const byValue = partitionByValue(got)
      kept.push(...byValue.kept)
    }
  }

  return finishIngest({ root, claims: dedupeClaims(kept), resource, docTitle, hash, state, now, sections, failures })
}

// 落盘收尾：整包判重 → decideOps → applyOps → 记 ingest 状态。
// 文档路径和抽取式路径共用这一段，免得两边的判重/编号规则慢慢长歪。
function finishIngest({ root, claims, resource, docTitle, hash, state, now, sections, failures, runPrefix = 'ingest', stateKey = hash }) {
  const before = loadBundle(root)
  const index = [...before.concepts].map(([id, { meta, body }]) => ({
    id,
    title: String(meta.title ?? id),
    statement: String(meta.description ?? String(body).slice(0, 80)),
    status: String(meta.status ?? 'stable'),
  }))

  // 机械判重：整包比对，不花模型的钱。近似重复的不再写第二个文件。
  const live = index.filter((c) => c.status !== 'deprecated')
  const fresh = claims.filter(
    (c) => !live.some((e) => jaccard(tokens(`${c.title} ${c.statement}`), tokens(`${e.title} ${e.statement}`)) >= NEAR_DUP),
  )

  // 出处先落到 claim 上：decideOps 会据此写 sources 和正文脚注（ID 固定 s1）
  for (const c of fresh) c.resource = resource
  const { ops } = decideOps({ claims: fresh, decisions: [], existing: index })
  const adds = ops.filter((o) => o.op === 'add')
  const at = new Date(now).toISOString()
  for (const a of adds) {
    a.meta.sources = [{ id: 's1', resource, title: docTitle }]
    a.meta.generated = { by: PRODUCER, at }
  }

  const runId = `${runPrefix}-${hash}`
  const applied = applyOps({ root, ops, runId, now })

  state.sources[stateKey] = {
    resource,
    title: docTitle,
    at,
    sections: sections.length,
    written: applied.written,
    mode: runPrefix,
  }
  writeIngestState(root, state)

  // 引文另外存一份：落盘的概念才有账，跳过的不记（免得账本里堆着包里没有的文件）
  const writtenSet = new Set(applied.written ?? [])
  const evidence = readEvidence(root)
  let evidenceNew = 0
  for (const a of adds) {
    if (!writtenSet.has(a.path) || !a.quote) continue
    evidence[a.path] = { quote: String(a.quote), resource, title: docTitle, at }
    evidenceNew++
  }
  if (evidenceNew) writeEvidence(root, evidence)

  return {
    ok: true,
    skipped: false,
    hash,
    resource,
    title: docTitle,
    sections: sections.length,
    claims: claims.length,
    written: applied.written ?? [],
    duplicates: claims.length - fresh.length,
    failures,
  }
}

/**
 * 抽取式（span）路径：模型只报句子编号，引文由代码切。
 * 适合"引用必须逐字"而模型不可靠的场合（本地小模型、离线、批量）。
 * 同一份文档在两种模式下互不覆盖：状态键带 :span 后缀，切模式会重跑一次。
 */
export async function ingestSpan({
  root,
  input,
  callModel,
  now = Date.now(),
  title = null,
  maxSections = 24,
  maxSentences = 25,
  maxRepairs = 1,
  fetchImpl,
}) {
  if (!root) throw new Error('需要包目录')
  const src = await loadSource(input, { fetchImpl })
  if (!src.text.trim()) throw new Error(`文档是空的：${src.resource}`)

  const hash = contentHash(src.text)
  const stateKey = `${hash}:span`
  const state = readIngestState(root)
  const known = state.sources[stateKey]
  if (known && known.resource === src.resource) {
    return { ok: true, skipped: true, hash, resource: src.resource, sections: 0, claims: 0, written: [], reason: '这份文档已经按抽取式抽过，内容没变' }
  }

  initBundle({ root })
  const sections = splitSections(src.text).slice(0, maxSections)
  if (!sections.length) throw new Error('切不出段落')
  const docTitle = String(title ?? src.title ?? '文档').slice(0, 80)

  const kept = []
  const failures = []
  for (const sec of sections) {
    const sentences = splitSentences(sec.text, { limit: maxSentences }).filter((s) => !isMetaSentence(s.text))
    if (!sentences.length) continue
    const base = buildSpanPrompt({ docTitle, sentences })
    let prompt = base
    let got = null
    for (let attempt = 0; attempt <= maxRepairs; attempt++) {
      let raw
      try {
        raw = await callModel(prompt)
      } catch (e) {
        failures.push({ section: sec.ordinal, code: e?.code ?? 'E_CALL', message: String(e?.message ?? e) })
        break
      }
      let parsed
      try {
        parsed = parseJsonLoose(raw)
      } catch (e) {
        failures.push({ section: sec.ordinal, code: 'E_JSON', message: String(e.message) })
        prompt = `${base}\n\n## 上一次的输出不是 JSON\n只输出 {"claims":[...]} 这个对象，不要解释、不要代码围栏。`
        continue
      }
      const { claims, dropped } = spanClaims(parsed?.claims, sentences, { resource: src.resource })
      for (const d of dropped) failures.push({ section: sec.ordinal, code: d.code, message: d.message })
      if (dropped.length) {
        prompt = `${base}\n\n## 上一次的输出有问题\n${dropped.map((d) => `- ${d.code}: ${d.message}`).join('\n')}\n只输出修正后的 JSON。`
        continue
      }
      got = claims
      break
    }
    if (!got?.length) continue
    // 引文是构造出来的，但 statement 仍要过自足/覆盖那套：它可能靠上下文、也可能超出这一句。
    const checked = checkClaims(got, sec.text)
    if (checked.rejected.length) {
      const f = checked.rejected.flatMap((r) => r.failures)
      failures.push({ section: sec.ordinal, code: f[0]?.code ?? 'E_REJECTED', message: f[0]?.message ?? '未通过校验' })
    }
    kept.push(...checked.accepted)
  }

  return finishIngest({
    root,
    claims: dedupeClaims(kept),
    resource: src.resource,
    docTitle,
    hash,
    state,
    now,
    sections,
    failures,
    runPrefix: 'ingest-span',
    stateKey,
  })
}
