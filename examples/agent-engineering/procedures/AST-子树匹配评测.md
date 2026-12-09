---
type: Procedure
title: AST 子树匹配评测
description: 评估生成代码里 API 调用是否正确，可用 AST 子树匹配：把生成代码解析成 AST，再找以目标 API 调用为根节点的子树。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.727Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2305.15334, title: "Gorilla: Large Language Model Connected with Massive APIs" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

评估生成代码里 API 调用是否正确，可用 AST 子树匹配：把生成代码解析成 AST，再找以目标 API 调用为根节点的子树。[^s1]

[^s1]: https://arxiv.org/abs/2305.15334

## 相关

* [每轮调试的闭环](每轮调试的闭环.md)  <!-- sim 0.06 -->
* [启发式排序选样本](../facts/启发式排序选样本.md)  <!-- sim 0.06 -->
