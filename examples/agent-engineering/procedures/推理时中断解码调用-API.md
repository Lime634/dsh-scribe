---
type: Procedure
title: 推理时中断解码调用 API
description: 推理时正常解码，直到模型输出表示 API 调用开始的 token；此时中断解码、调用相应 API，把响应和结束标记插入后继续解码。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.564Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2302.04761, title: "Toolformer: Language Models Can Teach Themselves to Use Tools" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

推理时正常解码，直到模型输出表示 API 调用开始的 token；此时中断解码、调用相应 API，把响应和结束标记插入后继续解码。[^s1]

[^s1]: https://arxiv.org/abs/2302.04761

## 相关

* [复用已有词表 token](../decisions/复用已有词表-token.md)  <!-- sim 0.10 -->
* [API 输入输出须为文本](../constraints/API-输入输出须为文本.md)  <!-- sim 0.10 -->
