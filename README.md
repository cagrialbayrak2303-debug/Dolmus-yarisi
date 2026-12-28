# Dolmuş Yarışı

Gebze–Harem hattında geçen tarayıcı tabanlı 3D dolmuş oyunu. Rakiplerden önce yolcu topla, duraklarda indir ve kazancınla dolmuşunu geliştir.

- Tam hat ve üç kısa etap. Her etabın süresi, yolcu hedefi ve görev ödülü vardır.
- Sağ ve sol oklar ya da A ve D şerit değiştirir. Boşluk, aşağı ok ya da S fren yapar. H, yukarı ok ya da W korna çalar. Escape oyunu duraklatır.
- Telefonda düğmeleri kullanabilir veya görüntüyü sağa sola kaydırabilirsin.
- Garaj, kişisel rekorlar ve ayarlar tarayıcıda saklanır.

## Geliştirme

`./build.sh` kaynakları birleştirerek `index.html` dosyasını üretir. `src/head.html` arayüzü ve ayarları, `src/world.js` 3D sahneyi, `src/logic.js` oynanışı içerir. Değişiklikleri üretilen `index.html` ile birlikte gönder. Oyun Three.js r128'i CDN üzerinden yükler.

## Çevrimiçi skorlar

Kişisel rekorlar API ayarlanmadan çalışır. Ortak sıralama için `leaderboard/worker.mjs` bir Cloudflare Worker olarak çalıştırılabilir.

1. Bir D1 veritabanı oluştur, `leaderboard/schema.sql` içeriğini uygula ve veritabanını Worker'a `SCORES` adıyla bağla.
2. Worker'da `GAME_ORIGIN` değişkenini oyunun tam origin değeriyle ayarla (örneğin `https://örnek.github.io`). Origin değerine depo yolu veya sonda eğik çizgi ekleme.
3. Worker yayımlandıktan sonra `src/head.html` içindeki `leaderboard-api` meta etiketine Worker'ın tam `/scores` HTTPS adresini yaz, oyunu yeniden derle ve yayımla.

Tablo her etap için ilk 20 kişisel skoru döndürür. Oyuncunun cihazı kendi rekorunu gönderir. Skorlar sunucuda simüle edilmediği için tablo rekabetçi veya ödüllü etkinliklerde doğrulanmış sonuç olarak kullanılmamalı.
