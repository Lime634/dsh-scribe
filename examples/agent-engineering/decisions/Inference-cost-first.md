---
type: Decision
title: Inference cost first
description: "Given a target level of performance, the preferred model is the fastest at inference rather than the fastest to train; a…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.912Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2302.13971, title: LLaMA：开放基础模型 } ]
prior: likely
tags: [ models ]
---

Given a target level of performance, the preferred model is the fastest at inference rather than the fastest to train; a smaller model trained longer is ultimately cheaper at inference than a large model trained to the same level.[^s1]

[^s1]: https://arxiv.org/abs/2302.13971

## 相关

* [以补丁修 issue](../procedures/以补丁修-issue.md)  <!-- sim 0.21 -->
* [Transfer gap](../facts/Transfer-gap.md)  <!-- sim 0.17 -->
