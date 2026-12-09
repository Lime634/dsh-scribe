---
type: Fact
title: 前向 KL 在开放生成上的问题
description: 标准知识蒸馏最小化前向 KL，会迫使容量不足的学生模型给教师的空区域分配过高概率，从而在自由生成时产生极不可能的样本。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.435Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2306.08543, title: "MiniLLM: On-Policy Distillation of Large Language Models" } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

标准知识蒸馏最小化前向 KL，会迫使容量不足的学生模型给教师的空区域分配过高概率，从而在自由生成时产生极不可能的样本。[^s1]

[^s1]: https://arxiv.org/abs/2306.08543

## 相关

* [反向 KL 聚焦主众数](反向-KL-聚焦主众数.md)  <!-- sim 0.12 -->
