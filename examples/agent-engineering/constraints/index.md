# 约束

* [API 响应须为单一文本](API-响应须为单一文本.md) - 每个 API 调用的响应必须是一个单一的文本序列。（未核实）
* [API 无法全塞入上下文](API-无法全塞入上下文.md) - 面对网级规模、数量可达数百万且不断变化的 API 集合，已不可能把全部 API 描述放进单一上下文。（未核实）
* [API 输入输出须为文本](API-输入输出须为文本.md) - 每个 API 的输入与输出都必须能表示为文本序列，这样才能用特殊 token 标记起止、把调用无缝插入任意文本。（未核实）
* [LLM 不适于逐步计算](LLM-不适于逐步计算.md) - 语言模型不适合实际求解数学表达式：容易算错（尤其大数）、解不了多项式或微分方程这类复杂表达式、表达迭代效率低。（未核实）
* [LLM 评判偏向守成](LLM-评判偏向守成.md) - 用 LLM-as-a-judge 评估新研究想法存在偏差：被用来评判的对齐模型会偏好落在既有知识边界内的解。（未核实）
* [One codebase](One-codebase.md) - A twelve-factor app keeps one codebase tracked in revision control and has many deploys from it.（未核实）
* [Stateless processes](Stateless-processes.md) - A twelve-factor app executes as one or more stateless processes.（未核实）
* [rationale 标注成本高](rationale-标注成本高.md) - 构造大规模高质量的自然语言 rationale 成本很高，比普通机器学习用的简单输入–输出对复杂得多。（未核实）
* [不做强简化假设](不做强简化假设.md) - web agent 不应假设环境的强简化条件，而要接受真实站点的完整复杂度乃至噪声。（未核实）
* [不损失通用性](不损失通用性.md) - A tool-using language model should not lose any of its generality and should decide for itself when and how to use which…（未核实）
* [不改动 LLM](不改动-LLM.md) - 让语言模型正确求解规划问题不该靠改动模型本身（包括微调），而是外接求解器。（未核实）
* [不给模型自主权](不给模型自主权.md) - Agentless 虽用语言模型完成每个细项任务，但不允许模型自主决定后续动作，也不使用任何复杂工具。（未核实）
* [仅以原则作监督](仅以原则作监督.md) - All human oversight in Constitutional AI is provided through a list of rules or principles, which is why the method is c…（未核实）
* [仅负责投递不管可靠](仅负责投递不管可靠.md) - The internet protocol is limited in scope to delivering a package of bits (an internet datagram) from a source to a dest…（未核实）
* [传统 RAG 两个前提](传统-RAG-两个前提.md) - 传统 RAG 生效依赖两个前提：检索意图必须被显式表达（或易于通过改写查询澄清），且外部数据必须结构良好以便编码和索引。（未核实）
* [关键词按 RFC 2119 解释](关键词按-RFC-2119-解释.md) - The key words in the SemVer document are interpreted as described in RFC 2119.（未核实）
* [匹配指标的局限](匹配指标的局限.md) - 匹配式指标无法覆盖与参考解功能等价的大量程序空间。（未核实）
* [发布后内容不可修改](发布后内容不可修改.md) - Once a versioned package has been released, the contents of that version MUST NOT be modified, and any modifications MUS…（未核实）
* [工具使用应自监督学习](工具使用应自监督学习.md) - Tool use should be learned in a self-supervised way without requiring large amounts of human annotations.（未核实）
* [工具使用需自监督习得](工具使用需自监督习得.md) - 工具的使用应以自监督方式学得，不需要大量人工标注。（未核实）
* [工具抽象需谨慎设计](工具抽象需谨慎设计.md) - 给 agent 的工具抽象和 API 调用规范需要仔细设计输入输出格式，否则很容易出现不正确或不精确的工具设计和使用。（未核实）
* [开发评测的三条要求](开发评测的三条要求.md) - A benchmark for automated development should reflect practical software scenarios whose tasks are often too complex for…（未核实）
* [必须声明公共 API](必须声明公共-API.md) - Software using Semantic Versioning MUST declare a public API, which may be declared in the code itself or exist strictly…（未核实）
* [必须泛化到未见网站](必须泛化到未见网站.md) - 无法收集覆盖所有网站的训练数据，因此 web agent 必须能泛化到从未见过的网站甚至领域。（未核实）
* [指令优先级顺序](指令优先级顺序.md) - System messages take precedence over user messages, and user messages take precedence over third-party content.（未核实）
* [提供数据透明与删除工具](提供数据透明与删除工具.md) - 处理个人数据的模型提供方须公开其收集了哪些数据，并提供供个人查看自己数据、乃至删除数据的工具。（未核实）
* [数据处理三目标](数据处理三目标.md) - 语言模型数据处理需同时追求好的数据质量、恰当的数据多样性和大的数据体量。（未核实）
* [数据表不许自动化](数据表不许自动化.md) - The process of creating a datasheet is not intended to be automated, because automated documentation runs counter to enc…（未核实）
* [模型自行决定用哪个工具](模型自行决定用哪个工具.md) - 使用工具的模型不应损失通用性，且应自行决定何时、如何、用哪个工具。（未核实）
* [海量API要求重构集成方式](海量API要求重构集成方式.md) - Supporting a web scale collection of potentially millions of changing APIs requires rethinking the approach to how tools…（未核实）
* [版本号格式](版本号格式.md) - A normal version number MUST take the form X.Y.Z where X, Y, and Z are non-negative integers, and MUST NOT contain leadi…（未核实）
* [生成程序需沙箱执行](生成程序需沙箱执行.md) - 执行模型生成的程序存在安全风险，因为公开程序意图未知且生成程序常常错误，需要在沙箱中运行。（未核实）
* [纯 LLM 评判概念不可行](纯-LLM-评判概念不可行.md) - 完全由 LLM 评判的构思系统会提出在实现时计算不可行或违反问题约束的概念。（未核实）
* [纯提示 ReAct 的局限](纯提示-ReAct-的局限.md) - 仅靠提示的 ReAct 对推理与行动行为的支持有限，初步微调实验显示额外训练数据可提升其潜力。（未核实）
* [网站按部分可观测建模](网站按部分可观测建模.md) - 现代网站动态生成内容，agent 必须把每个网站当作部分可观测环境，而不能先验假设已知全部状态。（未核实）
* [评测题需手写](评测题需手写.md) - 代码模型评测题应手写：这类模型的训练语料覆盖 GitHub，而 GitHub 上已存在各种题目来源的解答。（未核实）
* [部署型 agent 的三项要求](部署型-agent-的三项要求.md) - 真实系统里的语言 agent 必须：能与人和程序 API 长时间交互以逐步收集信息、确认意图；能准确遵守任务或领域特有的复杂规则；在大规模交互下保持一致与可靠。（未核实）
* [长上下文能力怎么证](长上下文能力怎么证.md) - To claim that a language model can robustly use information within long input contexts, it is necessary to show that its…（未核实）
* [问题不作硬性规定](问题不作硬性规定.md) - The questions are not intended to be prescriptive; datasheets vary depending on the domain or existing organizational in…（未核实）
* [静态分析补全的局限](静态分析补全的局限.md) - 靠静态代码分析与启发式规则的方法虽能可靠解析特定仓库上下文，但在补全场景受限，难以在文件任意位置做变长补全。（未核实）
