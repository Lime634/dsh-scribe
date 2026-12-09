---
type: Procedure
title: Interpreter policy
description: CaMeL operates by extracting control and data flows from user queries and employs a custom Python interpreter to enforce…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:31.100Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2503.18813, title: CaMeL：按能力设计防提示注入 } ]
prior: likely
tags: [ security ]
---

CaMeL operates by extracting control and data flows from user queries and employs a custom Python interpreter to enforce security policies, providing security guarantees without modifying the LLM itself.[^s1]

[^s1]: https://arxiv.org/abs/2503.18813

## 相关

* [Control/data flows](Control-data-flows.md)  <!-- sim 0.25 -->
* [Capability policies](../facts/Capability-policies.md)  <!-- sim 0.16 -->
