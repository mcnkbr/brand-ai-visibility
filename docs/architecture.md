# Mimari

Bağımlılık yok; katmanlar yukarıdan aşağıya doğru çağırır, ters yönde import yoktur.

```
bin/visibility.js
      │
      ▼
src/cli/            argüman ayrıştırma, .env, yardım, komut yönlendirme
      │
      ▼
src/commands/       run · submit · collect  (iş akışları)
      │
      ├──────────────► src/core/   jobs · analyze · cost · report · store · config · context
      │                              (saf mantık + çalışma verisi; ağ yok)
      ▼
src/providers/      openai · gemini · anthropic · perplexity  (aynı arayüz, tek dosya/servis)
      │
      ▼
src/lib/http.js     fetch sarmalayıcıları
```

`src/constants.js` (sistem promptu, varsayılan soru, batch indirim çarpanı) ve `src/index.js`
(programatik kullanım için genel API) katmanların dışındadır.

## Veri akışı

1. `cli` seçenekleri (`opts`) ayrıştırır ve bir **bağlam** (`ctx`) oluşturur:
   `{ opts, env, cfg, store, analyze, log, table }`. Tüm modüller bu bağlamı alır; global durum yoktur,
   bu yüzden `env`, çalışma dizini ve log testlerde enjekte edilebilir.
2. `core/jobs.buildJobs` soru × servis × sample kombinasyonlarını üretir, her birine bir **cache anahtarı** verir.
3. Komut, işi anlık (`run`) ya da batch olarak (`submit` → `collect`) çalıştırır; ham cevaplar
   `.visibility/cache/` altına yazılır.
4. `core/jobs.toResult` ham cevabı **lokal** analizden geçirir (marka, sıra, atıf, rakip, maliyet).
5. `core/report` özet tabloyu basar ve `.visibility/results.json` dosyasını yazar.

## Çalışma verisi (`.visibility/`, git'e girmez)

| Yol | İçerik |
|---|---|
| `cache/<sha1>.json` | Ham servis cevabı `{ text, citations, searches, inTok, outTok, batch? }` |
| `batches.json` | Bekleyen/biten batch'ler: `{ provider, model, id, status, map: { cid → { q, i, key } } }` |
| `results.json` | Son raporun özeti ve tüm sonuçlar |

**Cache anahtarı** = `sha1(servis | model | maxTokens | soru | sample [| 'search' | maxSearches])`.
Arama kapalıyken format sabit kalır (geriye uyum testle korunur); arama açıkken ayrı anahtar üretilir.

## Servis adaptörü arayüzü

Her servis `src/providers/<ad>.js` içinde şu şekli dışa aktarır:

| Alan | Açıklama |
|---|---|
| `name` | Kayıt anahtarıyla aynı olmalı |
| `keyEnv` | API anahtarı env adı |
| `batchable` | Batch API'si (ve indirimi) var mı |
| `defaults` | `model`, `modelEnv`, `baseUrl`, `baseUrlEnv`, `price: [input, output]` ($/1M token), opsiyonel `searchFee`, `extraIn`, `perRequest` |
| `headers(env)` | Kimlik doğrulama başlıkları |
| `syncUrl(ctx)` | Anlık istek URL'i |
| `body(q, ctx)` | İstek gövdesi (arama açıkken araç eklenir, **model değişmez**) |
| `parse(json)` | → `{ text, citations, searches, inTok, outTok }` |
| `submitBatch(reqs, ctx)` | `reqs = [{ cid, q }]` → batch id (yalnızca `batchable`) |
| `collectBatch(id, cids, ctx)` | → `{ status: 'pending'\|'done'\|'failed', results, note }` (yalnızca `batchable`) |

`test/unit/adapters.test.js` bu sözleşmeyi her kayıtlı servis için otomatik doğrular.

### Yeni servis ekleme

1. `src/providers/<ad>.js` dosyasını yukarıdaki şekle göre yaz.
2. `src/providers/index.js` içindeki `PROVIDERS` nesnesine ekle. Servis listesi, `BATCHABLE`, anahtar env'i,
   varsayılan model/fiyat ve CLI doğrulaması buradan otomatik türetilir.
3. `tests-support/mock-server.js` içine servisin sahte uçlarını ekle ve `test/e2e/flows.test.js` içinde
   bir akış testi yaz. Testler gerçek API çağırmaz.
4. `.env.example` ve README'deki seçenek/anahtar listesini güncelle.

## Tasarım kararları

- **Marka tespiti lokal.** Analiz için LLM çağrısı yok; maliyetin en büyük kalemi zaten cevap üretimi.
- **Arama modeli değiştirmez.** OpenAI'de arama için Responses API kullanılır (Chat Completions'ta arama
  ayrı bir "search" modeli ister); böylece aynı model aramalı/aramasız karşılaştırılabilir.
- **Hata izolasyonu.** Bir servisin hatası diğerlerini durdurmaz, rapora `errors` olarak yazılır.
- **Servis başına sıralı, servisler arası paralel.** Rate limit dostu.
