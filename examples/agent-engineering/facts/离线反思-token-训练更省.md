---
type: Fact
title: 离线反思 token 训练更省
description: Training an LM on task examples augmented with reflection tokens from a critic model offline has a far lower training co…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.386Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.11511, title: "Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection" } ]
prior: likely
tags: [ knowledge ]
---

Training an LM on task examples augmented with reflection tokens from a critic model offline has a far lower training cost compared to RLHF.[^s1]

[^s1]: https://arxiv.org/abs/2310.11511

## 相关

* [反思 token 当词表内预测](../procedures/反思-token-当词表内预测.md)  <!-- sim 0.24 -->
* [离线插入省掉 critic](../procedures/离线插入省掉-critic.md)  <!-- sim 0.17 -->
