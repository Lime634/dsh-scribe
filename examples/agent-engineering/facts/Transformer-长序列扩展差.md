---
type: Fact
title: Transformer 长序列扩展差
description: "Language models are generally implemented with Transformers, which scale poorly to long sequences (e.g., since self-atte…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.402Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2307.03172, title: Lost in the Middle：长上下文的位置偏差 } ]
prior: likely
tags: [ retrieval ]
---

Language models are generally implemented with Transformers, which scale poorly to long sequences (e.g., since self-attention complexity is quadratic with the input sequence length).[^s1]

[^s1]: https://arxiv.org/abs/2307.03172

## 相关

* [思维链的分解机制](思维链的分解机制.md)  <!-- sim 0.09 -->
