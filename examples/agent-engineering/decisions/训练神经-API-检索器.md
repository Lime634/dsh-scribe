---
type: Decision
title: 训练神经 API 检索器
description: 为避免在大型 API 池中人工挑选，可训练一个神经 API 检索器，按指令推荐相关 API 再交给模型做多轮决策。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.690Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2307.16789, title: "ToolLLM: Facilitating Large Language Models to Master 16000+ Real-world APIs" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

为避免在大型 API 池中人工挑选，可训练一个神经 API 检索器，按指令推荐相关 API 再交给模型做多轮决策。[^s1]

[^s1]: https://arxiv.org/abs/2307.16789

## 相关

* [带 API 检索的推理流程](../procedures/带-API-检索的推理流程.md)  <!-- sim 0.18 -->
