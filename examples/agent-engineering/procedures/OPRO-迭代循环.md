---
type: Procedure
title: OPRO 迭代循环
description: "In each optimization step, the LLM generates candidate solutions based on the optimization problem description and previ…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:59.900Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2309.03409, title: Large Language Models as Optimizers } ]
prior: likely
tags: [ algo ]
---

In each optimization step, the LLM generates candidate solutions based on the optimization problem description and previously evaluated solutions in the meta-prompt, and the new solutions are then evaluated and added to the meta-prompt for the subsequent optimization process.[^s1]

[^s1]: https://arxiv.org/abs/2309.03409

## 相关

* [思考-命令-反馈循环](思考-命令-反馈循环.md)  <!-- sim 0.17 -->
* [LLM 优化的适配性](../facts/LLM-优化的适配性.md)  <!-- sim 0.17 -->
