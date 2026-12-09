---
type: Fact
title: gisting 的元学习方式
description: gisting 不在每个任务上用梯度下降学前缀，而是用元学习直接从提示零样本预测 gist 前缀，从而泛化到未见指令且无需额外训练。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.498Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2304.08467, title: Learning to Compress Prompts with Gist Tokens } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

gisting 不在每个任务上用梯度下降学前缀，而是用元学习直接从提示零样本预测 gist 前缀，从而泛化到未见指令且无需额外训练。[^s1]

[^s1]: https://arxiv.org/abs/2304.08467

## 相关

* [跨任务摊销蒸馏成本](跨任务摊销蒸馏成本.md)  <!-- sim 0.17 -->
