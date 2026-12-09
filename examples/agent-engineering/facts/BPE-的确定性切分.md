---
type: Fact
title: BPE 的确定性切分
description: BPE 把每个词切成唯一的子词序列，模型对每个词只能观察到一种切分，因而难以充分利用形态学与构词信息。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.886Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/1910.13267, title: "BPE-Dropout: Simple and Effective Subword Regularization" } ]
prior: likely
tags: [ ling ]
cross_language: true
---

BPE 把每个词切成唯一的子词序列，模型对每个词只能观察到一种切分，因而难以充分利用形态学与构词信息。[^s1]

[^s1]: https://arxiv.org/abs/1910.13267

## 相关

* [输入表示构造](输入表示构造.md)  <!-- sim 0.08 -->
* [长上下文利用不足](长上下文利用不足.md)  <!-- sim 0.07 -->
