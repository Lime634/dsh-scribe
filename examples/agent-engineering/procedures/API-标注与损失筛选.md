---
type: Procedure
title: API 标注与损失筛选
description: "Given a handful of human-written examples of how an API can be used, a language model annotates a huge language modeling…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.699Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2302.04761, title: Toolformer：工具调用 } ]
prior: likely
tags: [ agents ]
---

Given a handful of human-written examples of how an API can be used, a language model annotates a huge language modeling dataset with potential API calls; a self-supervised loss determines which calls actually help predict future tokens, and the model is finetuned on the calls it considers useful.[^s1]

[^s1]: https://arxiv.org/abs/2302.04761

## 相关

* [以补丁修 issue](以补丁修-issue.md)  <!-- sim 0.18 -->
* [Path sampling](../facts/Path-sampling.md)  <!-- sim 0.15 -->
