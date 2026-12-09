# dsh-scribe

把会话与文档蒸馏成**可交付的 OKF 知识包**的 [DeepSeek Harness](https://www.deepseek.com/harness/) 插件：每条概念都能追回原文，交互全在右侧面板里完成。

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-425-brightgreen.svg)](test)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-339933.svg)](package.json)
[![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb.svg)](https://www.deepseek.com/harness/)

**[▶ 点开就能看：示例知识库（881 条概念 · 128 篇论文）](https://lime634.github.io/dsh-scribe/demo/)** —— 不用安装、不花 token，直接看成品长什么样。

![按类型与主题钻取的树视图](docs/viewer-tree.png)

## 它是什么

一条概念 = 一个 Markdown 文件，带类型、断言、逐字引文和可点开的出处。模型只参与"抽取"这一步，其余（切段、引文校验、判重、落盘、建索引）都是确定性代码，可重放。

> 知识库是 Agent 的，不是人的。用户自己的观点、需求、偏好默认不进包，除非他明确要求记下来。

产物是 OKF 包：目录里放 `index.md`、概念文件与 `log.md`，可以被别的 agent 直接读，也可以打包发给别人。

## 为什么

对话里产出的结论、规范条款、可复现的做法，通常会话一关就没了。dsh-scribe 把它们写成**能被下一个人（或下一个 agent）读到**的条目，并且每条都能追回原文。

三条硬约束决定了它的形状：

- **引文必须逐字**：抽取出的断言必须能在原文里找到连续子串，否则丢；
- **概念不可原地改**：只有 add / retire / noop，历史不被覆盖；
- **召回是显式动作**：默认不往上下文里塞任何东西，开了也只多一段约 53 token 的库指针。

## 能做什么

| 能力 | 说明 |
|---|---|
| 会话蒸馏 | 只处理游标之后的新消息，按段推进，随时可停、可续 |
| 文档 / 网址入库 | 一份长文档切成多段，跨段引用同一条概念时去重 |
| 逐字引文闸门 | 英文原文、中文断言的跨语言场景降级为警告而不是丢弃 |
| 概念不可变 | 新增 / 退休 / 无变化三种决策，写进 `log.md`，历史可回放 |
| 先验标记 | 来源决定这条是"模型本来就知道"还是"必须查库"，写进 frontmatter |
| 面板优先 | 预览代价、按段续跑、放宽额度、翻库搜索、包管理都不用打命令 |
| 树视图 | 包 → 类型 → 主题 → 条目四层，可钻取、可搜索，纯内联 SVG |
| 零成本示例 | 随插件附一份 881 条概念的示例包，装完即可打开，不花 token |
| 会话视图标签页 | 顶部「知识库」标签页与独立仪表盘同一份渲染，15 秒刷新，看本会话产出与库构成 |
| 影响记录 | 召回、翻库（面板/命令/CLI 三入口）、蒸馏产出都记一笔；页面里写明它证明"参与"不证明"因果" |
| 子 agent 入口 | 按子任务文本匹配最相关的包，只给入口不给闸门，替掉全库地图（约 143 vs 329 token） |

## 安装

DSH 的插件安装收四种地址，挑一种即可。插件不发布到 npm，所以没有 `npm i` 这条路。

| 方式 | 怎么做 | 适合 |
|---|---|---|
| 插件市场索引 | 插件 → 发现 → 添加索引源：`https://lime634.github.io/dsh-scribe/market/index.json` | 一键装、能看到更新 |
| git 提交直装 | 插件 → 安装，填 `github:Lime634/dsh-scribe#<提交 SHA>`（SHA 从提交历史或 Release 说明里取） | 不要索引，按提交固定 |
| 发行版 tarball | 在 Releases 页下载附件 `.tgz`，填 `file:/绝对路径/文件名.tgz` | 内网、离线 |
| 本地目录 | profile 的 `dependencies` 写 `link:/path/to/dsh-scribe` | 改代码 |

索引托管在 GitHub Pages（`raw.githubusercontent.com` 与 `cdn.jsdelivr.net` 在部分网络下不通，所以不走那两个）。市场条目按 **git 提交**固定，装到的是仓库里某一次提交，不是"最新"。

本地目录这一种的 profile 片段：

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

配置项、默认值与说明都在 [`cordis.patch.yml`](cordis.patch.yml) 里，逐条带注释。

安装后右侧栏会出现「知识库」面板；第一次打开还没有任何包时，点 **看示例** 就能看到随插件附带的 881 条示例知识库。

只要知识包、不装插件：`examples/agent-engineering/` 本身就是一份完整 OKF 包，`git clone` 后把目录拷进库目录即可；面板里也能整目录下载。

## 用法

命令（对话里输入）：

| 命令 | 作用 |
|---|---|
| `/scribe run` | 读本会话的新消息 → 抽成断言（带逐字引用）→ 判重 → 写进包 |
| `/scribe ingest <文件\|网址> [--span]` | 把一份文档抽成同一个包里的概念 |
| `/scribe ask <主题>` | 翻库：命中数、类型分布、候选标题 |
| `/scribe eval [--verbose]` | 检索质量的固定 36 题评测（含留出集） |
| `/scribe map` | 重建注入用的库地图 |
| `/scribe lint [deliver]` | 检查包合规性与本机信息泄漏 |
| `/scribe status` | 条数、游标、今日 token、连续失败次数 |
| `/scribe viz [包名]` | 把包渲染成树视图并在浏览器打开 |
| `/scribe verify <路径>` | 人确认一条（`verified` 只能由人写） |
| `/scribe lib …` | 包的启用/停用/采用/回收站 |

右侧面板（不用打命令）：翻库搜索、库体检、检索自检、召回开关、包管理、蒸馏前预览代价。

## 示例包与来源

`examples/agent-engineering/` 是一份用 128 篇论文蒸馏出来的示例包：**881 条概念、1573 条关系**，覆盖知识库与蒸馏、工具使用、代码工程、算法与数据、语言学、设计哲学等主题。

它同时是：

- 插件里 `/okf/sample` 和面板「看示例」按钮的数据源（纯静态渲染，不调用模型）；
- 页面 [`demo/index.html`](demo/index.html) 的构建输入，也就是上面那个 Pages 链接；
- 写法参考：新写概念时可以对照它的 `sources` 与 `related`。

**蒸馏了哪些论文：[PAPERS.md](PAPERS.md)** —— 由 `tools/papers.mjs` 从每条概念的 `sources:` 字段自动抽出，共 109 个可追溯来源（101 篇 arXiv 论文 + 8 篇标准与工程文献），并标注每一篇被多少条概念引用。清单是生成出来的，不会跟包漂移。

```bash
node tools/papers.mjs --dir examples/agent-engineering   # 重新生成论文清单
node tools/build-demo.mjs                                # 重新生成 demo/index.html
```

## 工作原理

```
会话事件 / 文档 ──▶ 切段（按 token 上限，保留重叠）
                        │
                        ▼
                  抽取（唯一一次模型调用）
                        │
              ┌─────────┴─────────┐
              ▼                   ▼
        逐字引文校验          判重（同论文 + 断言相似）
              │                   │
              └─────────┬─────────┘
                        ▼
             add / retire / noop → 落盘 → 重建 index.md / log.md
```

预算在流水线外面：每次调用前先算"这段要花多少、今天还剩多少"，不够就停下来把已完成的段提交掉，并在面板里给出「放宽到多少」或「只跑前 N 段」。

## 设计依据

这版设计不是拍脑袋来的，几条关键结论都有实测：

| 结论 | 依据 |
|---|---|
| 检索在自然问法下很弱（Top1 16.7%，留出集 1/12） | 36 题评测，`evals/retrieval-cases.json` |
| 论文知识与模型先验高度重合，不改变决策 | 裸问 vs 附库对照，6/6 同答 |
| 只有"与先验相反 + 本机实测"的条目会改变回答 | 数字题 0/6 → 6/6，判断题 0/3 → 3/3 |
| 抽取器自身方差 ≈ 11% CV | 三次独立抽取 |

## 目录结构

```
.
├── index.js            # 宿主接线：命令、系统提示段、HTTP 面板接口
├── client.js           # 浏览器侧：右侧面板（React，无构建步骤）
├── src/                # 全部逻辑
│   ├── ingest.js       # 切段 → 抽取 → 闸门 → 落盘
│   ├── quotes.js       # 逐字引文校验（含跨语言降级）
│   ├── reconcile.js    # 判重与决策
│   ├── lint.js         # 包级校验（含可交付性）
│   ├── prior.js        # 先验标记：来源决定"是否模型已知"
│   ├── search.js       # 检索唯一实现（CLI、命令、评测共用）
│   ├── budget.js       # 预算估算与"跑多少段"的规划
│   ├── influence.js    # 影响记录（召回/翻库/蒸馏，只记标题不记正文）
│   ├── dash.js         # 仪表盘渲染（自包含 HTML）
│   └── viz.js          # 树视图渲染（自包含 HTML）
├── viewer/             # 浏览器侧渲染：旭日图、仪表盘、设计令牌、marked
├── examples/           # 示例包（agent-engineering 881 条 + 3 条最小样例）
├── demo/               # Pages 用的静态演示页（由 tools/build-demo.mjs 生成）
├── tools/              # 随插件安装的 CLI 与构建脚本
├── evals/              # 36 题固定评测用例（含留出集）
├── skills/okf.md       # 给 agent 的写法与翻库规范
└── test/               # 425 个测试，`node --test`
```

## 开发

要求 Node ≥ 20，无运行时依赖。

```bash
node --test test/               # 425 个测试（1 个依赖真实语料的用例在缺语料时自动跳过）
node cli.js lint examples/okf   # 校验仓库里那份 3 条概念的样例包
node tools/ask.mjs "主题" --lib /path/to/okf-lib   # 翻库
```

贡献前请读 [CONTRIBUTING.md](CONTRIBUTING.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 变更记录

历次改了什么见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

[MIT](LICENSE)
