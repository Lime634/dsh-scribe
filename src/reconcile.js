// 判重与决策：把"关系判定"翻译成"要写什么"。
// 这里没有模型——模型只负责 classifyPair，翻译由代码做，于是可测、可重放。
//
// 决策表（对应 algorithm.md §5.6.8）：
//   duplicate                          → noop
//   unrelated / refinement / exception → add
//   contradiction + 撤回语              → add + retire
//   contradiction + 有区分变量           → add（两条并存，正文写明区分变量）
//   contradiction + 无区分变量           → add（标未裁决）
//   判定缺失                            → add（安全方向）

// 同一次运行里两条断言几乎一样时，只留第一条。
// 这不是"判重"（那要模型），是"去重"（纯机械）：同一段对话里重复说同一件事，不该产生两个文件。
const JACCARD = 0.75

export function jaccard(a, b) {
  const A = new Set(a)
  const B = new Set(b)
  if (!A.size || !B.size) return 0
  let inter = 0
  for (const x of A) if (B.has(x)) inter++
  return inter / (A.size + B.size - inter)
}

export function dedupeClaims(claims, threshold = JACCARD) {
  const kept = []
  for (const c of claims) {
    const dup = kept.find((k) => jaccard(tokens(k.statement), tokens(c.statement)) >= threshold)
    if (!dup) kept.push(c)
  }
  return kept
}

import { tokens, quoteInSource } from './text.js'
import { sourcesOf } from './portable.js'

const DIR_OF = {
  preference: 'preferences',
  constraint: 'constraints',
  decision: 'decisions',
  procedure: 'procedures',
  fact: 'facts',
}

export function slug(title, fallback = 'note') {
  const s = String(title ?? '')
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return s ? s.slice(0, 40) : fallback
}

function uniquePath(claim, taken) {
  const dir = DIR_OF[claim.kind] ?? 'notes'
  const base = `${dir}/${slug(claim.title, claim.kind)}`
  let p = `${base}.md`
  let n = 2
  while (taken.has(p)) p = `${base}-${n++}.md`
  taken.add(p)
  return p
}

// 撤回语：说话人明确收回旧说法的那句话。
// 这是"翻烧饼"的唯一边界——没有逐字撤回语，两条断言就并存，谁也不许替人裁决。
// 模型可以声称撤回，但这句话必须真的在原文里、并且真的带撤回的意思，这一条由代码查。
const RETRACT_WORDS = [
  '撤回', '收回', '作废', '不算', '取消', '废弃', '弃用', '推翻',
  '不再', '不要了', '算了', '纠正', '说错', '我错了', '改成', '改为', '改用', '换成', '换用', '别用',
]

// 撤回语所在的那一句。撤回的意思常常在引文的同一句里而不在引文里：
// "那个目标不现实，算了，不要了"——引文只截了前半句，撤回词在后半句。
function sentenceWindow(source, quote) {
  const raw = String(source ?? '')
  const at = raw.indexOf(quote)
  if (at < 0) return quote
  const boundary = (ch, from) => raw.lastIndexOf(ch, from)
  const begin = Math.max(boundary('。', at), boundary('！', at), boundary('？', at), boundary('\n', at)) + 1
  const ends = ['。', '！', '？', '\n'].map((ch) => {
    const j = raw.indexOf(ch, at + quote.length)
    return j < 0 ? raw.length : j + 1
  })
  return raw.slice(begin, Math.min(...ends))
}

export function checkRetraction(quote, sourceText) {
  const q = String(quote ?? '').trim()
  if (!q) return { ok: false, reason: '没有给出撤回原话' }
  if (!sourceText) return { ok: false, reason: '没有原文可核对' }
  if (!quoteInSource(q, sourceText)) return { ok: false, reason: '撤回原话不是原文里的连续子串' }
  const window = sentenceWindow(String(sourceText), q)
  if (!RETRACT_WORDS.some((w) => window.includes(w))) {
    return { ok: false, reason: '那句话里没有撤回的意思' }
  }
  return { ok: true, reason: null, quote: q }
}

// decisions: [{ index, relation, target, discriminator, retractedBy }]，index 从 1 开始
export function decideOps({ claims, decisions = [], existing = [], userName = 'owner', sourceText = '' }) {
  const taken = new Set(existing.map((c) => c.id))
  const ids = new Set(existing.map((c) => c.id))
  const byIndex = new Map(decisions.map((d) => [Number(d.index), d]))
  const ops = []
  const todos = []

  // 相关链接：模型只能从"现有的 id"里挑，程序再筛一遍——不存在的、指向自己的、超过 3 条的都丢掉。
  // 这一步不做语义判断，只保证图上的每条线都通向包里真实存在的概念。
  const relatedOf = (d, selfPath) => {
    const raw = Array.isArray(d?.related) ? d.related : []
    return [...new Set(raw.map((x) => String(x).trim()).filter(Boolean))]
      .filter((id) => ids.has(id) && id !== selfPath)
      .slice(0, 3)
  }

  claims.forEach((claim, i) => {
    const d = byIndex.get(i + 1) ?? null
    const relation = d?.relation ?? null
    const src = sourcesOf(claim, { userName })
    const body = renderBody(claim, src)

    if (relation === 'duplicate') {
      ops.push({ op: 'noop', reason: 'duplicate', target: d?.target ?? null, claim })
      return
    }

    // 只有"撤回语过了核验 + 目标确实在包里"才弃用。
    // 两条任何一条不成立，就退回成"两条并存、标未裁决"——猜错方向的代价比漏弃用大得多。
    if (relation === 'contradiction' && d?.retractedBy) {
      const r = checkRetraction(d.retractedBy, sourceText)
      const targetOk = Boolean(d.target) && ids.has(d.target)
      if (r.ok && targetOk) {
        const path = uniquePath(claim, taken)
        ops.push({ op: 'add', path, meta: metaOf(claim, src), body, quote: claim.quote, claim, related: relatedOf(d, path) })
        ops.push({ op: 'retire', target: d.target, by: path, retractedBy: r.quote })
        return
      }
      const path = uniquePath(claim, taken)
      ops.push({ op: 'add', path, meta: metaOf(claim, src), body, quote: claim.quote, claim, related: relatedOf(d, path) })
      todos.push({
        path,
        note: targetOk
          ? `与 ${d.target} 冲突，模型声称已撤回但没过核验（${r.reason}）：两条并存`
          : `与 ${d.target ?? '现有条目'} 冲突，撤回目标不在包里：两条并存`,
      })
      return
    }

    const path = uniquePath(claim, taken)
    ops.push({ op: 'add', path, meta: metaOf(claim, src), body, quote: claim.quote, claim, related: relatedOf(d, path) })

    if (relation === 'contradiction') {
      if (d?.discriminator) {
        todos.push({ path, note: `与 ${d.target} 冲突，区分变量：${d.discriminator}` })
      } else {
        todos.push({ path, note: `与 ${d.target ?? '现有条目'} 冲突，尚未确定区分变量（未裁决）` })
      }
    }
  })

  return { ops, todos }
}

function metaOf(claim, src) {
  const meta = {
    type: claim.kind.charAt(0).toUpperCase() + claim.kind.slice(1),
    title: claim.title,
    description: clip(stripBrackets(claim.statement), 120),
  }
  // 出处写进 frontmatter 的 sources（§5.1），正文只留一个脚注标记指向它（§5.1 的 per-claim attribution）。
  if (src) meta.sources = [src]
  return meta
}

// 描述截到 120 字：优先在标点处断开，实在没有才硬切，并且一定带省略号。
// 上一版直接 slice，读者会看到半句"它以 v0.1 草案于 202…"——那不是省略，是断了。
export function clip(text, max) {
  const s = String(text ?? '')
  if (s.length <= max) return s
  const head = s.slice(0, max)
  const at = Math.max(head.lastIndexOf('。'), head.lastIndexOf('；'), head.lastIndexOf('，'), head.lastIndexOf('、'))
  if (at >= max * 0.6) return head.slice(0, at) + '…'
  return head.replace(/[\s,，、；;:]$/, '') + '…'
}

function stripBrackets(s) {
  return String(s ?? '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+([，。；：、！？）])/g, '$1')
    .replace(/([（])\s+/g, '$1')
    // 中文之间不该留空格："一条知识 的生成" → "一条知识的生成"
    .replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '')
    .replace(/([，。；：、])\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

// 正文：一句断言 + 一个脚注。脚注标签就是 sources 的 id（§5.1 规定的按条归属方式），
// 不写"出自哪次对话"——那属于本地状态。
function renderBody(claim, src) {
  const statement = claim.statement.trim()
  if (!src) return statement + '\n'
  const label = src.author ? `用户口述（${src.author}），dsh-scribe 转录` : src.resource
  return `${statement}[^${src.id}]\n\n[^${src.id}]: ${label}\n`
}
