---
type: Fact
title: RLHF pipeline
description: "RLHF is a complex and often unstable procedure that first fits a reward model reflecting the human preferences, then fin…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.826Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2305.18290, title: DPO：直接偏好优化 } ]
prior: likely
tags: [ agents ]
---

RLHF is a complex and often unstable procedure that first fits a reward model reflecting the human preferences, then fine-tunes the large unsupervised LM with reinforcement learning to maximize the estimated reward without drifting too far from the original model.[^s1]

[^s1]: https://arxiv.org/abs/2305.18290

## 相关

* [以流水线奖励训练改写器](../procedures/以流水线奖励训练改写器.md)  <!-- sim 0.18 -->
* [Critique-then-revise](Critique-then-revise.md)  <!-- sim 0.16 -->
