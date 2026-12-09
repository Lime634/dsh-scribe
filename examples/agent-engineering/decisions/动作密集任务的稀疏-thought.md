---
type: Decision
title: 动作密集任务的稀疏 thought
description: 对可能涉及大量动作的决策任务，thought 只需稀疏出现在轨迹中最相关的位置，并由语言模型自行决定想法与动作的异步出现。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.543Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2210.03629, title: "ReAct: Synergizing Reasoning and Acting in Language Models" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

对可能涉及大量动作的决策任务，thought 只需稀疏出现在轨迹中最相关的位置，并由语言模型自行决定想法与动作的异步出现。[^s1]

[^s1]: https://arxiv.org/abs/2210.03629

## 相关

* [不给模型自主权](../constraints/不给模型自主权.md)  <!-- sim 0.09 -->
* [模型自行决定用哪个工具](../constraints/模型自行决定用哪个工具.md)  <!-- sim 0.07 -->
