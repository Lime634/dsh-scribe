---
type: Fact
title: TTL 自我销毁时限
description: The Time to Live is set by the sender and reduced at each point along the route where the datagram is processed; if it r…
status: draft
generated: { by: dsh-scribe/0.9.18, at: "2026-12-08T15:06:31.496Z" }
sources: [ { id: s1, resource: https://www.rfc-editor.org/rfc/rfc760.txt, title: RFC 760：Postel 原则 } ]
prior: likely
tags: [ engineering ]
---

The Time to Live is set by the sender and reduced at each point along the route where the datagram is processed; if it reaches zero before the datagram reaches its destination, the datagram is destroyed.[^s1]

[^s1]: https://www.rfc-editor.org/rfc/rfc760.txt

## 相关

* [时间点查询](../procedures/时间点查询.md)  <!-- sim 0.13 -->
