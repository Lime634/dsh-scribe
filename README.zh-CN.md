<p align="center" dir="ltr">
  <a href="README.md">English</a> ·
  <b>简体中文</b> ·
  <a href="docs/i18n/README.ar.md">العربية</a> ·
  <a href="docs/i18n/README.fr.md">Français</a> ·
  <a href="docs/i18n/README.ru.md">Русский</a> ·
  <a href="docs/i18n/README.es.md">Español</a> ·
  <a href="docs/i18n/README.ja.md">日本語</a> ·
  <a href="docs/i18n/README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  把会话与文档蒸馏成<strong>可交付的 OKF 知识包</strong><br>
  <sub>DeepSeek Harness 插件 · 逐字引文 · 概念不可变 · 面板优先</sub>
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
    <img src="docs/assets/dashboard-light.png" width="100%" alt="dsh-scribe 仪表盘：库构成、项目状态、会话产出与影响记录">
  </picture>
</p>

<p align="center"><sub>仪表盘：库构成、项目状态、会话产出与影响记录。截图来自真实的本地知识库，路径已替换为 <code>~/okf-lib</code>。</sub></p>

## 为什么要它

对话里产出的结论、规范条款、可复现的做法，通常会话一关就没了。dsh-scribe 把它们写成**能被下一个人或下一个 agent 读到**的条目，并且每条都能追回原文。

它不是"自动记忆"，也不是"把知识塞进上下文"。它只做三件事：读事件、写包、给人看。

- **引文必须逐字**：断言必须能在原文里找到连续子串，否则丢；英文原文配中文断言的跨语言场景降级为警告。
- **概念不可原地改**：只有新增 / 退休 / 无变化三种决策，历史写进 `log.md`，不被覆盖。
- **召回是显式动作**：默认不往上下文里塞任何东西；开了也只多一段库指针，不注入条目正文。

## 功能

- 🧠 **会话蒸馏**：只处理游标之后的新消息，按段推进，可停、可续。
- 📄 **文档 / 网址入库**：长文档切段；`--span` 走抽取式，引文由代码切。
- 🔒 **逐字引文闸门**：抽取出的断言必须能在原文里找到连续子串。
- 🧱 **概念不可变**：新增 / 退休 / 无变化三种决策，写进 `log.md`。
- 🏷️ **先验标记**：来源决定这条是「模型本来就知道」还是「必须查库」。
- 🪟 **面板优先**：翻库、体检、包管理、成本预览都不用打命令。
- 🌳 **树视图**：包 → 类型 → 主题 → 条目四层钻取，纯内联资源。
- 📊 **仪表盘**：库构成、项目进度、会话产出、时间线与影响记录同页查看。
- 🧩 **蓝图与案例**：案例 → 蓝图 → 填槽 → 策划 → 验收，命令与工具共用一套实现。
- 🛠️ **命令与工具**：`/scribe`、`/blueprint` 两条命令，13 个 `scribe_*` 工具。
- 🪶 **无运行时依赖**：只用 Node 内置模块，Node ≥ 20。

## 目录

- [演示](#演示)
- [快速开始](#快速开始)
- [用法](#用法)
- [一个真实案例](#一个真实案例)
- [工作原理](#工作原理)
- [配置](#配置)
- [开发](#开发)
- [状态与路线图](#状态与路线图)
- [贡献](#贡献)
- [许可证](#许可证)

## 演示

### 侧栏面板

<p align="center">
  <img src="docs/assets/panel-views.gif" width="340" alt="侧栏面板四视图切换：概览、项目、检索、源">
  <br><sub>概览 → 项目 → 检索 → 源（演示数据；GIF 循环）</sub>
</p>

四个视图各管一件事：

| 视图 | 作用 |
|---|---|
| 概览 | 库规模、体检、蒸馏入口、召回开关 |
| 项目 | 按包列案例、蓝图与项目状态，行内推进、打开、导出、删除 |
| 检索 | 翻库搜索与命中分布 |
| 源 | 包的启用 / 停用、案例正文、人签状态 |

项目行不铺一排按钮：固定「推进 / 已完成」「打开」「更多」三个入口，其余收进菜单。

<p align="center">
  <img src="docs/assets/panel-projects.png" width="340" alt="项目行与更多菜单：策划书、报告、验收、填结果、导出、删除">
</p>

### 仪表盘

仪表盘是独立页面 `/okf/dash`，和侧栏同一份渲染数据。它不把面板挤成信息墙，适合看全局：库构成、项目进度、会话产出、时间线和影响记录。

### 树视图

<p align="center">
  <img src="docs/assets/tree.png" width="720" alt="树视图：界面设计知识包，按类型与主题钻取">
</p>

`/scribe viz` 把包渲染成自包含 HTML：包 → 类型 → 主题 → 条目，点扇区往里走，点条目看详情，面包屑退回来。不加载 CDN，不依赖网络。

## 快速开始

插件不发布到 npm，仓库根就是插件根。在 DSH 的「插件 → 安装」里填以下任一地址：

| 方式 | 地址 | 适合 |
|---|---|---|
| git 提交 | `github:Lime634/dsh-scribe#<提交 SHA>` | 固定到某次提交 |
| 发行版 tarball | `file:/绝对路径/dsh-scribe-<版本>.tgz` | 内网、离线 |
| 本地目录 | `link:/path/to/dsh-scribe` | 改代码 |

本地目录这一种的 profile 片段：

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

Release 页的 `dsh-scribe-<版本>.tgz` 由 `npm pack` 生成，内容与 npm 包一致，只包含插件运行所需文件。安装后右侧栏出现「知识库」面板。

## 用法

### 命令

| 命令 | 作用 |
|---|---|
| `/scribe run` | 读本会话的新消息 → 抽成断言（带逐字引用）→ 判重 → 写进包 |
| `/scribe ingest <文件\|网址> [--span]` | 把一份文档抽成同一个包里的概念 |
| `/scribe ask <主题>` | 翻库：命中数、类型分布、候选标题 |
| `/scribe eval` | 检索质量的 36 题固定评测（含留出集） |
| `/scribe lint [deliver]` | 检查包合规性与本机信息泄漏 |
| `/scribe status` | 条数、游标、今日 token、连续失败次数 |
| `/scribe viz [包名]` | 把包渲染成树视图并在浏览器打开 |
| `/scribe verify <路径>` / `/scribe why <路径>` | 人确认一条；打印这条概念当初的逐字引用 |
| `/scribe lib …` | 包的启用、停用、采用、回收站、冷热对账 |
| `/blueprint …` | 案例、蓝图、填槽、策划、验收 |

`/scribe eval` 读取随包安装的 `evals/retrieval-cases.json`，用例与打分实现同源。

### 工具

插件注册 13 个 agent 工具：

- 只读 6 个：`scribe_ask`、`scribe_list`、`scribe_show`、`scribe_lint`、`scribe_verify`、`scribe_check`
- 可写 7 个：`scribe_case`、`scribe_build`、`scribe_fill`、`scribe_confirm`、`scribe_plan`、`scribe_report`、`scribe_project`

写操作默认只预览，带 `write` / `--write` 才落盘。

## 一个真实案例

这轮 dsh-scribe 的侧栏与仪表盘重制，本身就是用「知识库工程流程」跑出来的：

| 阶段 | 结果 |
|---|---|
| 案例 | 9 份界面案例：Carbon SideNav、Linear 键盘优先、仪表盘设计模式等 |
| 蓝图 | `panel-remake`：6 个槽，从分区清单、导航模型到双轨验收 |
| 验收 | 6/6 槽通过；24/24 条交互任务通过 |
| 落点 | 四视图、3 入口动作行、仪表盘区块导航、容器查询自适应 |

案例和蓝图留在本地知识库（`~/okf-lib/packs/ui-design/`），不随插件发布；面板「源」和 `/scribe lib` 可以直接读。

## 工作原理

```text
对话 / 文档
   │
   ├─ 切段（按 token 上限，保留重叠）
   ├─ 抽取（唯一一次模型调用）
   ├─ 逐字引文闸门（找不到连续子串就丢）
   ├─ 判重（同来源 + 断言相似）
   └─ add / retire / noop → 写包 → 重建 index.md / log.md
```

预算在流水线外面：每次调用前先算「这段要花多少、今天还剩多少」，不够就停下，把已完成的段提交掉，并给出「放宽额度」或「只跑前 N 段」。

## 配置

配置项都在 [`cordis.patch.yml`](cordis.patch.yml)，逐条带注释：

| 键 | 默认值 | 说明 |
|---|---|---|
| `bundleDir` | `''` | 空 = `<库>/local/<工作区>`；相对路径按会话 cwd 解析 |
| `libraryDir` | `''` | 空 = `~/okf-lib` |
| `maxInputTokens` | `4000` | 单次蒸馏送进模型的输入上限 |
| `allowAssistant` | `true` | 是否收「助手 + 公开 URL」的条目 |
| `includeUserClaims` | `false` | 用户自己的观点 / 事实默认不收，明确要求除外 |
| `subagentHints` | `true` | 子 agent 只注入最相关包的入口 |
| `maxTokensPerRun` / `maxTokensPerDay` | `50000` / `100000` | 单次 / 每日 token 上限 |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | 必须与 profile 的默认模型一致 |
| `auto` / `idleMinutes` | `false` / `10` | 空闲自动蒸馏；默认关，开了会花钱 |

## 开发

要求 Node ≥ 20，无运行时依赖。

```bash
npm test        # Node 内置 test runner，全量用例
```

CI 在 Node 20 / 22 / 24 上跑同一套用例，并检查 `npm pack` 的发布内容。

```text
.
├── index.js            # 宿主接线：命令、系统提示段、HTTP 面板接口
├── client.js           # 浏览器侧：右侧面板（React，无构建步骤）
├── cordis.patch.yml    # 插件配置
├── src/                # 全部逻辑
├── viewer/             # 面板与独立页面的渲染资源
├── tools/              # ask.mjs 与 blueprint/*.mjs 命令行
├── skills/             # 给 agent 的 OKF / 蓝图规范
├── locale/             # 中英文案
├── evals/              # 检索评测用例（运行 /scribe eval 需要）
├── test/               # 测试
└── docs/assets/        # README 截图与 GIF（不随插件发布）
```

## 状态与路线图

0.x 阶段：面板与工具契约仍可能变化，破坏性变更会写进 [CHANGELOG.md](CHANGELOG.md)。

- 短期：把案例 / 蓝图的阅读与验收做成更完整的项目视图。
- 中期：多库（同一台机器上多个知识库）的检索与引用。
- 长期：稳定 OKF 包的读写边界，再谈 1.0。

## 贡献

- 贡献前请读 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 issue。
- 参与本项目即表示同意 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
- 问题与建议走 [issue 模板](.github/ISSUE_TEMPLATE/)。

## 许可证

[MIT](LICENSE)
