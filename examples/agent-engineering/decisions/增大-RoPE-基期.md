---
type: Decision
title: 增大 RoPE 基期
description: "长上下文微调时把旋转位置编码的基期从 10,000 增大到 1,000,000，而不是线性缩小频率。"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:01.291Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2308.12950, title: "Code Llama: Open Foundation Models for Code" } ]
prior: likely
tags: [ code ]
cross_language: true
---

长上下文微调时把旋转位置编码的基期从 10,000 增大到 1,000,000，而不是线性缩小频率。[^s1]

[^s1]: https://arxiv.org/abs/2308.12950

## 相关

* [长上下文代价高](../facts/长上下文代价高.md)  <!-- sim 0.07 -->
* [单独的长上下文微调阶段](../procedures/单独的长上下文微调阶段.md)  <!-- sim 0.06 -->
