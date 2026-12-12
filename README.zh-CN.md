<p align="center" dir="ltr">
  <a href="README.md">English</a> ·
  <b>简体中文</b>
</p>

<p align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  会话与文档 → <strong>OKF 知识包</strong><br>
  <sub>DeepSeek Harness 插件 · 逐字引文 · 只增不删的历史 · 面板、仪表盘、树视图</sub>
</p>

<p align="center">
  <a href="https://github.com/Lime634/dsh-scribe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Lime634/dsh-scribe/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/Lime634/dsh-scribe/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="package.json"><img alt="Node >= 20" src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square"></a>
  <a href="https://www.deepseek.com/harness/"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb?style=flat-square"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dashboard-dark.png">
    <img src="docs/assets/dashboard-light.png" width="100%" alt="dsh-scribe 仪表盘：知识包构成、项目状态、本会话产出与影响记录">
  </picture>
</p>

<p align="center"><sub><code>/okf/dash</code> 仪表盘：知识包构成、项目、本会话产出、影响记录。</sub></p>

dsh-scribe 是 DeepSeek Harness（DSH）的插件。它读取会话事件或文档文件，抽取断言，逐条核对断言与原文中的连续引文，再与既有知识包判重，最后写出带 YAML frontmatter 的 Markdown 概念文件。产物是一个 OKF 知识包：编辑器可直接读，词面索引（以及可选的语义索引）可检索，DSH agent 可通过命令与 13 个工具查询；同一份数据还渲染成侧边栏面板、独立仪表盘和自包含树视图。

## 目录

- [入口](#入口)
- [功能](#功能)
- [流水线](#流水线)
- [知识包结构](#知识包结构)
- [会话蒸馏](#会话蒸馏)
- [文档抽取](#文档抽取)
- [检索](#检索)
- [侧边栏面板](#侧边栏面板)
- [仪表盘](#仪表盘)
- [树视图](#树视图)
- [蓝图层](#蓝图层)
- [命令](#命令)
- [Agent 工具](#agent-工具)
- [配置](#配置)
- [宿主接线](#宿主接线)
- [安装](#安装)
- [开发](#开发)
- [边界](#边界)
- [License](#license)

## 入口

| 入口 | 形式 | 覆盖 |
|---|---|---|
| 命令 | `/scribe …` | 蒸馏、抽取、检索、体检、状态、树渲染、确认、库管理 |
| 命令 | `/blueprint …` | 案例校验、蓝图构建与填料、策划、验收、签字、项目流程 |
| Agent 工具 | 13 个 `scribe_*` | 同样的操作，参数为 JSON，输出为结构化对象 |
| 侧边栏面板 | 知识库面板 | 概览、项目、检索、源 |
| 浏览器页面 | `/okf/dash`、`/okf/viz/<key>`、`/okf/sample` | 仪表盘、单包树视图、随包示例 |
| 命令行 | `node tools/ask.mjs`、`node tools/blueprint/*.mjs` | 零模型检索、确定性的蓝图步骤 |

## 功能

- **会话蒸馏。** 读取结构化会话事件，跳过不能当证据的材料，把其余部分切成有 token 上限的段，让模型给出带引文的断言。每个会话有一个游标记录最后处理的序号，重复运行只处理新消息。
- **文档抽取。** 读取 `md`、`txt`、URL 抓取的 HTML、`docx`、`pptx`，以及经 `pdftotext` 转换的 `pdf`；按标题切段，走同一条抽取与校验路径。内容哈希保证同一份文档不被重复抽取。
- **逐字闸门。** 只有归一化（去掉标点与空白）后仍是原文连续子串的引文才被接受；用省略号拼接的引文一律拒绝。断言对引文的覆盖率、自足性和确定性另有检查。
- **只增不删的概念历史。** 概念以 `status: draft` 写入；只存在 `add`、`retire`、`no-op` 三种操作。被弃用的概念保留正文，改为 `status: deprecated`，可写 `superseded_by`，变更追加到 `log.md`；正文不会被原地改写。
- **可交付性闸门。** 断言的出处必须是公开 URL、随包交付的文件，或具名证言（`human:<id>`）。读者打不开的路径会被逐条丢弃；显式要求时复制进 `assets/`。
- **判重。** 同一次运行内的断言按 token Jaccard（0.75）去重；模型对最接近的既有概念做关系判定；随后对整包做一次机械比对（Jaccard 0.9），近似重复降级为 `no-op`。
- **检索。** 命令、命令行、面板、评测共用同一份词面实现（IDF 加权、查询覆盖率、长度归一化）。可选的语义层（`Xenova/bge-small-zh-v1.5`，经 `@huggingface/transformers`）用倒数排名融合合并。
- **面板。** 四个视图：概览（计数、蒸馏预览与运行、体检、召回开关）、项目（推进、策划、报告、验收、导出、删除）、检索、源（收起产出、采用、启用停用、从目录或 git 地址添加）。
- **仪表盘与树视图。** 两者都是由同一份知识包数据渲染的自包含 HTML 页面；树视图内联 JavaScript 与 CSS，不依赖 CDN。
- **蓝图层。** 案例按四张表校验；同族案例机械合并成蓝图骨架；槽从包内概念找填料；策划、执行报告与验收把蓝图推进成带闸门的项目。
- **额度账本。** 每次模型调用按天、按次计入账本；面板在运行前给出估算，可临时放宽本次或当天的上限，放宽记录写在库的状态目录而不是插件配置里。
- **并发控制。** 进程内队列加文件租约（`O_EXCL` + 过期时间），同一个包目录的写者串行。
- **影响记录。** 召回注入、带命中的翻库、被打开的概念、蒸馏产出，都按会话追加到 `<库>/.state`，作为本机记录。

## 流水线

```text
会话事件 ─┐
          ├─ 过滤 ─ 切段 ─ 抽取 ─ 引文闸门 ─ 可交付性闸门 ─ 判重
文档/URL ─┘                                    │
                                               ├─ 关系判定（包里已有概念时调用模型）
                                               ├─ add / retire / no-op
                                               ├─ 原子写入概念文件
                                               ├─ 重建 index.md 与各目录索引
                                               ├─ 追加 log.md
                                               └─ 提交游标（只在写盘之后）
```

## 知识包结构

库是目录树，包是树里的一个 OKF bundle。

```text
<库>/
├── packs/<slug>/            启用；唯一被检索扫描的目录
├── disabled/<slug>/         停用；物理上不在扫描路径
├── downloads/<slug>/        从目录下载、尚未采用
├── local/<工作区>/          会话蒸馏的产出，每个工作区一个包
├── runs/<slug>/             由蓝图产生的项目目录
├── notes/                   笔记投影（Markdown 笔记 + INDEX.md）
├── .state/                  manifest、锁、额度放宽、影响记录、回收站
├── trash/                   被删除的下载与项目
└── LIBRARY.md               给人看的库目录
```

启用与停用是目录移动，不是布尔位。扫描范围只有 `<库>/packs/`；检索、体检、包列表都只读这个目录。

包内部：

```text
<包>/
├── index.md                 包索引，每次写入后重建
├── log.md                   只追加的变更日志
├── preferences/  constraints/  decisions/  procedures/  facts/
├── cases/                   案例文件（蓝图层）
├── blueprints/              蓝图文件（蓝图层）
├── assets/                  按需复制进包的文件
└── project.json、plan.json、report.json、PLAN.md …   （位于 runs/<slug>/）
```

### 概念文件

```yaml
---
type: Procedure
title: 用临时库跑 lint
description: 没有现成库时先建临时包，再跑体检。
status: stable
sources:
  - id: s1
    resource: https://example.org/spec
generated:
  by: dsh-scribe/0.2.1
  at: 2026-12-10T12:00:00.000Z
verified:
  - by: human:owner
    at: 2026-12-10T12:30:00.000Z
prior: likely
---
先建临时包，跑体检，保留结果。[^s1]

[^s1]: https://example.org/spec
```

| 字段 | 取值 / 含义 |
|---|---|
| `type` | `Preference`、`Constraint`、`Decision`、`Procedure`、`Fact` |
| `title` | 至多 40 字；转为文件名后作为概念 id |
| `description` | 至多 120 字，优先在标点处截断 |
| `status` | `draft`、`stable`、`deprecated` |
| `sources[]` | `id`、`resource`，可选 `title` / `author` |
| `generated` | `by`（生产者标识）与 `at`（RFC 3339 时间） |
| `verified[]` | `by`（`human:<id>` 或 `ai:<id>`）与 `at`；时间必须不早于 `generated.at` |
| `superseded_by` | 指向替代概念的包内绝对路径（仅 deprecated 概念） |
| `prior` | `likely`（模型大概率已知的参考资料）、`unlikely`（本项目实测或具名证言）、`unknown` |
| `stale_after` | 可选的 RFC 3339 时间 |

信任层是推导出来的，不落盘：当前 `verified[]` 中有 `human:` 记录为 `human-reviewed`；只有机器签名为 `machine-confirmed`；其余为 `unverified`。

## 会话蒸馏

### 输入与游标

会话事件按序号排好。每个会话一个游标记录最后一次提交的序号，只有其后的新事件参与处理。游标在写盘成功后前移，一次只推进一个段，因此中断后从最后提交的段继续，而不是从旧游标重来。

切段前先过滤：

- 工具输出默认丢弃，只有被标记为错误、或开头 200 字符像错误的才保留；保留下来的工具输出最多 2 000 字符。
- 助手消息截断到 400 字符。
- 段前附带 `contextTurns`（默认 2）轮上下文，只用于消解指代，不产出断言；其总长度上限为 800 估计 token。

### 切段

切段同时用汉字字数与英文词数估计 token，取较大值，按 `maxInputTokens`（默认 4 000）的 90% 做预算。整轮不切开，除非单轮就超预算，此时截断该轮并标记。段带序号区间，支撑按段提交与断点续跑。

### 抽取

一次模型调用收到段内容、上下文轮次、包标题与包内文件清单，返回 `{"claims": [...]}` 形式的 JSON。每段允许一次修复重试；输出宽松解析（容忍代码围栏与前后说明文字）。

每条断言包含：

| 字段 | 含义 |
|---|---|
| `kind` | `preference`、`constraint`、`decision`、`procedure`、`fact` |
| `title` | 至多 40 字 |
| `statement` | 至多 400 字；方括号表示从上下文补入的内容 |
| `quote` | 至多 800 字；必须是原文的连续子串 |
| `speaker` | `user`、`assistant`、`document` |
| `certainty` | `certain`、`hedged` |
| `scope` | `knowledge`（写入包）、`instruction`、`aside` |
| `provenance` | `work`、`document`、`chat` |
| `resource` | `assistant` 断言必填；公开 URL 或包内路径 |
| `declared` | 只在明确要求写入时为 `true`；这是默认不收 `user` 断言的唯一例外 |

### 闸门

断言按顺序通过以下检查才会写入：

1. **形状。** JSON 符合 schema；任何一条形状错误都整批丢弃并重试或进隔离区。
2. **逐字。** 去掉标点与空白后，引文必须是原文的连续子串且至少 6 字符；含 `...` 或 `…` 直接拒绝。断言覆盖率（汉字按 LCS 字符、英文按 LCS token）低于 0.50 失败，低于 0.70 警告。中文断言配英文引文（或反向）降级为不可核警告，不判失败。
3. **自足。** 以指代词开头、或含 `we` / `our` / `the paper` / `该仓库` / `本项目` 等自指措辞的断言被拒绝；含变更史措辞（`改成`、`改为`、`换成`、`仍然`）被拒绝；频率词必须出现在引文里；引文带推测语气时断言不能写成确定。
4. **可交付。** 出处必须是公开 URL、包内文件或 `human:<id>`；`user` 断言允许会话描述符。不可交付的断言逐条丢弃；原文可由 `ingest --export` 复制进 `assets/`。
5. **价值。** 记录"谁说了什么/谁决定了什么"、计划与提议、以代词开头的碎片，作为非知识丢弃。
6. **策略。** 没有出处的 `assistant` 断言、未明确要求写入的 `user` 断言，按规则丢弃，不重试。

### 关系判定

包内已有概念时，按词面相似度挑出至多 12 条候选交给模型，对每条新断言判定关系：

| 关系 | 操作 |
|---|---|
| `duplicate` | `no-op` |
| `unrelated` / `refinement` / `exception` | `add` |
| `contradiction` + 核验通过的撤回原话 | `add` + `retire`（撤回原话要在原文里核对） |
| `contradiction` + 区分变量 | `add`，区分变量记为待办 |
| `contradiction`，无区分变量 | `add`，标未裁决 |
| 判定缺失 | `add`（安全方向） |

随后对整包做一次机械比对：与在用概念的 token Jaccard 达到 0.9 的断言降级为 `no-op`。

### 写盘

`add` 新建文件，写入 `status: draft`、`generated.by`（生产者标识）与 `generated.at`（运行时间），并删除模型可能给出的 `verified` 字段。frontmatter 按固定字段顺序序列化；写入先落临时文件再改名。索引从磁盘上的文件重建，各类型目录索引一并重建，`log.md` 按日期追加一行。`retire` 只改目标的 `status`、`superseded_by`、`verified` 字段并追加日志，有撤回原话时一并写入。`runId` 标记本次操作文件；同一个 `runId` 重放是空操作。

### 中断与失败

每个成功的段写一份断点记录，保存该段断言；中断后继续时不再为这些调用付费。一段失败即停止本次运行：已完成的段先落盘，游标停在最后一个成功段。同一位置连续失败 3 次后跳过该段并记账。失败或被拒的材料写入 `<包>/.scribe/<包名>/quarantine/`，保留原始断言与原因，30 天后清理。空抽取是合法结果：游标照常前移，不写概念。

### 额度

每次模型调用把用量计入当天账本与本次运行计数。默认单次运行 50 000 token、每天 100 000 token；`0` 表示不限。日上限是库级的，不按工作区重置。运行前面板请求预览，按历史均值估算段数与花费；装不下的运行在边界停下，已完成段落盘，并报告剩余段数。面板放宽的上限写在 `<库>/.state/budget.json`，同一处可恢复默认。

### 锁

写者先进入进程内队列，再取 `<库>/.state/locks` 里的文件租约。租约带过期时间，持有者崩溃不会永久占住包；拿不到锁时以 `E_LOCKED` 中止本次运行，游标不动。

### 投影

写盘成功后，`okf` 与 `notes` 两个投影以纯代码运行：

- `okf/`（包本身）是不可变、可交付的那一层。
- `notes/` 是可改、可 grep 的一层：一条概念一个 Markdown 笔记，另有 `INDEX.md`；已有笔记不覆盖，被弃用的概念只在笔记末尾补一行，不删除。

### 影响记录

`recall`、`ask`、`open`、`distill` 事件按会话追加到 `<库>/.state`。仪表盘与面板读这份记录；它记录注入了什么、查了什么、打开了什么、产出了什么，不记录结论为何改变。

## 文档抽取

### 输入

| 输入 | 处理 |
|---|---|
| `http(s)://…` | 抓取；HTML 转文本，接受 `text/html` 与 `text/plain` 响应 |
| `.md`、`.txt` | 直接读取 |
| `.docx` | 从 OOXML zip 中取出 `word/document.xml` 转文本 |
| `.pptx` | 按顺序取幻灯片，一页一段 |
| `.pdf` | 用 `pdftotext -layout` 转文本；缺这个程序时报出可执行的提示 |
| 其他 | 拒绝，并列出支持的格式 |

`--export` 把源文件复制进 `<包>/assets/`，出处记为包内路径；不加时出处是绝对路径或 URL。

### 切段与哈希

Markdown 标题定义段；没有标题的文本按空行切分再合并。段在约 2 600 字符处切分（超过 3 900 字符才强制拆开），短于 400 字符的段与相邻段合并，每份文档至多 24 段。段边界不会切开句子。文档正文的 SHA-256 前缀记入 `ingest.json`；同一份文本与同一出处再次抽取时直接返回，不调模型。

### 抽取式

`--span` 切到抽取式路径：文档切成 60–400 字符的句子，模型只报句子编号，引文由代码按编号切出。引文因此由代码产生，不是模型写的。该路径只能得到单句断言。它的状态键带 `:span` 后缀，两种模式互不覆盖记录。

### 证据

写入的断言在本地保留一份证据账本，记录概念路径、引文与出处。`/scribe why <路径>` 读取操作记录，打印最近三条对应引文。

## 检索

### 词面打分

索引覆盖概念的标题、描述与标签。查询切成汉字二元组、英文词与数字；同义表在查询侧扩展七组词。得分为：

```text
idf(词) 之和 × 命中词数 / 查询词数 ÷ sqrt(文档长度)
```

`--baseline` 去掉同义扩展与覆盖率，用来复现旧公式做对比。

### 语义融合

装好 `@huggingface/transformers` 且模型可用时，用 `Xenova/bge-small-zh-v1.5` 为概念计算向量，缓存在 `<库>/packs/.scribe/vectors/`；模型缓存在 `<库>/packs/.scribe/models/`。词面排名与语义排名用倒数排名融合（默认 alpha 0.7）。没有该依赖时只用词面索引；查询参数 `lexical=1` 强制走词面。

### 评测

`evals/retrieval-cases.json` 有 36 题，其中 12 题留出。`/scribe eval` 报告有效题数、排名、MRR 与 Top-5 结果；`--verbose` 列出未进 Top-5 的题；`--baseline` 跑旧公式。目标概念已不在库里的题按失效处理，不计入指标。

### 诊断

查询后报告库里没有的查询词、区分度太低的词，以及最佳命中对上的查询词数。超过一半查询词不在库里，或最佳命中只对上至多一个稀有词时，给出一行提示。

### 命令行

```bash
node tools/ask.mjs "主题" --top 20
node tools/ask.mjs "主题" --all
node tools/ask.mjs "主题" --pack agent-engineering
node tools/ask.mjs "主题" --lib /path/to/library --baseline
node tools/ask.mjs --slot 族/槽
```

命令行、`/scribe ask` 与面板使用同一份索引与打分代码。

## 侧边栏面板

侧边栏面板注册四个视图，切换时保持各自挂载。

<p align="center">
  <img src="docs/assets/panel-views.gif" width="340" alt="侧边栏面板在概览、项目、检索、源之间切换">
  <br><sub>概览 → 项目 → 检索 → 源（演示数据；循环 GIF）</sub>
</p>

### 概览

- 计数：在用概念、停用概念、包数。
- 蒸馏卡片：预览（段数、估计 token、每段花费、剩余额度）、开始、部分完成后的继续、按段显示进度。
- 额度控制：放宽当天或单次上限，恢复默认。
- 体检：跑包体检（错误数、警告数、实测概念占比），跑检索评测，切换本会话的召回注入。
- 多库时的库切换；项目有变化时的巡检角标；示例包、库目录与刷新的入口。

### 项目

<p align="center">
  <img src="docs/assets/panel-projects.png" width="340" alt="项目行与它的更多菜单">
  <br><sub>项目行：推进、打开，以及策划、报告、验收、填料结果、导出、删除。</sub>
</p>

每个 `runs/<slug>/` 项目一行，显示阶段、被卡住的阶段与材料数。行内动作：推进/查看状态、打开，以及策划、报告、验收、填料结果、Office 导出、删除。新建项目时选包与蓝图，创建 run 目录。

### 检索

查询框调用同一个检索接口，显示语义是否生效、命中数、诊断提示、结果行（标题、类型、先验、分数），并可内联读取概念正文与相关链接。

### 源

分为本地产出、待采用、在用、停用与添加源。添加源支持目录搜索、采用，或直接用 git 地址装入 `packs/`。包行展开后显示蓝图清单、案例文件、各类型概念数与确认状态；确认会写 `verified[]`，AI 签字路径要求对账文件与当前内容哈希一致。

### HTTP 接口

| 路径 | 方法 | 用途 |
|---|---|---|
| `/okf/lib` | GET | 面板数据与动作（`op=state`、`show`、`artifact`、`report`、`watch`、`export`、`project`、`confirm`、`catalog`、`ask`、`concept`、`eval`、`dashboard`、`check`、`distill-preview`、`distill`、`distill-progress`、`budget`、`act`） |
| `/okf/lib/report` | GET / POST | 读取或写入项目报告 |
| `/okf/dash` | GET | 仪表盘页面 |
| `/okf/viz/<key>` | GET | 按包名或已登记目录打开的树页面 |
| `/okf/sample` | GET | 随包示例知识库 |
| `/okf/tokens.css` | GET | 面板与独立页面共用的设计令牌 |

改变状态的动作要求 `x-scribe: 1` 请求头，跨站请求无法设置该头。

## 仪表盘

`/okf/dash` 用库的状态渲染一页：

- KPI 行：包数、概念数、召回次数与 token、翻库次数与命中数、打开概念数、蒸馏次数、当天产出概念数。
- 本会话产出：本会话写入的概念、蒸馏次数、召回 token、最近查询。
- 知识包构成：每个包按类型与主题的概念数。
- 项目：最近 run 的阶段与被卡住的阶段。
- 近七天最常被用到的概念（命中与打开合计）。
- 本会话的库事件时间线，连续召回注入合并为一条。
- 停用包数与停用概念数。

## 树视图

`/scribe viz [包名]` 写出一个自包含 HTML 文件（有 web 宿主时返回同源 URL）。页面按包 → 类型 → 主题 → 概念渲染，带详情面板、反向链接与搜索。JavaScript 与 CSS 内联；Markdown 渲染把原始 HTML 当文本，链接只放行 http(s)。`/okf/sample` 用同一渲染器提供随包示例。

<p align="center">
  <img src="docs/assets/tree.png" width="720" alt="树视图：一个 UI 设计包按类型与主题钻取">
  <br><sub>包 → 类型 → 主题 → 概念，带详情面板与反向链接。</sub>
</p>

## 蓝图层

蓝图层把同族案例变成可复用、带闸门的施工策划。

### 案例

案例的 frontmatter 带 `type: Case`、`family`、`kind`（`paper`、`oss`、`commercial`、`internal`、`talk`、`postmortem`）、`verifiability`（`public`、`attested`、`none`），正文有四张表：

| 表 | 列 |
|---|---|
| `## 槽` | 槽、类型、依赖、输入、输出、不变量、验收、变体 |
| `## 取值` | 槽、案例、值 |
| `## 失败` | 槽、症状、原因、怎么发现、代价 |
| `## 实现`（可选） | 槽、件、形态、位置、契约、替换 |

案例校验要求 `parts`、可钉住的出处，以及 `commercial` 之外至少一条失败。

### 蓝图

蓝图带 `type: Blueprint`、`family`、`status: draft|confirmed`、`confirmed_slots` 列表，正文表与案例相同（实现表可选）。`build` 合并同族至少两条案例：槽名、取值、失败、实现件按机械规则抄过来，不变量、验收、契约留空。`fill` 逐槽在包里找候选，写出包外的 `slot-index.json`；`plan` 产出 `PLAN.md`、`plan.json` 与空的 `report.json`；`check` 对 `report.json` 里的验收式求值，返回 `pass`、`fail` 或 `unknown`；`confirm` 写入签名。

### 命令行顺序

```bash
node tools/blueprint/case.mjs <文件> --kind paper --family <族> [--out cases/x.md]
node tools/blueprint/build.mjs --pack <包> --family <族> [--write]
node tools/blueprint/fill.mjs --family <族> [--write]
node tools/blueprint/plan.mjs --blueprint <文件> --out <run 目录>
node tools/blueprint/check.mjs --blueprint <文件> --report <report.json>
node tools/blueprint/verify.mjs --family <族>
node tools/blueprint/confirm.mjs --root <包> --blueprint <文件> --all --by human:<id>
node tools/blueprint/project.mjs new|run|status --family <族> [--project <run 目录>]
node tools/blueprint/office.mjs --project <run 目录>
node tools/blueprint/watch.mjs
node tools/blueprint/export.mjs --blueprint <文件> [--out <文件>]
```

每个工具成功返回 `0`，验收失败或文件不合格返回 `1`，用法错误返回 `2`；`--json` 在最后一行输出一个 JSON 对象。

### 项目阶段

`runs/<slug>/project.json` 记录阶段顺序 `cases → blueprint → fill → plan → report → check → done`。`project run` 推进到第一个需要输入的闸门就停，并把缺什么写进 `project.json`，不跳过闸门。`watch` 对比前后两次阶段快照，只报变化：某道门新通过、某个缺口新出现、材料清单有更新。

### Office 导出

`office.mjs` 在项目目录写出 `交付.xlsx`（一张验收表：槽、判据、状态、理由、值、出处）与 `交付.docx`（目标、阶段、验收表、出处清单、剩余缺口）。两者都从项目文件生成，不额外调用模型。

## 命令

| 命令 | 动作 |
|---|---|
| `/scribe run` | 把本会话的新事件蒸馏进当前包 |
| `/scribe ingest <文件\|URL> [--span] [--export] [--title 名] [--out 目录]` | 抽取一份文档或网址 |
| `/scribe ask <查询>` | 检索库，打印命中、类型分布与标题 |
| `/scribe eval [--verbose\|--baseline]` | 跑检索评测 |
| `/scribe map` | 重建库地图文件 |
| `/scribe lint [deliver]` | 按 `local` 或 `deliver` 规则体检包 |
| `/scribe status` | 概念数、游标、进度、连续失败、隔离区大小、token 用量、模型、自动模式、包目录、召回状态 |
| `/scribe viz [包名]` | 渲染树页面 |
| `/scribe verify <路径>` | 写入 `human:<id>` 确认，并把 `draft` 提升为 `stable` |
| `/scribe why <路径>` | 打印该概念最近三条引文记录 |
| `/scribe lib list\|json\|show\|catalog\|get\|adopt\|drop\|open\|add\|enable\|disable\|collect\|recall\|trash\|undo\|notes` | 管理库与包 |

`/blueprint` 接受 `case`、`build`、`lint`、`fill`、`plan`、`check`、`verify`、`confirm`、`project`，参数同上一节。

## Agent 工具

只读（6 个）：`scribe_list`、`scribe_show`、`scribe_ask`、`scribe_lint`、`scribe_verify`、`scribe_check`。

写入（7 个）：`scribe_case`、`scribe_build`、`scribe_fill`、`scribe_confirm`、`scribe_plan`、`scribe_report`、`scribe_project`。

每个工具接受可选的 `library` 参数，用于多库。写工具默认只预览；`scribe_build` 与 `scribe_confirm` 必须显式给出写入参数才落盘。工具执行前的许可策略在覆盖蓝图、签字、从原始材料新建案例文件时询问；只预览、写包外索引、新建策划目录、查看或推进项目、写报告都不询问。

## 配置

`cordis.patch.yml` 给出默认配置，每个键也可以由 profile 传入。

| 键 | 默认 | 含义 |
|---|---|---|
| `bundleDir` | `''` | 空 = `<库>/local/<工作区>`；相对路径按会话工作目录解析 |
| `libraryDir` | `''` | 空 = `~/okf-lib` |
| `maxInputTokens` | `4000` | 单次抽取调用的输入预算 |
| `contextTurns` | `2` | 为消解指代附带的前置轮数 |
| `maxClaims` | `12` | 单次运行最多写入的断言数；溢出部分进隔离区 |
| `allowAssistant` | `true` | 接受带公开 URL 的 `assistant` 断言 |
| `includeUserClaims` | `false` | 是否收录未明确要求写入的 `user` 断言 |
| `subagentHints` | `true` | 子 agent 用匹配到的包指针替代全局库地图 |
| `maxTokensPerRun` | `50000` | 单次运行 token 上限；`0` = 不限 |
| `maxTokensPerDay` | `100000` | 每天、全库 token 上限；`0` = 不限 |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | 必须与 profile 的默认模型一致 |
| `auto` | `false` | 空闲自动蒸馏 |
| `idleMinutes` | `10` | 自动运行前的空闲分钟数 |
| `userName` | `owner` | 写入 `human:<id>` 签名里的名字 |
| `map` | `true` | 把库地图注入系统提示词 |
| `projections` | `["okf","notes"]` | 写盘后产生的层 |
| `notesDir` | `notes` | 笔记目录，相对库根 |

## 宿主接线

插件声明 `commands`、`llm`、`systemPrompt`、`tools`；`webServer` 是可选依赖，只在存在 web 宿主时使用。

- 命令：`/scribe` 与 `/blueprint`。
- 系统提示词：`scribe:library-map`（包清单与命令行路径）与 `scribe:library`（召回指针，本会话关闭时为空串）。启用 `subagentHints` 时，子 agent 用匹配到的包指针替代全局地图。
- 事件：`agent/created` 登记活动会话供面板触发蒸馏，并为子 agent 注册定向提示；`agent/disposed` 移除登记；`tools/pre-execute` 执行写工具许可策略。
- 模型调用走宿主的 `llm` 服务；每次调用后记账。

## 安装

已发布到 npm：[`@lime634/dsh-scribe`](https://www.npmjs.com/package/@lime634/dsh-scribe)。在 DSH 中打开「插件 → 安装」，使用以下任一地址：

| 方式 | 地址 | 适合 |
|---|---|---|
| npm 包 | `@lime634/dsh-scribe@0.2.1` | 常规安装；升级走 registry |
| Git 提交 | `github:Lime634/dsh-scribe#<commit SHA>` | 钉在某个提交 |
| Release tarball | `file:/绝对路径/lime634-dsh-scribe-<版本>.tgz` | 离线或内网 |
| 本地目录 | `link:/path/to/dsh-scribe` | 改代码调试 |

仓库根目录就是插件包：`package.json` 声明入口，`cordis.patch.yml` 带默认配置，插件作为 bundle 装入 DSH profile。Release 页的 `lime634-dsh-scribe-<版本>.tgz` 由 `npm pack` 生成，只含运行所需文件。安装后右侧边栏会出现「知识库」面板。

## 开发

```bash
npm test        # Node 内置测试运行器
npm pack --dry-run
```

要求 Node ≥ 20，无运行时依赖。CI 在 Node 20、22、24 上跑同一套测试，并检查打包文件清单。

```text
.
├── index.js            # 宿主接线：命令、工具、提示段、HTTP 路由
├── client.js           # 侧边栏面板（React，无构建步骤）
├── cordis.patch.yml    # 默认配置
├── src/                # 流水线、存储、检索、面板 API、蓝图层
├── viewer/             # 仪表盘与树视图的浏览器侧
├── tools/              # ask.mjs 与 blueprint/*.mjs 命令行
├── skills/             # OKF 与蓝图的操作指引
├── locale/             # 英文与中文字符串
├── evals/              # 36 道检索题（12 道留出）
├── test/               # 63 个测试文件
└── docs/assets/        # README 截图与 GIF
```

## 边界

- Node.js ≥ 20；无运行时依赖。
- 语义检索需要可选的 `@huggingface/transformers` 并下载模型；没有时走词面检索。
- PDF 抽取需要 poppler-utils 提供的 `pdftotext`。
- 面板与仪表盘需要 DSH 的 web 宿主；命令与工具不依赖它。
- 模型调用只发生在抽取（每段一次）、判重（包里已有概念时整次运行一次）与修复重试（每段或每节一次）。
- 隔离区内容 30 天后清理。
- 召回开启时每次请求多一段固定句子；关闭时贡献 0 token。
- 扫描路径只有 `<库>/packs/`；`disabled/` 里的包对检索与体检不可见。
- 面板的项目列表读 `runs/`；没有 `project.json` 的目录不列出。

## License

[MIT](LICENSE)
