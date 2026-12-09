---
type: Procedure
title: Three steps
description: "Self-consistency has three steps: prompt a language model using example chains of thought, sample from the decoder to ge…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.774Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2203.11171, title: Self-Consistency 采样 } ]
prior: likely
tags: [ agents ]
---

Self-consistency has three steps: prompt a language model using example chains of thought, sample from the decoder to generate a diverse set of reasoning paths, and choose the most consistent answer using the majority/plurality vote.[^s1]

[^s1]: https://arxiv.org/abs/2203.11171

## 相关

* [Method flow](Method-flow.md)  <!-- sim 0.31 -->
* [Sample and vote](Sample-and-vote.md)  <!-- sim 0.26 -->
