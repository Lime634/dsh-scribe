---
type: Decision
title: 复用已有词表 token
description: 用已有词表中已有的 token 序列表示 API 调用标记，从而无需修改语言模型词表。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.564Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2302.04761, title: "Toolformer: Language Models Can Teach Themselves to Use Tools" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

用已有词表中已有的 token 序列表示 API 调用标记，从而无需修改语言模型词表。[^s1]

[^s1]: https://arxiv.org/abs/2302.04761

## 相关

* [推理时中断解码调用 API](../procedures/推理时中断解码调用-API.md)  <!-- sim 0.10 -->
* [API 输入输出须为文本](../constraints/API-输入输出须为文本.md)  <!-- sim 0.10 -->
