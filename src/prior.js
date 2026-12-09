// 先验检查：这条知识，模型不查任何资料就已经会吗？
//
// 为什么要这一步：库里 881 条论文知识，拿库去问裸模型，它一句话就能复述出来——
// 那种条目对决策零增量，只会把库撑大、把检索搅浑（第 58/59 轮实测）。
// 真正有价值的条目是"模型不可能知道"的：本项目自己测出来的数字与口径。
//
// 判据是行为性的，不是猜权重：
//   把条目的主题丢给裸模型，让它只凭自身知识回答；看它的回答里有没有命中
//   - 条目里的数字（命中率要求 100%：数字最不能靠先验猜中）
//   - 条目里的关键词（命中率阈值见 DEFAULT_KEY_RATE）
// 命中 → 判为"先验"，条目降级为引用档案；未命中 → 判为"非先验"，值得留下。
//
// 这一步会调模型，所以默认不在 ingest 热路径上跑：先批量跑，量准了再接线。

import { tokens } from './text.js'

export const DEFAULT_KEY_RATE = 0.5

// 条目里的数字：带单位的优先，纯整数也收（我们自己测出来的数常是整数）
export function numbersOf(text) {
  return [...new Set(String(text ?? '').match(/\d+(?:\.\d+)?%?/g) ?? [])]
}

export function keywordsOf(text) {
  const t = tokens(text)
  return [...new Set(t.filter((x) => x.length >= 2 || /\d/.test(x)))]
}

// 问题只给主题，不给答案的措辞：问"你知道关于 X 的什么"比问"X 是不是 Y"更不容易泄题
export function probePrompt(title) {
  return [
    `不要查任何资料、不要假设有上下文，只凭你自己已经知道的东西回答。`,
    `关于「${title}」，你知道哪些具体结论？如果有具体数字、阈值、比例，请写出来。`,
    `如果你其实不知道，就直接说“不知道”，不要编。`,
  ].join('\n')
}

export function judgePrior({ claim, answer, keyRate = DEFAULT_KEY_RATE }) {
  const text = `${claim.title ?? ''} ${claim.statement ?? ''} ${claim.description ?? ''}`
  const nums = numbersOf(text)
  const keys = keywordsOf(text)
  const low = String(answer ?? '').toLowerCase()
  const hitNums = nums.filter((n) => low.includes(n.toLowerCase()))
  const hitKeys = keys.filter((k) => low.includes(k.toLowerCase()))
  const numRate = nums.length ? hitNums.length / nums.length : null
  const keyRate2 = keys.length ? hitKeys.length / keys.length : 0
  // 有数字：数字没全中就不算"已经会"；没数字：只能看关键词命中率
  const prior = nums.length ? numRate === 1 && keyRate2 >= keyRate : keyRate2 >= keyRate
  return { prior, numRate, keyRate: keyRate2, hitNums, hitKeys: hitKeys.slice(0, 6), nums, keyCount: keys.length }
}

export async function probePrior({ claim, callModel, keyRate = DEFAULT_KEY_RATE }) {
  const answer = String((await callModel([{ role: 'user', content: probePrompt(claim.title ?? '') }])) ?? '')
  return { ...judgePrior({ claim, answer, keyRate }), answer }
}

// 单靠关键词重合判"会不会"太严：模型想得起内容，但措辞必然不同。
// 所以加一步**对照裁判**：先让它凭记忆答，再问"这段回答里是否已经含有该结论的实质"。
// 注意这是同一模型自评，偏向"说知道"，所以它只用来放宽，不用来收紧。
export function judgeContainsPrompt({ claim, answer }) {
  return [
    `下面【回答】是一个模型在不查任何资料的情况下、凭自己的知识写的。`,
    `【结论】是另一条独立写下的断言。`,
    ``,
    `回答：\n${String(answer ?? '').slice(0, 1500)}`,
    ``,
    `结论：${claim.statement ?? claim.description ?? ''}`,
    ``,
    `问题：回答里是否已经包含了这条结论的实质内容（允许措辞不同、粒度更粗）？`,
    `只输出一个词：yes 或 no。`,
  ].join('\n')
}

export function parseContains(text) {
  const t = String(text ?? '').toLowerCase()
  // 先判否定：'不包含' 里也有 '包含'，顺序反了会把否定读成肯定
  if (/不包含|没有|不能|不知道|无法|not\b|\bno\b/.test(t)) return false
  if (/\byes\b|包含|已含|是/.test(t)) return true
  return null
}

export async function checkPrior({ claim, callModel, useJudge = true }) {
  const answer = String((await callModel([{ role: 'user', content: probePrompt(claim.title ?? '') }])) ?? '')
  const lexical = judgePrior({ claim, answer })
  if (lexical.prior) return { prior: true, via: 'lexical', ...lexical, answer }
  if (!useJudge) return { prior: false, via: 'lexical', ...lexical, answer }
  let said = null
  try {
    said = parseContains(await callModel([{ role: 'user', content: judgeContainsPrompt({ claim, answer }) }]))
  } catch {
    said = null
  }
  return { prior: said === true, via: said === null ? 'lexical' : 'judge', ...lexical, answer }
}

// 结构判据：不看模型，看来源。这是目前唯一经实测站得住的判先验办法
//   - 论文/规范（http、doi、arxiv）→ likely：同一个模型不看库也基本能复述
//   - human:<id>、会话记录 → unlikely：模型不可能知道
// 第 61 轮实测：回忆式探针在论文包和实测包上都判"非先验"，分不开；结构判据分得开。
export function priorOf(sources) {
  const list = Array.isArray(sources) ? sources : []
  const res = list.map((s) => String(s?.resource ?? '').trim()).filter(Boolean)
  if (!res.length) return 'unknown'
  const isHuman = res.every((r) => /^human:/i.test(r))
  if (isHuman) return 'unlikely'
  if (res.some((r) => /^(?:https?:\/\/|doi:|urn:|arxiv:)/i.test(r))) return 'likely'
  if (res.some((r) => /transcript/i.test(r))) return 'unlikely'
  return 'unknown'
}
