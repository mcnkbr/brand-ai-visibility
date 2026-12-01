# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Changed
- Split the code into `cli/`, `commands/`, `core/`, `providers/` and `lib/`.
- One file per provider behind a shared interface. The provider list, batch support, key env var and
  default model/prices are derived from those files.
- `run`, `submit` and `collect` live in their own files.
- Tests are split into `test/unit` and `test/e2e`.
- Comments, CLI messages, tests and docs are in English.

### Added
- A test that checks every provider against the adapter interface.
- Public API: `import { parseOptions, createContext, run } from 'brand-ai-visibility'`.
- `docs/architecture.md`, `CONTRIBUTING.md`, issue and PR templates, Dependabot, `.nvmrc`.

CLI options and the cache key format are unchanged.

## [0.1.0] - 2026-12-01

### Added
- `run` and `submit` / `collect` (batch, about half price).
- OpenAI, Gemini, Anthropic and Perplexity support.
- Local brand, position, citation and competitor detection.
- Web search that keeps the model, a disk cache and a cost report.
- Unit and end-to-end tests against a fake API server, plus CI.
