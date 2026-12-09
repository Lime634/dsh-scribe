---
type: Procedure
title: BPE-dropout 的丢弃机制
description: BPE-dropout 复用 BPE 的词表与合并表，但在每个合并步随机丢弃部分合并，从而对同一个词产生不同的切分。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.886Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/1910.13267, title: "BPE-Dropout: Simple and Effective Subword Regularization" } ]
prior: likely
tags: [ ling ]
cross_language: true
---

BPE-dropout 复用 BPE 的词表与合并表，但在每个合并步随机丢弃部分合并，从而对同一个词产生不同的切分。[^s1]

[^s1]: https://arxiv.org/abs/1910.13267

## 相关

* [训练与推理的丢弃设置](训练与推理的丢弃设置.md)  <!-- sim 0.08 -->
* [BPE 合并表的作用](../facts/BPE-合并表的作用.md)  <!-- sim 0.07 -->
