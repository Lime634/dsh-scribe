---
type: Procedure
title: 交付前的可移植性检查
description: 把包交给他人或其他模型之前，逐条检查是否泄漏本机信息。
status: stable
generated: { by: human:lime, at: "2026-12-07T18:00:00Z" }
verified:  [{ by: human:lime, at: "2026-12-07T18:00:00Z" }]
---
触发：准备把知识包交给他人或其他模型之前。

步骤：
1. 全文搜索 `dsh://`、`/home/`、`/Users/`、`~/`、`localhost` 及主机名，命中即停；
2. 检查每条概念的 `sources`，是否都由人、文档、URL 或项目构成；
3. 随机抽 3 条，遮住其余内容自读——读不懂就重写，不要删；
4. 通过后提交，提交信息写清本次新增和弃用了哪些概念。

兜底：任一条不过，就撤回本次变更，草稿留待下次处理。
