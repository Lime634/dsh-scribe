# 做法

* [13-gram 重叠过滤](13-gram-重叠过滤.md) - Downstream evaluation examples are removed from training data by conservatively filtering out any train set example with…（未核实）
* [ACI 同时管命令与反馈](ACI-同时管命令与反馈.md) - The ACI specifies both the commands available to the LM and how the environment state is communicated back to the LM, tr…（未核实）
* [AI 反馈作 RL 奖励](AI-反馈作-RL-奖励.md) - RL from AI Feedback (RLAIF) trains with RL using a preference model as the reward signal.（未核实）
* [API 元数据的记录粒度](API-元数据的记录粒度.md) - 为每个 API 记录名称、描述、HTTP 方法、必填与可选参数、请求体、可执行调用代码片段和示例响应。（未核实）
* [API 标注与损失筛选](API-标注与损失筛选.md) - Given a handful of human-written examples of how an API can be used, a language model annotates a huge language modeling…（未核实）
* [AST 子树匹配校验](AST-子树匹配校验.md) - Functional correctness of generated API calls is evaluated by AST sub-tree matching: parse the generated code into an AS…（未核实）
* [AST 子树匹配评测](AST-子树匹配评测.md) - 评估生成代码里 API 调用是否正确，可用 AST 子树匹配：把生成代码解析成 AST，再找以目标 API 调用为根节点的子树。（未核实）
* [Adaptive retrieval](Adaptive-retrieval.md) - Self-RAG trains a single arbitrary LM that adaptively retrieves passages on-demand and generates and reflects on retriev…（未核实）
* [Adjustable contexts](Adjustable-contexts.md) - Contexts can be adjusted by changing the volume or placement of relevant and distracted information.（未核实）
* [Answers as hints](Answers-as-hints.md) - Correct solutions are leveraged as hints for the base LMs to critique incorrect answers; by reverse-engineering from the…（未核实）
* [BPE-dropout 的丢弃机制](BPE-dropout-的丢弃机制.md) - BPE-dropout 复用 BPE 的词表与合并表，但在每个合并步随机丢弃部分合并，从而对同一个词产生不同的切分。（未核实）
* [BPE 的切分流程](BPE-的切分流程.md) - BPE 切分时先把词拆成字符序列，再按合并表不断把字符合并成更大的已知符号，直到没有可用合并。（未核实）
* [Capability guard](Capability-guard.md) - CaMeL relies on a notion of a capability to prevent the exfiltration of private data over unauthorized data flows.（未核实）
* [Constrained decoding](Constrained-decoding.md) - Self-RAG enables a customizable decoding algorithm to satisfy hard or soft constraints that are defined by reflection to…（未核实）
* [Control/data flows](Control-data-flows.md) - CaMeL explicitly extracts the control and data flows from the trusted query, so the untrusted data retrieved by the LLM…（未核实）
* [Critique and select](Critique-and-select.md) - Self-RAG concurrently processes multiple retrieved passages, evaluating their relevance and generating corresponding tas…（未核实）
* [Critique filtering](Critique-filtering.md) - Critiques are filtered for correctness, well-formedness, and clarity using simple rule-based and prompting methods.（未核实）
* [Distractor injection](Distractor-injection.md) - Adding distracting information to the input of existing short-context QA datasets evaluates question answering capabilit…（未核实）
* [Domain customization](Domain-customization.md) - RAG can be customized for specific domains by indexing relevant text corpora.（未核实）
* [Domain extension](Domain-extension.md) - PROV-O can be specialized to create new classes and properties that model provenance information for different applicati…（未核实）
* [Filtered critiques](Filtered-critiques.md) - Generated critiques, after filtering, are used for supervised fine-tuning of the self-correcting reasoner through soluti…（未核实）
* [Interleaved traces](Interleaved-traces.md) - ReAct generates reasoning traces and task-specific actions in an interleaved manner: reasoning traces help the model ind…（未核实）
* [Interpreter policy](Interpreter-policy.md) - CaMeL operates by extracting control and data flows from user queries and employs a custom Python interpreter to enforce…（未核实）
* [KV 压缩实现记忆](KV-压缩实现记忆.md) - 记忆模块用可配置压缩率的 KV 压缩语言模型实现，从而灵活支持很宽的上下文长度范围。（未核实）
* [LLM+P 三段流程](LLM-P-三段流程.md) - LLM+P 先把自然语言的规划问题描述转成 PDDL 文件，再用经典规划器快速求解，最后把解翻译回自然语言。（未核实）
* [LLM 生成画像流程](LLM-生成画像流程.md) - The LLM-generation method begins by indicating the profile generation rules, then optionally specifies several seed agen…（未核实）
* [MLM 填空归纳知识](MLM-填空归纳知识.md) - BERT 的 MLM 组件可以直接改造成填空式的知识归纳接口，用补全空格来抽取知识。（未核实）
* [Memory reflection](Memory-reflection.md) - Generative agents extend a large language model to store a complete record of the agent’s experiences in natural languag…（未核实）
* [Method flow](Method-flow.md) - Self-consistency first prompts the language model with example chains of thought, then generates a diverse set of reason…（未核实）
* [MindAct 两阶段选元素](MindAct-两阶段选元素.md) - MindAct 用两阶段流程处理网页：先用微调过的小模型过滤网页元素，再用大语言模型以多选问答方式从过滤后的元素中选出目标并预测动作。（未核实）
* [OPRO 迭代循环](OPRO-迭代循环.md) - In each optimization step, the LLM generates candidate solutions based on the optimization problem description and previ…（未核实）
* [PoT 作中间步骤](PoT-作中间步骤.md) - 需要额外文本推理的问题可让 PoT 只负责计算：执行生成的程序得到中间结果，再与问题一起交给 CoT 得出最终答案。（未核实）
* [PoT 分工](PoT-分工.md) - 与 CoT 不同，PoT 把部分计算下放给外部进程（Python 解释器），语言模型只负责用编程语言表达推理过程。（未核实）
* [RAG 三步流程](RAG-三步流程.md) - RAG 流程分三步：索引（文档切块、编码成向量存入向量库）、检索（按语义相似度取与问题最相关的 Top k 片段）、生成（把原问题与检索到的片段一起输入 LLM 生成答案）。（未核实）
* [RAG 按语义相似度检索](RAG-按语义相似度检索.md) - RAG 通过语义相似度计算从外部知识库检索相关文档片段来增强 LLM，引用外部知识可减少生成事实错误内容。（未核实）
* [RAG 的边缘化近似](RAG-的边缘化近似.md) - RAG marginalizes the latent documents through a top-K approximation, either per answer (assuming the same document is re…（未核实）
* [ROUGE-L 相似度过滤](ROUGE-L-相似度过滤.md) - A new instruction is added to the task pool only when its ROUGE-L similarity with any existing instruction is less than…（未核实）
* [Reddit 投票作质量代理](Reddit-投票作质量代理.md) - 抓取网页语料时可用 Reddit 帖子的净赞数作为出链质量的代理指标。（未核实）
* [Refiner fine-tuning](Refiner-fine-tuning.md) - The same LMs are fine-tuned to become self-refining models using the curated critique-correction data.（未核实）
* [Sample and vote](Sample-and-vote.md) - Self-consistency samples a diverse set of outputs from a language model and returns the most consistent answer in the se…（未核实）
* [Segment beam search](Segment-beam-search.md) - Self-RAG customizes model behavior to user preferences by leveraging reflection tokens through segment-level beam search…（未核实）
* [Self-generated data](Self-generated-data.md) - A pipeline prompts smaller LMs to collect self-correction data that supports the training of self-refinement abilities.（未核实）
* [Three steps](Three-steps.md) - Self-consistency has three steps: prompt a language model using example chains of thought, sample from the decoder to ge…（未核实）
* [ToT 实例化的四个问题](ToT-实例化的四个问题.md) - 实例化 ToT 需回答四个问题：如何把中间过程分解为思维步骤、如何从每个状态生成候选思维、如何启发式评估状态、用什么搜索算法。（未核实）
* [Toolformer 自标注流程](Toolformer-自标注流程.md) - 给模型少量 API 用法示例，让它给大规模语料标注候选 API 调用，用自监督损失筛出真正有助于预测后续 token 的调用，再在这些调用上微调模型本身。（未核实）
* [When to retrieve](When-to-retrieve.md) - Given an input prompt and preceding generations, Self-RAG first determines if augmenting the continued generation with r…（未核实）
* [decoder-only 的掩码改法](decoder-only-的掩码改法.md) - 对使用自回归因果掩码的 decoder-only 模型，只需遮掉因果掩码矩阵的左下角即可实现 gist 掩码。（未核实）
* [fail-to-pass 过滤](fail-to-pass-过滤.md) - 对候选实例先应用 PR 的测试内容，比较 PR 其余内容应用前后的测试结果，剔除没有至少一个从失败转为通过的测试的实例。（未核实）
* [pass@ 计算方式](pass-计算方式.md) - pass@ 的计算方式为：每个问题生成若干代码样本，只要有任一样本通过单元测试就算该问题解决，最后报告已解决问题的比例。（未核实）
* [三段式生成指令](三段式生成指令.md) - 指令由三部分组成：占位函数体的语句、说明要检查哪个入口点正确性的注释，以及规定用例为 input-output 对的起始语句。（未核实）
* [上下文分页换入换出](上下文分页换入换出.md) - 把虚拟内存分页的思路搬到语言模型上：在上下文窗口与外部存储之间换入换出信息，制造更长上下文的假象。（未核实）
* [不适用的问题跳过](不适用的问题跳过.md) - Not all datasheet questions are applicable to all datasets, and questions that do not apply should be skipped.（未核实）
* [与搜索算法结合](与搜索算法结合.md) - 生成与评估多样思维的能力可与 BFS、DFS 等搜索算法结合，从而带前瞻与回退地系统探索思维树。（未核实）
* [两阶段图索引](两阶段图索引.md) - Graph RAG uses an LLM to build a graph-based text index in two stages: first to derive an entity knowledge graph from th…（未核实）
* [中间步写入 scratchpad 缓冲](中间步写入-scratchpad-缓冲.md) - 把算法的中间步骤编码成文本，训练模型把它们输出到一个称为 scratchpad 的缓冲区。（未核实）
* [主上下文与解析器](主上下文与解析器.md) - The LLM processor takes main context (analogous to OS main memory/RAM) as input, and outputs text interpreted by a parse…（未核实）
* [事件流式交互机制](事件流式交互机制.md) - 用事件流架构让用户界面、agent 与环境三者交互，使交互既灵活又统一。（未核实）
* [事件重放](事件重放.md) - If a past event was incorrect, its consequences can be computed by reversing it and later events and then replaying the…（未核实）
* [以文本形式监督中间步](以文本形式监督中间步.md) - 把算法的中间步骤编码成文本，用标准监督训练教模型输出它们。（未核实）
* [以流水线奖励训练改写器](以流水线奖励训练改写器.md) - The rewriter is further trained as a policy model that maximizes the reward of the pipeline performance.（未核实）
* [以补丁修 issue](以补丁修-issue.md) - A language model is given a codebase and a description of an issue to be resolved, and is tasked with editing the codeba…（未核实）
* [任务示例的标注内容](任务示例的标注内容.md) - 每个任务示例都配有初始状态配置（模拟人正在进行的工作）和自定义的基于执行的评估脚本，用于验证任务是否完成。（未核实）
* [低层与高层检索分工](低层与高层检索分工.md) - LightRAG employs efficient dual-level retrieval strategies: low-level retrieval, which focuses on precise information ab…（未核实）
* [元指令当正则化](元指令当正则化.md) - Customized meta-instructions can be provided as an informal regularization of the generated solutions, such as an instru…（未核实）
* [元提示的两个组成部分](元提示的两个组成部分.md) - The meta-prompt contains previously generated prompts with their corresponding training accuracies, and an optimization…（未核实）
* [先分解再重组](先分解再重组.md) - A decompose-then-recompose algorithm lets retrieved documents be selectively narrowed to key information while irrelevan…（未核实）
* [先用单测过滤再投票](先用单测过滤再投票.md) - 问题描述里带单元测试时，先过滤掉未通过单元测试的程序，再做基于执行的多数投票。（未核实）
* [先给示例再采样](先给示例再采样.md) - A language model is first prompted with a set of manually written chain-of-thought exemplars, and a set of candidate out…（未核实）
* [全局记忆引导检索](全局记忆引导检索.md) - MemoRAG 通过构建生成线索的全局记忆来引导检索相关证据，从而回答更准确、更全面。（未核实）
* [内部环境与内部 affordance](内部环境与内部-affordance.md) - 理论认为外部环境中的 affordance 存在但人无法直接感知；人由受限的感官输入建构出内部环境，在其中推断内部 affordance，其两个分量为执行该动作的置信度与预测效用。（未核实）
* [函数搬移数据](函数搬移数据.md) - MemGPT uses functions to move data between main context and external context (analogous to OS disk memory).（未核实）
* [函数调用管控制流](函数调用管控制流.md) - 用函数调用管理上下文管理、回复生成与用户交互之间的控制流，agent 便可针对单个任务反复改写自己的上下文。（未核实）
* [分块减少显存读写](分块减少显存读写.md) - FlashAttention is an IO-aware exact attention algorithm that uses tiling to reduce the number of memory reads/writes bet…（未核实）
* [分层内存与中断控制](分层内存与中断控制.md) - MemGPT manages different memory tiers to provide extended context within the LLM’s limited context window, and utilizes…（未核实）
* [分层定位](分层定位.md) - Agentless 用分层流程定位故障：先定位到具体文件，再定位到相关类或函数，最后定位到细粒度的编辑位置。（未核实）
* [分层混合检索](分层混合检索.md) - 分层检索把文档级与段落级检索结合起来，混合检索则把稀疏与稠密检索结合起来，以提升检索准确率。（未核实）
* [动作要简单好懂](动作要简单好懂.md) - Actions should be simple and easy to understand for agents: simple commands with a few options and concise documentation…（未核实）
* [单元测试评估补全](单元测试评估补全.md) - 可用仓库自带的单元测试来评估代码补全，从而避开相似度指标的局限。（未核实）
* [单独的长上下文微调阶段](单独的长上下文微调阶段.md) - 长上下文微调（LCFT）作为单独阶段，让模型处理 16,384 token 的序列（原为 4,096），把长序列训练的开销限制在这一阶段，从而以不大幅增加训练成本获得长程能力。（未核实）
* [双层检索](双层检索.md) - LightRAG employs a dual-level retrieval system that enhances comprehensive information retrieval from both low-level and…（未核实）
* [反思 token 当词表内预测](反思-token-当词表内预测.md) - Training an LM to generate text with reflection tokens unifies them as the next token prediction from the expanded model…（未核实）
* [反馈要具体而简短](反馈要具体而简短.md) - Environment feedback should be informative but concise: high quality feedback provides the agent with substantive inform…（未核实）
* [句子不截断分块](句子不截断分块.md) - RAPTOR 把语料切成约 100 token 的连续短块，句子超过 100 token 时整句移到下一块而不是从中间截断，以保持块内语义连贯。（未核实）
* [只学答案不学步骤](只学答案不学步骤.md) - System 1 is then fine-tuned to match the predictions of the System 2 method on the collected pool of examples, but witho…（未核实）
* [可控解码按段打分](可控解码按段打分.md) - Inference-time decoding adjusts retrieval frequency for different downstream applications and customizes model behaviors…（未核实）
* [可训练改写器](可训练改写器.md) - A small language model serves as a trainable rewriter that rewrites the search query to cater to a frozen retriever and…（未核实）
* [同模型加指令生成用例](同模型加指令生成用例.md) - 生成测试用例时使用与生成代码相同的预训练模型，但在 context 后追加指令，表明要生成测试用例而不是代码。（未核实）
* [同行评审训练奖励模型](同行评审训练奖励模型.md) - 用真实世界的同行评审记录训练奖励模型 AlphaResearch-RM-7B，并用它给语言模型生成的新想法打分。（未核实）
* [命题级索引提升泛化](命题级索引提升泛化.md) - Segmenting and indexing a retrieval corpus on the proposition level can be a simple yet effective strategy to increase d…（未核实）
* [四阶段流程](四阶段流程.md) - The whole process of HuggingGPT is divided into four stages: task planning, model selection, task execution, and respons…（未核实）
* [回归加复现测试选补丁](回归加复现测试选补丁.md) - Agentless 同时使用回归测试与生成的复现测试来选定最终提交的补丁。（未核实）
* [回归测试发现逻辑泄漏](回归测试发现逻辑泄漏.md) - Automated function regression tests detect any violation of the promise to keep business logic out of the presentation l…（未核实）
* [因果掩码式填空训练](因果掩码式填空训练.md) - 按因果掩码的思路训练填空模型：把训练序列的一部分移到末尾，再对重排后的序列做自回归预测。（未核实）
* [图上的 RAG 作为 Steiner 树](图上的-RAG-作为-Steiner-树.md) - G-Retriever performs retrieval-augmented generation over a graph by formulating the task as a Prize-Collecting Steiner T…（未核实）
* [图结构与向量结合](图结构与向量结合.md) - Integrating graph structures with vector representations facilitates efficient retrieval of related entities and relatio…（未核实）
* [图结构进入索引与检索](图结构进入索引与检索.md) - LightRAG incorporates graph structures into text indexing and retrieval processes.（未核实）
* [基于执行的奖励设计](基于执行的奖励设计.md) - 基于执行的奖励在最后一步检查状态转移是否达到任务目标：完全或部分达成给 1 或小于 1 的正小数，对不可行任务正确预测失败也给分，其余给 0。（未核实）
* [基准三阶段构建](基准三阶段构建.md) - 分三阶段构建：人工设计数据库模式与 API、用语言模型辅助生成数据条目、人工生成并校验用户模拟器的场景。（未核实）
* [增量更新算法](增量更新算法.md) - An incremental update algorithm ensures the timely integration of new data, allowing the system to remain effective and…（未核实）
* [复现测试助选补丁](复现测试助选补丁.md) - Agentless 生成能复现原错误的复现测试，用来帮助挑选候选补丁。（未核实）
* [多候选采样择优](多候选采样择优.md) - 代码生成可为每个问题采样多个候选程序，再选平均对数概率最高的那个。（未核实）
* [多层摘要供上下文](多层摘要供上下文.md) - RAPTOR 对文本块聚类并生成摘要、如此反复，使它能按不同层级把文本块装入模型上下文，以回答不同层次的问题。（未核实）
* [多数投票聚合答案](多数投票聚合答案.md) - After sampling multiple reasoning paths, self-consistency marginalizes over them by taking a majority vote over the gene…（未核实）
* [多样本任一通过](多样本任一通过.md) - 检查函数合成是否成功时，对每个问题生成多个样本，只要任一样本通过全部单元测试即算解决。（未核实）
* [多路径自评与回溯](多路径自评与回溯.md) - ToT lets a language model consider multiple different reasoning paths, self-evaluate the choices to decide the next acti…（未核实）
* [奖励模型综合双环境](奖励模型综合双环境.md) - AlphaResearch 通过持续优化一个奖励模型的评分来发现新算法，该奖励模型综合了严格的程序验证与模拟真实世界同行评审。（未核实）
* [子词正则化的训练目标](子词正则化的训练目标.md) - 子词正则化不最大化单一切分的对数似然，而是最大化对不同切分候选边际化后的对数似然。（未核实）
* [字符级随机切分](字符级随机切分.md) - 在字符级把训练文档切成前缀、中间段与后缀，切分位置按文档长度上的均匀分布独立采样，并以 0.9 的概率施加该变换。（未核实）
* [完全重建](完全重建.md) - The application state can be discarded completely and rebuilt by re-running the events from the event log on an empty ap…（未核实）
* [对齐指令的训练数据](对齐指令的训练数据.md) - For aligned instructions, training examples with compositional requests are decomposed into smaller pieces placed at dif…（未核实）
* [小包网络需分片重组](小包网络需分片重组.md) - Internet modules use header fields to fragment and reassemble internet datagrams when this is necessary for transmission…（未核实）
* [小模型分类器判复杂度](小模型分类器判复杂度.md) - 用一个较小的分类器模型预测输入查询的复杂度等级，作为选择策略的关键前置步骤。（未核实）
* [少样本示例的形式](少样本示例的形式.md) - ReAct 的每个上下文示例都是人类解决某个任务实例时产生的动作、想法与环境观测轨迹。（未核实）
* [层级行为的自动化数据](层级行为的自动化数据.md) - An automated data generation method teaches LLMs to selectively ignore lower-privileged instructions.（未核实）
* [嵌入聚类摘要循环](嵌入聚类摘要循环.md) - 建树时反复执行嵌入、聚类、用语言模型摘要、再把摘要重新嵌入的循环，直到无法继续聚类为止。（未核实）
* [带 API 检索的推理流程](带-API-检索的推理流程.md) - 推理时由 API 检索器为指令推荐相关 API，模型再执行多轮 API 调用来得到最终答案。（未核实）
* [引用内容的记录](引用内容的记录.md) - 模型执行引用动作时，会把页面标题、域名与摘录记录下来，供最终作答时作为参考文献使用。（未核实）
* [强化学习习得新 affordance](强化学习习得新-affordance.md) - 进入新环境时，人通过强化学习学会正确动作：模拟动作、预测效用、执行动作、观察实际效用、迭代改进。（未核实）
* [心跳参数串联调用](心跳参数串联调用.md) - 模型可在输出里生成特殊关键字参数（request_heartbeat=true）来请求紧接着再推理一次，从而把函数调用串联起来做多步检索。（未核实）
* [思维粒度的选择](思维粒度的选择.md) - 思维应小到语言模型能生成有希望且多样的样本，又大到语言模型足以评估其解题前景。（未核实）
* [思考-命令-反馈循环](思考-命令-反馈循环.md) - At each step, SWE-agent generates a thought and a command, then incorporates the feedback from the command’s execution i…（未核实）
* [执行类任务拼接源码](执行类任务拼接源码.md) - 学习执行类任务在输入、scratchpad 与目标输出之前再加一段程序源代码。（未核实）
* [扫描而非卷积且不物化状态](扫描而非卷积且不物化状态.md) - A hardware-aware algorithm computes the model recurrently with a scan instead of convolution, but does not materialize t…（未核实）
* [抑制注释 token](抑制注释-token.md) - 零样本 PoT 下模型可能退化成在注释里写推理链，抑制 ‘#’ token 的 logits 可促使其生成程序。（未核实）
* [抑制隐式前导空格](抑制隐式前导空格.md) - 为减小自回归训练与填空训练之间的分布偏移，抑制 SentencePiece 分词器编码中间段与后缀时自动加上的前导空格。（未核实）
* [护栏加速纠错](护栏加速纠错.md) - Building in guardrails, such as a code syntax checker that automatically detects mistakes, can help agents recognize and…（未核实）
* [指令微调对齐两模型分布](指令微调对齐两模型分布.md) - 针对压缩用小模型与目标 LLM 之间的分布差异，用指令微调的方法对齐两个语言模型的分布。（未核实）
* [按复杂度自适应选策略](按复杂度自适应选策略.md) - 自适应方法依据分类器判定的查询复杂度，在迭代检索、单步检索、甚至不检索之间选择最合适的策略。（未核实）
* [按复杂度选配套模型](按复杂度选配套模型.md) - 从一组各自适配特定查询复杂度的（检索增强）LLM 中，为每个输入查询选出最合适的策略。（未核实）
* [按执行结果多数投票选码](按执行结果多数投票选码.md) - 有多个预测时，先剔除执行报错的程序，再在其余程序中按执行结果出现次数最多的那个选出代码，然后对其做 Self-Debugging。（未核实）
* [按损失下降筛选调用](按损失下降筛选调用.md) - 只有让模型预测后续 token 的损失至少下降给定阈值的 API 调用才保留，参照是不做调用或只给调用不给结果。（未核实）
* [按生命周期分组问题](按生命周期分组问题.md) - Datasheet questions are grouped into sections that roughly match the key stages of the dataset lifecycle: motivation, co…（未核实）
* [按生成质量奖励线索](按生成质量奖励线索.md) - 训练记忆模块时，若生成的线索能支撑高质量答案就给予正奖励，促使它生成受奖励的线索。（未核实）
* [按用例数与解法数排序](按用例数与解法数排序.md) - 按共识集中测试用例与解法的数量对共识集排序，从排名最高的共识集中选出最佳解法。（未核实）
* [按起始概率采样位置](按起始概率采样位置.md) - 按模型在某个位置开始 API 调用的概率筛选候选位置：低于阈值的丢弃，超过数量上限时只保留概率最高的若干个。（未核实）
* [按需检索 token](按需检索-token.md) - Self-Rag first determines if augmenting the continued generation with retrieved passages would be helpful, and if so, ou…（未核实）
* [换索引更新知识](换索引更新知识.md) - The non-parametric memory can be replaced to update the models’ knowledge as the world changes.（未核实）
* [探测编码知识的做法](探测编码知识的做法.md) - 探测 BERT 权重里编码了哪些知识，常用三类做法：MLM 填空探测、自注意力权重分析、以不同 BERT 表示为输入的 probing 分类器。（未核实）
* [接口加本地网头](接口加本地网头.md) - The local network interface creates a local network header, attaches the datagram to it, and then sends the result over…（未核实）
* [推理时中断解码调用 API](推理时中断解码调用-API.md) - 推理时正常解码，直到模型输出表示 API 调用开始的 token；此时中断解码、调用相应 API，把响应和结束标记插入后继续解码。（未核实）
* [掩码强制压缩提示](掩码强制压缩提示.md) - 把 gist token 之后的输入 token 限制为看不到 gist token 之前的提示 token（但可看到 gist token），即可迫使提示信息被压进 gist 前缀。（未核实）
* [摘要与评分做样本对](摘要与评分做样本对.md) - 训练奖励模型时，取每条记录的摘要作为输入，把同行评审的总体平均分作为输出，构成训练样本对。（未核实）
* [改写-检索-阅读](改写-检索-阅读.md) - Rewrite-Retrieve-Read first prompts an LLM to rewrite the queries, then conducts retrieval-augmented reading.（未核实）
* [教师混合采样](教师混合采样.md) - 在每个时间步混合教师分布与学生分布来构造采样分布，可借助教师抑制低质生成并缓解 reward hacking。（未核实）
* [教科书式数据配方](教科书式数据配方.md) - phi-1 预训练用“教科书质量”数据（由 GPT-3.5 合成以及从网页来源过滤得到），再用“教科书习题式”数据微调。（未核实）
* [数据增强做蒸馏](数据增强做蒸馏.md) - Data augmentation is a paradigm for knowledge distillation of LLMs, in which a small seed of knowledge is used to prompt…（未核实）
* [数据改造成交互环境](数据改造成交互环境.md) - 把已有数据集重新设计改造成交互环境，可让纯文本语言模型在其中作为自主 agent 操作。（未核实）
* [数据生成四步](数据生成四步.md) - The instruction data generation pipeline consists of four steps: generating task instructions, determining if the instru…（未核实）
* [数据集配数据表](数据集配数据表.md) - Every dataset should be accompanied with a datasheet that documents its motivation, composition, collection process, and…（未核实）
* [文档当潜变量训练](文档当潜变量训练.md) - Training the retriever and generator end-to-end treats the retrieved document as a latent variable.（未核实）
* [无UI无数据库地构建应用](无UI无数据库地构建应用.md) - An application is created to work without either a UI or a database so that automated regression-tests can run against i…（未核实）
* [无人工标注自动构造训练集](无人工标注自动构造训练集.md) - 分类器的训练数据无需人工标注：用哪些模型能正确回答哪些查询这一预测结果，以及现有数据集本身面向单步或多步 QA 的偏置来自动构造。（未核实）
* [无参数句法探测](无参数句法探测.md) - 一种无参数的句法探测法在 MLM 任务中度量序列内一个词对预测另一个词的影响，据此判断 BERT 学到了哪些句法信息。（未核实）
* [无监督筛选蒸馏样本](无监督筛选蒸馏样本.md) - For each example the given System 2 method is applied, and the quality of the prediction is measured in an unsupervised…（未核实）
* [时间点查询](时间点查询.md) - The application state at any point in time can be determined by starting with a blank state and rerunning the events up…（未核实）
* [暴露API以便无头部署](暴露API以便无头部署.md) - An application can be deployed in headless mode, so only the API is available, and other programs can make use of its fu…（未核实）
* [未完成代码作查询](未完成代码作查询.md) - 检索时以未完成的代码作为查询，用检索模型取出最相关的代码片段。（未核实）
* [机制一：特征识别匹配](机制一-特征识别匹配.md) - 第一种推断机制是特征识别与匹配：把内部环境的特征与过去经验比对。（未核实）
* [查询感知语境化](查询感知语境化.md) - Query-aware contextualization, which places the query before and after the documents or key-value pairs, enables near-pe…（未核实）
* [标准 RAG 两组件](标准-RAG-两组件.md) - 标准 RAG 系统由生成模型和检索模型两部分组成：检索模型先从长上下文中找出相关证据，再交给生成模型产出最终回答。（未核实）
* [检索作为生成上下文](检索作为生成上下文.md) - RAG uses the input sequence to retrieve text documents and uses them as additional context when generating the target se…（未核实）
* [检索做分层定位](检索做分层定位.md) - Agentless 同时用基于提示和基于嵌入的两类检索来完成分层定位。（未核实）
* [检索器与生成器联合训练](检索器与生成器联合训练.md) - RAG can be fine-tuned on any seq2seq task, with the sequence generator and retriever learned jointly.（未核实）
* [检索器适配文档变更](检索器适配文档变更.md) - When combined with a document retriever, Gorilla can adapt to test-time document changes, enabling flexible user updates…（未核实）
* [检索增强的上下文](检索增强的上下文.md) - 检索增强把检索到的信息与问题一起作为上下文送给语言模型。（未核实）
* [检索增强补全](检索增强补全.md) - 仓库级代码补全可在 In-File 方法上加入检索增强生成：从仓库检索相关代码片段作为上下文再让语言模型补全。（未核实）
* [检索段落拼入输入](检索段落拼入输入.md) - Answering a question with retrieval augmentation involves retrieving relevant passages from a corpus and feeding those p…（未核实）
* [检索片段与原问题拼成 prompt](检索片段与原问题拼成-prompt.md) - 检索到的文档与原问题拼接成一个完整 prompt，再交给 LLM 生成有依据的答案。（未核实）
* [模型描述进提示词](模型描述进提示词.md) - By incorporating model descriptions into prompts, LLMs can be considered as the brain to manage AI models such as planni…（未核实）
* [每步输入与预测目标](每步输入与预测目标.md) - agent 在开始时收到任务描述，此后每一步收到当前网页与之前动作的历史，目标是准确预测下一个动作（目标元素与操作）。（未核实）
* [每轮调试的闭环](每轮调试的闭环.md) - 每轮调试中模型先生成新代码，代码被执行，模型再解释代码；解释与执行结果一起构成反馈消息，模型据此判断代码是否正确，消息回灌后继续下一轮。（未核实）
* [比对末态数据库](比对末态数据库.md) - 评估时把每轮结束时的数据库状态与预期真值状态比对，既客观衡量决策，又允许对话过程自由变化（同一请求可有不同说法而末态相同）。（未核实）
* [混合权重联合训练](混合权重联合训练.md) - 标量混合权重与 probing 分类器联合训练，使分类器能从多层取信息而不必新增大量参数。（未核实）
* [滑动窗口切片](滑动窗口切片.md) - 用滑动窗口遍历仓库文件，按窗口大小抽取连续的代码行来构建检索库。（未核实）
* [生成前移除示例用例](生成前移除示例用例.md) - 在生成代码解法与测试用例之前，从 context 中移除所有示例输入输出，以免把真实测试用例泄漏给模型，并提高生成用例的多样性与难度。（未核实）
* [用下游测试台评数据](用下游测试台评数据.md) - To evaluate the quality of a training set, the resulting model is scored with a testbed of classification and retrieval…（未核实）
* [用同一个模型生成用例](用同一个模型生成用例.md) - 用生成代码解法的同一个预训练语言模型，通过在 prompt 中给出详细指令来为每个编程问题生成大量测试用例。（未核实）
* [用校验器判功能正确性](用校验器判功能正确性.md) - 为每个任务提供校验器，以程序化方式验证任务执行的功能正确性。（未核实）
* [用统一任务测生产力](用统一任务测生产力.md) - 开发者生产力难以直接度量，因此用统一编程任务的成功率与完成时间作为可精确测量的代理指标。（未核实）
* [用自然语言描述优化问题](用自然语言描述优化问题.md) - Instead of formally defining the optimization problem and deriving the update step with a programmed solver, the optimiz…（未核实）
* [画像写进提示词](画像写进提示词.md) - The profiling module indicates the profiles of the agent roles, which are usually written into the prompt to influence t…（未核实）
* [监督阶段自我批判改稿](监督阶段自我批判改稿.md) - The supervised phase of Constitutional AI samples from an initial model, generates self-critiques and revisions, and the…（未核实）
* [真实 API 响应的作用](真实-API-响应的作用.md) - 真实执行 API 返回的响应是后续模型规划的重要信息。（未核实）
* [社区摘要的分级汇总](社区摘要的分级汇总.md) - Given a question, each community summary is used to generate a partial response, before all partial responses are again…（未核实）
* [离线可复现的完整轨迹](离线可复现的完整轨迹.md) - 为每个网站记录完整快照与交互轨迹，使所有任务都能离线重放，从而支持多种建模与评估方式。（未核实）
* [离线插入省掉 critic](离线插入省掉-critic.md) - Reflection tokens are inserted offline into the original corpus by a trained critic model, which eliminates the need to…（未核实）
* [种子任务池起步](种子任务池起步.md) - The process starts with a small seed set of tasks as the task pool, from which tasks are sampled to prompt the language…（未核实）
* [稳定估计避免溢出](稳定估计避免溢出.md) - 直接按公式计算 pass@ 的估计量会得到极大数值并导致数值不稳定，可用逐项连乘的稳定实现代替。（未核实）
* [稳定蒸馏的两项策略](稳定蒸馏的两项策略.md) - 为稳定并加速蒸馏训练，可采用单步分解来降低方差、采用教师混合采样来缓解 reward hacking。（未核实）
* [答案携带网页引用](答案携带网页引用.md) - 答案携带由模型在浏览网页时抽取的网页片段作为引用，使标注者不必自行做独立调研即可判断答案的事实准确性。（未核实）
* [精确子串去重](精确子串去重.md) - Exact substring matching identifies verbatim strings that are repeated, which allows cases where only part of a training…（未核实）
* [累积分类器逐层扩展](累积分类器逐层扩展.md) - 为定位可预测层，训练一串分类器，每个用标量混合同时关注第 k 层及其之前所有层。（未核实）
* [纯文本交互的少样本设定](纯文本交互的少样本设定.md) - GPT-3 is applied to all tasks without any gradient updates or fine-tuning, with tasks and few-shot demonstrations specif…（未核实）
* [终止条件](终止条件.md) - The optimization process terminates when the LLM is unable to propose new solutions with better optimization scores, or…（未核实）
* [经端口向外发送](经端口向外发送.md) - When the application has something to send out, it sends it out through a port to an adapter, which creates the appropri…（未核实）
* [给上下文即可求解](给上下文即可求解.md) - 在提示里附上自然语言问题与对应 PDDL 的示例作上下文后，模型生成的 PDDL 问题文件可直接被规划器求解。（未核实）
* [网关拆头再转发](网关拆头再转发.md) - At a gateway host the local network interface strips off the local network header and hands the datagram to the internet…（未核实）
* [网页内容三种表示](网页内容三种表示.md) - 网页观测可把内容表示为截图、HTML DOM 树或可访问性树三种形式。（未核实）
* [自举生成与过滤](自举生成与过滤.md) - Random tasks are sampled from the task pool and used to prompt an off-the-shelf LM to generate both new instructions and…（未核实）
* [自动生成测试用例](自动生成测试用例.md) - 自动为任意编程问题生成测试用例，再用这些用例快速校验候选解法。（未核实）
* [自指导微调加检索选API](自指导微调加检索选API.md) - Using self-instruct fine-tuning and retrieval enables LLMs to accurately select from a large, overlapping, and changing…（未核实）
* [自洽三步法](自洽三步法.md) - Self-consistency applies three steps: prompt a language model using chain-of-thought prompting; replace greedy decode in…（未核实）
* [补丁式评估流程](补丁式评估流程.md) - 评估时用 unix 的 patch 程序把生成的补丁应用到代码库，再运行该任务实例关联的单元与系统测试。（未核实）
* [解析依赖任务类型](解析依赖任务类型.md) - Answer parsing is task dependent: for arithmetic reasoning, the first numerical part is parsed as the final answer after…（未核实）
* [训练与推理的丢弃设置](训练与推理的丢弃设置.md) - 训练时用非零丢弃概率让模型见到不同切分，推理时直接使用原始 BPE。（未核实）
* [训练测试按时间切分](训练测试按时间切分.md) - 用同行评审记录训练奖励模型时，训练集与测试集的日期互不重叠，以避免两者之间的知识污染。（未核实）
* [记忆生成检索线索](记忆生成检索线索.md) - MemoRAG 针对每个任务先让记忆模块生成检索线索，这些线索本质上是基于紧凑记忆写出的草稿答案。（未核实）
* [语义相似度分组](语义相似度分组.md) - RAPTOR 的树结构让节点按语义相似度而不只是文本顺序分组，从而兼顾整体主题与细粒度细节。（未核实）
* [读写模型的请求路由](读写模型的请求路由.md) - In CQRS the query model renders what the user sees, a change is routed to the separate command model for processing, and…（未核实）
* [调用 SymPy 解方程](调用-SymPy-解方程.md) - 复杂方程的数值推理题可转成调用 Python 的 ‘SymPy’ 库的程序来求解。（未核实）
* [负分想法直接拒绝](负分想法直接拒绝.md) - AlphaResearch 用奖励模型筛选想法：若奖励模型给出负分，就拒绝该想法并跳过本轮后续动作。（未核实）
* [贪心解码与多数投票](贪心解码与多数投票.md) - 思维链提示用贪心解码采样，但若对多次采样结果取多数最终答案，还能进一步提升效果。（未核实）
* [超过最佳即存记录](超过最佳即存记录.md) - 当执行输出超过此前评分时，AlphaResearch 把（想法，程序，结果）三元组存为最佳记录，直到超过人类最好成绩或达到最大轮数。（未核实）
* [跨层加权求和汇聚](跨层加权求和汇聚.md) - 把编码器各层的激活做加权求和，汇聚成单一的 per-token 表示向量。（未核实）
* [输出优先生成分类实例](输出优先生成分类实例.md) - For classification tasks, the output-first approach first generates the possible class labels, and then conditions the i…（未核实）
* [近似全文去重](近似全文去重.md) - Approximate full document matching uses hash-based techniques to identify pairs of documents with high n-gram overlap.（未核实）
* [迭代三步发现](迭代三步发现.md) - AlphaResearch 循环执行三步发现算法：提出新想法、在双环境中验证、按环境奖励优化提案。（未核实）
* [迭代检索生成](迭代检索生成.md) - RepoCoder 用迭代流水线把模型已生成的补全当作新的检索查询，缩小检索上下文与目标补全之间的差距。（未核实）
* [适配器转换外部事件](适配器转换外部事件.md) - As events arrive from the outside world at a port, a technology-specific adapter converts them into a usable procedure c…（未核实）
* [逐轮用预测重构查询](逐轮用预测重构查询.md) - RepoCoder 在第 k 轮检索生成时用上一轮的模型预测构造新的检索查询，再检索片段并重新构造提示生成新预测。（未核实）
* [逐阶段数据消融](逐阶段数据消融.md) - FineWeb 的构建以实证为主：在流水线的每个阶段都用一系列数据消融实验来测试不同方法。（未核实）
* [递归聚类建树](递归聚类建树.md) - RAPTOR 按向量嵌入递归地对文本块聚类、为每个簇生成文本摘要，自底向上构造一棵树，簇内节点互为兄弟，父节点保存该簇的摘要。（未核实）
* [采样后边缘化解码](采样后边缘化解码.md) - Self-consistency uses a sample-and-marginalize decoding procedure: it samples from the language model’s decoder to gener…（未核实）
* [重复实例过滤](重复实例过滤.md) - Instances that are exactly the same, or those with the same input but different outputs, are filtered out when new insta…（未核实）
* [重置到确定性初始状态](重置到确定性初始状态.md) - 环境以 Docker 交付，并提供脚本把环境重置到确定性的初始状态。（未核实）
* [问题描述部分](问题描述部分.md) - The meta-prompt contains a text description of the optimization problem, including the objective function and solution c…（未核实）
* [问题改写避免是非题](问题改写避免是非题.md) - The questions are reworded to discourage yes/no answers.（未核实）
* [随机取对判定内点](随机取对判定内点.md) - 从所有可能的解法-用例对中随机取一对执行，若能通过则视为假设内点，否则视为离群点。（未核实）
* [静态语料外扩网搜](静态语料外扩网搜.md) - Because retrieval from static and limited corpora can only return sub-optimal documents, large-scale web search is used…（未核实）
* [靠自我解释定位实现错误](靠自我解释定位实现错误.md) - Self-Debugging 让模型通过检查执行结果并自行解释代码来定位实现错误，而不是依赖解释错误与修法的人类反馈。（未核实）
* [预算控制器分档压缩](预算控制器分档压缩.md) - 用预算控制器给原始 prompt 的各部分（指令、示例、问题）分别分配不同压缩率，同时做示例级的粗粒度压缩，以在高压缩率下保持语义完整。（未核实）
* [预算控制器按组件分配](预算控制器按组件分配.md) - 预算控制器在句子或示例级别上，把不同预算（即不同压缩率）分配给 prompt 中的指令、示例、问题等不同组件。（未核实）
