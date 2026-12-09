---
type: Procedure
title: 13-gram 重叠过滤
description: Downstream evaluation examples are removed from training data by conservatively filtering out any train set example with…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.050Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2107.06499, title: Deduplicating Training Data Makes Language Models Better } ]
prior: likely
tags: [ data ]
---

Downstream evaluation examples are removed from training data by conservatively filtering out any train set example with a 13-gram overlap with any evaluation example.[^s1]

[^s1]: https://arxiv.org/abs/2107.06499

## 相关

* [重复实例过滤](重复实例过滤.md)  <!-- sim 0.10 -->
* [离线反思 token 训练更省](../facts/离线反思-token-训练更省.md)  <!-- sim 0.09 -->
