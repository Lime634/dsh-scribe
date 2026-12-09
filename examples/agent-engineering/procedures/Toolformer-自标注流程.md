---
type: Procedure
title: Toolformer 自标注流程
description: 给模型少量 API 用法示例，让它给大规模语料标注候选 API 调用，用自监督损失筛出真正有助于预测后续 token 的调用，再在这些调用上微调模型本身。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.564Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2302.04761, title: "Toolformer: Language Models Can Teach Themselves to Use Tools" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

给模型少量 API 用法示例，让它给大规模语料标注候选 API 调用，用自监督损失筛出真正有助于预测后续 token 的调用，再在这些调用上微调模型本身。[^s1]

[^s1]: https://arxiv.org/abs/2302.04761

## 相关

* [按损失下降筛选调用](按损失下降筛选调用.md)  <!-- sim 0.09 -->
* [BERT 两阶段流程](../facts/BERT-两阶段流程.md)  <!-- sim 0.07 -->
