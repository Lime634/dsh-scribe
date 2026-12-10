# 贡献指南

## 提交之前

```bash
npm test
```

要求 Node ≥ 20，无运行时依赖。测试全过再提 PR。

## 代码约定

- **无运行时依赖**：只用 Node 内置模块。新增依赖需要先在 issue 里说明理由。
- **逻辑在 `src/`**：`index.js` 只做宿主接线（命令、系统提示段、HTTP 接口），不放业务逻辑。
- **确定性优先**：采集、切段、引文校验、判重、落盘、建索引都必须是可重放的纯代码；只有「抽取」允许调模型。
- **引文就是证据**：任何让断言脱离原文的改动都算破坏性变更。
- **检索只有一份实现**：`src/search.js`；命令行、`/scribe ask`、评测都从这里走。
- **测试跟着行为走**：改判据必须同时给「应该过」和「应该被拦」的两个用例。
- **不要提交本机信息**：路径、会话 ID、主机名、个人库内容都不要进仓库。

## README 语言

`README.md` 是 English（默认），`README.zh-CN.md` 是简体中文；其他语言在 `docs/i18n/`：`README.ar.md`、`README.fr.md`、`README.ru.md`、`README.es.md`、`README.ja.md`、`README.ko.md`。改默认 README 时请同步这些版本，至少保证命令、安装地址、截图路径和数字不出错。

## 提交信息

```text
<scope>: <一句话>

<为什么这么改，比"改了什么"更重要>
```

`scope` 取 `ingest` / `lint` / `search` / `panel` / `dash` / `blueprint` / `release` 之一。

## 报告问题

用 [issue 模板](.github/ISSUE_TEMPLATE/) 提供：期望行为、实际行为、最小复现。涉及知识包的，附上面板「概览 → 体检」的输出。

## 安全

见 [SECURITY.md](SECURITY.md)。
