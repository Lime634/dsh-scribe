// 提示词。它们是这个项目里唯一"软"的东西——所有硬约束都在代码里，
// 这里只负责把要求说清楚，不指望模型自觉。
//
// 排版遵循两个实测结论：
// 1. 稳定的指令在前（可命中前缀缓存），变化的材料在后；
// 2. 相关信息不要埋在长上下文中间（Lost in the Middle），所以段要小。

// 与 package.json 的 version 保持一致（有测试守着，防漂移）
export const PRODUCER = 'dsh-scribe/0.2.1'

const KIND_TABLE = `kind 只能取这五个之一：
- preference  偏好：某人倾向于怎么做（"依赖用 uv"）
- constraint  约束：不许做什么、必须做什么（"锁文件必须提交"）
- decision    决定：在若干选项里选了哪个（"测试用 vitest，因为要 watch"）
- procedure   做法：可照做的步骤（"交付前先查一遍泄漏"）
- fact        事实：可被外部材料核实的规定、版本、行为（必须带 resource）`

export function buildExtractPrompt({ bundleTitle = null, contextTurns = [], turns = [], allowAssistant = true, includeUserClaims = false }) {
  const referent = bundleTitle
    ? `这个知识包记录的项目叫「${bundleTitle}」。对话里的"这个仓库/本项目/它"默认指它；不确定就不要替换。`
    : `目前不知道这个知识包属于哪个项目。凡是需要"哪个仓库/哪个项目"才能说清的断言，一律不要输出。`

  // 工具输出必须标成"工具"：标成"助手"会让模型把退回的报错当成助手说的话，
  // 既误导归因，也让"助手条目要给 resource"这条规则被误用。
  const label = (t) => (t.role === 'user' ? '用户' : t.kind === 'tool' || t.role === 'tool' ? '工具' : '助手')

  const context = contextTurns.length
    ? contextTurns.map((t) => `[${t.seq}] ${label(t)}: ${t.text}`).join('\n')
    : '（无）'

  const body = turns.map((t) => `[${t.seq}] ${label(t)}: ${t.text}`).join('\n')

  return `你是 dsh-scribe 的抽取器。把下面这段对话里"能脱离对话独立成立的知识"抽出来。

## 硬规则

1. quote 必须从原文**逐字连续复制**：不改写、不拼接、不加省略号、不换标点。找不到逐字原文就不要输出这一条。
2. **这个包是给 Agent 和专家用的知识库，不是人的笔记。** 只收两种来源的知识：
   - provenance=work：你自己工作中得出的结论——读过代码、跑过测试、比对过结果之后的判断，
     踩坑备注、可复现的结论。凭据是这次的逐字引文（引文必须是验证过程中真正说过/写过的话）。
   - provenance=document：人类系统整理的资料——论文、规范、书、官方文档、仓库说明，
     **必须给读者点得开的公开 URL**（http/https），而且这个 URL 必须真的出现在材料里。
   - provenance=chat：顺嘴一提、闲聊、愿望、拍脑袋的假设、没验证过的推断——**一律不要输出**。
   用户自己的观点、偏好、需求、他随口提供的事实也属于 chat 一侧，默认不要输出；
   除非他明确说"把这句记进知识库/写进包"，那时把这条的 declared 设为 true。
3. certainty 不得高于原话。原话是"也许/可能/不确定/大概"，就写 hedged，statement 里也不许写成断定。
4. statement 必须自足：没看过这段对话的人也能读懂。不许出现"这个/那个/刚才/上次/该仓库/本项目/我们"。
   必须补进上下文才能说清的内容，用**方括号**标出来，例如：\`依赖用 pnpm [在 kinetic 项目里]\`。
   方括号里只能是对话中出现过或可核实的信息，不许编。
   主语不能省：原文的"你的 Harness / 我的仓库"改写成"Harness / 仓库"，**不许**削成"的 Harness / 的仓库"；
   每条都要像一句独立成立的断言，不能靠上一句才读得通。
5. ${referent}
6. 丢弃：寒暄、情绪、临时状态、跑题、被当场否定的想法、助手自己的推理过程。
   标成"工具"的输出只用于理解上下文，**不要从工具输出里抽断言**——它是机器的输出，不是谁的知识。
7. statement 的主语是**事**，不是"谁说了什么"。
   「用户决定放弃训练集原料」要写成「训练集原料这个目标不现实，放弃」。
   以"用户/我/我们/助手"开头、讲他决定、提出、计划、认为什么的，一律不要——那是在复述对话。
8. 只留**已经确定、并且以后仍然成立**的结论。计划、提议、设想、下一步、这次做了什么，
   都还没有成为事实。一条断言写出来之后，三个月后读它的人应当仍然用得上。
   你**没有**亲自核过的东西（只是"听说""大概""应该可以"），不要写成确定的结论——那就该标成 chat 丢掉。
   这座库的读者是专家和另一个 AGI：他们不会替你验证，只会直接拿去用。
9. 每一条都自检一句：**谁会因为不知道它而做错事？** 答不出来的，丢掉。
10. **宁少勿多**：没有值得留下的知识就输出 {"claims": []}。
    如果这段对话主要在讨论"这件事怎么做"，而没有得出关于世界的结论，空数组就是正确答案。
11. 每条必须带 scope，取值只有三个：
    - knowledge：关于项目/领域的结论、规范、事实、做法——**只有这一类进包**；
    - instruction：让人去做的事、需求、下一步（"加个开关""把 X 改成 Y""这个要支持"）——不进包；
    - aside：顺带提到的别的工具、别的项目、别的话题——不进包。
    判断标准：读者拿到这个包时，"让我做什么"没有用，"某件事是什么样的、为什么"才有用。
    助手查到并复述的资料（论文结论、规范条款、仓库地址）算 knowledge，前提是有可点开的出处——那是这座库的主体。

## kind

${KIND_TABLE}

## 输出

只输出 JSON，不要解释，不要代码围栏：

{"claims":[{"kind":"preference|constraint|decision|procedure|fact","scope":"knowledge|instruction|aside","provenance":"work|document|chat","title":"不超过20字的主题名，名词短语","statement":"一句自足的断言，可带[]补充","quote":"逐字原文","speaker":"user|assistant","certainty":"certain|hedged","resource":"仅 speaker=assistant 时必填","declared":"仅当用户明确要求记下来时写 true"}]}

## 前文（只用于理解指代，不要从这里抽断言）

${context}

## 待抽取的对话

${body}
`
}

// 重试时追加：把上一次的具体错误回灌，比说"请修正"有效得多。
export function buildRepairPrompt(originalPrompt, errors) {
  const list = errors.slice(0, 8).map((e) => `- ${e.code}: ${e.message}`).join('\n')
  const extra = errors.some((e) => e.code === 'E_QUOTE_UNSUPPORTED')
    ? `
关于"引用不支持断言"，只有两种改法，选一种：
- 那部分内容是从别处得来的背景 → 用**方括号**括起来，不要直接写进正文；
- 那部分内容是你自己加的结论 → **删掉它**，不要为了凑一句话而扩写。
不要把引用原样抄进断言当正文——那是复读，不是知识。`
    : ''
  const unportable = errors.some((e) => e.code === 'D_UNPORTABLE')
    ? `
关于"证据读者拿不到"：resource 只能是公开 URL。仓库里的文件、文档名对本包读者不存在。
不要换个写法糊过去——要么给出真的 URL，要么把这条删掉。`
    : ''
  return `${originalPrompt}

## 上一次的输出有问题，请整体重做

${list}
${extra}${unportable}

只输出修正后的完整 JSON。`
}

export function buildReconcilePrompt({ index, claims, catalog = [] }) {
  const table = index
    .map((c) => `| ${c.id} | ${c.title} | ${c.statement} | ${c.status} |`)
    .join('\n')
  const items = claims.map((c, i) => `${i + 1}. [${c.kind}] ${c.statement}`).join('\n')
  // 判重只看 12 条候选，但"相关"要能连到整包。这里给一份只有 id + 标题的清单：
  // 读者在图上看到的线，全部来自这份清单里真实存在的东西。
  const all = catalog.map((c) => `- ${c.id} — ${c.title}`).join('\n')

  return `你是 dsh-scribe 的归档器。判断每条新断言与现有知识包的关系。

## 现有条目（判重用）

| id | 标题 | 断言 | 状态 |
|---|---|---|---|
${table || '| （空包） | | | |'}

## 全部条目标题（只用来挑相关链接）

${all || '- （空包）'}

## 新断言

${items}

## 可选关系（五选一，不许自创）

- duplicate：同一件事，或已被现有条目蕴含
- unrelated：无关
- refinement：新的是现有条目的特例或更精确
- exception：新的构成现有条目的反例
- contradiction：直接对立

## 规则

1. 判断依据只有"主题是否相同、断言是否相同"。不要替人裁决谁对谁错。
2. 只有说话人**明确撤回**旧说法，才允许 retire。这时把撤回的那句话**逐字**复制进 retractedBy：
   不改写、不拼接、不省略。没有这样的原话，retractedBy 必须写 null，新的和旧的一起留着。
   程序会去原文里核对这句话，编一句出来当场作废，退回"两条并存"。
3. **related 只填真实存在的 id**：从上面那份标题清单里挑 0–3 条，标准是"读这条时顺手也想看那条"。
   挑不出来就写 []，不要为了连上线硬凑。程序会把不存在、指向自己、或超过 3 条的丢掉。
4. 输出只 JSON，不要解释，不要代码围栏。

{"decisions":[{"index":1,"relation":"duplicate|unrelated|refinement|exception|contradiction","target":"现有条目 id 或 null","discriminator":"能区分两种情形的那个变量；对话里没有就写 null","retractedBy":"说话人撤回旧说法的原话，逐字复制；没有就写 null","related":["现有条目 id"],"why":"一句话"}]}
`
}

// 文档抽取：材料是一份文档，不是对话。
// 和会话抽取的区别只在"谁在说"：文档里的结论通常不署人，所以不要求作者，
// 但要求指出处——sources 会指向这份文档本身（URL 或包内路径）。
export function buildDocPrompt({ docTitle, resource, chunk, ordinal = 1, total = 1 }) {
  return `你是 dsh-scribe 的抽取器。材料是一份文档的第 ${ordinal}/${total} 段，不是对话。

## 硬规则

1. quote 必须从下面这段原文**逐字连续复制**：不改写、不拼接、不省略、不换标点。
2. statement 必须自足：不出现"本文/这段/上面/作者/该研究"这类指代，写成一句直接成立的话。
   需要补语境的，用**方括号**标出来，例如：\`覆盖率按下限算 [在 0.5 时判失败]\`。
3. 只写**换个项目仍然成立**的东西：机制怎么运作、什么条件下成立、权衡在哪、接口怎么设计、怎么做。
   这几类不写（它们是这篇论文的事，不是知识）：
   - 排行榜成绩："X 在 Y 基准上达到 32.0%""比开源方法都好"；
   - 规模/配置："数据集有 N 个样本""训练用 8 张卡""分四个规模"；
   - 基准自述："任务集有 N 个任务""该任务测试系统检索片段的能力"；
   - 新颖性声明："首次考虑多标签页""提出了一个新框架"。
   **引言、方法、设计三部分里出现的做法和机制，一定要抽**——哪怕它写在"我们提出"的段落里；
   只跳过纯动机、纯相关工作综述、纯数字罗列。
4. 原文是"we propose X，它做 Y"时，把方法名提到主语写成自足句（"X 用递归摘要构建树"），
   不要照抄成"我们提出 X"——那样它离开原文就不成立，会被丢掉。
5. **statement 用与原文相同的语言**：英文原文就写英文，中文原文就写中文。跨语言的条目没法逐字核对。
6. statement 只能用 quote 里有的信息：不要补因果、不要加评价、不要合并原文没连起来的两个说法。
   自足需要补充的语境用方括号标出，例如：\`覆盖率按下限算 [在 0.5 时判失败]\`。
7. 只留已经确定、以后仍然成立的结论。推测、待验证、作者自己的计划，都不要。
8. 数值、阈值、版本号、参数照抄原文，不要换算；只有数字、没有机制的断言不收。
9. 每一条自检：**另一个团队在另一个项目里，会因为不知道它而做错事吗？** 答不出来的丢掉。
10. 宁少勿多，但**不要整段返回空**：先找"怎么做"的句子，找不到再输出 {"claims": []}。

## kind

${KIND_TABLE}

## 输出

只输出 JSON，不要解释，不要代码围栏：

{"claims":[{"kind":"preference|constraint|decision|procedure|fact","title":"不超过20字的主题名，名词短语","statement":"一句自足的断言","quote":"逐字原文","speaker":"document","certainty":"certain|hedged"}]}

## 文档

标题：${docTitle}
出处：${resource}

## 待抽取的这一段

${chunk}
`
}

export function buildDocRepairPrompt(originalPrompt, errors) {
  const list = errors.slice(0, 8).map((e) => `- ${e.code}: ${e.message}`).join('\n')
  const quote = errors.some((e) => e.code === 'E_QUOTE_UNSUPPORTED')
    ? `
关于"引用不支持断言"：要么把多出来的部分用**方括号**括起来，要么删掉它。
不要把引用原样抄进断言当正文。`
    : ''
  return `${originalPrompt}

## 上一次的输出有问题，请整体重做

${list}
${quote}

只输出修正后的完整 JSON。`
}
