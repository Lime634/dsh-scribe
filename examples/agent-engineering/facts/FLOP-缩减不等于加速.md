---
type: Fact
title: FLOP 缩减不等于加速
description: "Approximate attention methods reduce compute requirements to linear or near-linear in sequence length, but many of them…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.450Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2205.14135, title: FlashAttention：IO 感知的精确注意力 } ]
prior: likely
tags: [ retrieval ]
---

Approximate attention methods reduce compute requirements to linear or near-linear in sequence length, but many of them do not display wall-clock speedup against standard attention and have not gained wide adoption, because they focus on FLOP reduction (which may not correlate with wall-clock speed) and tend to ignore overheads from memory access (IO).[^s1]

[^s1]: https://arxiv.org/abs/2205.14135

## 相关

* [近似注意力的取舍](近似注意力的取舍.md)  <!-- sim 0.17 -->
