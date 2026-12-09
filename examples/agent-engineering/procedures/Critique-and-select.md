---
type: Procedure
title: Critique and select
description: "Self-RAG concurrently processes multiple retrieved passages, evaluating their relevance and generating corresponding tas…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.473Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.11511, title: Self-RAG：自反思检索 } ]
prior: likely
tags: [ retrieval ]
---

Self-RAG concurrently processes multiple retrieved passages, evaluating their relevance and generating corresponding task outputs, then generates critique tokens to criticize its own output and choose the best one in terms of factuality and overall quality.[^s1]

[^s1]: https://arxiv.org/abs/2310.11511

## 相关

* [Adaptive retrieval](Adaptive-retrieval.md)  <!-- sim 0.10 -->
* [两种 RAG 表述](../facts/两种-RAG-表述.md)  <!-- sim 0.10 -->
