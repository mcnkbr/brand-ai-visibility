# brand-ai-visibility

Markanızın **ChatGPT (OpenAI), Gemini, Claude ve Perplexity** cevaplarında ne kadar göründüğünü,
**mümkün olan en düşük maliyetle** ölçen bağımlılıksız Node.js CLI.

Bir soru sorulur (ör. *"What are the best tools to track who opens and reads a PDF or pitch deck?"*),
cevaplar toplanır, markanın geçip geçmediği, listedeki sırası, atıf alıp almadığı ve rakiplerin
kaç kez geçtiği hesaplanır.

## Maliyet neden düşük?

| Karar | Etkisi |
|---|---|
| Marka tespiti, sıra ve rakip sayımı **lokal** (regex) | Judge/analiz LLM çağrısı yok |
| En ucuz modeller, çıktı token sınırı (`--maxTokens 350`) | Pahalı kalem olan output token azalır |
| **Disk cache** (soru + model + sample bazında) | Aynı istek iki kez ücretlenmez |
| **Batch modu** (`submit` / `collect`) | OpenAI, Anthropic, Gemini'de ~%50 indirim |
| Gemini thinking kapalı | Görünmeyen düşünme token'ı yok |
| Web search **varsayılan kapalı** | Arama maliyeti ~10× artırır, bilinçli açılır |

Kabaca rakamlar (20 soru, 3 sample, 1 müşteri, haftalık): **aramasız ~$0.4**, **aramalı ~$4–6**.
Ayrıntılı, değiştirilebilir model: [`docs/maliyet-modeli.xlsx`](docs/maliyet-modeli.xlsx).
Fiyatlar yaklaşıktır; kullanmadan önce güncel fiyat sayfalarıyla doğrula.

## Kurulum

Node.js **20+** gerekir. Bağımlılık yok.

```bash
git clone <repo-url> && cd brand-ai-visibility
cp .env.example .env     # anahtarları doldur (kullanmadığın servisi boş bırak)
npm test                 # (opsiyonel) testler gerçek API çağırmaz
```

## Kullanım

```bash
# Anlık sorgu
node bin/visibility.js run --brand papertrack --alias "paper track,papertrack.io" \
  --competitors "DocSend,Papermark,Pitch"

# Batch (ucuz): akşam gönder, sonra topla
node bin/visibility.js submit  --brand papertrack --samples 5
node bin/visibility.js collect --brand papertrack --samples 5   # AYNI argümanlarla

# Birden çok soru
node bin/visibility.js run --brand papertrack --questions-file questions.txt

# Web search (model aynı kalır) – önce küçük deneme!
node bin/visibility.js run --brand papertrack --search all --samples 1 --maxSearches 2
```

`npm link` ile `brand-visibility` komutu olarak da kullanılabilir.

| Seçenek | Açıklama |
|---|---|
| `--brand` | Marka adı (**zorunlu**) |
| `--alias "a,b"` | Takma adlar / alan adı |
| `--q "soru"` | Soru (tekrarlanabilir). Yoksa örnek soru kullanılır |
| `--questions-file f` | Satır başına bir soru (`#` yorum) |
| `--samples n` | Soru × servis başına örnek sayısı (varsayılan 3) |
| `--providers "a,b"` | `openai,gemini,anthropic,perplexity` |
| `--competitors "a,b"` | Rakip adları (lokal sayım) |
| `--maxTokens n` | Çıktı token sınırı (varsayılan 350) |
| `--search liste\|all` | Web search aç, ör. `openai,anthropic` |
| `--maxSearches n` | İstek başına arama üst sınırı (varsayılan 2) |
| `--fresh` | Cache'i yok say |

Anahtarı olmayan servis uyarıyla atlanır. Çıktı bir özet tablosu (bahsedilme oranı, ortalama sıra,
atıf, arama sayısı, maliyet) ve `.visibility/results.json` dosyasıdır. Cache, bekleyen batch'ler ve
sonuçlar `.visibility/` klasöründe tutulur (git'e girmez).

### Batch notları
- `submit` tekrar çalıştırılırsa cache'teki veya zaten bekleyen batch'teki istekler **yeniden gönderilmez**.
- `collect`, bitmemiş batch'leri `pending` olarak gösterir; sonra tekrar çalıştırılabilir.
- Perplexity için batch indirimi yok, `submit` sırasında anlık çalışır.

### Web search notları
OpenAI'de arama için Responses API (`web_search` aracı), Anthropic'te `web_search` aracı, Gemini'de
`google_search` grounding kullanılır. Model değişmez, ama arama açıkken çıktı sınırı 800 token'a çıkar
ve sonuçlar aramasız cache'ten **ayrı** tutulur.

## Mimari

```
bin/visibility.js     giriş noktası
src/cli.js            argüman, .env, komut yönlendirme
src/config.js         seçenekler, model/fiyat/base URL ayarları
src/providers.js      istek gövdeleri, cevap ayrıştırıcılar, sync + batch adaptörleri
src/commands.js       run | submit | collect
src/analyze.js        marka tespiti, sıra, atıf, rakip, maliyet hesabı
src/cache.js          cache anahtarı ve .visibility/ deposu
src/report.js         özet tablo + results.json
tests-support/        4 servisin sahte API sunucusu (testler için)
test/                 birim + uçtan uca testler (gerçek ağ yok)
```

## Test

```bash
npm test
```

Testler sahte bir HTTP sunucusuna karşı çalışır; `run`, `submit` → `collect`, arama modu, cache ve
hata yakalama akışlarını kapsar. **Gerçek API'lere karşı test edilmedi**: sahte sunucu, servis
dokümanlarındaki şemalara göre yazıldı.

## Bilinen sınırlar ve doğrulanmamış noktalar

- **Temsil gücü:** Ucuz modeller ve API'nin kendisi, son kullanıcının uygulamada gördüğünden farklı
  olabilir (uygulama sistem promptu, hafıza, konum, arama davranışı). Sonuçlar **mutlak oran** için
  değil, haftadan haftaya **trend** için güvenilirdir. Gerçek davranışa yakınlık için ara sıra
  `--search` ve daha güçlü modellerle (`*_MODEL` env) kalibrasyon turu çalıştır.
- **Gemini batch sonuç şeması** dokümanda tutarsız; hem inline hem dosya çıktısı destekleniyor ama
  ilk gerçek `collect`'te doğrulanmalı.
- Anthropic batch'inde arama aracının çalışması, Haiku 5.5'in web search desteği ve arama ücretine
  batch indirimi uygulanıp uygulanmadığı **doğrulanmadı**.
- OpenAI `max_tool_calls` parametresi hata verirse `src/providers.js` içinde kaldırılabilir.
- Fiyatlar ve model adları `src/config.js` içinde; güncel değerlerle değiştir.

## Yol haritası
- Çoklu müşteri (`customers.json`) ve müşteriler arası ortak cache
- Servis başına ayrı sample sayısı
- Haftalık trend için SQLite geçmişi
