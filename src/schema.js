// 模型输出的形状约束。结构合法不等于内容正确（有实测：schema 100% 合法时语义错误仍约 20%），
// 所以这里只负责"能不能往下走"，语义由 quotes.js 和 lint.js 负责。
// "助手条目有没有出处"不在这一层：那是交付问题，按条丢弃（portable.js），
// 不该让一条缺出处的断言把整段对话作废。

export const KINDS = ['preference', 'constraint', 'decision', 'procedure', 'fact']
// document：材料是一份文档（不是会话）。出处是文档本身，见 ingest.js。
export const SPEAKERS = ['user', 'assistant', 'document']
export const CERTAINTY = ['certain', 'hedged']
// scope：这条断言是"关于世界/项目的知识"，还是"让我去做的事"，还是"顺带提到的别处"。
// 只有 knowledge 进包——用户自己说的话、助手查到的资料，判断标准都一样。
export const SCOPES = ['knowledge', 'instruction', 'aside']
// provenance：这条知识是怎么来的。这座库只收前两种。
//   work     Agent 自己工作得出的结论（读过代码、跑过测试、比对过结果、踩坑备注、总结）
//   document 人类系统整理的资料（论文、规范、书、仓库文档），必须给公开 URL
//   chat     顺嘴一提、闲聊、愿望、未验证的假设——不进包
export const PROVENANCE = ['work', 'document', 'chat']

export const MAX_TITLE = 40
export const MAX_STATEMENT = 400
export const MAX_QUOTE = 800

// 方括号表示"这句话里有一部分是从上下文补的，不是原话"。
// 来自 Claimify 的 markup-and-mask 做法：把推断内容显式标出来，别混进断言里。
export function splitInferred(statement) {
  const inferred = [...String(statement ?? '').matchAll(/\[([^\]]*)\]/g)].map((m) => m[1].trim()).filter(Boolean)
  return { text: statement, inferred }
}

// 校验覆盖率时把方括号内容剔除：承认是补的，就不该算作"引用支持"的负担。
export function stripInferred(statement) {
  return String(statement ?? '').replace(/\[[^\]]*\]/g, ' ')
}

function asClaimArray(raw) {
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.claims)) return raw.claims
  return null
}

// 返回 { claims, errors }。errors 非空时调用方必须整批放弃——不做"跳过坏的那条"，
// 因为静默丢一半输出比整批重来更难查。
export function validateClaims(raw) {
  const list = asClaimArray(raw)
  if (!list) return { claims: [], errors: [{ code: 'E_SHAPE', message: '顶层应为 { claims: [...] } 或数组' }] }

  const errors = []
  const claims = []

  list.forEach((c, i) => {
    const at = `claims[${i}]`
    if (c == null || typeof c !== 'object') {
      errors.push({ code: 'E_SHAPE', message: `${at} 不是对象` })
      return
    }
    const kind = String(c.kind ?? '').trim()
    if (!KINDS.includes(kind)) errors.push({ code: 'E_KIND', message: `${at}.kind 非法：'${kind}'` })

    const speaker = String(c.speaker ?? '').trim()
    if (!SPEAKERS.includes(speaker)) errors.push({ code: 'E_SPEAKER', message: `${at}.speaker 非法：'${speaker}'` })

    const certainty = String(c.certainty ?? 'certain').trim()
    if (!CERTAINTY.includes(certainty)) errors.push({ code: 'E_CERTAINTY_FIELD', message: `${at}.certainty 非法：'${certainty}'` })

    const title = String(c.title ?? '').trim()
    if (!title) errors.push({ code: 'E_TITLE', message: `${at}.title 为空` })
    else if (title.length > MAX_TITLE) errors.push({ code: 'E_TITLE', message: `${at}.title 超过 ${MAX_TITLE} 字` })

    const statement = String(c.statement ?? '').trim()
    if (!statement) errors.push({ code: 'E_STATEMENT', message: `${at}.statement 为空` })
    else if (statement.length > MAX_STATEMENT) {
      errors.push({ code: 'E_STATEMENT', message: `${at}.statement 超过 ${MAX_STATEMENT} 字` })
    }

    const quote = String(c.quote ?? '').trim()
    if (!quote) errors.push({ code: 'E_NO_QUOTE', message: `${at}.quote 为空` })
    else if (quote.length > MAX_QUOTE) errors.push({ code: 'E_NO_QUOTE', message: `${at}.quote 超过 ${MAX_QUOTE} 字` })

    const scope = String(c.scope ?? 'knowledge').trim()
    if (!SCOPES.includes(scope)) errors.push({ code: 'E_SCOPE', message: `${at}.scope 非法：'${scope}'` })

    // declared：用户明确要求"把这条记进知识库"时为 true——默认不收用户自己的观点，这是唯一的例外。
    const provenance = String(c.provenance ?? 'chat').trim()
    if (!PROVENANCE.includes(provenance)) errors.push({ code: 'E_PROVENANCE', message: `${at}.provenance 非法：'${provenance}'` })

    const declared = c.declared === true
    claims.push({ kind, title, statement, quote, speaker, certainty, scope, provenance, declared, resource: String(c.resource ?? '').trim() || null })
  })

  return { claims: errors.length ? [] : claims, errors }
}
