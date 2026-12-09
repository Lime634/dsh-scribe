---
type: Fact
title: 生产系统多用 System 1
description: "Because of the higher inference cost and latency, many System 2 approaches are not used in production systems, which mos…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:01.166Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2407.06023, title: Distilling System 2 into System 1 } ]
prior: likely
tags: [ knowledge ]
---

Because of the higher inference cost and latency, many System 2 approaches are not used in production systems, which mostly use System 1 generations.[^s1]

[^s1]: https://arxiv.org/abs/2407.06023

## 相关

* [师生是同一个模型](../decisions/师生是同一个模型.md)  <!-- sim 0.14 -->
* [无监督筛选蒸馏样本](../procedures/无监督筛选蒸馏样本.md)  <!-- sim 0.13 -->
