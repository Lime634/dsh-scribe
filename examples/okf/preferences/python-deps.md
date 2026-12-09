---
type: Preference
title: Python 依赖用 uv 管理
description: 个人与项目统一用 uv，不用 poetry / pip-tools。
status: stable
generated: { by: human:lime, at: "2026-12-05T10:12:00Z" }
verified:  [{ by: human:lime, at: "2026-12-05T10:12:00Z" }]
---
用 `uv` 管理 Python 依赖与虚拟环境；不使用 `poetry`、`pip-tools`。

理由：解析快、lockfile 稳定、从 `python -m venv` 迁移成本低。

例外：只读的遗留项目保持其现有工具链，不做迁移。
