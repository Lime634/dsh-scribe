// 抽取式（span）路径：模型只报句子编号，引文由代码按编号切出来。
//
// 为什么要单开一条路径：文档路径让模型自己写 quote，小模型写不对就编，
// 大模型偶尔也会把两句话拼成一句。抽取式把"逐字"变成构造性的事实——
// 引文不是模型写的，是代码从原文切的，所以它不可能是改写过的话。
//
// 代价：断言只能来自单句。跨句结论要靠"相关工作"或人写，这条路径给不了。

import { KINDS } from './schema.js'

// 句子切分：英文按句末 + 大写开头，中文按句末标点。
// 太短的是碎片（标题、编号），太长的是整段——两者都不适合当一条断言的证据。
const SPLIT = /(?<=[。！？])|(?<=[.!?])\s+(?=[A-Z(])/
export function splitSentences(text, { min = 60, max = 400, limit = 25 } = {}) {
  const flat = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!flat) return []
  const out = []
  for (const raw of flat.split(SPLIT)) {
    const s = raw.trim()
    if (s.length < min || s.length > max) continue
    if (!/[\p{L}]/u.test(s)) continue
    if (out.some((o) => o.text === s)) continue
    out.push({ text: s })
    if (out.length >= limit) break
  }
  return out.map((s, i) => ({ ...s, id: i + 1 }))
}

// 文献综述 / 作者自述 / 路径铺垫：这些句子说的是"别人做过什么、本文怎么做"，
// 不是"世界是什么样的"。它们能过引文闸，但没有读者会因为它而少犯错。
const META = [
  /\b(?:recent|prior|previous|existing|earlier)\s+(?:works?|studies|research|approaches?|methods?)\b/i,
  /\b(?:have|has|had)\s+been\s+(?:proposed|studied|explored|investigated)\b/i,
  /\bin this (?:paper|work|section|study)\b/i,
  /\bwe (?:propose|present|introduce|describe|argue|organize)\b/i,
  /(?:已有|现有|相关)(?:研究|工作)/,
  /本文(?:提出|介绍|组织|安排)/,
  /^(?:in|at|for)\s+this\s+(?:section|paper)/i,
]

export function isMetaSentence(text) {
  const s = String(text ?? '')
  return META.some((re) => re.test(s))
}

// 标题不交给模型：小模型写不出名词短语，写出来的是整句（还会被截成半个词）。
// 这里从证据句里机械地取"主语块"：去掉开头的虚词，在第一个从句边界切断，最多 10 个词。
const LEAD_EN =
  /^(?:the|a|an|this|these|those|our|we|in|however|but|and|recent|prior|previous|existing|such|it|its|their|as|for|concretely|specifically|notably|overall|together|finally|additionally|moreover|therefore|thus|hence|empirically|generally|importantly|intriguingly|surprisingly)\b[\s,]*/i

export function titleOf(sentence) {
  const original = String(sentence ?? '').replace(/\s+/g, ' ').trim()
  let s = original
  for (let i = 0; i < 2; i++) s = s.replace(LEAD_EN, '')
  const cut = s.search(/[,;:]\s| (?:but|which|that|while|whereas|because|so that) /i)
  if (cut > 0) s = s.slice(0, cut)
  const words = s.split(' ')
  if (words.length > 8) s = words.slice(0, 8).join(' ')
  s = s.replace(/[.,;:。，；：]$/, '').trim()
  // 先截到 40 字（在词边界），再去掉收尾的虚词——顺序反了会留下 '…of the' 这种尾巴
  if (s.length > 40) {
    const head = s.slice(0, 40)
    s = head.includes(' ') ? head.slice(0, head.lastIndexOf(' ')) : head
  }
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/\s+(?:of|the|a|an|and|or|to|in|on|for|with|by|at|from|that|which|as|is|are|was|were)$/i, '').trim()
    if (next === s) break
    s = next
  }
  if (s.replace(/\s/g, '').length < 3) {
    s = original.split(' ').slice(0, 10).join(' ').replace(/[.,;:]$/, '')
  }
  return s.trim()
}

// 提示词里不放"填好值"的示例：小模型会照抄示例（实测把 example 的句子编号、标题当答案）。
// 字段用散文描述，形状由解析器和闸门保证。
export function buildSpanPrompt({ docTitle, sentences }) {
  const list = sentences.map((s) => `${s.id}. ${s.text}`).join('\n')
  return `你在做抽取式归档。下面是一篇文档的原文，句子已编号。

## 规则
1. 只挑"能独立成立、以后仍然有用"的句子：什么成立、数值多少、条件是什么、怎么操作。
2. 不挑文献综述（"近期工作多集中在…"）、不挑作者自述（"本文提出…"）、不挑方法铺垫。
3. 每条只报句子编号，不要写引文——引文由代码用编号对应的原文生成。
4. statement 用原文语言写，保留原句关键词，把 this/we/the paper 这类指代换成明确的主语。
   不要翻译。
5. 宁少勿多。没有值得留下的，就输出 claims 为空数组的 JSON。

## 编号句子
${list}

## 输出
一个 JSON 对象，只有一个键 claims。每个元素两个键：
sentence（整数，句子编号）、kind（fact / constraint / decision / procedure / preference 之一）、
statement（一句自足的英文断言）。
（kind 和 statement 之外不要加别的键。）`
}

/**
 * 模型输出 → 断言。quote 由编号对应的原文填充，模型无法伪造。
 * 返回 { claims, dropped }；dropped 里是编号越界、kind 非法、statement 空的条目。
 */
export function spanClaims(rawClaims, sentences, { resource } = {}) {
  const claims = []
  const dropped = []
  const list = Array.isArray(rawClaims) ? rawClaims : []
  for (const c of list) {
    const id = Number(c?.sentence)
    const sent = sentences.find((s) => s.id === id)
    if (!sent) {
      dropped.push({ code: 'E_SPAN', message: `句子编号越界：${c?.sentence}` })
      continue
    }
    const kind = String(c?.kind ?? '').trim()
    if (!KINDS.includes(kind)) {
      dropped.push({ code: 'E_KIND', message: `kind 非法：'${kind}'` })
      continue
    }
    const statement = String(c?.statement ?? '').trim()
    if (!statement) {
      dropped.push({ code: 'E_STATEMENT', message: 'statement 为空' })
      continue
    }
    claims.push({
      kind,
      title: titleOf(sent.text),
      statement,
      quote: sent.text,
      speaker: 'document',
      certainty: 'certain',
      scope: 'knowledge',
      provenance: 'document',
      declared: false,
      resource: resource ?? null,
    })
  }
  return { claims, dropped }
}
