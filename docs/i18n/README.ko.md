<p align="center" dir="ltr">
  <a href="../../README.md">English</a> ·
  <a href="../../README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ja.md">日本語</a> ·
  <b>한국어</b>
</p>

<p align="center">
  <img src="../../icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  대화와 문서를 <strong>납품 가능한 OKF 지식 팩</strong>으로 증류합니다<br>
  <sub>DeepSeek Harness 플러그인 · 축자 인용 · 불변 개념 · 패널 우선</sub>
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
    <img src="../assets/dashboard-light.png" width="100%" alt="dsh-scribe 대시보드: 팩 구성, 프로젝트 상태, 세션 산출물, 영향 로그">
  </picture>
</p>

<p align="center"><sub>대시보드: 팩 구성, 프로젝트 상태, 세션 산출물, 영향 로그. 실제 로컬 지식 라이브러리 스크린샷이며 경로는 <code>~/okf-lib</code>로 바꿨습니다.</sub></p>

## 왜 필요한가

대화에서 나온 결론, 사양, 재현 가능한 절차는 세션이 끝나면 대개 사라집니다. dsh-scribe는 이를 다음 사람이나 다음 에이전트가 읽을 수 있는 항목으로 기록하고, 모든 주장을 원문까지 추적할 수 있게 합니다.

"자동 기억"이 아니며, 지식을 컨텍스트에 밀어 넣지도 않습니다. 하는 일은 세 가지뿐입니다. 이벤트를 읽고, 팩을 쓰고, 사람에게 보여줍니다.

- **인용은 축자**: 주장은 원문의 연속된 부분 문자열과 일치해야 하며, 아니면 버립니다. 영어 원문 + 중국어 주장처럼 언어를 넘는 경우는 경고로 낮춥니다.
- **개념은 불변**: 추가 / 폐기 / 변경 없음 세 가지뿐입니다. 이력은 `log.md`에 남기고 덮어쓰지 않습니다.
- **리콜은 명시적 동작**: 기본적으로 컨텍스트에 아무것도 넣지 않습니다. 켜도 작은 라이브러리 포인터만 추가하고 개념 본문은 넣지 않습니다.

## 기능

- 🧠 **대화 증류**: 커서 이후의 새 메시지만 세그먼트 단위로 처리합니다. 중간에 멈추고 다시 시작할 수 있습니다.
- 📄 **문서 / URL 수집**: 긴 문서를 나눕니다. `--span`은 문장 ID로 추출하고 인용은 코드가 잘라냅니다.
- 🔒 **축자 인용 게이트**: 추출한 주장은 원문에서 축자로 찾을 수 없으면 버립니다.
- 🧱 **불변 개념**: 추가 / 폐기 / 변경 없음을 `log.md`에 기록합니다.
- 🏷️ **사전 지식 마커**: 출처에 따라 "모델이 이미 아는 것"인지 "라이브러리에서 찾아야 하는 것"인지 표시합니다.
- 🪟 **패널 우선**: 검색, 상태 점검, 팩 관리, 비용 미리보기를 명령 없이 할 수 있습니다.
- 🌳 **트리 뷰**: 팩 → 유형 → 주제 → 항목의 네 단계. 자산은 모두 인라인입니다.
- 📊 **대시보드**: 팩 구성, 프로젝트 진행, 세션 산출물, 타임라인, 영향 로그를 한 화면에서 봅니다.
- 🧩 **블루프린트와 케이스**: 케이스 → 블루프린트 → 슬롯 채우기 → 기획 → 인수. 명령과 도구가 같은 구현을 공유합니다.
- 🛠️ **명령과 도구**: `/scribe`, `/blueprint` 두 명령과 13개의 `scribe_*` 도구.
- 🪶 **런타임 의존성 없음**: Node 내장 모듈만 사용합니다. Node ≥ 20.

## 목차

- [데모](#데모)
- [빠른 시작](#빠른-시작)
- [사용법](#사용법)
- [실제 사례](#실제-사례)
- [동작 방식](#동작-방식)
- [설정](#설정)
- [개발](#개발)
- [상태와 로드맵](#상태와-로드맵)
- [기여](#기여)
- [라이선스](#라이선스)

## 데모

### 사이드바 패널

<p align="center">
  <img src="../assets/panel-views.gif" width="340" alt="사이드바 패널 네 가지 뷰 전환: 개요, 프로젝트, 검색, 소스">
  <br><sub>개요 → 프로젝트 → 검색 → 소스 (데모 데이터, GIF 반복)</sub>
</p>

각 뷰는 한 가지 일만 합니다:

| 뷰 | 역할 |
|---|---|
| 개요 | 팩 규모, 상태 점검, 증류 진입점, 리콜 전환 |
| 프로젝트 | 팩별 케이스, 블루프린트, 프로젝트 상태. 그 자리에서 진행, 열기, 내보내기, 삭제 |
| 검색 | 라이브러리 검색과 히트 분포 |
| 소스 | 팩 활성 / 비활성, 케이스 본문, 사람 확인 상태 |

프로젝트 행에는 버튼을 늘어놓지 않습니다. "진행 / 완료", "열기", "더 보기" 세 개만 두고 나머지는 메뉴에 넣습니다.

<p align="center">
  <img src="../assets/panel-projects.png" width="340" alt="프로젝트 행과 더 보기 메뉴: 기획서, 보고서, 인수, 결과 입력, 내보내기, 삭제">
</p>

### 대시보드

대시보드는 독립 페이지 `/okf/dash`입니다. 사이드바와 같은 데이터로 렌더링하며, 패널을 정보의 벽으로 만들지 않고 전체 그림을 보기 위한 페이지입니다. 팩 구성, 프로젝트 진행, 세션 산출물, 타임라인, 영향 로그를 함께 볼 수 있습니다.

### 트리 뷰

<p align="center">
  <img src="../assets/tree.png" width="720" alt="트리 뷰: UI 디자인 지식 팩을 유형과 주제로 파고들기">
</p>

`/scribe viz`는 팩을 자체 포함 HTML로 렌더링합니다. 팩 → 유형 → 주제 → 항목. 섹터를 클릭해 들어가고, 항목을 클릭하면 상세, 빵부스러기로 돌아옵니다. CDN도 네트워크도 필요 없습니다.

## 빠른 시작

플러그인은 npm에 배포하지 않습니다. 저장소 루트가 플러그인 루트입니다. DSH의 "플러그인 → 설치"에서 다음 중 하나를 입력합니다:

| 방법 | 주소 | 적합한 용도 |
|---|---|---|
| Git 커밋 | `github:Lime634/dsh-scribe#<커밋 SHA>` | 특정 커밋 고정 |
| 릴리스 tarball | `file:/절대 경로/dsh-scribe-<버전>.tgz` | 오프라인 / 사내 |
| 로컬 디렉터리 | `link:/path/to/dsh-scribe` | 코드 수정 |

로컬 디렉터리 방식의 profile 예:

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

Releases 페이지의 `dsh-scribe-<버전>.tgz`는 `npm pack`으로 생성되며 npm 패키지와 같은 내용—런타임에 필요한 파일만—입니다. 설치 후 오른쪽 사이드바에 "지식" 패널이 나타납니다.

## 사용법

### 명령

| 명령 | 역할 |
|---|---|
| `/scribe run` | 이 세션의 새 메시지를 읽고 → 주장 추출(축자 인용 포함) → 중복 제거 → 팩에 기록 |
| `/scribe ingest <파일\|URL> [--span]` | 문서를 같은 팩의 개념으로 증류 |
| `/scribe ask <주제>` | 라이브러리 검색: 히트 수, 유형 분포, 후보 제목 |
| `/scribe eval` | 고정 36문항 검색 평가(홀드아웃 포함) |
| `/scribe lint [deliver]` | 팩 적합성과 로컬 정보 유출 검사 |
| `/scribe status` | 항목 수, 커서, 오늘 토큰, 연속 실패 횟수 |
| `/scribe viz [팩]` | 팩을 트리 뷰로 렌더링하고 브라우저에서 열기 |
| `/scribe verify <경로>` / `/scribe why <경로>` | 사람 확인 / 원래 축자 인용 출력 |
| `/scribe lib …` | 팩 활성화, 비활성화, 채택, 휴지통, 대조 |
| `/blueprint …` | 케이스, 블루프린트, 슬롯 채우기, 기획, 인수 |

`/scribe eval`은 함께 설치되는 `evals/retrieval-cases.json`을 읽습니다. 케이스와 채점이 같은 구현을 씁니다.

### 도구

에이전트 도구 13개를 등록합니다:

- 읽기 전용 6개: `scribe_ask`, `scribe_list`, `scribe_show`, `scribe_lint`, `scribe_verify`, `scribe_check`
- 쓰기 7개: `scribe_case`, `scribe_build`, `scribe_fill`, `scribe_confirm`, `scribe_plan`, `scribe_report`, `scribe_project`

쓰기 도구는 기본적으로 미리보기만 하며, `write` / `--write`로 저장합니다.

## 실제 사례

dsh-scribe 자체의 사이드바와 대시보드 재작업도 이 지식 엔지니어링 워크플로로 진행했습니다:

| 단계 | 결과 |
|---|---|
| 케이스 | UI 케이스 9건: Carbon SideNav, Linear 키보드 우선, 대시보드 패턴 등 |
| 블루프린트 | `panel-remake`: 6개 슬롯. 인벤토리와 내비게이션 모델부터 이중 트랙 인수까지 |
| 인수 | 6/6 슬롯 통과, 24/24 상호작용 작업 통과 |
| 결과 | 4개 뷰, 3개 진입점 액션 행, 대시보드 섹션 내비게이션, 컨테이너 쿼리 |

케이스와 블루프린트는 로컬 지식 라이브러리(`~/okf-lib/packs/ui-design/`)에 있으며 플러그인에 포함되지 않습니다. 패널 "소스"와 `/scribe lib`에서 직접 읽을 수 있습니다.

## 동작 방식

```text
대화 / 문서
   │
   ├─ 세그먼트 분할 (토큰 상한, 겹침 유지)
   ├─ 추출 (유일한 모델 호출)
   ├─ 축자 인용 게이트 (연속 일치가 없으면 버림)
   ├─ 중복 제거 (같은 출처 + 유사 주장)
   └─ add / retire / no-op → 팩 기록 → index.md / log.md 재구성
```

예산은 파이프라인 밖에 있습니다. 호출 전에 "이 세그먼트에 얼마가 들고, 오늘 얼마가 남았는지"를 계산해 부족하면 멈추고 완료된 세그먼트를 커밋한 뒤 "한도 올리기" 또는 "앞 N개 세그먼트만 실행"을 제안합니다.

## 설정

설정 항목은 모두 [`cordis.patch.yml`](../../cordis.patch.yml)에 있으며 주석이 붙어 있습니다:

| 키 | 기본값 | 설명 |
|---|---|---|
| `bundleDir` | `''` | 빈 값 = `<라이브러리>/local/<워크스페이스>`. 상대 경로는 세션 cwd 기준 |
| `libraryDir` | `''` | 빈 값 = `~/okf-lib` |
| `maxInputTokens` | `4000` | 한 번의 증류 호출 입력 상한 |
| `allowAssistant` | `true` | "어시스턴트 + 공개 URL" 항목 허용 여부 |
| `includeUserClaims` | `false` | 사용자 의견 / 사실은 명시 요청이 없으면 제외 |
| `subagentHints` | `true` | 서브 에이전트에는 가장 관련 있는 팩 포인터만 전달 |
| `maxTokensPerRun` / `maxTokensPerDay` | `50000` / `100000` | 실행당 / 일일 토큰 상한 |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | profile 기본 모델과 일치해야 함 |
| `auto` / `idleMinutes` | `false` / `10` | 유휴 자동 증류. 토큰을 쓰므로 기본은 꺼짐 |

## 개발

Node ≥ 20, 런타임 의존성 없음.

```bash
npm test        # Node 내장 테스트 러너로 전체 실행
```

CI는 Node 20 / 22 / 24에서 같은 스위트를 실행하고 `npm pack` 내용도 검사합니다.

```text
.
├── index.js            # 호스트 연결: 명령, 시스템 프롬프트, HTTP 패널 API
├── client.js           # 브라우저 측: 오른쪽 사이드바 패널 (React, 빌드 없음)
├── cordis.patch.yml    # 플러그인 설정
├── src/                # 모든 로직
├── viewer/             # 패널과 독립 페이지 자산
├── tools/              # ask.mjs와 blueprint/*.mjs CLI
├── skills/             # 에이전트용 OKF / 블루프린트 규범
├── locale/             # 중국어·영어 문구
├── evals/              # 검색 평가 케이스 (/scribe eval에 필요)
├── test/               # 테스트
└── docs/assets/        # README 스크린샷과 GIF (플러그인에 미포함)
```

## 상태와 로드맵

0.x 단계: 패널과 도구 계약은 아직 바뀔 수 있습니다. 파괴적 변경은 [CHANGELOG.md](../../CHANGELOG.md)에 기록합니다.

- 단기: 케이스 / 블루프린트 읽기와 인수를 더 완전한 프로젝트 뷰로.
- 중기: 한 머신에서 여러 라이브러리. 검색과 인용을 가로질러.
- 장기: OKF 읽기 / 쓰기 경계를 안정화한 뒤 1.0을 논의.

## 기여

- 기여 전에 [CONTRIBUTING.md](../../CONTRIBUTING.md)를 읽어 주세요.
- 보안 문제는 [SECURITY.md](../../SECURITY.md)에 따라 비공개로 보고하고 공개 이슈를 열지 마세요.
- 참여하면 [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md)에 동의한 것으로 봅니다.
- 버그와 제안은 [이슈 템플릿](../../.github/ISSUE_TEMPLATE/)을 사용해 주세요.

## 라이선스

[MIT](../../LICENSE)
