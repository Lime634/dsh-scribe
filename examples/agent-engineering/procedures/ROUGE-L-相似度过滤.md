---
type: Procedure
title: ROUGE-L 相似度过滤
description: A new instruction is added to the task pool only when its ROUGE-L similarity with any existing instruction is less than…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.261Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2212.10560, title: "Self-Instruct: Aligning Language Models with Self-Generated Instructions" } ]
prior: likely
tags: [ data ]
---

A new instruction is added to the task pool only when its ROUGE-L similarity with any existing instruction is less than 0.7.[^s1]

[^s1]: https://arxiv.org/abs/2212.10560

## 相关

* [终止条件](终止条件.md)  <!-- sim 0.17 -->
* [自举生成与过滤](自举生成与过滤.md)  <!-- sim 0.14 -->
