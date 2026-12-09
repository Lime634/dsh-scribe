---
type: Procedure
title: BPE 的切分流程
description: BPE 切分时先把词拆成字符序列，再按合并表不断把字符合并成更大的已知符号，直到没有可用合并。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.886Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/1910.13267, title: "BPE-Dropout: Simple and Effective Subword Regularization" } ]
prior: likely
tags: [ ling ]
cross_language: true
---

BPE 切分时先把词拆成字符序列，再按合并表不断把字符合并成更大的已知符号，直到没有可用合并。[^s1]

[^s1]: https://arxiv.org/abs/1910.13267

## 相关

* [BPE 合并表的作用](../facts/BPE-合并表的作用.md)  <!-- sim 0.12 -->
* [丢弃概率的两个端点](../facts/丢弃概率的两个端点.md)  <!-- sim 0.09 -->
