---
type: Fact
title: Selective-Context 缺陷
description: Selective-Context 用小模型算自信息来删低信息内容，但忽略了被压缩内容之间的相互依赖，也忽略了目标 LLM 与压缩所用小模型之间的对应关系。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.356Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.05736, title: "LLMLingua: Compressing Prompts for Accelerated Inference of Large Language Model" } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

Selective-Context 用小模型算自信息来删低信息内容，但忽略了被压缩内容之间的相互依赖，也忽略了目标 LLM 与压缩所用小模型之间的对应关系。[^s1]

[^s1]: https://arxiv.org/abs/2310.05736

## 相关

* [指令微调对齐两模型分布](../procedures/指令微调对齐两模型分布.md)  <!-- sim 0.12 -->
* [相邻性分组漏远距](相邻性分组漏远距.md)  <!-- sim 0.09 -->
