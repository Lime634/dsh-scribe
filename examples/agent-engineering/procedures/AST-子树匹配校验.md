---
type: Procedure
title: AST 子树匹配校验
description: "Functional correctness of generated API calls is evaluated by AST sub-tree matching: parse the generated code into an AS…"
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:30.729Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2305.15334, title: Gorilla：API 调用 } ]
prior: likely
tags: [ agents ]
---

Functional correctness of generated API calls is evaluated by AST sub-tree matching: parse the generated code into an AST tree, find the sub-tree whose root node is the API call of interest (e.g., torch.hub.load), and use it to index the dataset.[^s1]

[^s1]: https://arxiv.org/abs/2305.15334

## 相关

* [Critique-then-revise](../facts/Critique-then-revise.md)  <!-- sim 0.11 -->
* [PROV-O to RDF](../facts/PROV-O-to-RDF.md)  <!-- sim 0.11 -->
