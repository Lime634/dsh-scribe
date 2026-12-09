---
type: Procedure
title: decoder-only 的掩码改法
description: 对使用自回归因果掩码的 decoder-only 模型，只需遮掉因果掩码矩阵的左下角即可实现 gist 掩码。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.498Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2304.08467, title: Learning to Compress Prompts with Gist Tokens } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

对使用自回归因果掩码的 decoder-only 模型，只需遮掉因果掩码矩阵的左下角即可实现 gist 掩码。[^s1]

[^s1]: https://arxiv.org/abs/2304.08467

## 相关

* [因果掩码式填空训练](因果掩码式填空训练.md)  <!-- sim 0.11 -->
* [仅凭文档适配新 API](../facts/仅凭文档适配新-API.md)  <!-- sim 0.06 -->
