# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added
- ESLint (`npm run lint`), run in CI before the tests.
- `--format json|csv` and `--output <file>` to export the result (CSV is one row per provider, or per
  question and provider with `--by-question`).
- Grok (xAI, `XAI_API_KEY`) and DeepSeek (`DEEPSEEK_API_KEY`) providers. Both are direct calls with no
  web search and no batch discount.
- Timeouts (`--timeout`) and retries with backoff (`--retries`) for timeouts, network errors, 429 and 5xx,
  honouring `Retry-After`.
- Atomic writes for the cache, the batch list and `results.json`, and a lock so `submit` and `collect`
  can't run over each other.
- 95% Wilson confidence interval next to every mention rate, a warning when a provider has fewer than
  10 answers, `--by-question`, and `stats` / `byQuestion` in `results.json`.
- `collect` reports requests that failed inside a batch, and the next `submit` resends only those.
- A test that checks every provider against the adapter interface.
- Public API: `import { parseOptions, createContext, run } from 'brand-ai-visibility'`.
- `docs/architecture.md`, `CONTRIBUTING.md`, issue and PR templates, Dependabot, `.nvmrc`.

### Changed
- Creating a batch is only retried on 429, 503 and 529, never after a timeout or a 500.
- The HTTP client is created per run (`ctx.http`) instead of being a set of module functions.
- Split the code into `cli/`, `commands/`, `core/`, `providers/` and `lib/`.
- One file per provider behind a shared interface. The provider list, batch support, key env var and
  default model/prices are derived from those files.
- `run`, `submit` and `collect` live in their own files.
- Tests are split into `test/unit` and `test/e2e`.
- Comments, CLI messages, tests and docs are in English.

### Fixed
- Brand and competitor matching used plain substring search, so a competitor called `Pitch` was counted
  in every answer containing "pitch deck". Names now match as whole words, common-word competitors are
  matched case-sensitively, and `--match-case` is available for the rest.
- A corrupt `batches.json` used to be treated as "no batches", which would have resent everything.
  It now stops the run with an error.
- One leftover Turkish string in the Gemini adapter.

CLI options other than the new ones, and the cache key format, are unchanged.

## [0.1.0] - 2026-12-01

### Added
- `run` and `submit` / `collect` (batch, about half price).
- OpenAI, Gemini, Anthropic and Perplexity support.
- Local brand, position, citation and competitor detection.
- Web search that keeps the model, a disk cache and a cost report.
- Unit and end-to-end tests against a fake API server, plus CI.
