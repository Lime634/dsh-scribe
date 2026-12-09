# 决定

* [Inference cost first](Inference-cost-first.md) - Given a target level of performance, the preferred model is the fastest at inference rather than the fastest to train; a…（未核实）
* [Plurality voting](Plurality-voting.md) - Because each reasoning path might lead to a different final answer, self-consistency determines the optimal answer by ta…（未核实）
* [Self-built data](Self-built-data.md) - A small model itself can generate the supervised training data that enhances its self-correction ability, instead of res…（未核实）
* [Synthetic tasks](Synthetic-tasks.md) - A benchmark consisting solely of synthetic tasks offers the flexibility to control sequence length and task complexity.（未核实）
* [上下文当受限内存](上下文当受限内存.md) - MemGPT 把上下文窗口当作受限的内存资源，为语言模型设计类比传统操作系统内存层级的分层记忆。（未核实）
* [任务描述不用逐步指令](任务描述不用逐步指令.md) - 有意不提供低层逐步指令，而只给出高层目标，以促使 agent 自主理解与执行任务。（未核实）
* [冻结编码器权重](冻结编码器权重.md) - 探测预训练编码器时应冻结编码器权重，避免编码器为迁就 probing 任务而重排内部表示。（未核实）
* [动作密集任务的稀疏 thought](动作密集任务的稀疏-thought.md) - 对可能涉及大量动作的决策任务，thought 只需稀疏出现在轨迹中最相关的位置，并由语言模型自行决定想法与动作的异步出现。（未核实）
* [原则替代人类标注](原则替代人类标注.md) - Constitutional AI trains without any human feedback labels for harms, and therefore improves upon and partially replaces…（未核实）
* [双环境验证](双环境验证.md) - AlphaResearch 构造双研究环境：用模拟真实世界同行评审的环境与基于执行的验证共同锻造新想法。（未核实）
* [只用热门仓库](只用热门仓库.md) - 构造任务实例时聚焦热门仓库，因为它们维护更好、有清晰的贡献指南、测试覆盖更好。（未核实）
* [固定训练代码与预算](固定训练代码与预算.md) - DataComp flips the traditional benchmarking paradigm by holding the entire training code and computational budget consta…（未核实）
* [增大 RoPE 基期](增大-RoPE-基期.md) - 长上下文微调时把旋转位置编码的基期从 10,000 增大到 1,000,000，而不是线性缩小频率。（未核实）
* [复用已有词表 token](复用已有词表-token.md) - 用已有词表中已有的 token 序列表示 API 调用标记，从而无需修改语言模型词表。（未核实）
* [小而简单的动作集](小而简单的动作集.md) - In contrast to the Linux Shell’s granular, highly configurable action space, SWE-agent’s ACI offers a small set of simpl…（未核实）
* [师生是同一个模型](师生是同一个模型.md) - In System 2 distillation, the teacher and student model are the same language model, but applied differently, either wit…（未核实）
* [开源栈加真实数据换真实感](开源栈加真实数据换真实感.md) - 用支撑众多在役网站的开源库自建站点，并从真实对应站点导入数据，以获得环境的真实感。（未核实）
* [形式化效用检查](形式化效用检查.md) - AgentDojo evaluates agents and attackers with respect to formal utility checks computed over the environment state, rath…（未核实）
* [指令层级](指令层级.md) - An instruction hierarchy explicitly defines how models should behave when instructions of different priorities conflict.（未核实）
* [按提示自适应分配算力](按提示自适应分配算力.md) - 应采用自适应的 compute-optimal 策略：按提示选择具体的测试时算力用法，以最好地利用额外计算。（未核实）
* [接外部求解器](接外部求解器.md) - 与其把算术和规划题塞进训练语料，更自然的做法是把语言模型接到计算器、通用符号规划器这类保证给出正确答案的工具上。（未核实）
* [检索单元是必要设计决策](检索单元是必要设计决策.md) - Before a learned dense retriever is used to retrieve from a corpus, an imperative design decision is the retrieval unit…（未核实）
* [检索外包给搜索引擎](检索外包给搜索引擎.md) - 用现成搜索引擎承担检索而不是改进文档检索，可复用其强大且更新的索引，并把精力放在用搜索引擎回答问题这一更高层任务上。（未核实）
* [混入自然语言批次](混入自然语言批次.md) - 为保留自然语言理解能力，从自然语言数据集中采样一小部分批次混入训练。（未核实）
* [独立部署换取可复现](独立部署换取可复现.md) - 让环境独立运行、不依赖线上网站以获得可复现性，从而避开验证码、内容变动与配置变化等妨碍跨系统公平比较的问题。（未核实）
* [用执行反馈选数据](用执行反馈选数据.md) - 不用人类反馈，而用执行反馈来筛选训练数据。（未核实）
* [用智能体评智能体](用智能体评智能体.md) - Agent-as-a-Judge uses agentic systems to evaluate agentic systems, retaining the cost-effectiveness of LLM-as-a-Judge wh…（未核实）
* [直接采集真实网站](直接采集真实网站.md) - 构建 web agent 数据时不重造模拟网站，而是直接操作真实网站并对其环境拍快照，以避免模拟环境过于简化。（未核实）
* [训练方法组合](训练方法组合.md) - WebGPT 表现最好的模型组合了行为克隆（监督微调）与对奖励模型的拒绝采样；当推理算力更受限时强化学习也带来一定收益。（未核实）
* [训练神经 API 检索器](训练神经-API-检索器.md) - 为避免在大型 API 池中人工挑选，可训练一个神经 API 检索器，按指令推荐相关 API 再交给模型做多轮决策。（未核实）
* [轻量记忆加重量生成](轻量记忆加重量生成.md) - MemoRAG 采用双系统架构：一个轻量但长程的系统充当记忆模块，一个重量但表达力强的系统负责生成最终答案。（未核实）
* [高质量数据加权采样](高质量数据加权采样.md) - 构建预训练语料时可提高高质量数据源的权重，例如让 Wikipedia 这类高质量数据集在一个完整 epoch 中被重复看到最多 3 次。（未核实）
