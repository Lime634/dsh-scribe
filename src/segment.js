// 把会话事件切成"一次可喂给模型"的段。
// 三件事：过滤（工具输出不进）、截断（助手长文不进）、按预算切段（不切开一轮）。

export const MAX_ASSISTANT_CHARS = 400

// 估 token。中文按字、英文按词，两套口径**取大的那个**：
// 词数对散文准，字符数对代码/日志准。旧版只看词数，粘一段代码会低估 2–3 倍，预算形同虚设。
// 中文样本实测误差 ≤10%（切段时再留 10% 余量）；代码仍会低估约 20%，所以工具输出另有字符硬上限。
export function estimateTokens(text) {
  const s = String(text ?? '')
  if (!s) return 0
  const cjk = (s.match(/[\p{Script=Han}]/gu) ?? []).length
  const words = (s.match(/[A-Za-z][A-Za-z0-9_+#.-]*/g) ?? []).length
  const ascii = s.length - cjk
  return Math.ceil(cjk * 1.2 + Math.max(words * 1.5, ascii / 4))
}

// 只认结构化标记；文本兜底只看**开头**——一份 46KB 的网页里几乎必然出现一次 "error"，
// 在全文里搜等于把所有工具输出都当报错留下（实测保留率 82%–99%）。
const IS_ERROR_HEAD = /^\s*(?:error|错误|失败|exception|traceback|not found|denied)\b/i
const HEAD_CHARS = 200
// 即使真是报错，也只留这么多：报错的价值在开头几行，不在后续几百行日志
const MAX_TOOL_CHARS = 2000

// 工具结果默认丢弃，只留报错——报错常常是知识点（"这个坑踩过"）。
// 助手的回复截断：它说的话本来就不算证据（铁律：assistant 需要 resource）。
export function filterTurns(turns) {
  const out = []
  for (const t of turns) {
    const text = String(t.text ?? '').trim()
    if (!text) continue
    if (t.kind === 'tool') {
      const looksLikeError = t.isError === true || IS_ERROR_HEAD.test(text.slice(0, HEAD_CHARS))
      if (!looksLikeError) continue
      if (text.length > MAX_TOOL_CHARS) {
        out.push({ ...t, text: text.slice(0, MAX_TOOL_CHARS) + '…', truncated: true })
        continue
      }
    }
    if (t.role === 'assistant' && text.length > MAX_ASSISTANT_CHARS) {
      out.push({ ...t, text: text.slice(0, MAX_ASSISTANT_CHARS) + '…', truncated: true })
      continue
    }
    out.push({ ...t, text })
  }
  return out
}

// 上下文只用于消歧（"它/那个"指什么），所以给一个硬上限。
// 以前 context 不计入任何预算：一段 2000 token 的正文后面还能挂两轮用户粘贴的日志，
// 实测单段最大 2461，极端情况能到十几万——预算表上的数字和真实开销对不上。
export const CONTEXT_TOKENS = 800

// 按预算切段。整轮不切，除非单轮就超预算（那就截断这一轮，并标记）。
// context 是段前几轮，只用于消歧（"它/那个"指什么），不产出断言。
export function planSegments(turns, { maxTokens = 2000, contextTurns = 2 } = {}) {
  // 估算有误差，按 90% 算预算：宁可多切一段，也不要在窗口边上被截断。
  const budget = Math.floor(maxTokens * 0.9)
  const usable = filterTurns(turns)
  const segments = []
  let cur = []
  let curTokens = 0
  let curStart = 0

  const flush = () => {
    if (cur.length === 0) return
    // 上下文从近往远收，收满 CONTEXT_TOKENS 就停：越近的越可能被指代
    const context = []
    let contextTokens = 0
    for (let k = curStart - 1; k >= 0 && context.length < contextTurns; k--) {
      const cost = estimateTokens(usable[k].text)
      if (contextTokens + cost > CONTEXT_TOKENS) break
      context.unshift(usable[k])
      contextTokens += cost
    }
    // 用记下来的下标，不要用 indexOf：截断会换成一个副本对象，indexOf 得到 -1，
    // slice(0, -1) 就变成"前面全部"，单段提示词能到 9 万 token。
    segments.push({
      turns: cur,
      context,
      tokens: curTokens,
      contextTokens,
      fromSeq: cur[0].seq,
      toSeq: cur[cur.length - 1].seq,
    })
    cur = []
    curTokens = 0
  }

  for (let idx = 0; idx < usable.length; idx++) {
    const t = usable[idx]
    let cost = estimateTokens(t.text)
    let turn = t
    if (cost > budget) {
      // 单轮就超预算：按比例截断，保证还有意义
      const keep = Math.floor(t.text.length * (budget / cost) * 0.95)
      turn = { ...t, text: t.text.slice(0, Math.max(1, keep)) + '…', truncated: true }
      cost = estimateTokens(turn.text)
    }
    if (curTokens + cost > budget && cur.length > 0) flush()
    if (cur.length === 0) curStart = idx
    cur.push(turn)
    curTokens += cost
  }
  flush()
  return segments
}
