---
type: Procedure
title: RAG 的边缘化近似
description: "RAG marginalizes the latent documents through a top-K approximation, either per answer (assuming the same document is re…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.377Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2005.11401, title: RAG：检索增强生成 } ]
prior: likely
tags: [ retrieval ]
---

RAG marginalizes the latent documents through a top-K approximation, either per answer (assuming the same document is responsible for all tokens) or per answer token (assuming different documents can be responsible for different tokens).[^s1]

[^s1]: https://arxiv.org/abs/2005.11401

## 相关

* [Conventional RAG](../facts/Conventional-RAG.md)  <!-- sim 0.12 -->
