# Katkı rehberi

## Geliştirme ortamı

```bash
git clone <repo-url> && cd brand-ai-visibility
nvm use          # Node 20+ (.nvmrc)
npm test         # bağımlılık kurulumu gerekmez
```

Testler **gerçek API çağırmaz**; `tests-support/mock-server.js` içindeki sahte sunucuya karşı çalışır.
Gerçek anahtarla deneme yapmak istersen `.env.example` dosyasını `.env` olarak kopyala (`.env` git'e girmez).

## Dal ve commit düzeni

- `main` her zaman yeşil olmalı. Değişiklikleri kısa ömürlü dallarda yap:
  `feat/...`, `fix/...`, `refactor/...`, `docs/...`
- Commit mesajları [Conventional Commits](https://www.conventionalcommits.org/) biçiminde:
  `feat: ...`, `fix: ...`, `refactor: ...`, `test: ...`, `docs: ...`, `chore: ...`
- Her commit tek başına anlamlı olmalı ve testleri geçirmeli.

## Pull request kontrol listesi

- [ ] `npm test` geçiyor
- [ ] Yeni davranış için test eklendi (servis eklendiyse `adapters.test.js` otomatik kapsar, e2e akış testi yaz)
- [ ] `CHANGELOG.md` → `[Unreleased]` bölümü güncellendi
- [ ] Cache anahtar formatı değiştiyse bu bilinçli ve belgelendi (eski cache geçersiz olur)
- [ ] Fiyat/model varsayılanı değiştiyse kaynak PR açıklamasında

## Kodlama notları

- Bağımlılık eklemeyin; proje bilerek yalnızca Node yerleşiklerini kullanır.
- Mimari ve yeni servis ekleme adımları için bkz. [docs/architecture.md](docs/architecture.md).
- Doğrulanamayan varsayımları (fiyat, API şeması) koda yorum olarak ve README'deki
  "Bilinen sınırlar" bölümüne yazın; kesinmiş gibi sunmayın.
