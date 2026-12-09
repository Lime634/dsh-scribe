---
type: Fact
title: token 级串行决策受限
description: "Language models decide at inference token by token from left to right, so they can fall short on tasks that require expl…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.598Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2305.10601, title: Tree of Thoughts：思维树 } ]
prior: likely
tags: [ agents ]
---

Language models decide at inference token by token from left to right, so they can fall short on tasks that require exploration, strategic lookahead, or where initial decisions are pivotal.[^s1]

[^s1]: https://arxiv.org/abs/2305.10601

## 相关

* [System 2 式规划补充](../preferences/System-2-式规划补充.md)  <!-- sim 0.13 -->
* [代码任务可自动验证](代码任务可自动验证.md)  <!-- sim 0.13 -->
