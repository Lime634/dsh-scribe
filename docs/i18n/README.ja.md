<p align="center" dir="ltr">
  <a href="../../README.md">English</a> ·
  <a href="../../README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.es.md">Español</a> ·
  <b>日本語</b> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="../../icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  会話と文書から<strong>納品できる OKF 知識パック</strong>を蒸留する<br>
  <sub>DeepSeek Harness プラグイン · 逐語引用 · 概念は不変 · パネル優先</sub>
</p>

<p align="center">
  <a href="https://github.com/Lime634/dsh-scribe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Lime634/dsh-scribe/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/Lime634/dsh-scribe/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../package.json"><img alt="Node >= 20" src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square"></a>
  <a href="https://www.deepseek.com/harness/"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb?style=flat-square"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/dashboard-dark.png">
    <img src="../assets/dashboard-light.png" width="100%" alt="dsh-scribe ダッシュボード：パック構成、プロジェクト状態、セッション成果、影響ログ">
  </picture>
</p>

<p align="center"><sub>ダッシュボード：パック構成、プロジェクト状態、セッション成果、影響ログ。実際のローカル知識ライブラリのスクリーンショットで、パスは <code>~/okf-lib</code> に置き換えています。</sub></p>

## なぜ必要か

会話の中で生まれた結論、仕様、再現可能な手順は、セッションが終わるとたいてい消えてしまいます。dsh-scribe はそれらを、次の人や次のエージェントが読めるエントリとして書き出し、すべての主張を原文までたどれるようにします。

「自動記憶」ではなく、知識をコンテキストに詰め込むこともしません。やることは三つだけです。イベントを読み、パックを書き、人に見せる。

- **引用は逐語**：主張は原文の連続した部分文字列と一致しなければ破棄します。英語原文＋中国語主張のような言語をまたぐケースは警告に降格します。
- **概念は不変**：追加 / 廃止 / 変更なしの三種類だけ。履歴は `log.md` に残し、上書きしません。
- **リコールは明示操作**：既定ではコンテキストに何も入れません。有効にしても小さなライブラリポインタだけを足し、概念本文は入れません。

## 機能

- 🧠 **会話の蒸留**：カーソル以降の新着メッセージだけをセグメント単位で処理。途中で止めて再開できます。
- 📄 **文書 / URL の取り込み**：長い文書は分割。`--span` は文 ID で抽出し、引用はコードが切り出します。
- 🔒 **逐語引用ゲート**：抽出した主張は原文に逐語で見つからなければ破棄します。
- 🧱 **概念は不変**：追加 / 廃止 / 変更なしを `log.md` に記録します。
- 🏷️ **事前知識マーカー**：出典により「モデルが既に知っている」か「ライブラリを引く必要がある」かを決めます。
- 🪟 **パネル優先**：検索、ヘルスチェック、パック管理、コスト見積もりをコマンドなしで行えます。
- 🌳 **ツリービュー**：パック → 種別 → トピック → エントリの四層。アセットはすべてインラインです。
- 📊 **ダッシュボード**：パック構成、プロジェクト進捗、セッション成果、タイムライン、影響ログを一画面に。
- 🧩 **ブループリントとケース**：ケース → ブループリント → スロット埋め → 計画 → 受け入れ。コマンドとツールで実装を共有します。
- 🛠️ **コマンドとツール**：`/scribe`、`/blueprint` の 2 コマンドと 13 個の `scribe_*` ツール。
- 🪶 **実行時依存なし**：Node 標準モジュールのみ。Node ≥ 20。

## 目次

- [デモ](#デモ)
- [クイックスタート](#クイックスタート)
- [使い方](#使い方)
- [実例](#実例)
- [仕組み](#仕組み)
- [設定](#設定)
- [開発](#開発)
- [状態とロードマップ](#状態とロードマップ)
- [コントリビュート](#コントリビュート)
- [ライセンス](#ライセンス)

## デモ

### サイドバーパネル

<p align="center">
  <img src="../assets/panel-views.gif" width="340" alt="サイドバーパネルの四ビュー切り替え：概要、プロジェクト、検索、ソース">
  <br><sub>概要 → プロジェクト → 検索 → ソース（デモデータ、GIF ループ）</sub>
</p>

各ビューの役割はひとつずつです：

| ビュー | 役割 |
|---|---|
| 概要 | パック規模、ヘルスチェック、蒸留の入口、リコール切替 |
| プロジェクト | パックごとのケース、ブループリント、プロジェクト状態。その場で進める、開く、書き出す、削除 |
| 検索 | ライブラリ検索とヒット分布 |
| ソース | パックの有効 / 無効、ケース本文、人による確認状態 |

プロジェクト行はボタンを並べません。「進める / 完了」「開く」「その他」の 3 つだけを出し、残りはメニューに入れます。

<p align="center">
  <img src="../assets/panel-projects.png" width="340" alt="プロジェクト行と「その他」メニュー：計画書、レポート、受け入れ、結果入力、書き出し、削除">
</p>

### ダッシュボード

ダッシュボードは独立ページ `/okf/dash` です。サイドバーと同じデータから描画し、パネルを情報の壁にせず全体像を見るためのページです。パック構成、プロジェクト進捗、セッション成果、タイムライン、影響ログをまとめて確認できます。

### ツリービュー

<p align="center">
  <img src="../assets/tree.png" width="720" alt="ツリービュー：UI デザイン知識パックを種別とトピックで掘り下げる">
</p>

`/scribe viz` はパックを自己完結型 HTML に描画します。パック → 種別 → トピック → エントリ。セクターをクリックして掘り下げ、エントリをクリックすると詳細、パンくずで戻ります。CDN もネットワークも不要です。

## クイックスタート

プラグインは npm に公開していません。リポジトリのルートがプラグインのルートです。DSH の「プラグイン → インストール」で次のいずれかを指定します：

| 方法 | アドレス | 向いている用途 |
|---|---|---|
| Git コミット | `github:Lime634/dsh-scribe#<コミット SHA>` | 特定コミットに固定 |
| リリース tarball | `file:/絶対パス/dsh-scribe-<バージョン>.tgz` | オフライン / 社内 |
| ローカルディレクトリ | `link:/path/to/dsh-scribe` | コードを編集 |

ローカルディレクトリの場合の profile 例：

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

Releases ページの `dsh-scribe-<バージョン>.tgz` は `npm pack` で生成され、npm パッケージと同じ内容—実行時に必要なファイルだけ—です。インストール後、右サイドバーに「知識」パネルが現れます。

## 使い方

### コマンド

| コマンド | 役割 |
|---|---|
| `/scribe run` | このセッションの新着メッセージを読む → 主張を抽出（逐語引用付き）→ 重複排除 → パックに書き込む |
| `/scribe ingest <ファイル\|URL> [--span]` | 文書を同じパックの概念として蒸留する |
| `/scribe ask <トピック>` | ライブラリ検索：ヒット数、種別分布、候補タイトル |
| `/scribe eval` | 固定 36 問の検索評価（ホールドアウト含む） |
| `/scribe lint [deliver]` | パックの適合性とローカル情報の漏えいを検査する |
| `/scribe status` | 件数、カーソル、今日のトークン、連続失敗回数 |
| `/scribe viz [パック]` | パックをツリービューとして描画し、ブラウザで開く |
| `/scribe verify <パス>` / `/scribe why <パス>` | 人による確認 / 元の逐語引用を表示 |
| `/scribe lib …` | パックの有効化、無効化、採用、ゴミ箱、照合 |
| `/blueprint …` | ケース、ブループリント、スロット埋め、計画、受け入れ |

`/scribe eval` は同梱の `evals/retrieval-cases.json` を読みます。ケースと採点は同じ実装です。

### ツール

13 個のエージェントツールを登録します：

- 読み取り専用 6 個：`scribe_ask`、`scribe_list`、`scribe_show`、`scribe_lint`、`scribe_verify`、`scribe_check`
- 書き込み 7 個：`scribe_case`、`scribe_build`、`scribe_fill`、`scribe_confirm`、`scribe_plan`、`scribe_report`、`scribe_project`

書き込みツールは既定でプレビューのみです。`write` / `--write` で保存します。

## 実例

dsh-scribe 自体のサイドバーとダッシュボードの作り直しも、この知識工学ワークフローで行いました：

| 段階 | 結果 |
|---|---|
| ケース | UI ケース 9 件：Carbon SideNav、Linear のキーボード優先、ダッシュボードパターンなど |
| ブループリント | `panel-remake`：6 スロット。棚卸しとナビゲーションモデルから二系統の受け入れまで |
| 受け入れ | 6/6 スロット合格、24/24 のインタラクションタスク合格 |
| 成果 | 4 ビュー、3 入口のアクション行、ダッシュボードのセクションナビ、コンテナクエリ |

ケースとブループリントはローカルの知識ライブラリ（`~/okf-lib/packs/ui-design/`）にあり、プラグインには同梱しません。パネルの「ソース」と `/scribe lib` から直接読めます。

## 仕組み

```text
会話 / 文書
   │
   ├─ セグメント分割（トークン上限、重なりあり）
   ├─ 抽出（唯一のモデル呼び出し）
   ├─ 逐語引用ゲート（連続一致がなければ破棄）
   ├─ 重複排除（同じ出典 + 類似の主張）
   └─ add / retire / no-op → パック書き込み → index.md / log.md 再構築
```

予算はパイプラインの外側にあります。呼び出しの前に「このセグメントにいくらかかるか、今日あといくら残っているか」を計算し、足りなければ止めて完了済みセグメントをコミットし、「上限を上げる」か「先頭 N セグメントだけ実行」を提示します。

## 設定

設定項目はすべて [`cordis.patch.yml`](../../cordis.patch.yml) にあり、コメント付きです：

| キー | 既定値 | 説明 |
|---|---|---|
| `bundleDir` | `''` | 空 = `<ライブラリ>/local/<ワークスペース>`。相対パスはセッションの cwd で解決 |
| `libraryDir` | `''` | 空 = `~/okf-lib` |
| `maxInputTokens` | `4000` | 1 回の蒸留呼び出しの入力上限 |
| `allowAssistant` | `true` | 「アシスタント + 公開 URL」のエントリを受け入れるか |
| `includeUserClaims` | `false` | ユーザーの意見 / 事実は明示要求がない限り除外 |
| `subagentHints` | `true` | サブエージェントには最も関連するパックのポインタだけを渡す |
| `maxTokensPerRun` / `maxTokensPerDay` | `50000` / `100000` | 実行あたり / 1 日あたりのトークン上限 |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | profile の既定モデルと一致させる |
| `auto` / `idleMinutes` | `false` / `10` | アイドル時の自動蒸留。トークンを消費するため既定はオフ |

## 開発

Node ≥ 20、実行時依存なし。

```bash
npm test        # Node 標準のテストランナーで全件実行
```

CI は Node 20 / 22 / 24 で同じスイートを実行し、`npm pack` の内容も検査します。

```text
.
├── index.js            # ホスト配線：コマンド、システムプロンプト、HTTP パネル API
├── client.js           # ブラウザ側：右サイドバーパネル（React、ビルド不要）
├── cordis.patch.yml    # プラグイン設定
├── src/                # すべてのロジック
├── viewer/             # パネルと独立ページのアセット
├── tools/              # ask.mjs と blueprint/*.mjs の CLI
├── skills/             # エージェント向け OKF / ブループリント仕様
├── locale/             # 中国語・英語の文言
├── evals/              # 検索評価ケース（/scribe eval に必要）
├── test/               # テスト
└── docs/assets/        # README のスクリーンショットと GIF（プラグインには非同梱）
```

## 状態とロードマップ

0.x 段階：パネルとツールの契約はまだ変わる可能性があります。破壊的変更は [CHANGELOG.md](../../CHANGELOG.md) に書きます。

- 短期：ケース / ブループリントの閲覧と受け入れを、より完全なプロジェクトビューに。
- 中期：1 台のマシンで複数ライブラリ。検索と引用を横断。
- 長期：OKF の読み書き境界を安定させてから 1.0 を考えます。

## コントリビュート

- 貢献の前に [CONTRIBUTING.md](../../CONTRIBUTING.md) を読んでください。
- セキュリティ問題は [SECURITY.md](../../SECURITY.md) に従って非公開で報告し、公開 issue は立てないでください。
- 参加することで [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md) に同意したものとみなします。
- 不具合と要望は [issue テンプレート](../../.github/ISSUE_TEMPLATE/) を使ってください。

## ライセンス

[MIT](../../LICENSE)
