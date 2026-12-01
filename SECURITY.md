# Güvenlik

- API anahtarlarını **asla commit etme**. `.env` dosyası `.gitignore` içindedir; paylaşım için
  yalnızca `.env.example` kullanılır.
- Bir anahtar yanlışlıkla commit'lendiyse önce servis panelinden **iptal et**, sonra geçmişten temizle.
- `.visibility/` klasörü ham model cevaplarını içerir; paylaşmadan önce içeriğini kontrol et.
- Güvenlik açığı bildirimi için herkese açık issue yerine repo sahibine doğrudan ulaş.
