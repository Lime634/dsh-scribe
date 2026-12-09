// 提交前的逐条校验：在写盘之前，回答"这条断言凭什么"。
// 与 lint.js 的分工：lint 看已落盘的包；这里看守门人要放进来的东西。
// 引用的原文只在这里用，落盘时丢掉——包是可交付物，原文是本地审计材料。

import { quoteInSource, coverage, normalize } from './text.js'
import { splitInferred, stripInferred } from './schema.js'

const HEDGE = ['也许', '可能', '大概', '不确定', '好像', '或许', '待定', '未定', '似乎']
const ABSOLUTE = ['必须', '一律', '一定', '决定', '不得', '禁止', '肯定']
const FREQ = ['偶尔', '通常', '大多数', '一般来说', '一般', '经常', '总是', '从不']
const SELF_REF = ['该仓库', '本项目', '这个项目', '该项目', '我们', '上次', '刚才', '之前说的', '之前那条', '之前提到']
// 英文来源的同一类毛病：statement 里出现 we/our/this paper 就说明它靠上下文才成立。
// 按词边界匹配：用中文那套 includes() 会把 were、weaker 当成 we。
const SELF_REF_EN = /\b(?:we|our|ours|us|this paper|this work|the paper|the present (?:paper|study)|the authors?)\b/i
// 句首的指代/连接词同样说明这句靠上下文：'However, this simple test...' 'While these models...'
// 'Moreover, Ruler introduces...'——它们接上一句才成立，单独读不通。
// 只在**句首**查：'this' 出现在句子中间可能是自足的名词短语。
const START_DEICTIC = /^(?:this|these|that|those|it|they|however|moreover|therefore|thus|hence|while|whereas|despite|concretely|similarly|likewise|accordingly|in (?:ruler|this (?:section|paper)|the above))\b/i
// "不变"不进这个表：它是数学/工程里的常用词（时不变、不变量、参数不变），
// 会把正常结论判成变更史。变更史的特征是"改/换"这类动词，或者"仍然"这种对比语气。
const HISTORY = ['改成', '改为', '换成', '仍然']

export const MIN_QUOTE_CHARS = 6
export const COVERAGE_FAIL = 0.5
export const COVERAGE_WARN = 0.7

// 中英混排时"能不能核对"取决于两边是不是同一种文字：字符级 LCS 跨语言恒为 0，
// 拿它判失败等于把"翻译过的条目"一律丢掉（第 37 轮发现、第 40 轮踩实）。
function scriptOf(text) {
  const s = String(text ?? '')
  const han = (s.match(/[\u4e00-\u9fff]/g) ?? []).length
  const latin = (s.match(/[A-Za-z]/g) ?? []).length
  if (han > latin * 2) return 'han'
  if (latin > han * 2) return 'latin'
  return 'mixed'
}

function hits(text, words) {
  return words.filter((w) => text.includes(w))
}

// 一条断言 → 结论。ok=false 的直接丢弃，warnings 留给人看。
export function checkClaim(claim, sourceText) {
  const failures = []
  const warnings = []
  const statement = String(claim?.statement ?? '')
  const quote = String(claim?.quote ?? '')

  if (!quote.trim()) {
    failures.push({ code: 'E_NO_QUOTE', message: '没有引用' })
  } else if (!quoteInSource(quote, sourceText)) {
    failures.push({
      code: 'E_QUOTE_MISS',
      message: '引用不是原文的连续子串（或含省略号、太短）',
    })
  } else {
    // 方括号里是承认过的补充，不算断言的负担
    const { ratio, missing } = coverage(stripInferred(statement), quote)
    if (ratio < COVERAGE_FAIL) {
      // 跨语言（中文断言 + 英文原文）没法用字符重叠核对：不判失败，标成不可核。
      if (scriptOf(statement) !== scriptOf(quote) && scriptOf(statement) !== 'mixed' && scriptOf(quote) !== 'mixed') {
        warnings.push({
          code: 'W_LANG_UNVERIFIABLE',
          message: `断言是${scriptOf(statement) === 'han' ? '中文' : '英文'}、引文是${scriptOf(quote) === 'han' ? '中文' : '英文'}：跨语言不做覆盖率核对`,
        })
      } else {
        failures.push({
          code: 'E_QUOTE_UNSUPPORTED',
          message: `引用不支持断言：覆盖率 ${ratio.toFixed(2)}，缺 ${missing.slice(0, 6).join('/')}`,
        })
      }
    } else if (ratio < COVERAGE_WARN) {
      warnings.push({
        code: 'W_QUOTE_WEAK',
        message: `覆盖率偏低 ${ratio.toFixed(2)}：${missing.slice(0, 6).join('/')}`,
      })
    }
  }

  const selfRef = hits(statement, SELF_REF)
  const selfRefEn = SELF_REF_EN.exec(statement) ?? START_DEICTIC.exec(statement)
  if (selfRef.length || selfRefEn) {
    failures.push({ code: 'E_SELF_REF', message: `不自足：出现"${selfRef[0] ?? selfRefEn[0]}"` })
  }
  const history = hits(statement, HISTORY)
  if (history.length) {
    failures.push({ code: 'E_HISTORY', message: `出现"${history[0]}"：不是知识，是变更史` })
  }

  const freq = hits(statement, FREQ)
  if (freq.length) {
    const supported = freq.filter((w) => normalize(quote).includes(normalize(w)))
    if (supported.length < freq.length) {
      failures.push({ code: 'E_FREQ', message: `频率词"${freq.find((w) => !supported.includes(w))}"在原文里没有` })
    }
  }

  const hedgeInQuote = hits(quote, HEDGE)
  if (hedgeInQuote.length) {
    const absolutes = hits(statement, ABSOLUTE)
    if (absolutes.length || claim?.certainty === 'certain') {
      failures.push({
        code: 'E_CERTAINTY',
        message: `原话是"${hedgeInQuote[0]}"，断言却写成确定（${absolutes[0] ?? 'certainty: certain'}）`,
      })
    }
  }

  const { inferred } = splitInferred(statement)
  if (inferred.length) {
    warnings.push({ code: 'W_INFERRED', message: `断言含补充内容：${inferred.map((s) => `[${s}]`).join('')}` })
  }

  if (claim?.certainty && !['certain', 'hedged'].includes(claim.certainty)) {
    failures.push({ code: 'E_CERTAINTY_FIELD', message: `certainty 取值非法：${claim.certainty}` })
  }

  return { ok: failures.length === 0, failures, warnings }
}

export function checkClaims(claims, sourceText) {
  const results = claims.map((c) => ({ claim: c, ...checkClaim(c, sourceText) }))
  return {
    results,
    accepted: results.filter((r) => r.ok).map((r) => r.claim),
    rejected: results.filter((r) => !r.ok),
    warned: results.filter((r) => r.ok && r.warnings.length),
  }
}
