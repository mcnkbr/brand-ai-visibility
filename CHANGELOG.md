# Değişiklik günlüğü

Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/), sürümleme [SemVer](https://semver.org/lang/tr/).

## [Unreleased]

### Changed
- Kod katmanlara bölündü: `cli/`, `commands/`, `core/`, `providers/`, `lib/`.
- Her servis tek dosyada, ortak bir adaptör arayüzüyle (`src/providers/<ad>.js`). Servis listesi,
  batch desteği, anahtar env'i ve varsayılan model/fiyat adaptörlerden türetilir.
- `run`, `submit` ve `collect` ayrı dosyalara taşındı.
- Testler `test/unit` ve `test/e2e` olarak ayrıldı.

### Added
- Adaptör sözleşmesi testi (yeni servis eklerken eksik alanları yakalar).
- Genel API: `import { parseOptions, createContext, run } from 'brand-ai-visibility'`.
- `docs/architecture.md`, `CONTRIBUTING.md`, GitHub issue/PR şablonları, Dependabot, `.nvmrc`.

### Notes
- Kullanıcıya dönük davranış, CLI seçenekleri ve cache anahtar formatı **değişmedi**.

## [0.1.0] - 2026-12-01

### Added
- `run`, `submit` / `collect` (batch, ~%50 indirim) komutları.
- OpenAI, Gemini, Anthropic ve Perplexity desteği.
- Marka, sıra, atıf ve rakip tespiti (lokal, LLM maliyeti yok).
- `--search` ile model değişmeden web search; disk cache; maliyet raporu.
- Sahte API sunucusuyla birim ve uçtan uca testler, CI.
