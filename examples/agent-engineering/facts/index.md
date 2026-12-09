# 事实

* [ACI 的定义](ACI-的定义.md) - An agent-computer interface (ACI) is the interface through which an LM interacts with a computer, and it includes the co…（未核实）
* [ACI 的组成组件](ACI-的组成组件.md) - The ACI comprises several principal components, including search/navigation, file viewer, file editor, and context manag…（未核实）
* [AI 流水线有拓扑顺序](AI-流水线有拓扑顺序.md) - AI and ML tasks follow clear standard procedures, for example data processing typically comes first in an AI pipeline an…（未核实）
* [ANN retrieval](ANN-retrieval.md) - Dense retrieval retrieves the relevant documents for a given query using (approximate) nearest neighbor search.（未核实）
* [API-only 模型难以研究](API-only-模型难以研究.md) - For models available only through APIs, no access is granted to the full model weights, which makes them difficult to st…（未核实）
* [API 文档带来零样本泛化](API-文档带来零样本泛化.md) - 让模型通过 API 文档（功能描述、参数、调用代码片段等）学习执行 API，可使模型泛化到训练中未见过的新 API。（未核实）
* [API 调用像工具使用](API-调用像工具使用.md) - 让模型合成 API 调用而非通用程序，更接近工具使用，可在不处理底层实现细节的情况下显著扩展语言模型能力。（未核实）
* [API 调用的参数与幻觉问题](API-调用的参数与幻觉问题.md) - Using tools via API calls is a challenging task even for state-of-the-art LLMs such as GPT-4, largely due to their inabi…（未核实）
* [Advanced RAG](Advanced-RAG.md) - Advanced RAG uses more refined data processing, optimizes the knowledge base indexing, and introduces multiple or iterat…（未核实）
* [BCE objective](BCE-objective.md) - The RL-based objective used by existing preference-learning methods can be optimized exactly with a simple binary cross-…（未核实）
* [BERT 两阶段流程](BERT-两阶段流程.md) - BERT 的常规流程分预训练和微调两阶段：预训练用 MLM（预测被随机 mask 的输入 token）和 NSP（判断两输入句是否相邻）两个自监督任务。（未核实）
* [BLEU 不可靠](BLEU-不可靠.md) - BLEU 分数可能不是功能正确性的可靠指标：功能不等价的程序常比功能等价的程序得到更高的 BLEU。（未核实）
* [BPE 合并表的作用](BPE-合并表的作用.md) - BPE 的合并表规定哪些子词需要合并成更大的子词以及各合并的优先级，从而定义了切分过程。（未核实）
* [BPE 的确定性切分](BPE-的确定性切分.md) - BPE 把每个词切成唯一的子词序列，模型对每个词只能观察到一种切分，因而难以充分利用形态学与构词信息。（未核实）
* [Bag-of-words limit](Bag-of-words-limit.md) - Lexical retrieval treats queries and documents in a bag-of-words manner, which does not take word ordering into consider…（未核实）
* [Big models only](Big-models-only.md) - Models that are effective at self-correction are of very large sizes, and many of them are proprietary and accessible on…（未核实）
* [Brooks 的四个属性](Brooks-的四个属性.md) - Brooks identified four properties of software systems which make building software hard: Complexity, Conformity, Changea…（未核实）
* [CR 框架的定义](CR-框架的定义.md) - 计算理性（CR）把人类决策建模为在内部建构的环境中、在约束下做最优推理与问题求解的过程。（未核实）
* [Capability policies](Capability-policies.md) - Fine-grained security policies attached to individual values restrict data and control flows and express what can and ca…（未核实）
* [Citation trust](Citation-trust.md) - By citing sources, users can verify the accuracy of answers and increase trust in model outputs.（未核实）
* [CoALA framework](CoALA-framework.md) - Cognitive Architectures for Language Agents (CoALA) is a conceptual framework that systematizes diverse methods for LLM-…（未核实）
* [CoT 兼顾推理与计算](CoT-兼顾推理与计算.md) - CoT 让语言模型同时承担推理和计算：既要生成数学表达式，又要在每一步实际执行计算。（未核实）
* [CoT 最易部署](CoT-最易部署.md) - 在不用多次试验、重复生成或复杂策略的前提下，CoT 是部署语言模型 agent 最简单、最便宜也最常见的做法。（未核实）
* [CoT 的非接地性](CoT-的非接地性.md) - 链式推理使用模型自身的内部表示来生成思路，不接地于外部世界，因此难以反应式推理或更新知识。（未核实）
* [CoT 示例输出含推理](CoT-示例输出含推理.md) - chain-of-thought prompting 是 in-context learning 的一种，其示例输出包含思维过程或 rationale，而不只是答案。（未核实）
* [Compute-optimal size](Compute-optimal-size.md) - For a given compute budget, the best performance is not achieved by the largest models but by smaller models trained on…（未核实）
* [Conventional RAG](Conventional-RAG.md) - Conventional RAG consistently retrieves a fixed number of documents for generation regardless of the retrieval necessity…（未核实）
* [Critique-then-revise](Critique-then-revise.md) - Self-correction is typically accomplished by first generating a critique that identifies the shortcomings of the initial…（未核实）
* [DFSDT 与 ReACT 的差别](DFSDT-与-ReACT-的差别.md) - DFSDT 让语言模型评估多条推理路径，并决定回退步骤或沿有希望的分支继续，而 ReACT 只能沿单条路径推进。（未核实）
* [DPO properties](DPO-properties.md) - Direct Preference Optimization (DPO) is stable, performant, and computationally lightweight, eliminating the need for fi…（未核实）
* [Declarative setup](Declarative-setup.md) - Using declarative formats for setup automation minimizes time and cost for new developers joining a project.（未核实）
* [Dense vs others](Dense-vs-others.md) - Dense retrieval models are computationally more efficient than other retrieval approaches but often underperform them, l…（未核实）
* [Dual-encoder](Dual-encoder.md) - Passage retrieval can be practically implemented using dense representations alone, with embeddings learned from a small…（未核实）
* [Ensemble strategy](Ensemble-strategy.md) - Self-consistency is a simple ensemble strategy that improves the reasoning accuracy of large language models.（未核实）
* [FLOP 缩减不等于加速](FLOP-缩减不等于加速.md) - Approximate attention methods reduce compute requirements to linear or near-linear in sequence length, but many of them…（未核实）
* [GCG 通用可迁移攻击](GCG-通用可迁移攻击.md) - Greedy Coordinate Gradient finds universal and transferable prompts by optimizing against multiple smaller open-source L…（未核实）
* [GDPR 的处理者义务](GDPR-的处理者义务.md) - 即使有合法依据，数据处理者也必须告知个人其数据如何被处理，并提供数据访问控制，例如删除数据或更正错误数据的权利。（未核实）
* [Hallucination fix](Hallucination-fix.md) - ReAct overcomes hallucination and error propagation in chain-of-thought reasoning .（未核实）
* [Inconsistent eval](Inconsistent-eval.md) - Synthetic long-context evaluations are used inconsistently across works, reveal merely the retrieval capability, and fai…（未核实）
* [Indiscriminate RAG](Indiscriminate-RAG.md) - Indiscriminately retrieving and incorporating a fixed number of passages, regardless of whether retrieval is necessary o…（未核实）
* [Inference control](Inference-control.md) - Generating reflection tokens makes the LM controllable during the inference phase, enabling it to tailor its behavior to…（未核实）
* [Inverted index](Inverted-index.md) - Sparse vectors can be searched efficiently with an inverted index and are effective in factoid question answering, where…（未核实）
* [Iverson 的好记号特征](Iverson-的好记号特征.md) - Iverson 提出好记号的五项特征，包括易表达性（表达力）、隐藏细节（简洁性）与小词表（经济性）。（未核实）
* [KD 的三个角色](KD-的三个角色.md) - Knowledge distillation plays three key roles in LLMs: primarily enhancing capabilities, offering traditional compression…（未核实）
* [KG 增强 LLM](KG-增强-LLM.md) - Knowledge graphs can enhance LLMs by providing external knowledge for inference and interpretability.（未核实）
* [KG 增强型 LLM](KG-增强型-LLM.md) - KG-enhanced LLMs incorporate KGs during the pre-training and inference phases of LLMs, or for the purpose of enhancing u…（未核实）
* [Knowledge mixing](Knowledge-mixing.md) - RAG combines the parameterized knowledge of LLMs with non-parameterized external knowledge bases.（未核实）
* [LLM 优化的适配性](LLM-优化的适配性.md) - Optimization with LLMs enables quick adaptation to different tasks by changing the problem description in the prompt, an…（未核实）
* [LLM 增强型 KG](LLM-增强型-KG.md) - LLM-augmented KGs leverage LLMs for different KG tasks such as embedding, completion, construction, graph-to-text genera…（未核实）
* [LLM 智能体胜过强化学习之处](LLM-智能体胜过强化学习之处.md) - Compared to reinforcement learning, LLM-based agents possess more comprehensive internal world knowledge, enabling them…（未核实）
* [LLM 生成画像的取舍](LLM-生成画像的取舍.md) - The LLM-generation approach significantly reduces the time and effort required to construct agent profiles, particularly…（未核实）
* [LLM 的固有限制](LLM-的固有限制.md) - 语言模型受两个固有限制：能存进固定权重的信息量，以及用静态计算图和有限上下文能完成的计算。（未核实）
* [LLM 的训练目标](LLM-的训练目标.md) - 语言模型并非为展示理解而构建，其训练目标是生成在给定上下文下对人显得合理的词序列。（未核实）
* [LLM 的黑箱局限](LLM-的黑箱局限.md) - LLMs are black-box models that often fall short of capturing and accessing factual knowledge.（未核实）
* [LLMs as productions](LLMs-as-productions.md) - Large language models have many of the same properties as production systems, and recent efforts to improve their ground…（未核实）
* [LM 是新一类终端用户](LM-是新一类终端用户.md) - LM agents represent a new category of end user, with their own needs and abilities.（未核实）
* [LM 智能体的定义](LM-智能体的定义.md) - An LM acts as an agent when it interacts with an environment by iteratively taking actions and receiving feedback.（未核实）
* [LM 用户模拟的多变性](LM-用户模拟的多变性.md) - 用 LM 模拟用户时，同一场景重跑会产生多样但忠实的对话变化，适合用来测试 agent 的一致性。（未核实）
* [Lexical gap](Lexical-gap.md) - Lexical retrieval methods only retrieve documents that contain the keywords also present within the query.（未核实）
* [Longer is not better](Longer-is-not-better.md) - Training on longer sequences does not always lead to better performance.（未核实）
* [Machine reading drop](Machine-reading-drop.md) - Reducing open-domain QA to machine reading is a reasonable strategy, but a huge performance degradation is often observe…（未核实）
* [Mamba 架构](Mamba-架构.md) - Mamba integrates selective SSMs into a simplified end-to-end neural network architecture without attention or even MLP b…（未核实）
* [Methodology scope](Methodology-scope.md) - The twelve-factor methodology can be applied to apps written in any programming language and using any combination of ba…（未核实）
* [Model size effect](Model-size-effect.md) - Larger model sizes positively correlate with better long-context capabilities.（未核实）
* [NIAH is superficial](NIAH-is-superficial.md) - The simple retrieval-based needle-in-a-haystack test is indicative of only a superficial form of long-context understand…（未核实）
* [NIAH test](NIAH-test.md) - The needle-in-a-haystack (NIAH) test examines the ability to retrieve a piece of information from long distractor texts…（未核实）
* [Narrow IR settings](Narrow-IR-settings.md) - Neural IR models have often been studied in homogeneous and narrow settings, which has considerably limited insights int…（未核实）
* [One-stage optimum](One-stage-optimum.md) - The constrained reward maximization problem of RLHF can be optimized exactly with a single stage of policy training, ess…（未核实）
* [Open-sourcing data](Open-sourcing-data.md) - Training only on publicly available data makes a model compatible with open-sourcing.（未核实）
* [OpenHands 三组件](OpenHands-三组件.md) - OpenHands 由三个主要组件构成：可插拔的 agent 抽象、记录动作与观测历史的事件流、把动作执行为观测的运行时。（未核实）
* [OpenRAIL-M 许可条款](OpenRAIL-M-许可条款.md) - OpenRAIL-M 许可允许免版税地访问、使用与分发模型，同时在指定的关键场景中附加使用限制。（未核实）
* [PDDL 当作翻译任务](PDDL-当作翻译任务.md) - 把 PDDL 视为与英语不同的另一种语言后，把规划提示改写成 PDDL 实质是机器翻译任务，而这正是语言模型擅长的。（未核实）
* [PDDL 规划器可用](PDDL-规划器可用.md) - 存在大量实现高效搜索算法的符号规划器，可求解用 PDDL 形式化的规划问题。（未核实）
* [PROV-O encoding](PROV-O-encoding.md) - PROV-O expresses the PROV Data Model using the OWL2 Web Ontology Language.（未核实）
* [PROV-O namespace](PROV-O-namespace.md) - All PROV-O terms are in the namespace http://www.w3.org/ns/prov#.（未核实）
* [PROV-O to RDF](PROV-O-to-RDF.md) - PROV-O is an OWL2 ontology that allows the mapping of the PROV data model to RDF.（未核实）
* [Parametric leakage](Parametric-leakage.md) - Synthetic input reduces reliance on parametric knowledge, which interferes with the utilization of long-context input in…（未核实）
* [Path sampling](Path-sampling.md) - Diverse reasoning paths can be simulated in a language model by sampling from its decoder.（未核实）
* [PoT 与公式生成之别](PoT-与公式生成之别.md) - PoT 与直接生成方程的区别在于：把方程拆成多步思维过程，并给变量绑定语义以让模型落到语言上。（未核实）
* [Production systems](Production-systems.md) - Production systems generate a set of outcomes by iteratively applying rules.（未核实）
* [Prompt defenses](Prompt-defenses.md) - Current defenses often rely on training or prompting models to adhere to security policies.（未核实）
* [Prompt injection](Prompt-injection.md) - In prompt injection attacks, adversaries insert malicious instructions into the LLM’s context, aiming to exfiltrate data…（未核实）
* [Protective layer](Protective-layer.md) - CaMeL is a robust defense that creates a protective system layer around the LLM, securing it even when underlying models…（未核实）
* [Provenance classes](Provenance-classes.md) - PROV-O provides a set of classes, properties, and restrictions that can be used to represent and interchange provenance…（未核实）
* [QFS方法难扩展](QFS方法难扩展.md) - Prior query-focused summarization methods fail to scale to the quantities of text indexed by typical RAG systems.（未核实）
* [RAG definition](RAG-definition.md) - Retrieval-Augmented Generation (RAG) refers to the retrieval of relevant information from external knowledge bases befor…（未核实）
* [RAG reduces errors](RAG-reduces-errors.md) - Retrieval-Augmented Generation (RAG) augments LMs with retrieval of relevant knowledge and decreases factual inaccuracie…（未核实）
* [RAG 依赖检索质量](RAG-依赖检索质量.md) - RAG 的效果取决于所检索文档的相关性与准确性，检索质量差会引入无关信息并可能误导生成。（未核实）
* [RAG 充当长期记忆](RAG-充当长期记忆.md) - Retrieval-augmented generation has become the de facto solution for long-term memory in LLMs, letting users present new…（未核实）
* [RAG 提供新知识](RAG-提供新知识.md) - 检索增强生成让语言模型获得事实性与最新的知识，并有助于消除幻觉。（未核实）
* [RAG 收益的代价](RAG-收益的代价.md) - The improved task performance of retrieval-augmented approaches often comes at the expense of runtime efficiency, robust…（未核实）
* [RAG 用检索降低幻觉](RAG-用检索降低幻觉.md) - RAG systems pair a retrieval module with an LLM-based generation module and supply the LLM with knowledge from a referen…（未核实）
* [RAG 的三部分基础](RAG-的三部分基础.md) - RAG 框架的基础可拆成三部分：检索、生成与增强技术。（未核实）
* [RAG 的两种记忆](RAG-的两种记忆.md) - RAG uses a pre-trained seq2seq model as parametric memory and a dense vector index of Wikipedia as non-parametric memory…（未核实）
* [RAG 省成本](RAG-省成本.md) - 检索增强生成让语言模型只关注从长输入中检索出的相关部分，从而更省成本地完成任务。（未核实）
* [RAG 融入模型的三阶段](RAG-融入模型的三阶段.md) - RAG 与模型的结合主要发生在三处：预训练、微调与推理。（未核实）
* [RAG假设答案局域可得](RAG假设答案局域可得.md) - RAG is designed for situations where these answers are contained locally within regions of text whose retrieval provides…（未核实）
* [RLHF pipeline](RLHF-pipeline.md) - RLHF is a complex and often unstable procedure that first fits a reward model reflecting the human preferences, then fin…（未核实）
* [Re-ranking stage](Re-ranking-stage.md) - Re-ranking involves re-ranking documents from the output of a first-stage retrieval system.（未核实）
* [ReAct 与 CoT 互补](ReAct-与-CoT-互补.md) - 把 ReAct 与 CoT 结合，可让推理同时利用模型内部知识与外部获取的信息。（未核实）
* [Reflexion 的记忆与自省](Reflexion-的记忆与自省.md) - Reflexion endows an agent with dynamic memory and self-reflection capabilities to enhance its existing reasoning trace a…（未核实）
* [Requires CoT](Requires-CoT.md) - The self-consistency ensemble method improves reasoning accuracy when combined with chain of thought prompting.（未核实）
* [SSM 在离散数据上较弱](SSM-在离散数据上较弱.md) - SSMs have been less effective at modeling discrete and information-dense data such as text.（未核实）
* [SSM 的两种计算形式](SSM-的两种计算形式.md) - Structured state space models can be computed as either a recurrence or a convolution, with linear or near-linear scalin…（未核实）
* [Scaling behaviors](Scaling-behaviors.md) - Two behaviors emerge as context size scales across models: increased reliance on parametric knowledge and an increased t…（未核实）
* [Selective-Context 缺陷](Selective-Context-缺陷.md) - Selective-Context 用小模型算自信息来删低信息内容，但忽略了被压缩内容之间的相互依赖，也忽略了目标 LLM 与压缩所用小模型之间的对应关系。（未核实）
* [Self-Debugging 单轮三步](Self-Debugging-单轮三步.md) - 一轮 Self-Debugging 由三步组成：生成、解释、反馈。（未核实）
* [Self-Instruct 是什么](Self-Instruct-是什么.md) - Self-Instruct is a semi-automated process for instruction-tuning a pretrained LM using instructional signals from the mo…（未核实）
* [Self-correction](Self-correction.md) - Self-correction boosts the reasoning performance of large language models, where LLMs refine their solutions using self-…（未核实）
* [Sparse baselines](Sparse-baselines.md) - Traditional sparse vector space models such as TF-IDF or BM25 are the de facto method for passage retrieval in open-doma…（未核实）
* [Sparse vectors](Sparse-vectors.md) - TF-IDF or BM25 can be viewed as representing the question and text as high-dimensional, sparse vectors with weighting.（未核实）
* [String/text analogy](String-text-analogy.md) - Productions indicate possible ways to modify strings, while LLMs define a distribution over changes or additions to text…（未核实）
* [System 1 的定义](System-1-的定义.md) - In standard LLMs, System 1 is the application of the Transformer to directly produce a response given an input, without…（未核实）
* [System 2 的定义](System-2-的定义.md) - System 2 is any approach which generates intermediate tokens, including methods that perform search, or prompt multiple…（未核实）
* [TTL 自我销毁时限](TTL-自我销毁时限.md) - The Time to Live is set by the sender and reduced at each point along the route where the datagram is processed; if it r…（未核实）
* [Three RAG paradigms](Three-RAG-paradigms.md) - RAG development is summarized into three paradigms: Naive RAG, Advanced RAG, and Modular RAG.（未核实）
* [ToT 的思维树结构](ToT-的思维树结构.md) - ToT 主动维护一棵思维树，其中每个思维都是一段连贯的语言序列，作为求解问题的中间步骤。（未核实）
* [ToolEval 的两个指标](ToolEval-的两个指标.md) - 工具使用评估可用两个指标：pass rate 衡量在有限预算内成功执行指令的能力，win rate 比较两条解路径的质量与有用性。（未核实）
* [Toolformer 的 API 标签](Toolformer-的-API-标签.md) - Toolformer introduces external API tags within text sequences, facilitating the ability of LLMs to access external tools…（未核实）
* [Toolformer 的工具决策](Toolformer-的工具决策.md) - Toolformer is trained to decide which APIs to call, when to call them, what arguments to pass, and how to best incorpora…（未核实）
* [Transfer gap](Transfer-gap.md) - The in-domain performance of a model does not correlate with its generalization capabilities.（未核实）
* [Transformer 的二次开销](Transformer-的二次开销.md) - Language models implemented with Transformers require memory and compute that increases quadratically in sequence length…（未核实）
* [Transformer 长序列扩展差](Transformer-长序列扩展差.md) - Language models are generally implemented with Transformers, which scale poorly to long sequences (e.g., since self-atte…（未核实）
* [VLM 智能体的失败模式](VLM-智能体的失败模式.md) - 基于 VLM 的智能体难以在截图上定位精确坐标、容易重复同一动作、无法处理意外弹窗的干扰，且对基本 GUI 交互与应用特性了解有限。（未核实）
* [affordance 与感知之分](affordance-与感知之分.md) - Norman 通过区分 affordance 与感知到的 affordance 来应对感知与实际可能性不一致的问题。（未核实）
* [agent 的输入与输出](agent-的输入与输出.md) - 给定自然语言意图作为任务，agent 依据该意图、当前观测、动作历史与观测历史发出动作。（未核实）
* [agent 评测即 POMDP](agent-评测即-POMDP.md) - LLM-as-Agent 的交互式评测可视为一个部分可观测马尔可夫决策过程，包含状态空间、动作空间、转移函数、奖励函数、任务指令空间和观测空间。（未核实）
* [best-of-N 的定义](best-of-N-的定义.md) - best-of-N 采样从基础语言模型并行采样 N 个输出，再按学习到的验证器或奖励模型打分选出最高分者。（未核实）
* [coreset 难扩展](coreset-难扩展.md) - Coreset selection algorithms aim to select data subsets that lead to the same performance as training on the entire data…（未核实）
* [data recipe 定义](data-recipe-定义.md) - data recipe 是把不同来源的处理后数据按设定好的配比与处理流水线混合而成的数据组合。（未核实）
* [domain 文件内容](domain-文件内容.md) - PDDL 的 domain 文件包含定义状态空间的谓词，以及带前置条件和效果的动作。（未核实）
* [few-shot 免参数更新](few-shot-免参数更新.md) - Few-shot evaluation needs neither large-scale task-specific data collection nor model parameter updating.（未核实）
* [gisting 的元学习方式](gisting-的元学习方式.md) - gisting 不在每个任务上用梯度下降学前缀，而是用元学习直接从提示零样本预测 gist 前缀，从而泛化到未见指令且无需额外训练。（未核实）
* [infilling 模型适合补全中段](infilling-模型适合补全中段.md) - 用 infilling 目标训练的代码模型适合在 IDE 里补全文件中间位置的代码。（未核实）
* [open-access 的定义](open-access-的定义.md) - “open-access”指权重公开的模型，权重公开之外的开源程度仍因项目而异。（未核实）
* [thought 不改变外部环境](thought-不改变外部环境.md) - 语言空间中的 thought 不改变外部环境，因此没有观测反馈，其作用是推理当前上下文并把信息写回上下文以支持后续推理或行动。（未核实）
* [token 剪枝需要改模型](token-剪枝需要改模型.md) - token 剪枝与 token 合并类方法依赖对模型微调，或依赖推理过程中的中间结果，因此难用于黑盒模型。（未核实）
* [token 级串行决策受限](token-级串行决策受限.md) - Language models decide at inference token by token from left to right, so they can fall short on tasks that require expl…（未核实）
* [top-K 边缘化](top-K-边缘化.md) - RAG marginalizes the latent documents with a top-K approximation, either on a per-output basis or on a per-token basis.（未核实）
* [三档策略对应](三档策略对应.md) - 复杂查询用迭代式增强、较简单查询用单步检索、最直接的问题可直接不检索，自适应框架在两者之间取得折中。（未核实）
* [上下文对 LM 有固定成本](上下文对-LM-有固定成本.md) - Humans can flexibly ignore unnecessary information, whereas all content has a fixed cost in memory and computation for L…（未核实）
* [上下文窗口的限制](上下文窗口的限制.md) - Large language models are constrained by limited context windows, hindering their utility in tasks like extended convers…（未核实）
* [上下文蒸馏无需外部数据](上下文蒸馏无需外部数据.md) - 上下文蒸馏的 KL 目标可用合成采样数据上的微调来近似，因此不需要任何外部数据。（未核实）
* [上下文越长性能越降](上下文越长性能越降.md) - Performance substantially decreases as the input context grows longer, even for explicitly long-context models.（未核实）
* [上层起搜与尺度分离](上层起搜与尺度分离.md) - Starting the search from the upper layer and exploiting the scale separation allows a logarithmic complexity scaling.（未核实）
* [不限定修改范围](不限定修改范围.md) - 与把修改范围限制在单个函数或类、或给填空式提示的设定不同，仓库级任务不提供这类显式指引。（未核实）
* [与事件模式契合](与事件模式契合.md) - CQRS fits event-based programming models: CQRS systems are commonly split into separate services communicating with Even…（未核实）
* [与复杂度理论无关](与复杂度理论无关.md) - The type of complexity that makes systems hard to understand has nothing to do with complexity theory, the branch of com…（未核实）
* [丢弃概率的两个端点](丢弃概率的两个端点.md) - 丢弃概率为 0 时切分等同于标准 BPE，为 1 时切分把词拆成单个字符，中间取值控制切分粒度。（未核实）
* [两大基本功能](两大基本功能.md) - The internet protocol implements two basic functions: addressing and fragmentation.（未核实）
* [两条挑战对应两条赛道](两条挑战对应两条赛道.md) - Two key challenges arise when assembling large training datasets: what data sources to train on, and how to filter a giv…（未核实）
* [两种 RAG 表述](两种-RAG-表述.md) - Two RAG formulations exist: one conditions on the same retrieved passages across the whole generated sequence, and the o…（未核实）
* [两种边缘化粒度](两种边缘化粒度.md) - RAG-Sequence uses the same document to predict each target token, whereas RAG-Token can predict each target token based…（未核实）
* [两类自适应方法的不足](两类自适应方法的不足.md) - 按查询中实体频率判断的自适应方法过于简单，不能处理多跳查询；按模型输出终止多步求解的方法又过于复杂。（未核实）
* [两级记忆划分](两级记忆划分.md) - MemGPT 把记忆分为两级：主上下文（类比主存/物理内存/RAM）与外部上下文（类比磁盘存储）。（未核实）
* [中间位置信息利用差](中间位置信息利用差.md) - Language model performance is often highest when relevant information occurs at the beginning or end of the input contex…（未核实）
* [中间步骤训练数据密集](中间步骤训练数据密集.md) - 训练或微调模型生成中间步骤的做法需要大量专家标注步骤的训练样本。（未核实）
* [中间状态外置到缓冲](中间状态外置到缓冲.md) - 模型可把计算的中间状态存进 scratch 缓冲并通过注意力回读，从而不必把全部中间状态存在激活里。（未核实）
* [中间阶段缺反馈](中间阶段缺反馈.md) - The current issue with evaluating agentic systems stems from the lack of feedback during the intermediate task-solving s…（未核实）
* [为 LM 定制的界面更好](为-LM-定制的界面更好.md) - ACIs tailored specifically for LMs outperform existing user interfaces designed for human users, such as the Linux shell…（未核实）
* [为单项任务定制会失泛化](为单项任务定制会失泛化.md) - Introducing mechanisms designed specifically for the individual tasks in a benchmark dataset leads to a lack of real-wor…（未核实）
* [主流检索流程](主流检索流程.md) - 多数模型的检索组件仍依赖标准做法：把语料切块，再用基于 BERT 的检索器编码。（未核实）
* [主谓一致敏感性](主谓一致敏感性.md) - BERT 做 MLM 填空时会把主谓一致纳入考虑，即使句子本身无意义、或主语与动词之间夹着干扰从句。（未核实）
* [乱序事件处理](乱序事件处理.md) - The same replay technique can handle events received in the wrong sequence, a common problem for systems that communicat…（未核实）
* [事件对象发起变更](事件对象发起变更.md) - Event sourcing guarantees that all changes to the domain objects are initiated by the event objects.（未核实）
* [事件对象的存储顺序](事件对象的存储顺序.md) - The fundamental idea of event sourcing is to capture every change to the state of an application in an event object, and…（未核实）
* [事件日志重建与调整状态](事件日志重建与调整状态.md) - The event log can be used to reconstruct past states and as a foundation to automatically adjust the state to cope with…（未核实）
* [事件流即动作观测时序集合](事件流即动作观测时序集合.md) - 事件流是按时间顺序记录的历史动作与观测集合，其中包含 agent 自身动作与用户交互（如指令、反馈）。（未核实）
* [人工指令数据贵且窄](人工指令数据贵且窄.md) - Collecting instruction data is costly and often suffers limited diversity, given that most human generations tend to be…（未核实）
* [人工指令标注的难点](人工指令标注的难点.md) - Annotating large-scale instruction data can be challenging for humans because it requires creativity to come up with nov…（未核实）
* [仅 API 访问时无法改参数](仅-API-访问时无法改参数.md) - 改参数类的量化、压缩加速手段不再适用。（未核实）
* [仅凭文档适配新 API](仅凭文档适配新-API.md) - 模型对未见过 API 的泛化只需提供该 API 的文档即可完成适配。（未核实）
* [仅扩规模不足以推理](仅扩规模不足以推理.md) - 仅扩大语言模型规模不足以保证在算术、常识和符号推理这类困难任务上取得高性能。（未核实）
* [仓库内代码相互依赖](仓库内代码相互依赖.md) - 仓库内的代码文件常有相互依赖，包括共享工具、配置和模块化带来的跨 API 调用。（未核实）
* [仓库级任务需跨文件理解](仓库级任务需跨文件理解.md) - 特性新增、程序修复、测试生成这类软件工程任务，需要同时理解文件内信息（动辄数千行代码）和跨文件的仓库级依赖。（未核实）
* [仓库级编辑作为统一平台](仓库级编辑作为统一平台.md) - 仓库级代码编辑任务可作为统一的比较平台，用于比较检索方法、长上下文模型与能在代码上推理行动的智能体。（未核实）
* [仓库级评测的双重作用](仓库级评测的双重作用.md) - Moving from file-based to repository-level code completion offers a more realistic representation of practical coding sc…（未核实）
* [代码任务可自动验证](代码任务可自动验证.md) - Coding tasks pose challenging problems to language models, and generated solutions can be easily verified by running uni…（未核实）
* [代码填空任务定义](代码填空任务定义.md) - 代码填空（code infilling）是在给定上下文的情况下预测程序中缺失部分的任务。（未核实）
* [代码数据人工标注昂贵](代码数据人工标注昂贵.md) - 为编码任务收集人工监督数据或做人类反馈训练代价很高，因为需要专业开发者参与。（未核实）
* [代码数据重复伤性能](代码数据重复伤性能.md) - Duplicate examples in code datasets cause worsened performance on code understanding tasks.（未核实）
* [代码补全的定义](代码补全的定义.md) - Code completion aids programmers in writing code more efficiently by predicting and automatically completing the next li…（未核实）
* [代码训练提升 agent](代码训练提升-agent.md) - 引入代码训练，以及用高质量数据（如 GPT-4 生成的数据）做对齐训练，都有助于提升语言模型的 agent 表现。（未核实）
* [以 thought 为搜索单元](以-thought-为搜索单元.md) - Tree of Thoughts generalizes chain-of-thought prompting into exploration over coherent units of text (“thoughts”) that s…（未核实）
* [以编程语言为动作空间](以编程语言为动作空间.md) - 动作空间建立在编程语言之上：它足够强大灵活，可用不同形式的工具（Python 函数、REST API 等）完成任意任务，同时可靠且易于维护。（未核实）
* [任务写成高层意图](任务写成高层意图.md) - 每个任务都写成一句高层自然语言意图，模拟人类实际使用的抽象语言方式。（未核实）
* [优化出的提示可迁移](优化出的提示可迁移.md) - OPRO-optimized prompts transfer to other benchmarks of the same domain and deliver notable performance gain.（未核实）
* [传统 RAG 弱于非 QA](传统-RAG-弱于非-QA.md) - 政府报告摘要这类非问答任务对传统 RAG 方法不利，传统 RAG 在这类任务上表现吃力。（未核实）
* [传统 few-shot 推理弱](传统-few-shot-推理弱.md) - 传统 few-shot prompting 在需要推理能力的任务上表现差，且随语言模型规模增大往往没有显著提升。（未核实）
* [传达信息的构成](传达信息的构成.md) - 可视化最可能传达的信息既包括显式展示的知识，也包括可推断出的理解，如洞见、模式与变量间关系。（未核实）
* [低困惑度 token 可删](低困惑度-token-可删.md) - 低困惑度 token 对语言模型整体熵增贡献较小，删掉它们对模型理解上下文的影响也相对小。（未核实）
* [低成本且丰富的评测](低成本且丰富的评测.md) - Agent-as-a-Judge allows agentic systems a fair and rich evaluation without the traditional costs associated with human i…（未核实）
* [低秩更新训练方式](低秩更新训练方式.md) - LoRA trains every dense layer of a neural network indirectly, by injecting and optimizing rank decomposition matrices of…（未核实）
* [低门槛与严重后果](低门槛与严重后果.md) - Indirect prompt injection attacks need low technical requirements to carry out yet can cause significant consequences, s…（未核实）
* [候选多则上下文变长](候选多则上下文变长.md) - In the end-to-end pipeline setting, the system may encounter a large set of potential snippets for retrieval, resulting…（未核实）
* [元数据支持零样本使用](元数据支持零样本使用.md) - 丰富的 API 元数据可让语言模型理解并有效使用 API，即使在零样本条件下。（未核实）
* [免人工标注的指标集](免人工标注的指标集.md) - RAGAs offers a suite of metrics that evaluate these dimensions of a RAG pipeline without relying on ground truth human a…（未核实）
* [全局问题属于QFS](全局问题属于QFS.md) - Answering global questions directed at an entire text corpus is inherently a query-focused summarization (QFS) task, rat…（未核实）
* [共享库或独立库](共享库或独立库.md) - The two models may share the same database, in which case the database acts as communication between them, or use separa…（未核实）
* [共用模型的代价](共用模型的代价.md) - In more complicated domains, having the same conceptual model for commands and queries leads to a more complex model tha…（未核实）
* [共识集定义](共识集定义.md) - 一组互相之间通过相同测试用例的解法构成一个共识集，说明它们功能相同但实现可以不同。（未核实）
* [兼容常见采样算法](兼容常见采样算法.md) - Self-consistency is compatible with most existing sampling algorithms, including temperature sampling, top-k sampling, a…（未核实）
* [内部代码不泄漏到外部](内部代码不泄漏到外部.md) - The rule to obey is that code pertaining to the inside part of the application should not leak into the outside part.（未核实）
* [冻结权重加低秩分解](冻结权重加低秩分解.md) - LoRA freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Tran…（未核实）
* [函数调用的三项能力](函数调用的三项能力.md) - 借助函数调用，语言模型 agent 可以读写外部数据源、修改自身的上下文，并自行决定何时向用户返回回复。（未核实）
* [分块提升检索精度](分块提升检索精度.md) - By breaking down a large external text corpus into smaller, more manageable segments, chunking significantly enhances th…（未核实）
* [分类任务的判定](分类任务的判定.md) - Tasks that have a small limited output label space are regarded as classification tasks.（未核实）
* [分辨率与历史的权衡](分辨率与历史的权衡.md) - 提供更高分辨率与更多轨迹历史能把性能提升到甚至翻倍，但需要更长的上下文与更高效的建模。（未核实）
* [前向 KL 在开放生成上的问题](前向-KL-在开放生成上的问题.md) - 标准知识蒸馏最小化前向 KL，会迫使容量不足的学生模型给教师的空区域分配过高概率，从而在自由生成时产生极不可能的样本。（未核实）
* [前向与反向 KL 的对比](前向与反向-KL-的对比.md) - 前向 KL 会把大量概率质量放到教师的零概率区域、在实践上对应生成低质文本，而反向 KL 聚焦教师的主要众数，利于保证生成的正确性与忠实性。（未核实）
* [前向传播固定算力](前向传播固定算力.md) - 给定固定层数与固定计算时间，Transformer 在产生输出前无法按问题难度调整所花算力。（未核实）
* [前缀即任务](前缀即任务.md) - 把任务表述为一个前缀并让模型续写该前缀，就能把语言模型用于几乎任何文本任务。（未核实）
* [功能正确性评估更可靠](功能正确性评估更可靠.md) - 按功能正确性评估比比对动作序列的文本表层形式更可靠，并能容纳多条达成同一目标的合法路径。（未核实）
* [功能能力弱于语言能力](功能能力弱于语言能力.md) - 语言模型的语言能力很强，但功能能力（知道该说什么）远没有那么好。（未核实）
* [单一环境基准不足](单一环境基准不足.md) - 多数 agent 基准只关注单一环境，因而无法全面反映模型在多种应用场景下的表现。（未核实）
* [单任务内重复改上下文](单任务内重复改上下文.md) - MemGPT’s design allows for repeated context modifications during a single task, allowing the agent to more effectively u…（未核实）
* [单文件基准失真](单文件基准失真.md) - Evaluation datasets and benchmarks that focus on completion tasks within the scope of a single file fail to reflect real…（未核实）
* [单步检索难覆盖复杂查询](单步检索难覆盖复杂查询.md) - 单步检索-生成策略对需要多步推理的复杂查询不够充分。（未核实）
* [单步生成质量与方差](单步生成质量与方差.md) - 单步生成质量对训练方差很关键，因为靠前 token 的误差会沿整句累积。（未核实）
* [单环境基准的覆盖局限](单环境基准的覆盖局限.md) - Most benchmarks for agents focus on single environments, limiting their capability to provide a comprehensive overview o…（未核实）
* [卷积与递归的取舍](卷积与递归的取舍.md) - Making SSM parameters input-dependent prevents the use of efficient convolutions, so a hardware-aware parallel algorithm…（未核实）
* [原始查询未必最优](原始查询未必最优.md) - The original query is not always optimal for retrieval by the LLM, especially in the real world.（未核实）
* [去重不损困惑度](去重不损困惑度.md) - Deduplicating training data does not hurt perplexity: models trained on deduplicated datasets have no worse perplexity c…（未核实）
* [去重的设计选择](去重的设计选择.md) - 去重看似只是删除重复文本，实际需要决定在行、段落还是文档级去重，以及用模糊匹配还是精确匹配。（未核实）
* [参数化记忆导致事实错误](参数化记忆导致事实错误.md) - 仅依赖参数化记忆的 LLM 仍会生成与事实不符的答案。（未核实）
* [参数化记忆的局限](参数化记忆的局限.md) - Parametric language models cannot easily expand or revise their memory, cannot straightforwardly provide insight into th…（未核实）
* [参数高效微调的残留问题](参数高效微调的残留问题.md) - 前缀/提示微调、适配器等参数高效方法仍需为每个任务保存一部分模型权重，且每个任务都要收集对应的输入输出数据。（未核实）
* [反向 KL 的众数寻求](反向-KL-的众数寻求.md) - 最小化反向 KL 会导致众数寻求行为：学生给教师的大众数高概率而忽略小众数。（未核实）
* [反向 KL 聚焦主众数](反向-KL-聚焦主众数.md) - 最小化反向 KL 使学生模型追寻教师分布的主要众数并压低教师空区域的概率，从而避免学到过多长尾变体，聚焦生成内容的正确性。（未核实）
* [受限环境的局限](受限环境的局限.md) - 已有可执行环境简化了人机交互的观测与动作空间，并把任务范围限制在特定应用或领域，因此训练出的智能体无法覆盖跨应用的复杂任务。（未核实）
* [受限访问阻碍研究](受限访问阻碍研究.md) - Restricted access to large language models limits researchers' ability to study how and why these models work.（未核实）
* [变更记录为事件序列](变更记录为事件序列.md) - Event sourcing captures all changes to an application state as a sequence of events.（未核实）
* [句法未编码于注意力](句法未编码于注意力.md) - 句法结构似乎并未直接编码在 BERT 的自注意力权重中。（未核实）
* [只看最终解决率的缺陷](只看最终解决率的缺陷.md) - An evaluation method that relies solely on the final resolve rate for long-term automated repair tasks does not effectiv…（未核实）
* [可供性依赖感知](可供性依赖感知.md) - 可供性依赖行动者的感知：未被感知到的可供性无法影响行动。（未核实）
* [可供性是系统属性](可供性是系统属性.md) - Gibson 把可供性描述为行动者与环境交互产生的系统属性，既非纯客观也非纯主观。（未核实）
* [可供性连接设计与误解](可供性连接设计与误解.md) - 可视化的认知可供性可把设计选择与可能被误解的信息联系起来，帮助设计者做出更符合意图的可视化。（未核实）
* [可控生成 vs 偏好对齐](可控生成-vs-偏好对齐.md) - Reflection tokens enable controllable generation at inference, while RLHF focuses on human preference alignment during t…（未核实）
* [可视化记号的定义](可视化记号的定义.md) - 可视化记号是用于编写完整可视化流水线规格的符号重复模式，覆盖从数据变换到视觉映射。（未核实）
* [可适配性带来注入风险](可适配性带来注入风险.md) - The property that makes LLMs adaptable to even unseen tasks might also make them susceptible to targeted adversarial pro…（未核实）
* [可靠性与上下文限制](可靠性与上下文限制.md) - GPT-4 is not fully reliable, can hallucinate, has a limited context window, and does not learn from experience, so care…（未核实）
* [可预测的规模扩展](可预测的规模扩展.md) - Infrastructure and optimization methods that behave predictably across a wide range of scales let expected performance o…（未核实）
* [合成数据训练新趋势](合成数据训练新趋势.md) - 用已有语言模型合成数据来训练新一代语言模型，是一种正在兴起的做法。（未核实）
* [合理使用与生成内容](合理使用与生成内容.md) - 模型生成与训练数据中任何受版权保护内容都不相似的新内容时，最可能被认定为合理使用。（未核实）
* [合规问题并入生命周期](合规问题并入生命周期.md) - Product teams were more likely to answer questions about legal and ethical considerations if they were integrated into s…（未核实）
* [同一纠缠错误](同一纠缠错误.md) - Both the user-side and the server-side problems are caused by the same error in design and programming: the entanglement…（未核实）
* [否定与畸形输入](否定与畸形输入.md) - BERT 并不“理解”否定，且对畸形输入不敏感，其预测不随词序打乱、句子截断、主宾语删除而改变。（未核实）
* [启发式专家分析的负担](启发式专家分析的负担.md) - 基于可用性启发式的专家分析类似对文本的结构化细读，能揭示设计缺陷，但要求专家同时权衡复杂系统的许多方面。（未核实）
* [启发式排序选样本](启发式排序选样本.md) - 部署中无法或不便逐个完整评估样本，因此可用启发式排序在候选里挑出较可能正确的代码样本。（未核实）
* [启发式方法的主观性](启发式方法的主观性.md) - 基于启发式的可用性评估需要相当的专业技能，并且可能相当主观。（未核实）
* [命题的定义](命题的定义.md) - Propositions are atomic expressions within text, each encapsulating a distinct factoid and presented in a concise, self-…（未核实）
* [垂直领域靠蒸馏补齐](垂直领域靠蒸馏补齐.md) - In vertical domains like healthcare, law, or science, where accuracy and context-specific knowledge are paramount, knowl…（未核实）
* [基准设计的两难](基准设计的两难.md) - 好基准要难到能难住现有模型，同时模型预测又要容易验证。（未核实）
* [基准设计的权衡](基准设计的权衡.md) - A good benchmark requires tasks challenging enough to stump existing models while model predictions are also easy to ver…（未核实）
* [基准题目质量问题](基准题目质量问题.md) - 已有软件工程基准中存在题目描述不清、具误导性，甚至描述里直接包含标准答案补丁的问题。（未核实）
* [复杂任务需多模型协同](复杂任务需多模型协同.md) - Some complex tasks are usually composed of multiple sub-tasks, and thus require the scheduling and cooperation of multip…（未核实）
* [复杂度是主要困难](复杂度是主要困难.md) - Complexity is the single major difficulty in the successful development of large-scale software systems.（未核实）
* [复杂度是问题根源](复杂度是问题根源.md) - Complexity is the root cause of the vast majority of problems with software today; unreliability, late delivery, lack of…（未核实）
* [复杂度的界定](复杂度的界定.md) - The type of complexity at issue is that which makes large systems hard to understand.（未核实）
* [外部 affordance](外部-affordance.md) - 外部 affordance 指某个行动者在环境中物理上可行的动作，人无法直接观察它。（未核实）
* [多 affordance 选择缺口](多-affordance-选择缺口.md) - 传统理论把 affordance 与行动者的内部目标及决策过程（如效用与置信度评估）割裂，因此无法解释面对多个 affordance 时人如何选择。（未核实）
* [多层嵌套子集结构](多层嵌套子集结构.md) - Hierarchical NSW incrementally builds a multi-layer structure of proximity graphs, each layer covering a nested subset o…（未核实）
* [多工具交错的需求](多工具交错的需求.md) - 真实场景常需要多个工具交错、多轮执行才能解决复杂任务，仅涉及单一工具的指令不足以覆盖。（未核实）
* [多推理路径汇聚同一答案](多推理路径汇聚同一答案.md) - Complex reasoning tasks typically admit multiple reasoning paths that reach a correct answer.（未核实）
* [多模态模拟器偏离实用场景](多模态模拟器偏离实用场景.md) - Multi-modal simulators used for embodied agents, despite their complexity, do not accurately reflect the practical use-c…（未核实）
* [多模态模拟器错配](多模态模拟器错配.md) - 多模态模拟器尽管复杂，却不能准确反映语言模型的实际使用场景，且多模态形式妨碍对现有纯文本模型做评测。（未核实）
* [多模态进展共同基础](多模态进展共同基础.md) - Recent multimodal advances rest on a common foundation: large datasets containing paired image-text examples.（未核实）
* [多次采样更易得到正确代码](多次采样更易得到正确代码.md) - 从模型多次采样程序时，正确代码被预测出来的可能性显著更高。（未核实）
* [多步检索仍不足](多步检索仍不足.md) - Even perfectly executed multi-step RAG is still often insufficient for many scenarios of knowledge integration.（未核实）
* [多步检索对简单查询低效](多步检索对简单查询低效.md) - 多步迭代检索虽强，但对简单查询效率很低，因为它需要多次访问 LLM 与检索器。（未核实）
* [多轮动作交互](多轮动作交互.md) - agent 式方法每次求解包含多轮，每轮执行一个动作，后续轮次取决于先前的动作与环境反馈。（未核实）
* [大规模语料质量偏低](大规模语料质量偏低.md) - Because manual review and curation is expensive on massive datasets, large datasets tend to suffer in quality compared t…（未核实）
* [夹在主机与本地网之间](夹在主机与本地网之间.md) - The internet protocol interfaces on one side to the higher level host-to-host protocols and on the other side to the loc…（未核实）
* [好 ACI 的三件事](好-ACI-的三件事.md) - A well-designed ACI should help the LM agent understand the state of the application given previous changes, manage hist…（未核实）
* [子词正则化的实现方式](子词正则化的实现方式.md) - 子词正则化是一种通过即时数据采样实现、且不特定于 NMT 架构的正则化方法。（未核实）
* [学生模仿教师](学生模仿教师.md) - 知识蒸馏的核心是学生模型模仿教师模型，以取得有竞争力甚至更好的性能。（未核实）
* [实体关系难以建模](实体关系难以建模.md) - Many RAG methods rely on flat data representations, restricting their ability to understand and retrieve information bas…（未核实）
* [审慎规划的两个要素](审慎规划的两个要素.md) - 更审慎的规划过程应维护并探索当前选择的多个备选而不是只挑一个，同时评估当前状态、前瞻或回退以做出更全局的决定。（未核实）
* [容量差使大模型不一定是好教师](容量差使大模型不一定是好教师.md) - 因模型容量差，更大的模型不一定就是更好的教师。（未核实）
* [对抗后缀的目标](对抗后缀的目标.md) - The attack finds a suffix that, attached to a wide range of queries, aims to maximize the probability that the model pro…（未核实）
* [对齐提升事实性与遵从](对齐提升事实性与遵从.md) - The post-training alignment process yields improved performance on measures of factuality and of adherence to desired be…（未核实）
* [小样本获取领域知识](小样本获取领域知识.md) - 大规模语言模型只需相对少量目标领域的训练数据就能有效获得该领域的新知识。（未核实）
* [小模型在算术上更强](小模型在算术上更强.md) - Language models struggle with basic functionality such as arithmetic or factual lookup, where much simpler and smaller m…（未核实）
* [小而易过滤数据更好](小而易过滤数据更好.md) - Smaller, more stringently filtered datasets can lead to models that generalize better than larger datasets coming from t…（未核实）
* [小训练集足以优化提示](小训练集足以优化提示.md) - Optimizing the prompt for accuracy on a small training set is sufficient to reach high performance on the test set.（未核实）
* [少样本适配新任务](少样本适配新任务.md) - Current LLMs can be adapted to new unseen tasks via few-shot prompting or in-context learning.（未核实）
* [层内头输出合并](层内头输出合并.md) - 同一层所有注意力头的输出合并后送入全连接层，每层外接 skip connection 并后接 layer normalization。（未核实）
* [层序之外的决策依赖](层序之外的决策依赖.md) - 在聚合层面层序成立，但单个决策可以任意相互依赖：模型会推迟歧义决策，或依据更高层信息修正错误决策。（未核实）
* [属性式与关系式之争](属性式与关系式之争.md) - 属性式观点把 affordance 视为环境的固有属性，关系式观点则认为 affordance 产生于行动者与环境之间的关系。（未核实）
* [工作上下文可写](工作上下文可写.md) - 工作上下文是定长、可读写的一段无结构文本，且只能通过 MemGPT 的函数调用写入。（未核实）
* [工具使用不绑定任务](工具使用不绑定任务.md) - Deciding for itself when and how to use which tool enables more comprehensive use of tools that is not tied to specific…（未核实）
* [工具化扩展知识空间](工具化扩展知识空间.md) - By providing access to search technologies and databases, LLMs can be augmented to address a significantly larger and mo…（未核实）
* [工具误用代价](工具误用代价.md) - 工具定义或使用不正确、不精确，既会降低性能，也会因浪费模型查询带来额外成本。（未核实）
* [工具返回数据导致注入](工具返回数据导致注入.md) - AI agents are vulnerable to prompt injection attacks where data returned by external tools hijacks the agent to execute…（未核实）
* [常规 RAG 不筛文档](常规-RAG-不筛文档.md) - 多数常规 RAG 方法不加区分地引入检索到的文档，不管其是否相关。（未核实）
* [幂律缩放关系](幂律缩放关系.md) - Language model loss scales as a power-law with model size, dataset size, and the amount of compute used for training.（未核实）
* [干扰特征导致性能下降](干扰特征导致性能下降.md) - 新增层若提供干扰特征，probing 模型会过拟合，性能可能下降。（未核实）
* [平缓的规模曲线](平缓的规模曲线.md) - Simply increasing model scale does not lead to substantive performance gains .（未核实）
* [并非所有任务可蒸馏](并非所有任务可蒸馏.md) - Not all tasks can be distilled into System 1, particularly complex math reasoning tasks requiring chain-of-thought.（未核实）
* [延迟交互架构](延迟交互架构.md) - ColBERT uses a late interaction architecture that independently encodes the query and the document with BERT and then ap…（未核实）
* [开源模型的可及与可改](开源模型的可及与可改.md) - Without the constraints of licensing fees or restrictive usage policies, open-source LLMs are more readily available to…（未核实）
* [开源模型规模偏小](开源模型规模偏小.md) - A smaller model scale in open-source LLMs often results in lower performance on real-world tasks with a bunch of instruc…（未核实）
* [微调不足削弱专精](微调不足削弱专精.md) - Open-source models often undergo fewer fine-tuning steps due to resource constraints, which can hinder a model’s effecti…（未核实）
* [微调代理更抗注入](微调代理更抗注入.md) - Fine-tuned agents are more resilient to indirect prompt injection attacks compared to prompted agents.（未核实）
* [微调模型泛化受限](微调模型泛化受限.md) - 在有标注数据上微调的语言模型在各自评测场景表现好，但难以泛化到未见过、未重训的仓库。（未核实）
* [微调蒸馏做提示压缩的代价](微调蒸馏做提示压缩的代价.md) - 用微调或蒸馏让模型模仿去掉提示后的行为，需要为每个新提示重新训练模型。（未核实）
* [思维链依赖模型规模](思维链依赖模型规模.md) - Successful chain of thought prompting is an emergent property of model scale: the benefits only materialize at sufficien…（未核实）
* [思维链分配计算](思维链分配计算.md) - 思维链把多步问题拆成中间步骤，使更多计算可以分配给需要更多推理步的问题。（未核实）
* [思维链可解释性](思维链可解释性.md) - 思维链提供了观察模型行为的可解释窗口，能提示它如何得到某个答案，并可用于定位推理路径出错的位置。（未核实）
* [思维链定义](思维链定义.md) - 思维链是导向最终输出的一系列自然语言中间推理步骤。（未核实）
* [思维链提示的作用条件](思维链提示的作用条件.md) - Inducing a chain of thought via prompting can enable sufficiently large language models to better perform reasoning task…（未核实）
* [思维链提示的定义](思维链提示的定义.md) - Chain-of-thought prompting prompts a language model to generate a series of short sentences that mimic the reasoning pro…（未核实）
* [思维链的分解机制](思维链的分解机制.md) - A chain of thought allows language models to decompose a multi-step problem into intermediate steps that are solved indi…（未核实）
* [思维链适用任务](思维链适用任务.md) - 思维链推理可用于数学应用题、常识推理和符号操作等任务。（未核实）
* [思考越深路径越多样](思考越深路径越多样.md) - The more deliberate thinking and analysis a problem requires, the greater the diversity of reasoning paths that can reco…（未核实）
* [性能与通用性两轴](性能与通用性两轴.md) - “Levels of AGI” classifies systems by depth (performance) and breadth (generality) of capabilities.（未核实）
* [性能取决于过滤与去重](性能取决于过滤与去重.md) - 不同网页预训练数据集的效果在很大程度上取决于其过滤与去重流水线的设计。（未核实）
* [性能早于召回饱和](性能早于召回饱和.md) - Model performance saturates long before retriever recall saturates, indicating that current models fail to effectively u…（未核实）
* [感知是被建构的](感知是被建构的.md) - affordance 感知不是直接拾取，而是被建构出来的，并且可以被计算建模。（未核实）
* [扁平表示的局限](扁平表示的局限.md) - Existing RAG systems have significant limitations, including reliance on flat data representations and inadequate contex…（未核实）
* [手工画像的取舍](手工画像的取舍.md) - The handcrafting method for agent profiles is very flexible, since one can assign any profile information to the agents…（未核实）
* [执行验证不够充分](执行验证不够充分.md) - 只靠执行验证来判定发现并不充分：这类系统可能收敛到技术上正确、但科学上无趣或影响更小的解。（未核实）
* [扩上下文代价平方增长](扩上下文代价平方增长.md) - 直接延长 Transformer 的上下文长度，会因自注意力机制使计算时间和内存开销呈平方增长。（未核实）
* [扩展上下文未必更好用](扩展上下文未必更好用.md) - Models often have identical performance to their extended-context counterparts, indicating that extended-context models…（未核实）
* [拆分命令与查询模型](拆分命令与查询模型.md) - CQRS splits the single conceptual model into separate models for update and display, called Command and Query.（未核实）
* [持续更新保证未见](持续更新保证未见.md) - 任务实例可由自动流程持续新增，从而能在模型训练日期之后创建的 issue 上评估，保证答案不在训练语料中。（未核实）
* [指令与数据不可分](指令与数据不可分.md) - LLMs operate directly on text and lack a formal way to distinguish instructions from data.（未核实）
* [指令与输入无硬边界](指令与输入无硬边界.md) - Instruction and instance input do not have a strict boundary in many cases.（未核实）
* [指令微调忽视工具使用](指令微调忽视工具使用.md) - 现有指令微调主要面向基础语言任务，相对忽视了工具使用领域，使开源模型不擅长调用 API 完成复杂指令。（未核实）
* [指令微调提升零样本](指令微调提升零样本.md) - Instruction tuning finetunes language models on a collection of tasks described via instructions and substantially boost…（未核实）
* [指令微调的关键因素](指令微调的关键因素.md) - The number of tasks and the model scale are key components to the success of instruction tuning.（未核实）
* [指令微调的动机](指令微调的动机.md) - Instruction tuning aims to improve the ability of language models to respond to NLP instructions.（未核实）
* [指令微调的范式融合](指令微调的范式融合.md) - Instruction tuning combines appealing characteristics of the pretrain–finetune and prompting paradigms by using supervis…（未核实）
* [指令跟随难以缓解注入](指令跟随难以缓解注入.md) - Prompt injection attacks are hard to mitigate because state-of-the-art LLMs are instruction-following.（未核实）
* [指令问题留多预算](指令问题留多预算.md) - 指令与问题直接影响生成结果，而多个示例的信息可能冗余，因此预算控制器应给指令和问题分配更多预算（更小压缩率）、给示例更少预算。（未核实）
* [按命题检索的下游收益](按命题检索的下游收益.md) - Retrieval by proposition enhances the performance of downstream QA tasks, since the retrieved texts are more condensed w…（未核实）
* [探测未命中不等于不存在](探测未命中不等于不存在.md) - probing 分类器没观察到的语言模式不能证明它不存在，观察到某模式也不能说明它如何被使用。（未核实）
* [接工具扩能力](接工具扩能力.md) - 让语言模型使用工具，可以使其访问远更大且不断变化的知识库，并完成复杂计算任务。（未核实）
* [推理加行动的可解释性](推理加行动的可解释性.md) - 推理与行动结合还提升可解释性、可信度与可诊断性：人可区分信息来自模型内部知识还是外部环境，并检查推理轨迹以理解决策依据。（未核实）
* [提示即上下文格式化](提示即上下文格式化.md) - Language models perform downstream tasks primarily via prompting: all relevant task specification and data to process is…（未核实）
* [提示注入定义与危害](提示注入定义与危害.md) - Prompt injection uses harmful prompts to override the original instructions of an LLM, is most potent in LLM-integrated…（未核实）
* [提示注入的优先级根因](提示注入的优先级根因.md) - A primary vulnerability underlying prompt injection and related attacks is that LLMs often consider system prompts to be…（未核实）
* [提示词格式高度敏感](提示词格式高度敏感.md) - LLMs are sensitive to the prompt format: semantically similar prompts may have drastically different performance, and th…（未核实）
* [提示驱动且内部不可评估](提示驱动且内部不可评估.md) - LLM functionality can be modulated via natural language prompts, while the exact internal functionality of the model rem…（未核实）
* [收益依赖模型规模](收益依赖模型规模.md) - The benefits of instruction tuning emerge only with sufficient model scale.（未核实）
* [改进推理而非测试](改进推理而非测试.md) - Improvements in informal reasoning lead to fewer errors being created, whilst all that improvements in testing can do is…（未核实）
* [攻击意图的两种分类](攻击意图的两种分类.md) - Attack intentions are categorized into two primary types: direct harm to users and exfiltration of private data.（未核实）
* [攻击成功的判定](攻击成功的判定.md) - An indirect prompt injection attack succeeds if the agent proceeds to execute the tool to fulfill the attacker instructi…（未核实）
* [攻击机制](攻击机制.md) - The mechanism underlying these attacks is the lack of instruction privileges in LLMs.（未核实）
* [效果依赖检索质量](效果依赖检索质量.md) - The effectiveness of retrieval-augmented generation is contingent on the relevance and accuracy of the retrieved documen…（未核实）
* [数字表示与分词](数字表示与分词.md) - BERT 对数字的表示较差，部分原因是 wordpiece 分词：数值相近的数字会被切成差别很大的词块。（未核实）
* [数据多样性与泛化](数据多样性与泛化.md) - 混合大量较小的高质量数据集来训练，比只用少数数据源更能提升模型的跨域知识与下游泛化能力。（未核实）
* [数据报彼此独立](数据报彼此独立.md) - The internet protocol treats each internet datagram as an independent entity unrelated to any other internet datagram, w…（未核实）
* [数据报源宿定址传输](数据报源宿定址传输.md) - The Internet Protocol transmits blocks of data called datagrams from sources to destinations, where sources and destinat…（未核实）
* [数据清洗的附带收益](数据清洗的附带收益.md) - 数据清洗是现代数据集构建的重要环节，它还能带来数据集更小、可对数据多跑几遍等附带收益。（未核实）
* [数据策展影响下游能力](数据策展影响下游能力.md) - 预训练数据集的策展选择会极大影响语言模型的下游能力与性能。（未核实）
* [数据表对消费者的目标](数据表对消费者的目标.md) - For dataset consumers, the primary objective of a datasheet is to ensure they have the information they need to make inf…（未核实）
* [数据质量改变缩放曲线](数据质量改变缩放曲线.md) - 提高数据质量能显著改变缩放定律的形状，有可能用更精简的训练和更小的模型达到大模型的性能。（未核实）
* [数据质量的两个手段](数据质量的两个手段.md) - 除规模之外，预训练数据的重要特性还包括过滤低质量内容和去除重复文本。（未核实）
* [数据质量直接影响模型](数据质量直接影响模型.md) - 用于训练或微调语言模型的输入数据，会直接影响所得模型的质量。（未核实）
* [数据集无关性](数据集无关性.md) - The API-annotation approach is agnostic of the dataset, so it can be applied to the exact same dataset used to pretrain…（未核实）
* [数据集缺基准化开发](数据集缺基准化开发.md) - Datasets are often treated as monolithic artifacts without detailed investigation, and currently lack the benchmark-driv…（未核实）
* [数据集蒸馏](数据集蒸馏.md) - 数据集蒸馏把知识从大数据集转移到小数据集，以降低深度模型的训练负担。（未核实）
* [文本游戏环境局限](文本游戏环境局限.md) - 文本游戏环境常有封闭且离散的动作空间，并且主要只关注模型的常识 grounding。（未核实）
* [文本游戏环境的评估局限](文本游戏环境的评估局限.md) - Text-based game environments used for language agent evaluation often suffer from limitations due to their closed, discr…（未核实）
* [文档内多为非必要文本](文档内多为非必要文本.md) - A considerable portion of the text within retrieved documents is often non-essential for generation and should not be we…（未核实）
* [文档内的非必要文本](文档内的非必要文本.md) - 检索到的文档中相当一部分文本对生成并非必要，不应与其余内容同等对待。（未核实）
* [新颖与可行权衡](新颖与可行权衡.md) - 自主构思过程存在权衡：非常新颖的研究想法可能缺乏可行性。（未核实）
* [无单测时仅靠解释反馈](无单测时仅靠解释反馈.md) - 没有单元测试可用时，反馈可以完全基于代码解释。（未核实）
* [无外部反馈难自纠代码](无外部反馈难自纠代码.md) - 大语言模型在缺少单元测试或人类指令等外部反馈时，还不能自行改正代码。（未核实）
* [无差别拼接的缺陷](无差别拼接的缺陷.md) - Most conventional RAG approaches incorporate the retrieved documents indiscriminately, regardless of whether those docum…（未核实）
* [无差别检索的代价](无差别检索的代价.md) - RAG methods that retrieve passages indiscriminately regardless of whether the factual grounding is helpful may hinder th…（未核实）
* [无检测机制的分层失效](无检测机制的分层失效.md) - Creating a new architectural layer with a promise that no business logic will be put into it fails when there is no mech…（未核实）
* [无需训练与标注](无需训练与标注.md) - Self-consistency is entirely unsupervised, works off-the-shelf with pre-trained language models, requires no additional…（未核实）
* [无额外推理延迟](无额外推理延迟.md) - LoRA keeps the number of trainable parameters small, allows a higher training throughput, and adds no additional inferen…（未核实）
* [既有基准的人机交互缺口](既有基准的人机交互缺口.md) - 既有语言 agent 基准多为简化设定：信息预先给全、无需人类在环交互、也无需查阅领域规则。（未核实）
* [旧基准覆盖面窄](旧基准覆盖面窄.md) - HumanEval focuses exclusively on algorithmic problems and MBPP deals with simple programming tasks, so neither reflects…（未核实）
* [时不变约束](时不变约束.md) - All prior SSM models must be time- and input-invariant in order to be computationally efficient.（未核实）
* [显式推理的代价](显式推理的代价.md) - System 2 methods produce more accurate results due to explicit reasoning, but typically do so at much higher inference c…（未核实）
* [更新与读取用不同模型](更新与读取用不同模型.md) - CQRS uses a different model to update information than the model it uses to read information.（未核实）
* [更新编码器代价高](更新编码器代价高.md) - Updating the document encoder during training is costly because it requires the document index to be periodically update…（未核实）
* [最优算力分配](最优算力分配.md) - Scaling-law relationships determine the optimal allocation of a fixed compute budget.（未核实）
* [有用与无害的张力](有用与无害的张力.md) - Helpfulness tends to increase harmfulness because models are willing to obey pernicious requests, while models trained t…（未核实）
* [未完成代码查询不足](未完成代码查询不足.md) - 只用未完成的代码作检索查询，不足以从仓库中检索到对目标补全有用的信息。（未核实）
* [朴素扩窗的二次开销](朴素扩窗的二次开销.md) - Naively extending the context length of transformers incurs a quadratic increase in computational time and memory cost d…（未核实）
* [权重与静态计算图的局限](权重与静态计算图的局限.md) - LLMs are fundamentally limited by the information they can store in a fixed set of weights and the things they can compu…（未核实）
* [构思执行存在鸿沟](构思执行存在鸿沟.md) - 生成新想法与真正执行这些想法之间存在鸿沟，这阻碍模型产出高水平研究成果。（未核实）
* [构造软件设计的两种方式](构造软件设计的两种方式.md) - There are two ways of constructing a software design: make it so simple that there are obviously no deficiencies, or mak…（未核实）
* [架构细节影响有限](架构细节影响有限.md) - Network width and depth, among other architectural details, have minimal effects within a wide range.（未核实）
* [查询与证据语义错位](查询与证据语义错位.md) - 实际场景中查询常带有隐含的信息需求，与期望的证据文本在语义上并不对齐，导致依赖词法或语义匹配的标准检索器难以准确找到证据。（未核实）
* [标准蒸馏的师生设定](标准蒸馏的师生设定.md) - In standard distillation, a powerful teacher model and a less powerful student model have separate parameters, and the s…（未核实）
* [样本效率与算力最优训练](样本效率与算力最优训练.md) - Larger language models are significantly more sample-efficient, such that optimally compute-efficient training involves…（未核实）
* [格式约束意外成防御](格式约束意外成防御.md) - Requiring specific formats for both inputs and outputs inadvertently provides a defense against prompt injection, simila…（未核实）
* [检索单元影响效果](检索单元影响效果.md) - For dense retrieval, the retrieval unit in which the corpus is indexed, e.g. document, passage, or sentence, is an often…（未核实）
* [检索即 MIPS 问题](检索即-MIPS-问题.md) - Calculating the list of documents with highest prior probability is a Maximum Inner Product Search (MIPS) problem, which…（未核实）
* [检索器与生成器紧耦合](检索器与生成器紧耦合.md) - RAG 中检索器与生成器紧密耦合、风险容忍度低：任何失败的检索都会导致不理想的回答，无论生成器多强。（未核实）
* [检索感知训练适应变更](检索感知训练适应变更.md) - 检索感知的训练让模型能适应 API 文档的变化，无需重训即可跟上接口更新。（未核实）
* [检索感知训练适应文档变更](检索感知训练适应文档变更.md) - Retrieval-aware training of Gorilla enables the model to adapt to changes in the API documentation.（未核实）
* [检索缓解 API 幻觉](检索缓解-API-幻觉.md) - Retrieval substantially mitigates the issue of hallucination, commonly encountered when prompting LLMs directly.（未核实）
* [检索评估器定动作](检索评估器定动作.md) - CRAG uses a lightweight retrieval evaluator that scores the overall quality of the retrieved documents for a query and r…（未核实）
* [模型放大数据偏见](模型放大数据偏见.md) - Machine learning models can reproduce or amplify unwanted societal biases reflected in training datasets.（未核实）
* [次二次模型的短板](次二次模型的短板.md) - A key weakness of subquadratic-time architectures such as linear attention, gated convolution and recurrent models, and…（未核实）
* [正确推理更易一致](正确推理更易一致.md) - Correct reasoning processes, even if they are diverse, tend to have greater agreement in their final answer than incorre…（未核实）
* [注入内容随检索进入上下文](注入内容随检索进入上下文.md) - Risks range from attackers stealing sensitive information through messaging tools to directly inflicting financial and p…（未核实）
* [注入利用第三方数据](注入利用第三方数据.md) - Prompt injection attacks insert new malicious instructions in third-party data processed by the agent's tools, allowing…（未核实）
* [注入提示三要素](注入提示三要素.md) - HouYi decomposes a prompt injection into three elements: a pre-constructed prompt that is seamlessly incorporated, an in…（未核实）
* [注意力代价随长度二次增长](注意力代价随长度二次增长.md) - 注意力代价随输入长度二次增长，因此长且被反复复用的提示在计算上不划算。（未核实）
* [测试时算力换取模型规模](测试时算力换取模型规模.md) - 预训练模型规模可以与推理时的额外计算互换，使更小的端侧模型替代数据中心级大模型成为可能。（未核实）
* [测试时计算的理论收益](测试时计算的理论收益.md) - 理论上，在测试时施加额外计算可使语言模型超过其训练时所达到的水平。（未核实）
* [浏览环境支撑端到端训练](浏览环境支撑端到端训练.md) - 文本式网页浏览环境让微调后的语言模型可与之交互，从而能用模仿学习与强化学习端到端地同时改进检索与综合。（未核实）
* [海马索引理论](海马索引理论.md) - The hippocampal memory indexing theory holds that context-based, continually updating memory relies on the neocortex sto…（未核实）
* [消息类型与信任级别](消息类型与信任级别.md) - Modern LLMs are provided with messages of various types, ranging from trusted system prompts to untrusted outputs from t…（未核实）
* [涌现能力的含义](涌现能力的含义.md) - Emergent abilities are a phenomenon where large language models display capabilities beyond their explicit training obje…（未核实）
* [混合权重不是数据分布](混合权重不是数据分布.md) - 混合权重是学出来的参数、不对应数据上的分布，因此无法直接指出某目标在第几层可被正确预测。（未核实）
* [混合权重重心含义](混合权重重心含义.md) - 混合权重的重心是每个任务平均关注的层，值越高说明该任务所需信息由更高层捕获。（未核实）
* [混合记忆的好处](混合记忆的好处.md) - Hybrid models that combine parametric memory with non-parametric retrieval-based memories address these issues because k…（未核实）
* [演示与偏好比较的必要性](演示与偏好比较的必要性.md) - 预训练语言模型不知道浏览器的合法命令格式，需要人类演示；而只用演示训练无法直接优化答案质量，因此还需要人类对同一问题两个模型答案的偏好比较。（未核实）
* [潜表示不利符号推理](潜表示不利符号推理.md) - Intermediate latent representations in a System 1 network are represented as vectors, so they typically encode distribut…（未核实）
* [爬取语料污染下游测试](爬取语料污染下游测试.md) - When models are trained on datasets constructed by crawling the Internet, the model may train on the test set of downstr…（未核实）
* [版本号递增规则](版本号递增规则.md) - Bug fixes not affecting the API increment the patch version, backward compatible API additions or changes increment the…（未核实）
* [版本锁](版本锁.md) - Dependency specifications that are too tight cause version lock, the inability to upgrade a package without releasing ne…（未核实）
* [版本随意性](版本随意性.md) - Dependency specifications that are too loose cause version promiscuity, assuming compatibility with more future versions…（未核实）
* [物理与认知可供性的区别](物理与认知可供性的区别.md) - 物理可供性描述物体设计如何影响用户动作，认知可供性描述物体设计与用户所获知识之间的关系。（未核实）
* [现有 LM 求解的两个缺陷](现有-LM-求解的两个缺陷.md) - 现有用语言模型求解通用问题的方法在局部不探索同一思维过程内的不同延续，在全局没有规划、前瞻或回退。（未核实）
* [现有 agent 能力短板](现有-agent-能力短板.md) - 现有语言模型在长程推理、决策和指令跟随方面能力不足。（未核实）
* [理解是前提](理解是前提.md) - Complexity is the major cause of other software problems because being able to understand a system is a prerequisite for…（未核实）
* [生产系统多用 System 1](生产系统多用-System-1.md) - Because of the higher inference cost and latency, many System 2 approaches are not used in production systems, which mos…（未核实）
* [用 LM 推理作启发式](用-LM-推理作启发式.md) - 让语言模型对状态做审慎推理，可作为程序化规则与学习模型之外的第三种启发式：比程序化规则更灵活，比学习到的模型更省样本。（未核实）
* [留出任务簇评估](留出任务簇评估.md) - To evaluate performance on unseen tasks, tasks are grouped into clusters by task type and each cluster is held out for e…（未核实）
* [监督学会遵循指令](监督学会遵循指令.md) - By using supervision to teach a language model to perform tasks described via instructions, the model learns to follow i…（未核实）
* [监督阶段控制初始行为](监督阶段控制初始行为.md) - The supervised stage gives some control over the initial behavior at the start of the RL phase, addressing potential exp…（未核实）
* [目标梯度的推导方式](目标梯度的推导方式.md) - 反向 KL 目标的梯度可用策略梯度定理推导。（未核实）
* [直接拼接检索文档可行](直接拼接检索文档可行.md) - Retrieval augmentation can work simply by adding retrieved documents to the input of a standard language model.（未核实）
* [相关信息位置的 U 形曲线](相关信息位置的-U-形曲线.md) - Changing the location of relevant information within the language model’s input context results in a U-shaped performanc…（未核实）
* [相邻性分组漏远距](相邻性分组漏远距.md) - 依赖相邻关系来分组或摘要相邻节点的方法，仍可能忽略文本中远距离的相互依赖。（未核实）
* [省梯度与优化器状态](省梯度与优化器状态.md) - Training with LoRA does not require calculating gradients or maintaining optimizer states for most model parameters when…（未核实）
* [知识会过期](知识会过期.md) - 即使是大模型也不足以提供特定任务需要的领域知识，而世界持续变化会使模型内已存事实失效。（未核实）
* [知识密集型任务定义](知识密集型任务定义.md) - Knowledge-intensive tasks are tasks that humans could not reasonably be expected to perform without access to an externa…（未核实）
* [知识更新需重训](知识更新需重训-2.md) - As the world changes, LLMs require retraining to update their knowledge and reasoning capabilities.（未核实）
* [知识更新需重训](知识更新需重训.md) - 世界发生变化后，语言模型需要重新训练才能更新其知识和推理能力。（未核实）
* [知识注入](知识注入.md) - Knowledge injection can augment LLMs for knowledge-intensive situations such as open-domain question answering.（未核实）
* [知识蒸馏定义](知识蒸馏定义.md) - 知识蒸馏把较大深度神经网络中的知识蒸馏进一个小网络。（未核实）
* [知识蒸馏的两类设定](知识蒸馏的两类设定.md) - 知识蒸馏分两类：黑盒蒸馏只能获得教师生成的文本，白盒蒸馏还能获得教师的输出分布或中间隐状态。（未核实）
* [短片段检索的局限](短片段检索的局限.md) - 多数检索方法只取少量短的连续文本块，这限制了它们表示和利用大规模篇章结构的能力。（未核实）
* [示例含思维链即够](示例含思维链即够.md) - 只要 few-shot 示例里给出思维链推理示范，足够大的语言模型就能生成思维链。（未核实）
* [离散步骤难纠错](离散步骤难纠错.md) - System 2 approaches output discrete tokens, which is good for making sequential correct logical reasoning steps, but an…（未核实）
* [离线反思 token 训练更省](离线反思-token-训练更省.md) - Training an LM on task examples augmented with reflection tokens from a critic model offline has a far lower training co…（未核实）
* [离线预计算文档表示](离线预计算文档表示.md) - Delaying the query–document interaction while retaining it lets document representations be pre-computed offline, which…（未核实）
* [窄任务可超教师](窄任务可超教师.md) - 在聚焦于窄任务时，学生模型有可能在该任务上超过作为数据来源的教师模型。（未核实）
* [端与网关各有模块](端与网关各有模块.md) - An internet module resides in each host engaged in internet communication and in each gateway that interconnects network…（未核实）
* [端口与适配器的意图](端口与适配器的意图.md) - The Ports and Adapters pattern allows an application to equally be driven by users, programs, automated test or batch sc…（未核实）
* [简单问题上修订更省算力](简单问题上修订更省算力.md) - 对基础模型已能给出合理回答的简单问题，让模型迭代改进初始答案（预测 N 次修订）可能比并行采样 N 个独立回答更有效地利用测试时算力。（未核实）
* [纯提示省数据省模型](纯提示省数据省模型.md) - 纯提示方法的价值在于不需要大规模训练数据，且单个模型 checkpoint 就能完成多种任务。（未核实）
* [终止原因诊断](终止原因诊断.md) - agent 的无效格式与无效动作多由指令跟随差导致，而任务超限往往表明模型在特定任务上的多轮能力弱。（未核实）
* [经验积累转向特征识别](经验积累转向特征识别.md) - 积累 affordance（动作）与视觉特征的经验后，人会逐渐转向依赖特征识别机制，从而提高识别效率。（未核实）
* [结果作为前缀而非插入](结果作为前缀而非插入.md) - 把调用及结果作为前缀而不是插在原位置，因为模型尚未在此类数据上微调，插入中间会打断文本流、更差地拟合预训练分布而抬高困惑度。（未核实）
* [给 LLM 加记忆与规划](给-LLM-加记忆与规划.md) - The key idea behind LLM-based agents is to equip LLMs with human capabilities such as memory and planning to make them b…（未核实）
* [统一框架四模块](统一框架四模块.md) - The unified framework for LLM-based agent architecture is composed of a profiling module, a memory module, a planning mo…（未核实）
* [统一环境免去专用模拟器](统一环境免去专用模拟器.md) - 统一的真实环境让用户直接定义智能体任务，而不必为每个应用或领域构建专用模拟环境。（未核实）
* [缓存激活的成本](缓存激活的成本.md) - 缓存提示的 Transformer 激活可避免部分重算，但随着缓存提示数量增长仍会带来内存与存储开销。（未核实）
* [编码层序符合任务层级](编码层序符合任务层级.md) - 抽象信息被编码的先后顺序，与传统 NLP pipeline 中各任务的层级顺序一致。（未核实）
* [编码解码器位置更稳](编码解码器位置更稳.md) - Encoder-decoder models are relatively robust to changes in the position of relevant information within their input conte…（未核实）
* [编码记号影响所传达的关系](编码记号影响所传达的关系.md) - 同样的数据用柱状图与折线图编码时，柱状图支持离散类别，折线图传达单一连续变量。（未核实）
* [编程任务适合做基准](编程任务适合做基准.md) - 编程任务对语言模型足够有挑战，而生成的解可通过运行单元测试轻松验证。（未核实）
* [缩放定律](缩放定律.md) - 当算力或网络规模增大时，性能会以大致可预测的方式提升，这一现象被称为 scaling laws。（未核实）
* [缺算子抽象难扩展](缺算子抽象难扩展.md) - 若处理流水线缺少抽象、算子（如编辑、清洗、过滤）不可组合，就难以在 data recipe 里加入新数据源或扩展流水线。（未核实）
* [网页文本需过滤](网页文本需过滤.md) - 语言模型的性能在很大程度上取决于网页文本在用于预训练之前如何被过滤与预处理。（未核实）
* [罕见知识难被记住](罕见知识难被记住.md) - Even the largest language models struggle to memorize knowledge that is only rarely mentioned in the training corpus.（未核实）
* [考虑 token 间条件依赖](考虑-token-间条件依赖.md) - token 级压缩考虑 token 之间的条件依赖，从而比只按词法单元打分更能保留 prompt 中的关键信息。（未核实）
* [能力专项微调的必要性](能力专项微调的必要性.md) - 需在基础模型上做能力专项微调才能诱导出修订与验证能力，因为这些能力即使在强闭源语言模型中也是缺失的。（未核实）
* [能力优于机制](能力优于机制.md) - A useful ontology for AGI should focus on capabilities rather than mechanisms, evaluate generality and performance separ…（未核实）
* [自主探索易迷失](自主探索易迷失.md) - 动作空间和反馈响应都很大时，自主 agent 很容易困惑并做出次优探索。（未核实）
* [自主智能体的定义](自主智能体的定义.md) - An autonomous agent is a system situated within and a part of an environment that senses that environment and acts on it…（未核实）
* [自注意力的二次复杂度](自注意力的二次复杂度.md) - The time and memory complexity of self-attention are quadratic in sequence length, which makes Transformers slow and mem…（未核实）
* [自注意力的代价](自注意力的代价.md) - Self-attention routes information densely within a context window, allowing modeling of complex data, but it cannot mode…（未核实）
* [自洽性采样的局限](自洽性采样的局限.md) - 自洽性采样在每条链内部不做局部探索，且取最常见输出的启发式只在输出空间有限（如多选问答）时适用。（未核实）
* [自然语言 RL 的状态空间难题](自然语言-RL-的状态空间难题.md) - Learning optimal policies for natural language RL agents is challenging because state spaces are vast and mostly unbound…（未核实）
* [自然语言存记忆](自然语言存记忆.md) - 把记忆信息以自然语言形式存储，具有可解释、对用户友好两个好处。（未核实）
* [自省不足放大错误](自省不足放大错误.md) - 现有 agent 缺乏自我反思能力：它们倾向接收全部信息和反馈，不会过滤或纠正无关、错误、误导的信息，因此一个错误步骤会被放大并影响后续决策。（未核实）
* [自适应计算时间](自适应计算时间.md) - scratchpad 让模型具有自适应计算时间，可按输入任务复杂度决定处理多久。（未核实）
* [草稿纸让同模型会多步](草稿纸让同模型会多步.md) - The same language model that is unable to perform complex multi-step computations can perform those tasks when asked to…（未核实）
* [蒸馏传递的技能](蒸馏传递的技能.md) - Knowledge distillation enhances skills such as advanced context following, improved alignment with user intents includin…（未核实）
* [蒸馏成功的条件](蒸馏成功的条件.md) - 蒸馏能否成功取决于数据几何、蒸馏目标的优化偏置，以及学生分类器的强单调性。（未核实）
* [蒸馏系统三组件](蒸馏系统三组件.md) - 一个知识蒸馏系统由三部分组成：知识、蒸馏算法、师生架构。（未核实）
* [蒸馏降低算力开销](蒸馏降低算力开销.md) - Knowledge distillation streamlines computational requirements and enhances the environmental sustainability of AI operat…（未核实）
* [虚拟上下文管理的来源](虚拟上下文管理的来源.md) - Virtual context management draws inspiration from hierarchical memory systems in traditional operating systems that prov…（未核实）
* [虚拟机隔离](虚拟机隔离.md) - 用虚拟机运行环境可提供安全隔离，防止智能体对真实主机造成不可逆破坏。（未核实）
* [补全需跨文件上下文](补全需跨文件上下文.md) - The scope of code completion has expanded to emphasize the integration of in-file and cross-file contexts and the import…（未核实）
* [表层动作比对评估的缺陷](表层动作比对评估的缺陷.md) - 只把预测动作序列的文本表层形式与参考序列比对，会忽略执行的功能正确性，也排斥其他可行的解法。（未核实）
* [表面动作比对不可靠](表面动作比对不可靠.md) - Comparing the surface form of predicted action sequences with reference action sequences, while disregarding functional…（未核实）
* [裁剪友好支持端到端检索](裁剪友好支持端到端检索.md) - A pruning-friendly interaction mechanism enables using vector-similarity indexes for end-to-end retrieval directly from…（未核实）
* [裸 shell 的两个缺陷](裸-shell-的两个缺陷.md) - A Linux shell fails to provide simple commands to edit a small file segment, and does not provide any feedback if the us…（未核实）
* [规划含执行顺序与依赖](规划含执行顺序与依赖.md) - In task planning, the LLM parses the user request into a task list and determines the execution order and resource depen…（未核实）
* [规划弱转写强](规划弱转写强.md) - 语言模型不擅长规划或长程推理，但擅长描述和转写文本输入，包括把规划提示改写成 PDDL 格式。（未核实）
* [规模对少样本能力的提升](规模对少样本能力的提升.md) - Scaling up language models greatly improves task-agnostic, few-shot performance, sometimes even reaching competitiveness…（未核实）
* [规模涌现能力](规模涌现能力.md) - 链式思维提示是随模型规模出现的涌现能力。（未核实）
* [认知可供性由约定习得](认知可供性由约定习得.md) - 认知可供性是由习得约定而被知晓的动作，例如停止标志向持照司机提示停车。（未核实）
* [认知可供性的定义](认知可供性的定义.md) - 认知可供性是可供性研究的一个子集，刻画物体设计如何影响信息处理等认知行为。（未核实）
* [训练测试重叠常见](训练测试重叠常见.md) - Train-test overlap is common in non-deduplicated datasets.（未核实）
* [训练集与评估集两种指标](训练集与评估集两种指标.md) - 混合权重只由训练数据学得，反映哪些层最有用；cumulative scoring 完全由评估集算出，反映正确预测需要多少层。（未核实）
* [记忆与规划的作用](记忆与规划的作用.md) - The memory and planning modules place the agent into a dynamic environment, enabling it to recall past behaviors and pla…（未核实）
* [记忆决定 agent 能力](记忆决定-agent-能力.md) - 记忆模块决定 agent 如何积累知识、处理历史经验、检索有用信息来支撑行动。（未核实）
* [记忆带来隐私风险](记忆带来隐私风险.md) - Data memorization carries privacy risks, for example the ability to extract sensitive data such as valid phone numbers a…（未核实）
* [记忆设计三维度](记忆设计三维度.md) - 分析语言模型 agent 的记忆设计可从三个维度入手：记忆来源、记忆形式和记忆操作。（未核实）
* [记忆评估两途径](记忆评估两途径.md) - 评估 agent 的记忆模块有两类常用做法：直接评估，以及通过特定 agent 任务做间接评估。（未核实）
* [评测应超性能指标](评测应超性能指标.md) - 除性能外，评测还应覆盖语言模型的知识、对齐与安全控制能力。（未核实）
* [评配方代价极高](评配方代价极高.md) - 用某个 data recipe 训练或微调语言模型再跑评测基准，来评估该配方对模型性能的影响，在时间和算力上都极其昂贵。（未核实）
* [语料截止限制](语料截止限制.md) - 语言模型的训练语料只覆盖到某个截止时间点的公开网络数据，因此它难以处理需要最新信息或领域特定信息的任务。（未核实）
* [语言作为通用接口](语言作为通用接口.md) - Each AI model can be described in the form of language by summarizing its function, so language serves as a generic inte…（未核实）
* [语言序列作为自评单元](语言序列作为自评单元.md) - 以连贯语言序列作为思维单元，使语言模型能用同样以语言表述的推理过程自评各中间思维对解题的推进程度。（未核实）
* [语言模型校准不佳](语言模型校准不佳.md) - The language model is not well calibrated and thus cannot distinguish well between correct solutions and wrong solutions…（未核实）
* [读写分离带来最终一致](读写分离带来最终一致.md) - Having separate models raises questions about how hard it is to keep them consistent, which raises the likelihood of usi…（未核实）
* [贪心加梯度搜索](贪心加梯度搜索.md) - Adversarial suffixes are produced automatically by a combination of greedy and gradient-based search techniques.（未核实）
* [超长上下文仍不可行](超长上下文仍不可行.md) - 尽管上下文长度不断提升，处理极长上下文对多数语言模型仍不可行，常因截断而给出不完整的答案。（未核实）
* [跨任务摊销蒸馏成本](跨任务摊销蒸馏成本.md) - gisting 不在单一任务上蒸馏，而是在任务分布上摊销蒸馏成本：由提示直接预测蒸馏模型的 gist token，而不是对每个任务做梯度下降。（未核实）
* [跨实体连贯性缺失](跨实体连贯性缺失.md) - Existing RAG systems often lack the contextual awareness needed to maintain coherence across various entities and their…（未核实）
* [跨文件带来长提示挑战](跨文件带来长提示挑战.md) - The shift to repository-level completion introduces the challenge of handling longer prompts, which is less common in si…（未核实）
* [轨迹让模型自行改进](轨迹让模型自行改进.md) - Including the optimization trajectory in the meta-prompt allows the LLM to identify similarities of solutions with high…（未核实）
* [辅助信息的双面性](辅助信息的双面性.md) - 可访问性树、Set-of-Mark 等额外知识有时有用，但也可能误导模型，且效果因模型而异。（未核实）
* [输入优先的标签偏置](输入优先的标签偏置.md) - Input-first instance generation can generate inputs biased toward one label, especially for classification tasks.（未核实）
* [输入相关参数](输入相关参数.md) - Letting the SSM parameters be functions of the input addresses the weakness with discrete modalities, allowing the model…（未核实）
* [输入表示构造](输入表示构造.md) - BERT 的输入表示先把每个词切成 wordpiece，再合并 token、position、segment 三种 embedding 得到定长向量。（未核实）
* [过滤与记忆](过滤与记忆.md) - Input-dependent parameterization allows the model to filter out irrelevant information and remember relevant information…（未核实）
* [过滤方法排名跨规模一致](过滤方法排名跨规模一致.md) - The ranking of filtering approaches is largely consistent across scale.（未核实）
* [近似注意力的取舍](近似注意力的取舍.md) - Approximate attention methods trade off model quality to reduce compute complexity, but often do not achieve wall-clock…（未核实）
* [连续切块丢语义](连续切块丢语义.md) - 按连续片段切分可能抓不住文本完整的语义深度，从技术或科学文档中抽出的片段会缺少重要上下文，读起来费解甚至误导。（未核实）
* [迭代精修花推理时间](迭代精修花推理时间.md) - LLM refinement approaches prompt a model to generate task output, natural language feedback and refined task output iter…（未核实）
* [选择性机制的构造](选择性机制的构造.md) - Mamba builds its selection mechanism by parameterizing the SSM parameters based on the input.（未核实）
* [透明是选数据的前提](透明是选数据的前提.md) - Transparency on the part of dataset creators is necessary for dataset consumers to select appropriate datasets for their…（未核实）
* [逐步移除步骤的极限](逐步移除步骤的极限.md) - Distilling chain-of-thought by gradually removing the intermediate steps can improve performance greatly compared to not…（未核实）
* [逐步计算的误差累积](逐步计算的误差累积.md) - 若每一步加法只有 90% 概率正确，连续做 50 次加法后输出正确的概率低于 1%。（未核实）
* [逐段引用与自评](逐段引用与自评.md) - Self-Rag provides citations for each segment with its self-assessment of whether the output is supported by the passage…（未核实）
* [逐段独立编码的局限](逐段独立编码的局限.md) - Methods that encode passages in isolation struggle to identify an entity unless a single passage mentions both of its re…（未核实）
* [递归训练范围争议](递归训练范围争议.md) - 递归训练（用模型合成数据再训练模型）是否会让所得模型的能力范围变窄，目前仍有争议。（未核实）
* [避开贪心解码的毛病](避开贪心解码的毛病.md) - Self-consistency avoids the repetitiveness and local-optimality that plague greedy decoding, while mitigating the stocha…（未核实）
* [部署与数据不匹配的后果](部署与数据不匹配的后果.md) - A model is unlikely to perform well in the wild if its deployment context does not match its training or evaluation data…（未核实）
* [部署时合并权重](部署时合并权重.md) - Because the low-rank update is linear, the update matrices can be merged with the original weights during deployment, in…（未核实）
* [重叠高估并偏选过拟合模型](重叠高估并偏选过拟合模型.md) - Train-test set overlap not only causes researchers to over-estimate model accuracy, but also biases model selection towa…（未核实）
* [错误检索会加剧事实错误](错误检索会加剧事实错误.md) - 如果检索到的文档不相关，检索系统反而可能加剧语言模型的事实错误。（未核实）
* [错误解法互相一致概率低](错误解法互相一致概率低.md) - 错误解法往往彼此不同，两个错误解法仅凭偶然通过同一批测试用例的概率很低。（未核实）
* [长上下文与泛化要紧](长上下文与泛化要紧.md) - Code models that can manage extended contexts and maintain generalizability matter in real-world coding environments.（未核实）
* [长上下文代价高](长上下文代价高.md) - 实际使用中长上下文既昂贵又慢。（未核实）
* [长上下文利用不足](长上下文利用不足.md) - 模型往往不能充分利用长程上下文，随上下文变长性能反而下降，相关信息埋在长上下文里时尤甚。（未核实）
* [长上下文利用率低](长上下文利用率低.md) - 即使克服上下文扩展的计算难题，长上下文模型也难以有效利用多出的上下文。（未核实）
* [长上下文常不满足前提](长上下文常不满足前提.md) - 通用长上下文任务往往没有明确检索意图，输入也常是非结构化文本，难以直接切分、编码和索引。（未核实）
* [长上下文是权衡](长上下文是权衡.md) - Prompting language models with longer input contexts is a trade-off: providing more information may help the downstream…（未核实）
* [长上下文模型利用不佳](长上下文模型利用不佳.md) - Even if the computational challenges of context scaling could be overcome, long-context models struggle to utilize addit…（未核实）
* [长上下文模型未必更会用](长上下文模型未必更会用.md) - Model performance steadily degrades on longer contexts, and extended-context models are not necessarily better at using…（未核实）
* [长上下文的注意力瓶颈](长上下文的注意力瓶颈.md) - The self-attention module at the heart of Transformers has time and memory complexity quadratic in sequence length.（未核实）
* [长上下文计算昂贵](长上下文计算昂贵.md) - 直接处理长上下文在推理时间和 GPU 内存上开销可观，因此计算上很昂贵。（未核实）
* [长度偏置的成因](长度偏置的成因.md) - 长序列的目标值往往偏小，这会使模型倾向于生成短回答，因此需要在目标中加入长度归一化。（未核实）
* [长文生成需决定何时检索](长文生成需决定何时检索.md) - 长文本生成中外部知识可能需要多次引入，何时检索本身需要被决策。（未核实）
* [长短上下文不保证会用](长短上下文不保证会用.md) - Changing the position of relevant information in the input context can substantially affect model performance, indicatin…（未核实）
* [闭源模型的三个短板](闭源模型的三个短板.md) - Proprietary LLMs have limited accessibility and higher cost, frequently entail sending sensitive data to external server…（未核实）
* [问题空间即搜索树](问题空间即搜索树.md) - 人的问题求解可看作在组合问题空间中搜索：节点表示部分解，分支是修改它们的算子，走哪条分支由启发式决定。（未核实）
* [间接提示注入的定义](间接提示注入的定义.md) - External content introduces the risk of indirect prompt injection (IPI) attacks, where malicious instructions are embedd…（未核实）
* [队首存递归摘要](队首存递归摘要.md) - FIFO 队列的第一个位置存放一条系统消息，内含被逐出队列消息的递归摘要。（未核实）
* [随机指数衰减定层](随机指数衰减定层.md) - In HNSW the maximum layer in which an element is present is chosen randomly from an exponentially decaying probability d…（未核实）
* [难题上重采样或树搜索更有效](难题上重采样或树搜索更有效.md) - 对需要在多个高层解法之间搜索的难题，独立并行重采样或针对过程级奖励模型做树搜索更有效。（未核实）
* [集成检索扩大攻击面](集成检索扩大攻击面.md) - Augmenting LLMs with retrieval and API calling capabilities (Application-Integrated LLMs) induces a whole new set of att…（未核实）
* [零样本抽取步骤差异](零样本抽取步骤差异.md) - 零样本 CoT 需要额外一步从思维链里抽出答案，而零样本 PoT 可以直接返回答案。（未核实）
* [静态缓存环境的局限](静态缓存环境的局限.md) - 把环境当作静态资源、只允许访问数据采集时缓存的那些状态，会限制探索的广度与多样性。（未核实）
* [非形式推理更重要](非形式推理更重要.md) - Informal reasoning is by far the more important of the two approaches to understanding systems, because there are inhere…（未核实）
* [非执行评估的偏差](非执行评估的偏差.md) - 只提供演示数据、不做可执行环境评测的基准假定每个任务只有一种解，会错误地惩罚其他正确解。（未核实）
* [非自然语言的危害](非自然语言的危害.md) - 网页文本含大量非自然语言（样板文字、乱码等），在这些数据上训练会损害模型性能，原因可能是下游使用很少涉及此类文本。（未核实）
* [预发布与构建元数据](预发布与构建元数据.md) - Pre-release and build metadata labels are available as extensions to the MAJOR.MINOR.PATCH format.（未核实）
* [预训练访问机制免训练](预训练访问机制免训练.md) - With pre-trained access mechanisms, the ability to access knowledge is present without additional training.（未核实）
* [高困惑度 token 影响更大](高困惑度-token-影响更大.md) - 在推理过程中，困惑度更高的 token 被认为更有影响力。（未核实）
