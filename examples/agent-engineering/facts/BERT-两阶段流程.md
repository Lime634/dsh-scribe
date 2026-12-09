---
type: Fact
title: BERT 两阶段流程
description: BERT 的常规流程分预训练和微调两阶段：预训练用 MLM（预测被随机 mask 的输入 token）和 NSP（判断两输入句是否相邻）两个自监督任务。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:55:00.684Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2002.12327, title: "A Primer in BERTology: What we know about how BERT works" } ]
prior: likely
tags: [ ling ]
cross_language: true
---

BERT 的常规流程分预训练和微调两阶段：预训练用 MLM（预测被随机 mask 的输入 token）和 NSP（判断两输入句是否相邻）两个自监督任务。[^s1]

[^s1]: https://arxiv.org/abs/2002.12327

## 相关

* [MindAct 两阶段选元素](../procedures/MindAct-两阶段选元素.md)  <!-- sim 0.07 -->
* [Toolformer 自标注流程](../procedures/Toolformer-自标注流程.md)  <!-- sim 0.07 -->
