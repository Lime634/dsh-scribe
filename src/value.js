// 值得留吗？
// 这一层不管真假，只管"它是不是知识"。
// 实测里最常出现的废条目是"用户决定重写插件""用户计划重启"——
// 它们是**关于对话本身**的记录，不是关于世界的结论。
// 判据只有一条：把"谁说了什么"剥掉之后，还剩不剩一个能指导下次行动的事实。

// 主语是"谁说了什么"：这类断言把对话事件记成了知识。
const META_SUBJECT = /^(?:用户|我|我们|助手|说话人|对方)[^。！？]{0,14}?(?:决定|计划|提出|认为|想要|希望|要求|表示|提到|说|问|同意|放弃)/

// 过程与承诺：计划、提议、设想都还没成为事实。
const PROCESS_HEAD = /^(?:接下来|下一步|然后|这次|本次|本轮)/
const PROCESS_WORD = /(?:计划|提议|设想|打算|准备要|将要|待办|TODO)/

// 纯指代：没有主语的片段，读者不知道在说谁。
const DEICTIC = /^(?:它|他|她|这个|那个|该|此|上面|前面)/

export function valueReason(claim) {
  const statement = String(claim?.statement ?? '').trim()
  if (!statement) return '空断言'
  if (META_SUBJECT.test(statement)) return '记的是"谁说了什么"，不是知识：把主语去掉，直接写结论'
  if (PROCESS_HEAD.test(statement)) return '记的是过程，不是知识'
  if (PROCESS_WORD.test(statement)) return '计划/提议还没成为事实'
  if (DEICTIC.test(statement)) return '开头是指代词，读者不知道在说谁'
  return null
}

export function partitionByValue(claims = []) {
  const kept = []
  const dropped = []
  for (const claim of claims) {
    const reason = valueReason(claim)
    if (reason) dropped.push({ claim, code: 'D_LOW_VALUE', message: reason })
    else kept.push(claim)
  }
  return { kept, dropped }
}
