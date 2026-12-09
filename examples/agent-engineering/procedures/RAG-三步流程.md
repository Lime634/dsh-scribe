---
type: Procedure
title: RAG 三步流程
description: RAG 流程分三步：索引（文档切块、编码成向量存入向量库）、检索（按语义相似度取与问题最相关的 Top k 片段）、生成（把原问题与检索到的片段一起输入 LLM 生成答案）。
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T14:54:58.320Z" }
sources: [ { id: s1, resource: https://arxiv.org/abs/2312.10997, title: "Retrieval-Augmented Generation for Large Language Models: A Survey" } ]
prior: likely
tags: [ knowledge ]
cross_language: true
---

RAG 流程分三步：索引（文档切块、编码成向量存入向量库）、检索（按语义相似度取与问题最相关的 Top k 片段）、生成（把原问题与检索到的片段一起输入 LLM 生成答案）。[^s1]

[^s1]: https://arxiv.org/abs/2312.10997

## 相关

* [RAG 按语义相似度检索](RAG-按语义相似度检索.md)  <!-- sim 0.15 -->
* [检索片段与原问题拼成 prompt](检索片段与原问题拼成-prompt.md)  <!-- sim 0.14 -->
