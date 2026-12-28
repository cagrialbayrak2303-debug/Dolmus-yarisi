# Dolmuş Yarışı

Gebze–Harem hattında geçen 3D dolmuş oyunu. Rakip dolmuşlardan önce yolcu topla, yolcuyu ineceği durakta bırak, kazandığın parayla aracını güçlendir.

Oyun tek dosyadır: `index.html`. Tarayıcıda açmak yeterli (three.js r128, cdnjs üzerinden yüklenir).

## Geliştirme

Kaynak üç parçadır, `./build.sh` bunları `index.html` içinde birleştirir:

- `src/head.html` — sayfa iskeleti, arayüz ve stil
- `src/world.js` — sahne, modeller, gölgelendiriciler, görüntü işleme
- `src/logic.js` — oyun kuralları, rakipler, trafik, arayüz güncellemesi

Değişiklikten sonra `./build.sh` çalıştırıp `index.html` ile birlikte gönder.
