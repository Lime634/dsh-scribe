---
type: Fact
title: 两种 RAG 表述
description: "Two RAG formulations exist: one conditions on the same retrieved passages across the whole generated sequence, and the o…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.377Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2005.11401, title: RAG：检索增强生成 } ]
prior: likely
tags: [ retrieval ]
---

Two RAG formulations exist: one conditions on the same retrieved passages across the whole generated sequence, and the other can use different passages per token.[^s1]

[^s1]: https://arxiv.org/abs/2005.11401

## 相关

* [Indiscriminate RAG](Indiscriminate-RAG.md)  <!-- sim 0.13 -->
* [检索器与生成器联合训练](../procedures/检索器与生成器联合训练.md)  <!-- sim 0.12 -->
