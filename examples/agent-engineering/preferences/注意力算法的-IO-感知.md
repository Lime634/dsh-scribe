---
type: Preference
title: 注意力算法的 IO 感知
description: "Attention algorithms should be made IO-aware, accounting for reads and writes between levels of GPU memory."
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.450Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2205.14135, title: FlashAttention：IO 感知的精确注意力 } ]
prior: likely
tags: [ retrieval ]
---

Attention algorithms should be made IO-aware, accounting for reads and writes between levels of GPU memory.[^s1]

[^s1]: https://arxiv.org/abs/2205.14135

## 相关

* [分块减少显存读写](../procedures/分块减少显存读写.md)  <!-- sim 0.11 -->
* [文档内多为非必要文本](../facts/文档内多为非必要文本.md)  <!-- sim 0.11 -->
