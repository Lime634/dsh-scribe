---
name: blueprint
description: 把一类项目的施工知识沉淀成可填充的实施蓝图（槽骨架 + 实现件 + 分叉取值 + 失败事故），或从知识库给蓝图逐槽找填料、出策划、跑验收。Use when a task asks how to build a class of projects (not one project), when a plan needs invariants and acceptance checks derived from past failures, or when deciding what a workflow family must and must not contain.
license: MIT
metadata:
  version: "0.2.0"
  publisher: dsh-scribe
---

# 蓝图：从案例到可施工的骨架

蓝图回答"这一类项目怎么搭"，不回答"这个项目怎么排期"。
它由**同族 ≥ 2 个案例**归纳出来，落在包的 `blueprints/<族>.md`，`type: Blueprint`。

什么时候用：要做实施计划、要判断方案边界、要把踩过的坑变成验收闸、要知道每一槽落到哪个文件/接口。
什么时候不用：只有一个项目、没有失败记录、只想记一条断言——那是普通概念，不是蓝图。

## 对象

| 对象 | 文件 | 作用 |
|---|---|---|
| Case | `cases/<名>.md`，`type: Case` | 现场记录：部件、数值、失败、验收 |
| Blueprint | `blueprints/<族>.md`，`type: Blueprint` | 族骨架：四张表 |
| FillReport | 任意 `.json`（使用层，不进包） | 每个槽填了什么、出处是什么 |
| SlotIndex | 包外 `.scribe/<包>/slot-index.json` | 工具生成，不进包；键是 `<族>/<槽>`，多族合并 |
| Run | `<库>/runs/<日期>-<族>/` | 一个项目的策划书/报告/验收，产物不是插件功能 |

案例的四条来源：`paper`（失败最弱）、`oss`（必须钉 `pin.commit`）、`commercial`（无失败只算营销）、`internal`（必须 `attestation: human:<id>`）。

## 蓝图正文 = 四张表

前两张和后两张都固定，缺一张或改列名会被 lint 拒绝；`实现（件）` 可以晚来（draft 只有警告，confirmed 缺件是硬错）。

```markdown
## 槽（骨架）

| 槽 | 类型 | 依赖 | 输入 | 输出 | 不变量 | 验收 | 变体 |
|---|---|---|---|---|---|---|---|
| rule-inventory | artifact | — | 源码 | 规则清单 | 规则必须显式成条 | rule_count > 0 | 必选 |
| codegen | step | rule-inventory, !hand-written | 规则清单 | C# 工程 | 单次生成 | equivalence >= 0.70 | 必选 |

## 实现（件）

| 槽 | 件 | 形态 | 位置 | 契约 | 替换 |
|---|---|---|---|---|---|
| rule-inventory | 指令清单 | data | inventory/instructions.md | 收 .frm/.cls/SQL → 给 每条规则（文件:行） | 可替换: 逐条对账 / 抽样审计 |
| codegen | 构建迁移 | config | build.gradle | 收 build.xml 与 lib/ → 给 gradle build 通过 | 可替换: 直接升 Gradle 8 / 逐级升到 7.6 |

## 取值（分叉记录）

| 槽 | 案例 | 值 |
|---|---|---|
| codegen | 案例-A | equivalence=0.70；low=0.92 |

## 失败（事故记录）

| 槽 | 症状 | 原因 | 怎么发现 | 代价 |
|---|---|---|---|---|
| codegen | 高复杂度整块缺失 | 规则散在窗体事件 | 331 条逐条对账 | 6 倍 token |
```

- `类型`：`artifact` / `interface` / `data` / `step` / `role` / `check`
- `依赖`：`a, !b` = 需要 a、排斥 b；无写 `—`
- `输入`/`输出`：`名字: 类型` 逗号分隔；两者都空 = 没有契约
- `不变量`：`；` 分隔，至少一条。**这是人填的**，工具不替你归纳
- `验收`：**只认 `标识符 比较符 数字`**（如 `unlocated_items == 0`），多条用 `；`；函数式写法 `count(x) > 0` 会被 lint 拒绝——check 算不出它
- `变体`：`必选`（默认）/ `可选` / `择一:<组>`；可选槽空着不挡开工
- `形态`：`code` / `api` / `data` / `config` / `test` / `doc`
- `契约`：必须写成「收 … → 给 …」；这是替换时要守的东西
- `替换`：必须表态 `可替换: A / B` 或 `不可替换: 理由`

失败表的四列是一个转换器：**原因→不变量、怎么发现→验收、代价→预算、症状→槽**。
转换不了的行是抱怨，不要写进表里。

## 状态与确认（人闸）

| 对象 | 状态 | 升上去的条件 |
|---|---|---|
| Case | draft → confirmed | 字段齐、数字能在原文找到，人执行 `confirm --case`，或 AI 对账通过后 `confirm --case --by ai:<id> --from <verify.json>` |
| Blueprint | draft → confirmed | lint 0 FAIL、derived_from ≥2、**每槽都确认过**、每槽都有实现件 |
| Report | 空 → 有值 | 执行者填 `values`，并写 `provenance`（命令/日志/文件路径）；agent 也可以用 `scribe_report` 填，但出处必须解析到真实存在的文件，键名必须是该槽判据里的标识符 |

脚本写的只能是 `draft`；`confirmed` 必须有 `verified`（谁、什么时候）。没有确认那一步，`E_BLUEPRINT_NO_IMPL`、`E_CASE_UNVERIFIED` 永远不会生效。

### 两级签字

| 签的人 | 能签什么 | 证据 |
|---|---|---|
| `human:<id>` | 判断类：这类项目值不值得学、骨架该不该长这样 | 无（人就是证据） |
| `ai:<id>` | 对账类：数字有没有出处、验收式能不能算、失败点是不是真部件、槽有没有案例支撑 | **必须有** `--from <verify.json>`，且其中的 `sha256` 要等于当前文件；内容一改，旧签字作废（`E_VERIFY_STALE`） |

`verify.mjs` 只做机器能判的项：结构、验收值/描述数字能否回正文、验收式可计算、失败点落在真部件、部件角色对得上槽、脚注落得到 `sources`、结构没被序列化写坏。**它不判断案例好不好、骨架对不对**——那是人签的部分。

`confirm --family <族> --auto-ai`：对账过就签 `ai:verifier`，对不过的留 `draft` 并逐条说清哪项不过；同族还有案例对不过时不签蓝图（蓝图是从这些案例抽出来的）。

## 命令

在插件根目录下（`<插件>/tools/blueprint/`），或走 `/blueprint <子命令>`（自动按族找包）：

```bash
node tools/blueprint/case.mjs <材料.md> --kind paper --family <族> --out cases/x.md  # 生成案例骨架（TODO 待填）
node tools/blueprint/case.mjs cases/x.md                                            # 校验一个案例
node tools/blueprint/confirm.mjs --root <包> --case cases/x.md --by human:<id>       # 人确认案例
node tools/blueprint/verify.mjs  --root <包> (--case cases/x.md | --family <族>) [--write <json>]  # 对账（不调模型）
node tools/blueprint/confirm.mjs --root <包> --case cases/x.md --by ai:verifier --from <verify.json> # AI 签（带证据）
node tools/blueprint/confirm.mjs --root <包> --family <族> --auto-ai                 # 对账过就签，没过留 draft
node tools/blueprint/build.mjs  --pack <包> --family <族> [--write]                  # 同族案例 → 蓝图草稿（契约/不变量留空）
node tools/blueprint/lint.mjs   <包|库根> [--json]                                   # 四张表 + 案例 + 族 一次校验
node tools/blueprint/fill.mjs   --pack <包> --family <族> [--write]                  # 逐槽检索候选，缺的进 gaps
node tools/blueprint/confirm.mjs --root <包> --blueprint blueprints/f.md --all        # 人逐槽确认（或 --slot <id>）
node tools/blueprint/plan.mjs   --blueprint <文件> --out <run 目录> [--name 项目名]  # 骨架 → 项目策划（解构/设计/策划 + 空报告）
node tools/blueprint/check.mjs  --blueprint <文件> --report <报告.json>              # 三态验收
node tools/blueprint/project.mjs new|run|status --family <族> --project <run>        # 案例→蓝图→填料→策划→结果→验收
```

查某一槽的填料（不检索、不花 token）：`node tools/ask.mjs --slot <族>/<槽>`；整族：`--family <族>`。

## 流程

1. `case` 生成骨架 → 人/agent 从原文抄 `parts / failures / checks / envelope`，数字必须能在原文找到。
2. 人核过后 `confirm --case`：把"我看过了"写进文件；只想让机器对账的，`verify` + `confirm --by ai:`（或直接 `--auto-ai`）。
3. 同族凑够 2 个案例后 `build`：机械合并 role → 槽，抄数值、失败与实现件。**契约、不变量、验收留空。**
4. 人补四样：输入输出、不变量、验收、实现件（位置/契约/替换）。**不变量没填，lint 不通过。**
5. `lint` 清零后 `fill`：每槽在包里找候选；没有候选的必选槽进 gaps，**挡开工**。
6. `confirm --blueprint --all`：逐槽确认；全部确认且每槽有件，才升 `confirmed`。
7. `plan`：把蓝图变成项目的策划（`runs/<日期>-<族>/PLAN.md` + `plan.json` + 空 `report.json`）。
   顺序由依赖决定；材料只收 ≥0.5 的候选，低分候选只报个数。
8. 执行者填 `report.json` 的 `values` 与 `provenance`。
9. `check`：有数值的判 pass/fail，没数据的判 unknown。**unknown 不许折成 pass。**

## 错误码（见到就改文件，别绕过）

| 码 | 含义 |
|---|---|
| `E_FAMILY_ONE_CASE` | 同族案例 < 2 |
| `E_SLOT_CYCLE` / `E_SLOT_NO_CONTRACT` / `E_SLOT_NO_ACCEPTANCE` | 依赖成环 / 无输入输出 / 验收不是判据 |
| `E_BLUEPRINT_TOO_BIG` / `W_BLUEPRINT_TOO_BIG` | 槽 > 20 / 槽 > 15 |
| `E_BLUEPRINT_INCOMPLETE` / `E_BLUEPRINT_SHAPE` | frontmatter 缺字段 / 四张表结构不对 |
| `E_BLUEPRINT_NO_IMPL` / `W_BLUEPRINT_SKELETON` | confirmed 缺实现件 / draft 只有骨架 |
| `E_BLUEPRINT_UNVERIFIED` / `E_BLUEPRINT_SLOT_UNCONFIRMED` | confirmed 没 verified / 有槽没确认 |
| `E_CASE_INCOMPLETE` / `E_CASE_UNPINNED` / `E_CASE_NO_ATTESTATION` / `E_CASE_UNVERIFIED` | 案例缺字段 / oss 没钉 commit / internal 没见证人 / confirmed 没 verified |
| `E_CASE_CORRUPT` | frontmatter 被写坏（`[object Object]`、`implements` 不是数组）：按原文重建，别当"没写件" |
| `E_VERIFY_FAILED` / `E_VERIFY_STALE` | 对账没全过就签 / 对账结果与当前内容哈希不符（文件改过了） |
| `W_CASE_MARKETING` | commercial 案例没有失败 |
| `W_SINGLE_CASE_INVARIANT` | 某槽只被 1 个案例支撑 |
| `E_FILL_NO_PROVENANCE` | 填了值没出处 |
| `E_STATE_IN_BUNDLE` | `.scribe` 出现在包内 |

## 硬规则

- 不编数字，不编失败。原文没有的，不写。
- 失败转不成四列的不收。
- `unknown` 是结果，不是待办；把它当 pass 是最严重的错。
- 蓝图只引用命题层，命题层永不引用蓝图。
- 槽 id 稳定、永不复用；删槽靠 `依赖` 反推谁要重验。
- 确认只能由 `human:<id>` 执行；程序给的 `verified` 不算。
