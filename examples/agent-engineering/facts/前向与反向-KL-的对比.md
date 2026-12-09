---
type: Fact
title: 前向与反向 KL 的对比
description: 前向 KL 会把大量概率质量放到教师的零概率区域、在实践上对应生成低质文本，而反向 KL 聚焦教师的主要众数，利于保证生成的正确性与忠实性。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.435Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2306.08543, title: "MiniLLM: On-Policy Distillation of Large Language Models" } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

前向 KL 会把大量概率质量放到教师的零概率区域、在实践上对应生成低质文本，而反向 KL 聚焦教师的主要众数，利于保证生成的正确性与忠实性。[^s1]

[^s1]: https://arxiv.org/abs/2306.08543

## 相关

* [反向 KL 聚焦主众数](反向-KL-聚焦主众数.md)  <!-- sim 0.15 -->
