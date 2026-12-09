---
type: Fact
title: best-of-N 的定义
description: best-of-N 采样从基础语言模型并行采样 N 个输出，再按学习到的验证器或奖励模型打分选出最高分者。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:59.983Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2408.03314, title: Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model } ]
prior: likely
tags: [ algo ]
cross_language: true
---

best-of-N 采样从基础语言模型并行采样 N 个输出，再按学习到的验证器或奖励模型打分选出最高分者。[^s1]

[^s1]: https://arxiv.org/abs/2408.03314

## 相关

* [同行评审训练奖励模型](../procedures/同行评审训练奖励模型.md)  <!-- sim 0.09 -->
* [用 LM 推理作启发式](用-LM-推理作启发式.md)  <!-- sim 0.08 -->
