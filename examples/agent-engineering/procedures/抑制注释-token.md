---
type: Procedure
title: 抑制注释 token
description: "零样本 PoT 下模型可能退化成在注释里写推理链，抑制 ‘#’ token 的 logits 可促使其生成程序。"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:59.764Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2211.12588, title: "Program of Thoughts Prompting: Disentangling Computation from Reasoning for Nume" } ]
prior: likely
tags: [ algo ]
cross_language: true
---

零样本 PoT 下模型可能退化成在注释里写推理链，抑制 ‘#’ token 的 logits 可促使其生成程序。[^s1]

[^s1]: https://arxiv.org/abs/2211.12588

## 相关

* [生成程序需沙箱执行](../constraints/生成程序需沙箱执行.md)  <!-- sim 0.06 -->
* [调用 SymPy 解方程](调用-SymPy-解方程.md)  <!-- sim 0.06 -->
