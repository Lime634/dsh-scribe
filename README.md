<p align="center" dir="ltr">
  <b>English</b> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  Conversations and documents → <strong>OKF knowledge packs</strong><br>
  <sub>DeepSeek Harness plugin · verbatim quotes · immutable history · panel, dashboard, tree</sub>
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

<p align="center"><sub>Dashboard at <code>/okf/dash</code>: pack composition, projects, session output, and the influence log.</sub></p>

dsh-scribe is a plugin for DeepSeek Harness (DSH). It reads session events or document files, extracts claims, checks every claim against a contiguous quote from the source, resolves duplicates against the existing pack, and writes Markdown concepts with YAML frontmatter. The result is an OKF pack that any editor can read, that a lexical index (and an optional dense index) can search, and that DSH agents can query through commands and 13 tools. The same data is rendered in a sidebar panel, a standalone dashboard, and a self-contained tree page.

## Contents

- [Surfaces](#surfaces)
- [What it does](#what-it-does)
- [Pipeline](#pipeline)
- [Pack layout](#pack-layout)
- [Session distillation](#session-distillation)
- [Document ingestion](#document-ingestion)
- [Retrieval](#retrieval)
- [Panel](#panel)
- [Dashboard](#dashboard)
- [Tree view](#tree-view)
- [Blueprint layer](#blueprint-layer)
- [Commands](#commands)
- [Agent tools](#agent-tools)
- [Configuration](#configuration)
- [Host integration](#host-integration)
- [Install](#install)
- [Development](#development)
- [Limits](#limits)
- [License](#license)

## Surfaces

| Surface | Entry point | Scope |
|---|---|---|
| Command | `/scribe …` | Distillation, ingestion, search, lint, status, tree rendering, verification, library management |
| Command | `/blueprint …` | Case validation, blueprint building and filling, planning, acceptance, confirmation, project lifecycle |
| Agent tools | 13 `scribe_*` tools | The same operations with JSON arguments and structured output |
| Sidebar panel | Knowledge panel | Overview, projects, search, sources |
| Browser pages | `/okf/dash`, `/okf/viz/<key>`, `/okf/sample` | Dashboard, per-pack tree view, bundled example pack |
| CLI | `node tools/ask.mjs`, `node tools/blueprint/*.mjs` | Zero-model retrieval and deterministic blueprint steps |

## What it does

- **Session distillation.** Reads structured session events, skips material that cannot serve as evidence, splits the rest into token-bounded segments, and asks the model for claims with quotes. A per-session cursor stores the last processed event, so repeated runs process only new messages.
- **Document ingestion.** Reads `md`, `txt`, HTML fetched from a URL, `docx`, `pptx`, and `pdf` (through `pdftotext`), splits by headings, and runs the same extraction and verification path. A content hash prevents re-processing an unchanged document.
- **Verbatim gate.** A claim is accepted only when its quote is a contiguous substring of the source after removing punctuation and whitespace; ellipsis-joined quotes are rejected. Statement coverage and self-reference rules add further checks.
- **Immutable concept history.** Concepts are created with `status: draft`; only `add`, `retire`, and `no-op` operations exist. A retired concept keeps its body, gains `status: deprecated` and an optional `superseded_by`, and the change is appended to `log.md`. Bodies are never rewritten in place.
- **Portability gate.** A claim survives only when its source is a public URL, a file shipped inside the pack, or a named attestation (`human:<id>`). Paths that a reader cannot open are dropped or copied into `assets/` on request.
- **Deduplication.** Same-run claims are de-duplicated by token Jaccard (0.75); a model classifies the closest existing concepts; a mechanical whole-pack comparison (Jaccard 0.9) downgrades near-duplicates to `no-op`.
- **Retrieval.** One lexical implementation (IDF-weighted term match with query coverage and length normalization) is shared by the command, the CLI, the panel, and the evaluation set. An optional dense layer (`Xenova/bge-small-zh-v1.5` through `@huggingface/transformers`) merges with reciprocal rank fusion.
- **Panel.** Four views: overview (counts, distillation preview and run, health check, recall toggle), projects (advance, plan, report, acceptance, export, delete), search, and sources (collect, adopt, enable, disable, add from a catalog or a git address).
- **Dashboard and tree.** Both are self-contained HTML pages rendered from the same pack data; the tree view bundles its JavaScript and CSS and does not load from a CDN.
- **Blueprint layer.** Cases are validated against a four-table format; same-family cases are merged into a blueprint skeleton; slots are filled from pack concepts; a plan, an execution report, and an acceptance check turn the blueprint into a gated project.
- **Budget ledger.** Every model call is recorded per day and per run; the panel shows an estimate before a run, lets the caps be raised for the next run, and stores the override in the library state rather than in the plugin configuration.
- **Concurrency control.** An in-process queue plus a file lease (`O_EXCL` with a TTL) serializes writers to the same pack directory.
- **Influence log.** Recall injections, library queries with their hits, opened concepts, and distillation outputs are appended to `<library>/.state` as local records.

## Pipeline

```text
session events ─┐
                ├─ filter ─ segment ─ extract ─ quote gate ─ portability gate ─ dedupe
document/URL ───┘                                  │
                                                   ├─ decisions (model, when a pack exists)
                                                   ├─ add / retire / no-op
                                                   ├─ write concept files atomically
                                                   ├─ rebuild index.md and per-directory indexes
                                                   ├─ append log.md
                                                   └─ commit cursor (only after the write)
```

## Pack layout

A library is a directory tree; a pack is one OKF bundle inside it.

```text
<library>/
├── packs/<slug>/            enabled; the only directory scanned for retrieval
├── disabled/<slug>/         disabled; physically outside the scan path
├── downloads/<slug>/        downloaded from a catalog but not adopted
├── local/<workspace>/       output of conversation distillation, one pack per workspace
├── runs/<slug>/             project directories produced from blueprints
├── notes/                   notes projection (markdown notes + INDEX.md)
├── .state/                  manifest, locks, budget overrides, influence log, trash
├── trash/                   removed downloads and projects
└── LIBRARY.md               human-readable catalog of the library
```

Enable and disable are directory moves, not boolean flags. The scan path is `<library>/packs/`; retrieval, linting, and the pack list read only that directory.

A pack contains:

```text
<pack>/
├── index.md                 pack index, rebuilt on every write
├── log.md                   append-only change log
├── preferences/  constraints/  decisions/  procedures/  facts/
├── cases/                   case files (blueprint layer)
├── blueprints/              blueprint files (blueprint layer)
├── assets/                  files copied into the pack on request
└── project.json, plan.json, report.json, PLAN.md …   (inside runs/<slug>/)
```

### Concept file

```yaml
---
type: Procedure
title: Run the lint with a temporary library
description: Build a temporary pack before running the lint when no library exists.
status: stable
sources:
  - id: s1
    resource: https://example.org/spec
generated:
  by: dsh-scribe/0.2.1
  at: 2026-12-10T12:00:00.000Z
verified:
  - by: human:owner
    at: 2026-12-10T12:30:00.000Z
prior: likely
---
Build a temporary pack, run the lint against it, and keep the result.[^s1]

[^s1]: https://example.org/spec
```

| Field | Values / meaning |
|---|---|
| `type` | `Preference`, `Constraint`, `Decision`, `Procedure`, `Fact` |
| `title` | up to 40 characters; used as the file name after slugification |
| `description` | up to 120 characters, clipped at a punctuation boundary |
| `status` | `draft`, `stable`, `deprecated` |
| `sources[]` | `id`, `resource`, optional `title` / `author` |
| `generated` | `by` (producer id) and `at` (RFC 3339 timestamp) |
| `verified[]` | `by` (`human:<id>` or `ai:<id>`) and `at`; must be at or after `generated.at` |
| `superseded_by` | pack-absolute path to the replacement concept (deprecated concepts only) |
| `prior` | `likely` (reference material a model probably already knows), `unlikely` (project measurement or human attestation), `unknown` |
| `stale_after` | optional RFC 3339 timestamp |

Trust tiers are derived, not stored: `human-reviewed` when a current `verified[]` entry starts with `human:`, `machine-confirmed` when only machine signatures are current, `unverified` otherwise.

## Session distillation

### Input and cursor

Session events are kept in order with sequence numbers. A per-session cursor records the last committed sequence; only events after it are processed. The cursor moves after a successful write, one segment at a time, so an interrupted run resumes at the last committed segment rather than at the last cursor value.

Events are filtered before segmentation:

- Tool output is dropped unless it is marked as an error or its first 200 characters look like an error; retained tool output is capped at 2 000 characters.
- Assistant messages are truncated to 400 characters.
- The preceding `contextTurns` (default 2) turns accompany a segment only for pronoun resolution; they do not produce claims, and their combined size is capped at 800 estimated tokens.

### Segmentation

Segmentation estimates tokens from Han characters and Latin words, takes the larger of the two estimates, and budgets 90 % of `maxInputTokens` (default 4 000). A turn is not split unless it alone exceeds the budget, in which case it is truncated and marked. Each segment carries its sequence range, which makes per-segment commits and resume possible.

### Extraction

A model call receives the segment, the context turns, the pack title, and the file list, and returns JSON of the form `{"claims": [...]}`. One repair attempt is allowed per segment; output is parsed loosely (code fences and surrounding prose are tolerated).

Each claim carries:

| Field | Meaning |
|---|---|
| `kind` | `preference`, `constraint`, `decision`, `procedure`, `fact` |
| `title` | at most 40 characters |
| `statement` | at most 400 characters; bracketed text marks content supplied from context |
| `quote` | at most 800 characters; must be a contiguous substring of the source |
| `speaker` | `user`, `assistant`, `document` |
| `certainty` | `certain`, `hedged` |
| `scope` | `knowledge` (written to the pack), `instruction`, `aside` |
| `provenance` | `work`, `document`, `chat` |
| `resource` | required for `assistant` claims; a public URL or an in-pack path |
| `declared` | `true` only when a write was explicitly requested; the single exception to the user-claim default |

### Gates

A claim is written only after passing all of the following:

1. **Shape** — the JSON matches the schema; a batch with any shape error is discarded as a whole and retried or quarantined.
2. **Verbatim** — after removing punctuation and whitespace, the quote must be a contiguous substring of the source and at least 6 characters; any `...` or `…` rejects the claim. Statement coverage (LCS over Han characters, LCS over Latin tokens) below 0.50 fails, below 0.70 warns. A Chinese statement with an English quote (or the reverse) is downgraded to an unverifiable warning instead of a failure.
3. **Self-containment** — statements starting with a demonstrative or containing self-referential wording (`we`, `our`, `the paper`, `该仓库`, `本项目`, …) are rejected; change-history wording (`改成`, `改为`, `换成`, `仍然`) is rejected; frequency words must appear in the quote; a hedged quote cannot produce a certain claim.
4. **Portability** — the source must be a public URL, a file inside the pack, or `human:<id>`. A session descriptor is accepted for human-attested statements. Unportable claims are dropped per claim, and the original text can be copied into `assets/` by `ingest --export`.
5. **Value** — claims that record who said or decided something, plans and proposals, or fragments starting with a pronoun are dropped as non-knowledge.
6. **Policy** — assistant claims without a resource and user claims that were not explicitly requested are dropped by rule, not retried.

### Decisions

When the pack is not empty, the closest existing concepts (up to 12 from a shortlist drawn by lexical similarity) are presented to a model, which classifies each new claim:

| Relation | Operation |
|---|---|
| `duplicate` | `no-op` |
| `unrelated` / `refinement` / `exception` | `add` |
| `contradiction` + verified retraction quote | `add` + `retire` (the retraction quote is checked against the source text) |
| `contradiction` + discriminator | `add`, with the discriminator recorded as an open note |
| `contradiction`, no discriminator | `add`, marked unresolved |
| Classification missing | `add` (the safe direction) |

A mechanical whole-pack comparison then downgrades claims whose token Jaccard with a live concept is at least 0.9.

### Write path

`add` writes a new file with `status: draft`, `generated.by` = producer id and `generated.at` = run timestamp, and deletes any `verified` field supplied by the model. Frontmatter is serialized deterministically; writes go to a temporary file and are renamed into place. The index is rebuilt from the files on disk, the per-type directory indexes are rebuilt, and `log.md` gets a dated line per operation. `retire` rewrites only the `status`, `superseded_by`, and `verified` fields of the target and appends a log line, including the retraction quote when one exists. A `runId` marks the operation file; replaying the same `runId` is a no-op.

### Resume and failure handling

Each successful segment writes a staging record containing its claims, so an interrupted run resumes without paying for those calls again. A failed segment stops the run; completed segments are written first, and the cursor stops at the last successful segment. Three consecutive failures at the same starting sequence cause that segment to be skipped and recorded. Failed or rejected material is written to `<bundle>/.scribe/<pack>/quarantine/` with the raw claims and reasons, pruned after 30 days. An empty extraction is legal: the cursor advances without writing concepts.

### Budget

Each model call adds its usage to a per-day ledger and a per-run counter. Defaults are 50 000 tokens per run and 100 000 per day; `0` disables a cap. The day cap is library-wide, not per workspace. Before a run, the panel requests a preview that estimates the number of segments and their cost from the historical average; a run that does not fit stops at the boundary, commits finished segments, and reports the remaining segment count. A cap raised from the panel is stored in `<library>/.state/budget.json`, and the default can be restored from the same place.

### Lock

Writers take an in-process queue entry and a file lease in `<library>/.state/locks`. The lease has a TTL so a crashed holder does not block the pack permanently; `E_LOCKED` aborts the run without moving the cursor.

### Projections

After a successful write, the `okf` and `notes` projections run as pure code:

- `okf/` (the pack itself) is the immutable, deliverable layer.
- `notes/` is a mutable, greppable layer with one Markdown note per concept and an `INDEX.md`; existing notes are not overwritten, and retired concepts gain a closing line instead of being deleted.

### Influence log

`recall`, `ask`, `open`, and `distill` events are appended under `<library>/.state`, keyed by session. The dashboard and the panel read this log; it records what was injected, queried, opened, or produced, not why a conclusion changed.

## Document ingestion

### Inputs

| Input | Handling |
|---|---|
| `http(s)://…` | Fetched; HTML is converted to text, `text/html` and `text/plain` responses are accepted |
| `.md`, `.txt` | Read directly |
| `.docx` | `word/document.xml` extracted from the OOXML zip and converted to text |
| `.pptx` | Slides extracted in order, one section per slide |
| `.pdf` | Converted with `pdftotext -layout`; a missing binary produces an actionable error |
| Anything else | Rejected with the list of accepted formats |

`--export` copies the source file into `<pack>/assets/` and records an in-pack path as the resource; without it the resource is the absolute path or URL.

### Sections and hash

Markdown headings define sections; text without headings is split on blank lines and re-merged. Sections are split around 2 600 characters (a section may grow to 3 900 characters before it is split), sections shorter than 400 characters are merged with an adjacent section, and a document yields at most 24 sections. Section boundaries never split a sentence. The SHA-256 prefix of the document text is stored in `ingest.json`; re-ingesting the same text with the same resource returns early without a model call.

### Span mode

`--span` switches to an extractive path: the document is split into sentences (60–400 characters), the model reports sentence indices, and the code cuts the quote from those sentences. The quote is therefore produced by the code, not written by the model. Only single-sentence claims are possible in this mode. Its state key carries a `:span` suffix, so the two modes do not overwrite each other's records.

### Evidence

Written claims keep a local evidence ledger mapping the concept path to its quote and source. `/scribe why <path>` reads the operation records and prints the last three matching quotes.

## Retrieval

### Lexical scoring

The index covers concept titles, descriptions, and tags. A query is tokenized into Han bigrams, Latin words, and numbers; synonyms expand seven hand-written groups on the query side. Score is:

```text
idf(term) sum × matched / query terms ÷ sqrt(document length)
```

`--baseline` removes synonym expansion and coverage to reproduce an older formula, for comparison only.

### Dense hybrid

When `@huggingface/transformers` is installed and the model is available, embeddings from `Xenova/bge-small-zh-v1.5` are computed for concepts and cached under `<library>/packs/.scribe/vectors/`; the model is cached under `<library>/packs/.scribe/models/`. Lexical and dense rankings are merged with reciprocal rank fusion (alpha 0.7 by default). Without the dependency, the plugin uses the lexical index only; a query parameter `lexical=1` forces the lexical path.

### Evaluation

`evals/retrieval-cases.json` contains 36 cases, 12 of them holdout. `/scribe eval` reports feasible cases, rank, MRR, and Top-5 results; `--verbose` lists cases outside Top-5; `--baseline` runs the older formula. A case whose target concept is no longer present is reported as inactive rather than scored.

### Diagnostics

After a query, the code reports out-of-vocabulary terms, terms that are too common to discriminate, and the number of query terms matched by the best hit. A hint is shown when half of the query terms are absent from the library or the best hit matches at most one rare term.

### CLI

```bash
node tools/ask.mjs "topic" --top 20
node tools/ask.mjs "topic" --all
node tools/ask.mjs "topic" --pack agent-engineering
node tools/ask.mjs "topic" --lib /path/to/library --baseline
node tools/ask.mjs --slot family/slot
```

The CLI uses the same index and scoring code as the command and the panel.

## Panel

The sidebar panel registers four views and keeps each mounted while switching.

<p align="center">
  <img src="docs/assets/panel-views.gif" width="340" alt="Sidebar panel switching between Overview, Projects, Search, and Sources">
  <br><sub>Overview → Projects → Search → Sources (demo data; looping GIF)</sub>
</p>

### Overview

- Counts: enabled concepts, disabled concepts, packs.
- Distillation card: preview (`segments`, estimated tokens, per-segment cost, remaining budget), start, continue for a partial run, and a progress readout per segment.
- Budget controls: raise the day cap or the run cap for the next run, restore defaults.
- Health bar: runs pack lint (fail/warn counts and project-measured concept ratio), runs the retrieval evaluation, and toggles the recall injection for the session.
- Library switcher when more than one library is registered; watch badge when projects changed since the last scan; links to the example pack, the library directory, and a refresh action.

### Projects

<p align="center">
  <img src="docs/assets/panel-projects.png" width="340" alt="Project row and its More menu">
  <br><sub>A project row: advance, open, and a menu for plan, report, acceptance, fill results, export, and delete.</sub>
</p>

A row per `runs/<slug>/` project with its stage, blocked stage, and material count. Row actions: advance/status, open, and a menu for plan, report, acceptance, fill results, office export, and delete. New projects select a pack and a blueprint and create the run directory.

### Search

A query box that calls the same retrieval endpoint, with the dense indicator, hit count, the diagnostic hint, result rows (title, type, prior, score), and an inline concept reader with related links.

### Sources

Sections for local output, downloads, enabled packs, disabled packs, and an add-source form (catalog search, adopt, or a git address installed directly into `packs/`). A pack row expands to its blueprint list, case files, concept counts per type, and confirmation state; confirmation writes `verified[]` and the AI signature path requires a matching verification file.

### HTTP endpoints

| Path | Method | Purpose |
|---|---|---|
| `/okf/lib` | GET | Panel data and actions (`op=state`, `show`, `artifact`, `report`, `watch`, `export`, `project`, `confirm`, `catalog`, `ask`, `concept`, `eval`, `dashboard`, `check`, `distill-preview`, `distill`, `distill-progress`, `budget`, `act`) |
| `/okf/lib/report` | GET / POST | Read or write a project report |
| `/okf/dash` | GET | Dashboard page |
| `/okf/viz/<key>` | GET | Tree page for a pack slug or a registered directory |
| `/okf/sample` | GET | Bundled example pack |
| `/okf/tokens.css` | GET | Design tokens shared by the panel and the standalone pages |

Actions that change state require the `x-scribe: 1` request header, which cross-site requests cannot set.

## Dashboard

`/okf/dash` renders a single page from the library state:

- KPI row: packs, concepts, recall events and tokens, queries and hits, opened concepts, distillations, concepts produced today.
- Session output: concepts written in the current session, distillation count, recall tokens, recent queries.
- Pack composition: per pack, concept counts by type and topic.
- Projects: stage and blocked stage for the most recent runs.
- Most-used concepts over seven days (hits and opens).
- Timeline of the current session's library events, merging consecutive recall injections.
- Disabled pack count and concept count.

## Tree view

`/scribe viz [pack]` writes a self-contained HTML file (or returns a same-origin URL when a web host is available). The page renders pack → type → topic → concept, with a details pane, backlinks, and search. Its JavaScript and CSS are inlined; Markdown rendering sanitizes raw HTML and only allows http(s) links. `/okf/sample` serves the bundled example pack through the same renderer.

<p align="center">
  <img src="docs/assets/tree.png" width="720" alt="Tree view: a UI design pack drilled down by type and topic">
  <br><sub>Pack → type → topic → concept, with a details pane and backlinks.</sub>
</p>

## Blueprint layer

The blueprint layer turns same-family cases into a reusable, gated construction plan.

### Case format

A case has frontmatter with `type: Case`, `family`, `kind` (`paper`, `oss`, `commercial`, `internal`, `talk`, `postmortem`), `verifiability` (`public`, `attested`, `none`), and four body tables:

| Table | Columns |
|---|---|
| `## 槽` (slots) | slot, kind, dependency, input, output, invariant, acceptance, variant |
| `## 取值` (values) | slot, case, value |
| `## 失败` (failures) | slot, symptom, cause, detection, cost |
| `## 实现` (implementation, optional) | slot, artifact, form, location, contract, replacement |

Case validation requires `parts`, a pinned source, and at least one failure for kinds other than `commercial`.

### Blueprint format

A blueprint has `type: Blueprint`, `family`, `status: draft|confirmed`, a `confirmed_slots` list, and the same tables (the implementation table is optional). `build` merges at least two same-family cases: slot names, values, failures, and implementation rows are copied mechanically; invariants, acceptance, and contracts are left empty. `fill` searches the pack for candidates per slot and writes `slot-index.json` outside the pack; `plan` produces `PLAN.md`, `plan.json`, and an empty `report.json`; `check` evaluates the acceptance expressions in `report.json` and returns `pass`, `fail`, or `unknown`; `confirm` writes the signature.

### CLI sequence

```bash
node tools/blueprint/case.mjs <file> --kind paper --family <family> [--out cases/x.md]
node tools/blueprint/build.mjs --pack <pack> --family <family> [--write]
node tools/blueprint/fill.mjs --family <family> [--write]
node tools/blueprint/plan.mjs --blueprint <file> --out <run-dir>
node tools/blueprint/check.mjs --blueprint <file> --report <report.json>
node tools/blueprint/verify.mjs --family <family>
node tools/blueprint/confirm.mjs --root <pack> --blueprint <file> --all --by human:<id>
node tools/blueprint/project.mjs new|run|status --family <family> [--project <run-dir>]
node tools/blueprint/office.mjs --project <run-dir>
node tools/blueprint/watch.mjs
node tools/blueprint/export.mjs --blueprint <file> [--out <file>]
```

Each tool exits `0` on success, `1` on a failed acceptance or invalid file, and `2` on a usage error; `--json` prints one JSON object on the last line.

### Project stages

`runs/<slug>/project.json` records the stage order `cases → blueprint → fill → plan → report → check → done`. `project run` advances until the first gate that needs input and records what is missing; it does not skip a gate. `watch` diffs the current stage snapshot against the previous one and reports only changes: a gate newly passed, a gap newly opened, a material list updated.

### Office export

`office.mjs` writes `交付.xlsx` (one acceptance sheet: slot, criterion, state, reason, value, source) and `交付.docx` (goal, stages, acceptance table, source list, remaining gaps) into the project directory. Both are generated from the project files without additional model calls.

## Commands

| Command | Action |
|---|---|
| `/scribe run` | Distill new session events into the current pack |
| `/scribe ingest <file\|url> [--span] [--export] [--title T] [--out dir]` | Distill a document or URL |
| `/scribe ask <query>` | Search the library and print hits, type distribution, and titles |
| `/scribe eval [--verbose\|--baseline]` | Run the retrieval evaluation |
| `/scribe map` | Rebuild the library map file |
| `/scribe lint [deliver]` | Lint the pack with `local` or `deliver` rules |
| `/scribe status` | Concept count, cursor, progress, failure streak, quarantine size, token usage, model, auto mode, pack directory, recall state |
| `/scribe viz [pack]` | Render the tree page |
| `/scribe verify <path>` | Write a `human:<id>` verification and promote `draft` to `stable` |
| `/scribe why <path>` | Print the last three quotes recorded for a concept |
| `/scribe lib list\|json\|show\|catalog\|get\|adopt\|drop\|open\|add\|enable\|disable\|collect\|recall\|trash\|undo\|notes` | Manage libraries and packs |

`/blueprint` accepts `case`, `build`, `lint`, `fill`, `plan`, `check`, `verify`, `confirm`, and `project` with the arguments listed above.

## Agent tools

Read-only (6): `scribe_list`, `scribe_show`, `scribe_ask`, `scribe_lint`, `scribe_verify`, `scribe_check`.

Write (7): `scribe_case`, `scribe_build`, `scribe_fill`, `scribe_confirm`, `scribe_plan`, `scribe_report`, `scribe_project`.

Each tool accepts an optional `library` argument for multi-library setups. Write tools preview by default; `scribe_build` and `scribe_confirm` write only with explicit arguments, and a tool pre-execute policy asks before replacing a blueprint, signing a file, or creating a case file from source material. Preview-only calls, slot indexes, plan directories, project status, and reports proceed without a prompt.

## Configuration

`cordis.patch.yml` contains the plugin configuration. Every key can also be passed by the profile.

| Key | Default | Meaning |
|---|---|---|
| `bundleDir` | `''` | Empty = `<library>/local/<workspace>`; a relative value resolves against the session working directory |
| `libraryDir` | `''` | Empty = `~/okf-lib` |
| `maxInputTokens` | `4000` | Input budget for one extraction call |
| `contextTurns` | `2` | Preceding turns attached for pronoun resolution |
| `maxClaims` | `12` | Maximum claims written per run; the overflow is quarantined |
| `allowAssistant` | `true` | Accept assistant claims that carry a public URL |
| `includeUserClaims` | `false` | Include statements attributed to the session participant unless explicitly requested |
| `subagentHints` | `true` | Replace the global library map with a matched-pack pointer for sub-agents |
| `maxTokensPerRun` | `50000` | Per-run token cap; `0` = unlimited |
| `maxTokensPerDay` | `100000` | Per-day, library-wide token cap; `0` = unlimited |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | Must match the profile's default model |
| `auto` | `false` | Idle auto-distillation |
| `idleMinutes` | `10` | Idle minutes before an automatic run |
| `userName` | `owner` | Name written into `human:<id>` signatures |
| `map` | `true` | Inject the library map into the system prompt |
| `projections` | `["okf","notes"]` | Output layers produced after a write |
| `notesDir` | `notes` | Notes directory, relative to the library root |

## Host integration

The plugin declares `commands`, `llm`, `systemPrompt`, and `tools`; `webServer` is an optional dependency used only when a web host exists.

- Commands: `/scribe` and `/blueprint`.
- System prompt: `scribe:library-map` (pack inventory and the CLI path) and `scribe:library` (the recall pointer, empty when recall is off for the session). Sub-agents receive a matched-pack pointer in place of the global map when `subagentHints` is enabled.
- Events: `agent/created` registers live agents for panel-triggered distillation and sub-agent hints; `agent/disposed` removes them; `tools/pre-execute` applies the write policy.
- Model calls go through the harness `llm` service; usage is recorded after every call.

## Install

The package is published to npm as [`@lime634/dsh-scribe`](https://www.npmjs.com/package/@lime634/dsh-scribe). In DSH, open **Plugins → Install** and use one of these addresses:

| Method | Address | Good for |
|---|---|---|
| npm package | `@lime634/dsh-scribe@0.2.1` | The usual case; updates through the registry |
| Git commit | `github:Lime634/dsh-scribe#<commit SHA>` | Pinning to a specific commit |
| Release tarball | `file:/absolute/path/lime634-dsh-scribe-<version>.tgz` | Offline or intranet |
| Local directory | `link:/path/to/dsh-scribe` | Editing the code |

The repository root is the plugin package: `package.json` declares the entry point, `cordis.patch.yml` carries the default configuration, and the plugin installs into a DSH profile as a bundle. The `lime634-dsh-scribe-<version>.tgz` on the Releases page is produced by `npm pack` and contains only runtime files. After installation, the **Knowledge** panel appears in the right sidebar.

## Development

```bash
npm test        # Node's built-in test runner
npm pack --dry-run
```

Requires Node ≥ 20 and has no runtime dependencies. CI runs the test suite on Node 20, 22, and 24 and checks the packed file list.

```text
.
├── index.js            # host wiring: commands, tools, prompt sections, HTTP routes
├── client.js           # sidebar panel (React, no build step)
├── cordis.patch.yml    # default configuration
├── src/                # pipeline, storage, retrieval, panel API, blueprint layer
├── viewer/             # dashboard and tree assets
├── tools/              # ask CLI and blueprint CLIs
├── skills/             # OKF and blueprint guidance
├── locale/             # English and Chinese strings
├── evals/              # 36 retrieval cases (12 holdout)
├── test/               # 63 test files
└── docs/assets/        # README screenshots and GIF
```

## Limits

- Node.js ≥ 20; no runtime dependencies.
- Dense retrieval requires the optional `@huggingface/transformers` package and downloads a model; without it, retrieval is lexical.
- PDF ingestion requires `pdftotext` from poppler-utils.
- The panel and the dashboard require a DSH web host; commands and tools work without one.
- Model calls are limited to extraction (`per segment`), reconciliation (`one call per run when the pack is non-empty`), and repair attempts (one per segment or section).
- Quarantine entries expire after 30 days.
- Recalling the library costs a fixed sentence per request when enabled; disabled, it contributes zero tokens.
- The scan path is only `<library>/packs/`; a pack in `disabled/` is not visible to retrieval or lint.
- The panel's project list reads `runs/`; a run directory without `project.json` is not listed.

## License

[MIT](LICENSE)
