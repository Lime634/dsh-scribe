---
type: Procedure
title: 无UI无数据库地构建应用
description: An application is created to work without either a UI or a database so that automated regression-tests can run against i…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:31.321Z" }
sources: [ { id: s1, resource: https://alistair.cockburn.us/hexagonal-architecture/, title: 六边形架构 } ]
prior: likely
tags: [ engineering ]
---

An application is created to work without either a UI or a database so that automated regression-tests can run against it, it works when the database becomes unavailable, and applications can be linked together without any user involvement.[^s1]

[^s1]: https://alistair.cockburn.us/hexagonal-architecture/

## 相关

* [数据集无关性](../facts/数据集无关性.md)  <!-- sim 0.11 -->
* [改进推理而非测试](../facts/改进推理而非测试.md)  <!-- sim 0.10 -->
