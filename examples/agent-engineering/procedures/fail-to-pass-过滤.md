---
type: Procedure
title: fail-to-pass 过滤
description: 对候选实例先应用 PR 的测试内容，比较 PR 其余内容应用前后的测试结果，剔除没有至少一个从失败转为通过的测试的实例。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:59.013Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2310.06770, title: "SWE-bench: Can Language Models Resolve Real-World GitHub Issues?" } ]
prior: likely
tags: [ code ]
cross_language: true
---

对候选实例先应用 PR 的测试内容，比较 PR 其余内容应用前后的测试结果，剔除没有至少一个从失败转为通过的测试的实例。[^s1]

[^s1]: https://arxiv.org/abs/2310.06770

## 相关

* [先用单测过滤再投票](先用单测过滤再投票.md)  <!-- sim 0.06 -->
* [文档内的非必要文本](../facts/文档内的非必要文本.md)  <!-- sim 0.04 -->
