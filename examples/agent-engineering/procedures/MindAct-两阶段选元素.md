---
type: Procedure
title: MindAct 两阶段选元素
description: MindAct 用两阶段流程处理网页：先用微调过的小模型过滤网页元素，再用大语言模型以多选问答方式从过滤后的元素中选出目标并预测动作。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.623Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2306.06070, title: "Mind2Web: Towards a Generalist Agent for the Web" } ]
prior: likely
tags: [ agents ]
cross_language: true
---

MindAct 用两阶段流程处理网页：先用微调过的小模型过滤网页元素，再用大语言模型以多选问答方式从过滤后的元素中选出目标并预测动作。[^s1]

[^s1]: https://arxiv.org/abs/2306.06070

## 相关

* [指令微调对齐两模型分布](指令微调对齐两模型分布.md)  <!-- sim 0.07 -->
* [网页文本需过滤](../facts/网页文本需过滤.md)  <!-- sim 0.07 -->
