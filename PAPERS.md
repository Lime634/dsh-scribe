# 蒸馏来源清单

这份清单是 `examples/agent-engineering` 这个示例知识包的**出处账本**，由 `tools/papers.mjs`
从每条概念的 `sources:` 字段里抽出来，不是手工维护的——手写清单会跟包漂移，抽取不会。

- 概念文件：881 个
- 可追溯来源：**109** 个（arXiv 论文 101 篇，标准与工程文献 8 篇）
- 抽取记录里的投放量是 128 篇；合并去重后仍被概念引用的是上面这些，其余未产出留存概念

同一篇论文常被多条概念引用；表里最后一列是"被多少条概念引用"，可用来判断哪几篇是本包的主要来源。

## arXiv 论文（101）

| # | 标题 | arXiv | 引用概念数 |
|---|---|---|---|
| 1 | [HNSW 可导航小世界图](https://arxiv.org/abs/1603.09320) | `1603.09320` | 3 |
| 2 | [Datasheets for Datasets](https://arxiv.org/abs/1803.09010) | `1803.09010` | 12 |
| 3 | [BERT Rediscovers the Classical NLP Pipeline](https://arxiv.org/abs/1905.05950) | `1905.05950` | 11 |
| 4 | [BPE-Dropout: Simple and Effective Subword Regularization](https://arxiv.org/abs/1910.13267) | `1910.13267` | 8 |
| 5 | [缩放律：语言模型的幂律](https://arxiv.org/abs/2001.08361) | `2001.08361` | 4 |
| 6 | [A Primer in BERTology: What we know about how BERT works](https://arxiv.org/abs/2002.12327) | `2002.12327` | 10 |
| 7 | [DPR：稠密段落检索](https://arxiv.org/abs/2004.04906) | `2004.04906` | 5 |
| 8 | [ColBERT：延迟交互检索](https://arxiv.org/abs/2004.12832) | `2004.12832` | 3 |
| 9 | [RAG：检索增强生成](https://arxiv.org/abs/2005.11401) | `2005.11401` | 15 |
| 10 | [GPT-3：少样本学习](https://arxiv.org/abs/2005.14165) | `2005.14165` | 2 |
| 11 | [Knowledge Distillation: A Survey](https://arxiv.org/abs/2006.05525) | `2006.05525` | 6 |
| 12 | [The Pile: An 800GB Dataset of Diverse Text for Language Modeling](https://arxiv.org/abs/2101.00027) | `2101.00027` | 5 |
| 13 | [BEIR：零样本检索基准](https://arxiv.org/abs/2104.08663) | `2104.08663` | 8 |
| 14 | [LoRA：低秩适配](https://arxiv.org/abs/2106.09685) | `2106.09685` | 5 |
| 15 | [Evaluating Large Language Models Trained on Code](https://arxiv.org/abs/2107.03374) | `2107.03374` | 9 |
| 16 | [Deduplicating Training Data Makes Language Models Better](https://arxiv.org/abs/2107.06499) | `2107.06499` | 10 |
| 17 | [FLAN：指令微调](https://arxiv.org/abs/2109.01652) | `2109.01652` | 7 |
| 18 | [Show Your Work: Scratchpads for Intermediate Computation with Language Models](https://arxiv.org/abs/2112.00114) | `2112.00114` | 6 |
| 19 | [WebGPT: Browser-assisted question-answering with human feedback](https://arxiv.org/abs/2112.09332) | `2112.09332` | 6 |
| 20 | [Chain-of-Thought Prompting Elicits Reasoning in Large Language Models](https://arxiv.org/abs/2201.11903) | `2201.11903` | 15 |
| 21 | [Self-Consistency 采样](https://arxiv.org/abs/2203.11171) | `2203.11171` | 20 |
| 22 | [PaLM：大规模路径](https://arxiv.org/abs/2204.02311) | `2204.02311` | 1 |
| 23 | [OPT：开放预训练模型](https://arxiv.org/abs/2205.01068) | `2205.01068` | 2 |
| 24 | [FlashAttention：IO 感知的精确注意力](https://arxiv.org/abs/2205.14135) | `2205.14135` | 6 |
| 25 | [CodeT: Code Generation with Generated Tests](https://arxiv.org/abs/2207.10397) | `2207.10397` | 9 |
| 26 | [ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629) | `2210.03629` | 9 |
| 27 | [Program of Thoughts Prompting: Disentangling Computation from Reasoning for Nume](https://arxiv.org/abs/2211.12588) | `2211.12588` | 11 |
| 28 | [Constitutional AI](https://arxiv.org/abs/2212.08073) | `2212.08073` | 7 |
| 29 | [Self-Instruct: Aligning Language Models with Self-Generated Instructions](https://arxiv.org/abs/2212.10560) | `2212.10560` | 12 |
| 30 | [Toolformer: Language Models Can Teach Themselves to Use Tools](https://arxiv.org/abs/2302.04761) | `2302.04761` | 17 |
| 31 | [The Impact of AI on Developer Productivity: Evidence from GitHub Copilot](https://arxiv.org/abs/2302.06590) | `2302.06590` | 1 |
| 32 | [间接提示注入](https://arxiv.org/abs/2302.12173) | `2302.12173` | 5 |
| 33 | [LLaMA：开放基础模型](https://arxiv.org/abs/2302.13971) | `2302.13971` | 3 |
| 34 | [GPT-4 技术报告](https://arxiv.org/abs/2303.08774) | `2303.08774` | 3 |
| 35 | [Reflexion：语言化反思](https://arxiv.org/abs/2303.11366) | `2303.11366` | 2 |
| 36 | [RepoCoder: Repository-Level Code Completion Through Iterative Retrieval and Gene](https://arxiv.org/abs/2303.12570) | `2303.12570` | 10 |
| 37 | [HuggingGPT: Solving AI Tasks with ChatGPT and its Friends in Hugging Face](https://arxiv.org/abs/2303.17580) | `2303.17580` | 6 |
| 38 | [Generative Agents：生成式社会模拟](https://arxiv.org/abs/2304.03442) | `2304.03442` | 1 |
| 39 | [Teaching Large Language Models to Self-Debug](https://arxiv.org/abs/2304.05128) | `2304.05128` | 8 |
| 40 | [Learning to Compress Prompts with Gist Tokens](https://arxiv.org/abs/2304.08467) | `2304.08467` | 9 |
| 41 | [LLM+P: Empowering Large Language Models with Optimal Planning Proficiency](https://arxiv.org/abs/2304.11477) | `2304.11477` | 10 |
| 42 | [DataComp: In search of the next generation of multimodal datasets](https://arxiv.org/abs/2304.14108) | `2304.14108` | 8 |
| 43 | [StarCoder: may the source be with you!](https://arxiv.org/abs/2305.06161) | `2305.06161` | 5 |
| 44 | [Tree of Thoughts: Deliberate Problem Solving with Large Language Models](https://arxiv.org/abs/2305.10601) | `2305.10601` | 14 |
| 45 | [查询改写提升检索](https://arxiv.org/abs/2305.14283) | `2305.14283` | 5 |
| 46 | [Gorilla: Large Language Model Connected with Massive APIs](https://arxiv.org/abs/2305.15334) | `2305.15334` | 17 |
| 47 | [DPO：直接偏好优化](https://arxiv.org/abs/2305.18290) | `2305.18290` | 4 |
| 48 | [RepoBench: Benchmarking Repository-Level Code Auto-Completion Systems](https://arxiv.org/abs/2306.03091) | `2306.03091` | 7 |
| 49 | [针对 LLM 集成应用的提示注入](https://arxiv.org/abs/2306.05499) | `2306.05499` | 3 |
| 50 | [Mind2Web: Towards a Generalist Agent for the Web](https://arxiv.org/abs/2306.06070) | `2306.06070` | 8 |
| 51 | [LLM 与知识图谱的统一综述](https://arxiv.org/abs/2306.08302) | `2306.08302` | 4 |
| 52 | [MiniLLM: On-Policy Distillation of Large Language Models](https://arxiv.org/abs/2306.08543) | `2306.08543` | 10 |
| 53 | [Textbooks Are All You Need](https://arxiv.org/abs/2306.11644) | `2306.11644` | 7 |
| 54 | [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172) | `2307.03172` | 14 |
| 55 | [WebArena: A Realistic Web Environment for Building Autonomous Agents](https://arxiv.org/abs/2307.13854) | `2307.13854` | 11 |
| 56 | [对抗性越狱攻击](https://arxiv.org/abs/2307.15043) | `2307.15043` | 3 |
| 57 | [ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs](https://arxiv.org/abs/2307.16789) | `2307.16789` | 11 |
| 58 | [AgentBench: Evaluating LLMs as Agents](https://arxiv.org/abs/2308.03688) | `2308.03688` | 12 |
| 59 | [A Survey on Large Language Model based Autonomous Agents](https://arxiv.org/abs/2308.11432) | `2308.11432` | 9 |
| 60 | [Code Llama: Open Foundation Models for Code](https://arxiv.org/abs/2308.12950) | `2308.12950` | 10 |
| 61 | [Metrics-Based Evaluation and Comparison of Visualization Notations](https://arxiv.org/abs/2308.16353) | `2308.16353` | 4 |
| 62 | [Data-Juicer: A One-Stop Data Processing System for Large Language Models](https://arxiv.org/abs/2309.02033) | `2309.02033` | 5 |
| 63 | [思维链的机制分析](https://arxiv.org/abs/2309.02427) | `2309.02427` | 4 |
| 64 | [Large Language Models as Optimizers](https://arxiv.org/abs/2309.03409) | `2309.03409` | 11 |
| 65 | [RAGAS：RAG 评测框架](https://arxiv.org/abs/2309.15217) | `2309.15217` | 5 |
| 66 | [LLMLingua: Compressing Prompts for Accelerated Inference of Large Language Model](https://arxiv.org/abs/2310.05736) | `2310.05736` | 10 |
| 67 | [SWE-bench: Can Language Models Resolve Real-World GitHub Issues?](https://arxiv.org/abs/2310.06770) | `2310.06770` | 11 |
| 68 | [MemGPT: Towards LLMs as Operating Systems](https://arxiv.org/abs/2310.08560) | `2310.08560` | 18 |
| 69 | [Self-RAG：自反思检索](https://arxiv.org/abs/2310.11511) | `2310.11511` | 19 |
| 70 | [Levels of AGI：AGI 分级](https://arxiv.org/abs/2311.02462) | `2311.02462` | 2 |
| 71 | [Mamba：选择性状态空间](https://arxiv.org/abs/2312.00752) | `2312.00752` | 11 |
| 72 | [稠密检索的上下文压缩](https://arxiv.org/abs/2312.06648) | `2312.06648` | 5 |
| 73 | [检索增强生成综述](https://arxiv.org/abs/2312.10997) | `2312.10997` | 11 |
| 74 | [Corrective Retrieval Augmented Generation](https://arxiv.org/abs/2401.15884) | `2401.15884` | 12 |
| 75 | [RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059) | `2401.18059` | 14 |
| 76 | [稀疏混合专家综述](https://arxiv.org/abs/2402.07630) | `2402.07630` | 1 |
| 77 | [A Survey on Knowledge Distillation of Large Language Models](https://arxiv.org/abs/2402.13116) | `2402.13116` | 10 |
| 78 | [InjecAgent：工具集成 agent 的注入](https://arxiv.org/abs/2403.02691) | `2403.02691` | 6 |
| 79 | [Adaptive-RAG: Learning to Adapt Retrieval-Augmented Large Language Models throug](https://arxiv.org/abs/2403.14403) | `2403.14403` | 9 |
| 80 | [RULER：真实上下文长度评测](https://arxiv.org/abs/2404.06654) | `2404.06654` | 10 |
| 81 | [OSWorld: Benchmarking Multimodal Agents for Open-Ended Tasks in Real Computer En](https://arxiv.org/abs/2404.07972) | `2404.07972` | 9 |
| 82 | [指令层级](https://arxiv.org/abs/2404.13208) | `2404.13208` | 8 |
| 83 | [A Survey on the Memory Mechanism of Large Language Model based Agents](https://arxiv.org/abs/2404.13501) | `2404.13501` | 6 |
| 84 | [GraphRAG: 基于实体图的可查询摘要](https://arxiv.org/abs/2404.16130) | `2404.16130` | 5 |
| 85 | [检索增强生成的上下文工程](https://arxiv.org/abs/2404.17140) | `2404.17140` | 9 |
| 86 | [HippoRAG: 神经生物学启发的长期记忆](https://arxiv.org/abs/2405.14831) | `2405.14831` | 4 |
| 87 | [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793) | `2405.15793` | 14 |
| 88 | [tau-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains](https://arxiv.org/abs/2406.12045) | `2406.12045` | 5 |
| 89 | [AgentDojo：agent 安全评测](https://arxiv.org/abs/2406.13352) | `2406.13352` | 4 |
| 90 | [The FineWeb Datasets: Decanting the Web for the Finest Text Data at Scale](https://arxiv.org/abs/2406.17557) | `2406.17557` | 8 |
| 91 | [Agentless: Demystifying LLM-based Software Engineering Agents](https://arxiv.org/abs/2407.01489) | `2407.01489` | 12 |
| 92 | [Distilling System 2 into System 1](https://arxiv.org/abs/2407.06023) | `2407.06023` | 13 |
| 93 | [OpenHands: An Open Platform for AI Software Developers as Generalist Agents](https://arxiv.org/abs/2407.16741) | `2407.16741` | 4 |
| 94 | [Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model](https://arxiv.org/abs/2408.03314) | `2408.03314` | 7 |
| 95 | [MemoRAG: Boosting Long Context Processing with Global Memory-Enhanced Retrieval](https://arxiv.org/abs/2409.05591) | `2409.05591` | 14 |
| 96 | [LightRAG: 轻量图检索增强](https://arxiv.org/abs/2410.05779) | `2410.05779` | 9 |
| 97 | [Agent-as-a-Judge: Evaluate Agents with Agents](https://arxiv.org/abs/2410.10934) | `2410.10934` | 9 |
| 98 | [Redefining Affordance via Computational Rationality](https://arxiv.org/abs/2501.09233) | `2501.09233` | 10 |
| 99 | [CaMeL：按能力设计防提示注入](https://arxiv.org/abs/2503.18813) | `2503.18813` | 7 |
| 100 | [Cognitive Affordances in Visualization: Related Constructs, Design Factors, and](https://arxiv.org/abs/2509.09510) | `2509.09510` | 8 |
| 101 | [AlphaResearch: Accelerating New Algorithm Discovery with Language Models](https://arxiv.org/abs/2511.08522) | `2511.08522` | 13 |

## 标准与工程文献（8）

| # | 标题 | 站点 | 引用概念数 |
|---|---|---|---|
| 1 | [十二要素应用](https://12factor.net/) | 12factor.net | 5 |
| 2 | [六边形架构](https://alistair.cockburn.us/hexagonal-architecture/) | alistair.cockburn.us | 9 |
| 3 | [Out of the Tar Pit：状态与复杂度](https://curtclifton.net/papers/MoseleyMarks06a.pdf) | curtclifton.net | 9 |
| 4 | [CQRS 命令查询职责分离](https://martinfowler.com/bliki/CQRS.html) | martinfowler.com | 7 |
| 5 | [事件溯源](https://martinfowler.com/eaaDev/EventSourcing.html) | martinfowler.com | 8 |
| 6 | [语义化版本规范](https://semver.org/) | semver.org | 8 |
| 7 | [RFC 760：Postel 原则](https://www.rfc-editor.org/rfc/rfc760.txt) | www.rfc-editor.org | 10 |
| 8 | [W3C PROV-O 出处本体](https://www.w3.org/TR/prov-o/) | www.w3.org | 5 |

## 复现

```bash
node tools/papers.mjs --dir examples/agent-engineering     # 打印
node tools/papers.mjs --out PAPERS.md                     # 重新生成本文件
```
