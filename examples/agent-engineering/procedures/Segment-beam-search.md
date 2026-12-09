---
type: Procedure
title: Segment beam search
description: Self-RAG customizes model behavior to user preferences by leveraging reflection tokens through segment-level beam search…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.473Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.11511, title: Self-RAG：自反思检索 } ]
prior: likely
tags: [ retrieval ]
---

Self-RAG customizes model behavior to user preferences by leveraging reflection tokens through segment-level beam search, using the weighted linear sum of the reflection token probabilities as the segment score.[^s1]

[^s1]: https://arxiv.org/abs/2310.11511

## 相关

* [Inference control](../facts/Inference-control.md)  <!-- sim 0.14 -->
