---
type: Procedure
title: Control/data flows
description: "CaMeL explicitly extracts the control and data flows from the trusted query, so the untrusted data retrieved by the LLM…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:31.100Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2503.18813, title: CaMeL：按能力设计防提示注入 } ]
prior: likely
tags: [ security ]
---

CaMeL explicitly extracts the control and data flows from the trusted query, so the untrusted data retrieved by the LLM can never impact the program flow.[^s1]

[^s1]: https://arxiv.org/abs/2503.18813

## 相关

* [Interpreter policy](Interpreter-policy.md)  <!-- sim 0.25 -->
* [Capability policies](../facts/Capability-policies.md)  <!-- sim 0.14 -->
