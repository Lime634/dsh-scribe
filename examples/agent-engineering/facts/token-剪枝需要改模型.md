---
type: Fact
title: token 剪枝需要改模型
description: token 剪枝与 token 合并类方法依赖对模型微调，或依赖推理过程中的中间结果，因此难用于黑盒模型。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.356Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.05736, title: "LLMLingua: Compressing Prompts for Accelerated Inference of Large Language Model" } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

token 剪枝与 token 合并类方法依赖对模型微调，或依赖推理过程中的中间结果，因此难用于黑盒模型。[^s1]

[^s1]: https://arxiv.org/abs/2310.05736

## 相关

* [高困惑度 token 影响更大](高困惑度-token-影响更大.md)  <!-- sim 0.10 -->
* [语言序列作为自评单元](语言序列作为自评单元.md)  <!-- sim 0.07 -->
