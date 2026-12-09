---
title: DSH 使用约定
description: 一位开发者在 DSH 上长期积累的偏好、项目约定与做法。
okf_version: "0.3"
license: CC-BY-4.0
---

# 偏好
* [Python 依赖用 uv 管理](preferences/python-deps.md) - 个人与项目统一用 uv，不用 poetry / pip-tools。（人已确认）

# 做法
* [交付前的可移植性检查](procedures/bundle-review.md) - 把包交给他人或其他模型之前，逐条检查是否泄漏本机信息。（人已确认）

# 项目
* [dsh-scribe](projects/dsh-scribe.md) - 后台把会话蒸馏成可交付 OKF 知识包的 DSH 插件。（未核实）
