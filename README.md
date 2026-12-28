# Harfiyen

Baş harfi verilen kelimeyi bulma oyunu. Çark A'dan Z'ye döner, her harfte bir soru sorulur, her cevap tek kelimedir. 180 konu ve binlerce soru içerir.

- **Karışık oyun**, **Günün çarkı** (herkese aynı sorular) ve konu ya da grup seçerek oyun
- Soruyu Türkçe sesli okuma, destekleyen tarayıcılarda mikrofonla cevaplama
- **Birlikte oyna**: yazmadan, sesli tahmin edip cevabı açarak
- **Bulmaca**: aynı sorulardan her seferinde yeniden kurulan kare bulmaca, karışık ya da tek konudan
- Pas, harf alma, süreli ya da süresiz oyun, rekorlar

## Çalıştırma

Kurulum ve derleme yok. `index.html` dosyasını tarayıcıda açmak yeterli.

## Soru ekleme

Sorular `data/` klasöründedir. `@` grup, `#` konu başlığıdır, her soru tek satırdır:

    # Nehirler
    Mısır'a hayat veren nehir hangisidir?|NİL
    Londra'dan geçen nehir hangisidir?|THAMES,TEMS

Virgülden sonrakiler de doğru kabul edilir. Denetlemek için: `node tools/check.js`

## Yayın

`main` dalına gönderilen her değişiklik GitHub Pages'e yayınlanır (`.github/workflows/pages.yml`). Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçili olmalıdır.
