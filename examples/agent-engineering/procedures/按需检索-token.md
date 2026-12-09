---
type: Procedure
title: 按需检索 token
description: "Self-Rag first determines if augmenting the continued generation with retrieved passages would be helpful, and if so, ou…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.386Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.11511, title: "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection" } ]
prior: likely
tags: [ knowledge ]
---

Self-Rag first determines if augmenting the continued generation with retrieved passages would be helpful, and if so, outputs a retrieval token that calls a retriever model on demand.[^s1]

[^s1]: https://arxiv.org/abs/2310.11511

## 相关

* [无差别检索的代价](../facts/无差别检索的代价.md)  <!-- sim 0.10 -->
* [按人评的方式评智能体](../preferences/按人评的方式评智能体.md)  <!-- sim 0.09 -->
