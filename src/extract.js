// 抽取：一段对话 → 一组已校验的断言。
// 模型调用通过 callModel 注入，所以这一层可以完全用假模型测试。
// 失败即停：重试一次仍不过，就把整段交给隔离区，不"挑好的用"。

import { buildExtractPrompt, buildRepairPrompt } from './prompts.js'
import { validateClaims } from './schema.js'
import { checkClaims } from './quotes.js'
import { partitionClaims } from './portable.js'
import { partitionByValue } from './value.js'

// 模型偶尔会包代码围栏或加前言，这里只做"把 JSON 挖出来"，不做修复。
export function parseJsonLoose(text) {
  const s = String(text ?? '').trim()
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = fenced ? fenced[1] : s
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('输出里没有 JSON 对象')
  return JSON.parse(body.slice(start, end + 1))
}

function sourceOf({ contextTurns, turns }) {
  return [...contextTurns, ...turns].map((t) => t.text).join('\n')
}

// 这些 code 是"规则说不要"，不是模型写错了：再问一遍只是多花一次钱。
// 注意 D_UNPORTABLE 不在里面："给了个打不开的出处"是可以修的（换成公开 URL）。
// 这里只放"规则说不要"的那几类：助手条目、低价值、变更史。
const POLICY_DROPS = new Set(['D_ASSISTANT', 'D_USER_CLAIM', 'D_LOW_VALUE', 'E_HISTORY', 'D_SCOPE', 'D_PROVENANCE', 'D_DANGLING'])
const isPolicyDrop = (d) => POLICY_DROPS.has(String(d?.code ?? ''))

// 主语被削掉的断言（"的 Harness 由 systemd 托管"）脱离上一句读不通。
// 模型常把原文的"你的 Harness"削成"的 Harness"——这是写法缺陷，不是判断错误：
// 按条丢，不重试，也不让整段作废。
const DANGLING = /^的/

export async function extractSegment({
  callModel,
  bundleTitle = null,
  contextTurns = [],
  turns = [],
  bundleFiles = new Set(),
  allowAssistant = true,
  includeUserClaims = true,
  maxRepairs = 1,
}) {
  const source = sourceOf({ contextTurns, turns })
  const base = buildExtractPrompt({ bundleTitle, contextTurns, turns, allowAssistant, includeUserClaims })
  let prompt = base
  let last = { ok: false, claims: [], accepted: [], rejected: [], dropped: [], errors: [], attempts: 0, raw: null }

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    last.attempts = attempt + 1
    last.dropped = []
    let raw
    try {
      raw = await callModel(prompt)
    } catch (e) {
      // 预算用完不是"这一段有毒"，是"这次运行该停"：调用方要靠这个 code 决定中止还是重试。
      // 预算错误要带上"哪条额度、差多少"：面板靠这几个字段决定给什么出路，
      // 只留 code/message 的话，用户又只能看到一句"额度用完"。
      last.errors = [
        {
          code: e?.code ?? 'E_CALL',
          message: String(e?.message ?? e),
          ...(e?.scope ? { scope: e.scope, used: e.used, cap: e.cap } : null),
        },
      ]
      break
    }
    last.raw = raw

    let parsed
    try {
      parsed = parseJsonLoose(raw)
    } catch (e) {
      last.errors = [{ code: 'E_JSON', message: String(e.message) }]
      prompt = buildRepairPrompt(base, last.errors)
      continue
    }

    const { claims, errors } = validateClaims(parsed)
    // 知识 vs 需求 vs 闲话：不在这儿的判断靠模型，但"只有 knowledge 进包"是代码说了算。
    // 这是上一轮"只收用户的话"的替代：判的是内容，不是说话人——用户的需求照样不进包，
    // 助手查到的资料照样进包。
    const inScope = claims.filter((c) => c.scope === 'knowledge')
    const outOfScope = claims
      .filter((c) => c.scope !== 'knowledge')
      .map((c) => ({ claim: c, code: 'D_SCOPE', message: `不是知识（scope=${c.scope}）：需求/下一步/题外话不进包` }))
    // 来源分类：工作中的结论、人类整理的资料才收；闲聊/愿想/未验证的假设一件不留。
    // 用户自己的话走的是另一条路（includeUserClaims/declared），不在这里判。
    for (const c of inScope.filter((x) => x.provenance === 'chat' && x.speaker !== 'user')) {
      outOfScope.push({
        claim: c,
        code: 'D_PROVENANCE',
        message: '闲聊、愿想或未验证的假设（provenance=chat）不进知识库',
      })
    }
    const usable = inScope.filter((c) => !DANGLING.test(c.statement))
    for (const c of inScope.filter((x) => DANGLING.test(x.statement))) {
      outOfScope.push({ claim: c, code: 'D_DANGLING', message: 'statement 以"的"开头，主语被削掉了' })
    }
    last.claims = usable
    if (errors.length) {
      last.errors = errors
      prompt = buildRepairPrompt(base, errors)
      continue
    }

    // 结构过了，再查"凭什么"：引用是否逐字、是否支持断言。
    const checked = checkClaims(
      usable.filter((c) => c.speaker === 'user' || c.provenance !== 'chat'),
      source,
    )
    last.accepted = checked.accepted
    last.rejected = checked.rejected
    last.warned = checked.warned
    last.errors = checked.rejected.flatMap((r) => r.failures)
    if (last.errors.length) {
      // 最后一次仍然不合格：把不合格的那几条丢掉，留住能过的。
      // 一条断言引用不支持，不该让整段一起作废——那会让一次运行什么都落不下来。
      if (attempt < maxRepairs) {
        prompt = buildRepairPrompt(base, last.errors)
        continue
      }
      if (!checked.accepted.length) break
      last.dropped = checked.rejected.map((r) => ({
        claim: r.claim,
        code: r.failures[0]?.code ?? 'E_REJECTED',
        message: r.failures[0]?.message ?? '未通过校验',
      }))
    }

    // 引用站得住，最后查"读者拿不拿得到证据"。
    // 这跟真假无关，所以按条丢弃而不是整段作废；但先给模型一次改的机会。
    // 先问"值不值得留"：这一步纯规则，不花钱，把"用户决定X"这类整类挡掉。
    const byValue = partitionByValue(checked.accepted)
    byValue.dropped = [...outOfScope, ...byValue.dropped]
    // sourceText 一起传下去：出处的字符串必须真的在材料里出现过，否则"读者点得开"只是格式对。
    const { kept, dropped } = partitionClaims(byValue.kept, { bundleFiles, sourceText: source, allowAssistant, includeUserClaims })
    last.dropped = [...(last.dropped ?? []), ...byValue.dropped, ...dropped]
    // 值得修的只有"模型写错了"那一类；策略性丢弃直接记账，不重试
    const fixable = dropped.filter((d) => !isPolicyDrop(d))
    if (fixable.length && attempt < maxRepairs) {
      last.errors = fixable.map((d) => ({ code: d.code, message: `「${d.claim.title}」: ${d.message}` }))
      prompt = buildRepairPrompt(base, last.errors)
      continue
    }

    last.ok = true
    last.claims = kept
    last.accepted = kept
    return last
  }

  last.ok = false
  return last
}
