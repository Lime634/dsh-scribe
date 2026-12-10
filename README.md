<p align="center" dir="ltr">
  <b>English</b> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="docs/i18n/README.ar.md">العربية</a> ·
  <a href="docs/i18n/README.fr.md">Français</a> ·
  <a href="docs/i18n/README.ru.md">Русский</a> ·
  <a href="docs/i18n/README.es.md">Español</a> ·
  <a href="docs/i18n/README.ja.md">日本語</a> ·
  <a href="docs/i18n/README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  Distill conversations and documents into <strong>deliverable OKF knowledge packs</strong><br>
  <sub>A DeepSeek Harness plugin · verbatim quotes · immutable concepts · panel-first</sub>
</p>

<p align="center">
  <a href="https://github.com/Lime634/dsh-scribe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Lime634/dsh-scribe/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/Lime634/dsh-scribe/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="package.json"><img alt="Node >= 20" src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square"></a>
  <a href="https://www.deepseek.com/harness/"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb?style=flat-square"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dashboard-dark.png">
    <img src="docs/assets/dashboard-light.png" width="100%" alt="dsh-scribe dashboard: pack composition, project status, session output, and influence log">
  </picture>
</p>

<p align="center"><sub>Dashboard: pack composition, project status, session output, and influence log. The screenshot comes from a real local knowledge library; the path is shown as <code>~/okf-lib</code>.</sub></p>

## Why dsh-scribe

Conclusions, specs, and reproducible practices produced in a conversation usually disappear when the session ends. dsh-scribe writes them as entries that the next person—or the next agent—can read, and every entry can be traced back to its source.

It is not "automatic memory", and it does not stuff knowledge into the context. It does three things: read events, write packs, show them to humans.

- **Verbatim quotes only**: a claim must match a contiguous substring of the source, or it is dropped. Cross-language cases (English source, Chinese claim) are downgraded to warnings.
- **Concepts are immutable**: only add / retire / no-op decisions exist; history goes into `log.md` and is never overwritten.
- **Recall is explicit**: nothing is injected into the context by default. Turning it on adds only a small library pointer, never concept bodies.

## Features

- 🧠 **Conversation distillation**: only new messages after the cursor, processed in segments; pause and resume at any time.
- 📄 **Document / URL ingestion**: long documents are segmented; `--span` extracts by sentence IDs while code copies the quote.
- 🔒 **Verbatim quote gate**: every extracted claim must be found verbatim in the source.
- 🧱 **Immutable concepts**: add / retire / no-op, recorded in `log.md`.
- 🏷️ **Prior marker**: the source decides whether a concept is "the model already knows this" or "must look it up".
- 🪟 **Panel-first**: search, health check, pack management, and cost preview without commands.
- 🌳 **Tree view**: pack → type → topic → entry drill-down, fully inlined assets.
- 📊 **Dashboard**: pack composition, project progress, session output, timeline, and influence log on one page.
- 🧩 **Blueprints & cases**: case → blueprint → fill → plan → acceptance, shared by commands and tools.
- 🛠️ **Commands & tools**: two commands (`/scribe`, `/blueprint`) and 13 `scribe_*` tools.
- 🪶 **No runtime dependencies**: Node built-ins only; Node ≥ 20.

## Contents

- [Demo](#demo)
- [Quick start](#quick-start)
- [Usage](#usage)
- [A real case](#a-real-case)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [Development](#development)
- [Status and roadmap](#status-and-roadmap)
- [Contributing](#contributing)
- [License](#license)

## Demo

### Sidebar panel

<p align="center">
  <img src="docs/assets/panel-views.gif" width="340" alt="Sidebar panel switching between Overview, Projects, Search, and Sources">
  <br><sub>Overview → Projects → Search → Sources (demo data; looping GIF)</sub>
</p>

Each view has one job:

| View | Purpose |
|---|---|
| Overview | Pack size, health check, distillation entry point, recall toggle |
| Projects | Cases, blueprints, and project state per pack; advance, open, export, delete in place |
| Search | Library search and hit distribution |
| Sources | Pack enable/disable, case bodies, human confirmation state |

Project rows do not show a wall of buttons: exactly three entries—"Advance / Done", "Open", and "More"—with everything else in the menu.

<p align="center">
  <img src="docs/assets/panel-projects.png" width="340" alt="Project row and More menu: plan, report, acceptance, fill results, export, delete">
</p>

### Dashboard

The dashboard is a standalone page at `/okf/dash`, rendered from the same data as the sidebar. It gives the big picture without turning the panel into a wall of information: pack composition, project progress, session output, timeline, and influence log.

### Tree view

<p align="center">
  <img src="docs/assets/tree.png" width="720" alt="Tree view: UI design knowledge pack drilled down by type and topic">
</p>

`/scribe viz` renders a pack into a self-contained HTML page: pack → type → topic → entry. Click a sector to drill in, click an entry for details, use the breadcrumb to go back. No CDN, no network.

## Quick start

The plugin is not published to npm; the repository root is the plugin root. In DSH, open **Plugins → Install** and use one of these addresses:

| Method | Address | Good for |
|---|---|---|
| Git commit | `github:Lime634/dsh-scribe#<commit SHA>` | Pinning to a specific commit |
| Release tarball | `file:/absolute/path/dsh-scribe-<version>.tgz` | Offline or intranet |
| Local directory | `link:/path/to/dsh-scribe` | Editing the code |

Profile snippet for the local-directory method:

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

The `dsh-scribe-<version>.tgz` on the Releases page is produced by `npm pack`; it contains the same files as the npm package—only what the plugin needs at runtime. After installation, the **Knowledge** panel appears in the right sidebar.

## Usage

### Commands

| Command | Purpose |
|---|---|
| `/scribe run` | Read new messages in this session → extract claims (with verbatim quotes) → deduplicate → write to the pack |
| `/scribe ingest <file\|url> [--span]` | Distill a document into concepts in the same pack |
| `/scribe ask <topic>` | Search the library: hit count, type distribution, candidate titles |
| `/scribe eval` | Fixed 36-question retrieval evaluation (including a holdout set) |
| `/scribe lint [deliver]` | Check pack conformance and local-information leaks |
| `/scribe status` | Concept count, cursor, tokens today, consecutive failures |
| `/scribe viz [pack]` | Render the pack as a tree view and open it in the browser |
| `/scribe verify <path>` / `/scribe why <path>` | Human confirmation; print the original verbatim quote |
| `/scribe lib …` | Enable, disable, adopt, trash, and reconcile packs |
| `/blueprint …` | Cases, blueprints, slot filling, planning, acceptance |

`/scribe eval` reads the bundled `evals/retrieval-cases.json`, so cases and scoring share one implementation.

### Tools

The plugin registers 13 agent tools:

- Read-only (6): `scribe_ask`, `scribe_list`, `scribe_show`, `scribe_lint`, `scribe_verify`, `scribe_check`
- Write (7): `scribe_case`, `scribe_build`, `scribe_fill`, `scribe_confirm`, `scribe_plan`, `scribe_report`, `scribe_project`

Write tools only preview by default; pass `write` / `--write` to persist.

## A real case

The sidebar and dashboard remake of dsh-scribe itself was produced with the knowledge-engineering workflow:

| Stage | Result |
|---|---|
| Cases | 9 UI case files: Carbon SideNav, Linear keyboard-first, dashboard patterns, and more |
| Blueprint | `panel-remake`: 6 slots, from inventory and navigation model to dual-track acceptance |
| Acceptance | 6/6 slots passed; 24/24 interaction tasks passed |
| Outcome | Four views, a 3-entry action row, dashboard section navigation, container-query layout |

The cases and blueprints live in the local knowledge library (`~/okf-lib/packs/ui-design/`) and are not shipped with the plugin. The panel's **Sources** view and `/scribe lib` can read them directly.

## How it works

```text
conversation / document
   │
   ├─ segment (token limit, with overlap)
   ├─ extract (the only model call)
   ├─ verbatim quote gate (drop if no contiguous match)
   ├─ deduplicate (same source + similar claim)
   └─ add / retire / no-op → write pack → rebuild index.md / log.md
```

Budget sits outside the pipeline: before each call it estimates "how much this segment costs, how much is left today". If the budget is insufficient it stops, commits finished segments, and offers "raise the limit" or "run the first N segments".

## Configuration

Every option lives in [`cordis.patch.yml`](cordis.patch.yml) with inline comments:

| Key | Default | Description |
|---|---|---|
| `bundleDir` | `''` | Empty = `<library>/local/<workspace>`; a relative path resolves against the session cwd |
| `libraryDir` | `''` | Empty = `~/okf-lib` |
| `maxInputTokens` | `4000` | Input limit for one distillation call |
| `allowAssistant` | `true` | Whether to accept "assistant + public URL" entries |
| `includeUserClaims` | `false` | User opinions/facts are excluded unless explicitly requested |
| `subagentHints` | `true` | Sub-agents receive only the most relevant pack pointer |
| `maxTokensPerRun` / `maxTokensPerDay` | `50000` / `100000` | Per-run / per-day token caps |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | Must match the profile's default model |
| `auto` / `idleMinutes` | `false` / `10` | Idle auto-distillation; off by default because it spends tokens |

## Development

Node ≥ 20, no runtime dependencies.

```bash
npm test        # Node's built-in test runner, full suite
```

CI runs the same suite on Node 20 / 22 / 24 and checks the `npm pack` contents.

```text
.
├── index.js            # host wiring: commands, system prompt, HTTP panel API
├── client.js           # browser side: right sidebar panel (React, no build step)
├── cordis.patch.yml    # plugin configuration
├── src/                # all logic
├── viewer/             # panel and standalone page assets
├── tools/              # ask.mjs and blueprint/*.mjs CLIs
├── skills/             # OKF / blueprint guidance for agents
├── locale/             # Chinese and English strings
├── evals/              # retrieval evaluation cases (needed by /scribe eval)
├── test/               # tests
└── docs/assets/        # README screenshots and GIF (not shipped with the plugin)
```

## Status and roadmap

0.x: the panel and tool contracts may still change; breaking changes go into [CHANGELOG.md](CHANGELOG.md).

- Short term: a fuller project view for reading and accepting cases/blueprints.
- Mid term: multiple libraries on one machine, with retrieval and citations across them.
- Long term: stabilise the OKF read/write boundary before talking about 1.0.

## Contributing

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before contributing.
- Report security issues privately via [SECURITY.md](SECURITY.md); do not open a public issue.
- By participating you agree to [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Use the [issue templates](.github/ISSUE_TEMPLATE/) for bugs and feature requests.

## License

[MIT](LICENSE)
