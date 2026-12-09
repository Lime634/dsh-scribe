// 从 DSH 会话事件里取出可蒸馏的对话轮次。
// 只需要三种：用户消息、助手消息、工具结果（只留报错）。
// 这里的写法故意宽松：不同版本的会话事件可能把内容放在 content 或 message.content 里，
// 读不出来就跳过，绝不猜。

// 只要正文块；reasoning 块里的 text 是模型的内部推理，绝不能进包。
const TEXT_BLOCK = (b) => b && typeof b.text === 'string' && (b.type === 'text' || b.type === undefined)

export function textOf(node) {
  if (!node) return ''
  if (typeof node === 'string') return node
  // 真实会话日志的形状是 { type, seq, time, data }，内容在 data 里；
  // 测试与旧版本可能直接挂在节点上，两种都认。
  const content = node.content ?? node.data?.content ?? node.message?.content ?? node.data?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.filter(TEXT_BLOCK).map((b) => b.text).join('\n').trim()
  if (typeof node.text === 'string') return node.text
  return ''
}

const ROLE = { 'user/message': 'user', 'assistant/message': 'assistant', 'tool/result': 'tool' }

// 只有 source.kind === 'user' 的 user/message 才是人说的话。
// 同一份真实日志里还有 time-context、goal、skill-catalog、subagent-settled 等等——
// 它们也是 user 角色，但那是系统塞进去的，把它们当"用户说的"就是把提示词记成知识。
export function isHumanMessage(e) {
  const kind = e?.data?.source?.kind ?? e?.source?.kind
  return kind === undefined || kind === 'user'
}

// 从一个活的 Session 对象里取出事件。
// `session.events` 在新版里并不存在（读出来是 undefined，于是被当成"没有消息"），
// 正确的读法是 snapshotEvents()：它返回当前日志的不可变快照。
export function eventsOf(session) {
  if (!session) return []
  if (typeof session.snapshotEvents === 'function') {
    const all = session.snapshotEvents()
    if (Array.isArray(all)) return all
  }
  if (Array.isArray(session.events)) return session.events
  const nodes = session.surface?.nodes
  if (Array.isArray(nodes) && typeof session.eventAt === 'function') {
    return nodes.map((seq) => session.eventAt(seq)).filter(Boolean)
  }
  return []
}

export function turnsFromSession(session) {
  return turnsFromEvents(eventsOf(session))
}

export function turnsFromEvents(events) {
  const out = []
  for (const e of events ?? []) {
    const role = ROLE[e?.type]
    if (!role) continue
    if (role === 'user' && !isHumanMessage(e)) continue
    const text = textOf(e)
    if (!text) continue
    out.push({
      seq: Number(e.seq),
      role,
      kind: role === 'tool' ? 'tool' : undefined,
      text,
      isError: e?.data?.message?.isError === true || e?.message?.isError === true,
      ts: e.timestamp ?? e.ts ?? e.time ?? null,
    })
  }
  return out.filter((t) => Number.isFinite(t.seq)).sort((a, b) => a.seq - b.seq)
}
