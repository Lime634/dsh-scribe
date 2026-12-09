---
type: Project
title: dsh-scribe
description: 后台把会话蒸馏成可交付 OKF 知识包的 DSH 插件。
status: draft
generated: { by: dsh-scribe/0.1, at: "2026-12-07T17:30:00Z" }
sources: [ { id: s1, resource: conversation transcript, author: "human:lime" } ]
---

目标：把对话蒸馏成知识，输出一份交付物（OKF 包），包内不含任何本机信息。

三条约束：
1. 包里不出现会话标识、本机路径、主机名；
2. 读包不经过插件，用普通文件读取；
3. 不注入、不召回、不训练。

非目标：训练集生成、向量检索、多用户。[^s1]

[^s1]: 用户口述（human:lime），dsh-scribe 转录
