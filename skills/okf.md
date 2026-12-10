---
name: okf
description: Write, repair, or answer from an Open Knowledge Format (OKF) bundle — a directory of Markdown files with YAML frontmatter. Use when asked to make notes, docs, or knowledge into an OKF bundle, to write a concept into one, to check a bundle for conformance, or to answer a question from the local knowledge library with its trust level.
license: Apache-2.0
metadata:
  version: "0.2.1"
  publisher: dsh-scribe
---

# 写/读一个 OKF 包

规范在 https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md （v0.3）。
这份 skill 是它的 DSH 子集：只讲在这个环境里会踩到的地方，其余以规范为准。

## 包里什么算概念

- 概念 = 一个 `.md`，frontmatter 里有非空 `type`。概念 id = 路径去掉 `.md`。
- `index.md`、`log.md` 是保留名，不是概念。
- 非 `.md` 是资产（图片、代码、附件），可以链接、不算概念。
- 以 `.` 开头的文件和目录不属于包。本地状态（游标、用量、渲染产物）放包外。

## 最小可交付概念

```markdown
---
type: Metric
title: 毛利率
description: 一句话说清它是什么。
tags: [finance, margin]
generated:
  by: "process:my-tool"
  at: "2026-12-08T00:00:00Z"
---

一两段正文：它是什么、口径、怎么用、有什么坑。

## 相关

见 [成本分摊标准](../policies/margin-standard.md)。
```

## 六条硬规则

1. **有源才写。** 没出处的数字、URL、负责人、日期，宁可不写。
2. **记出处。** `sources` 每条给 `id` 和 `resource`；正文用脚注 `[^id]` 引到具体那句，标签必须等于某个 source 的 `id`。
3. **老实署名。** `generated.by` 写你自己：`<工具>/<版本>` 或 `process:<id>`。不要冒用别的工具的名字。
4. **不给自己发确认。** `verified` 只记别人给的确认。人确认写 `human:<id>`，而且必须是那个人真的确认过、并给了 id。没有 id 就不写，并说出来。
5. **计算照抄，不要重写。** 有被批准的 SQL/查询就原样引用并指向它；没有就只写定义，说清缺口。
6. **更新时保留不属于你的东西。** 未知字段、`verified` 历史、别人写的正文，原样留着。

## 路径规则

- 正文里的链接相对本文件写：`../tables/orders.md`。这样在 GitHub 上也能点。
- 路径字段（`resource`、`sources[].resource`、`superseded_by`、`computation`）以 `/` 开头，从包根算；不以 `/` 开头的从本文件所在目录算。
- 只链接真实存在的文件。

## 索引和日志

- 每个改动过的目录更新 `index.md`：`* [标题](路径) - 描述`，描述抄 frontmatter。
- 根 `index.md` 有 frontmatter：`okf_version: "0.3"`、`title`、一句 `description`（说明这个包覆盖什么、什么时候该用它）。
- `log.md` 记改动，用 `## YYYY-MM-DD`，新的在上。

## 校验

写完跑 `/scribe lint`。要交付，加 `deliver`：`/scribe lint deliver`——它会因为"出处指向包外的本机文件"这类问题直接失败，而导入用的 `local` 只是警告。

## 动手前先翻库

改**参数、阈值、口径、切分方式**这类东西之前，先翻一眼库再动手：

翻库优先用命令（不用记路径）：

```
/scribe ask "主题或问题"        # 命中数 + 类型/标签/来源分布 + 标题
```

也可以在 shell 里跑同一个实现（随插件安装）：

```bash
node <插件安装目录>/tools/ask.mjs "主题" --top 20
```

（`--all` 列全部标题；路径指向插件自己带的脚本，换工作目录也能跑。）

- 命中里挑 1–3 条读正文（`procedures/…` 优先：那是可复用的做法）。
- 决策记录（`docs/decisions.md`）里必须写出依据：**包内路径**（如 `facts/连续切块丢语义.md`）或明确写"库里没有"。
- 一次没命中就换词再试：纯词面匹配不认同义词（实测自然问法 Top1 只有 16.7%），`/scribe eval` 能看当前检索质量。
- 用 `node tools/pack/cite-check.mjs` 自查：没有依据的小节会被列出来。库没参与决策，就别假装它参与了。

第 41 轮之前 43 节决策、0 节引用——库建得再好，不接进流程也等于不存在。

## 写回时写缺口，不复述已知

给库加新条目之前，先确认**库里没有**这条：

1. `ask.mjs "主题"` 查一遍，命中的读 1–2 条正文；
2. 已经覆盖的**不要写**——库被自己的换句复述灌满，去重层还得拦，白花一次评审；
3. 真正值得写的是"库内无关"的那部分：本轮工程推导出来的、别处查不到的、下次还会用到的判断；
4. 写的时候在正文里注明来源性质：`库内无关，来自本轮工程推导`，别让后来人把它当论文结论。

来源（`sources`）要指向**包外可访问的地址**（论文 URL、规范链接）。指向本机文件的出处会被 lint 的 deliver 档判 `E_SOURCE_MISSING`。

## 先验的东西不要写进来

判据不是猜模型权重，是**看来源**：

- `sources` 指向论文/规范 → 这类内容同一个模型不看库也**基本都能复述**（实测：让裸模型回答 `facts/连续切块丢语义.md`，它一句话就说出来了）。写进来只能当引用档案，别指望它改变决策。
- `sources` 是 `human:<id>`、数字是本项目测出来的 → 这是**模型不可能知道**的东西。实测里唯一一次库真正改变回答（0/6 → 6/6）靠的就是这类条目。
- 想确认一条到底先验不先验：`node tools/pack/prior-check.mjs --pack <包> --limit 10`。注意这个探针在论文包上实测**分不出来**（它问"你知道什么"，模型答得含糊），目前只能当抽样参考，不要拿它当写入门禁。

## 从库回答

本地知识库在 `~/okf-lib/packs/`（只有这里会被扫到；`disabled/` 物理隔离）。

1. 先读相关包的 `index.md`，再打开真正相关的概念。不要把整包读进上下文。
2. 回答时说清用了哪几条、各自什么状态：`人确认` / `机器确认` / `未核实`，以及是不是 `草稿`、`已弃用`、`过期`。
3. 库里没有就直说没有。常识性的补充要标明是常识。
4. 求值时不要自己重写计算：照包里给的计算跑，跑不了就说没跑，不要说成"已认证"。
