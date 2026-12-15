# BuggyGo ITS V2 — Campus Shuttle Tracking System

Prototipe web app berbasis brief BUGGYGO ITS_GROUP 8. Aplikasi menampilkan rute, halte, status armada, GPS dan perkiraan ETA, **tanpa fitur pemesanan/penjemputan**. Terdapat dua peran: Mahasiswa dan Driver.

## Jalankan di localhost

Ekstrak ZIP ke folder baru, buka terminal di folder `buggygo-its`, lalu jalankan:

```bash
npm install
npm start
```

Buka http://localhost:3000. Gunakan Node.js LTS yang kompatibel dengan better-sqlite3 (disarankan Node.js 22 atau 24). Untuk berhenti, tekan Ctrl+C di terminal. Bila port 3000 sudah dipakai, jalankan `PORT=3001 npm start` di macOS/Linux, lalu buka http://localhost:3001.

`node_modules` tidak disertakan karena dependensi native SQLite harus dipasang sesuai sistem operasi. Database `buggygo.db` telah berisi tiga rute rancangan, 11 titik halte, tiga kendaraan dan dua akun driver demo. Riwayat perjalanan kosong. Jalankan pada folder baru agar versi sebelumnya tetap aman.

## Uji fitur

### Mahasiswa
- Klik **Coba demo peta** untuk melihat tiga buggy simulasi bergerak mengikuti geometri jalan tanpa login. Mode ini hanya berjalan di browser dan **tidak** membuat data perjalanan di database. Klik **Kembali ke live** untuk menampilkan data aktual dari server.
- Pilih rute A/B/C; klik halte untuk melihat informasi dan ETA. Gunakan **Semua rute**, kontrol zoom, pusatkan peta, atau perbesar peta.
- Gunakan **Halte terdekat** dengan izin geolokasi. Jarak yang ditampilkan adalah garis lurus, bukan jarak berjalan kaki. Lokasi mahasiswa diproses di browser dan tidak dikirim ke database.
- Filter armada: tersedia, beroperasi, perawatan. Klik **Lihat posisi** pada buggy yang sudah mengirim GPS agar peta mengikuti kendaraan.
- Data live diperbarui setiap 4 detik. GPS yang tidak mutakhir lebih dari 60 detik ditandai; ETA tidak ditampilkan bila GPS usang atau terlalu jauh dari jalur (lebih dari 120 m).

### Driver
- Akun demo: `driver1` / `driver123` atau `driver2` / `driver123`.
- Pilih kendaraan dan rute, kemudian **Mulai perjalanan**. Kendaraan dalam perawatan atau yang masih memiliki perjalanan aktif tidak dapat memulai trip baru.
- Aktifkan **Simulasi GPS** untuk demo terbaca pada dashboard mahasiswa (mode live), atau **GPS perangkat** jika berada di kampus dengan izin lokasi. Simulasi driver mengirim posisi ke server dan diberi label simulasi. Posisi real menggunakan GPS browser; ETA bersifat perkiraan.
- Klik **Lihat peta** untuk mengikuti posisi kendaraan. Akhiri perjalanan untuk menghentikan pengiriman posisi. Perjalanan dengan riwayat titik GPS tidak dapat dihapus sesuai aturan backend asal.

## Rute prototipe (bukan rute resmi buggy ITS)

| Rute | Urutan halte rancangan | Jarak jalur jalan (perkiraan) |
| --- | --- | --- |
| A — Pusat Kampus | Bundaran ITS → Teknik Lingkungan → Rektorat → Masjid Manarul Ilmi | 1,8 km |
| B — Asrama & Fasilitas | Asrama Mahasiswa → GOR ITS → Kantin Pusat → Rektorat | 1,6 km |
| C — Teknologi & Riset | Pusat Robotika → Pusat Riset → Teknik Kimia → Perpustakaan ITS | 2,1 km |

Peta berbasis Leaflet dan tile OpenStreetMap. Jalur mengikuti hasil perutean jalan kendaraan, bukan garis lurus. Geometri tersimpan lokal di `data/campus-routes.json`; peta masih dapat dipan/zoom dan jalur tetap terlihat jika tile dasar gagal dimuat. Peta jalan memerlukan internet. Posisi halte disesuaikan ke titik terdekat pada geometri jalan di sekitar landmark; belum merupakan hasil survei halte resmi. Rute, pintu masuk, aturan satu arah, akses kampus dan posisi halte **harus divalidasi ITS** sebelum implementasi lapangan.

ETA diperkirakan dari sisa jarak pada geometri rute dengan asumsi kecepatan rata-rata 15 km/jam. Halte yang sudah dilewati tidak diperlakukan sebagai halte akan datang. Belum menggunakan data lalu lintas, kecepatan aktual, lama berhenti, atau jadwal resmi. Jalan yang berulang dapat menyebabkan ambiguitas proyeksi GPS. Demo mahasiswa bergerak dipercepat untuk presentasi.

## Referensi data geografi
Sumber ditinjau 15 Desember 2026.
- ITS, informasi transportasi kampus: https://www.its.ac.id/fasilitas-kampus/transportasi/
- ITS News, berita hibah buggy car ITS: https://www.its.ac.id/news/tingkatkan-mobilitas-kampus-its-terima-kendaraan-operasional-dari-btn/
- Basemap OpenStreetMap: https://www.openstreetmap.org/copyright
- Bundaran ITS: https://mapcarta.com/N2110317498
- Teknik Lingkungan: https://mapcarta.com/id/W412908195
- Rektorat/Asrama: geokode landmark Kampus ITS Sukolilo, hasil pencarian peta.
- GOR: https://mapcarta.com/W119489999
- Kantin Pusat: https://mapcarta.com/W307248879
- Pusat Robotika: https://mapcarta.com/id/W200883412
- Pusat Riset: https://mapcarta.com/W307246243
- Teknik Kimia: https://mapcarta.com/W200886085
- Perpustakaan: https://www.its.ac.id/layanan/perpustakaan/ ; posisi perkiraan di sekitar Gedung Perpustakaan pusat kampus (https://poiexplorer.com/asia/indonesia/provinsi-jawa-timur/surabaya-municipality/surabaya/entertainment).
- Masjid Manarul Ilmi: titik pusat Plus Code 6P4JPQ9V+26; disesuaikan ke geometri jalan terdekat.
- Geometri: hasil perutean kendaraan Mapbox berdasarkan landmark, disimpan sebagai koordinat lokal. Tidak menggunakan API key saat menjalankan aplikasi.

## Struktur
- `public/index.html` — UI mahasiswa dan driver
- `public/styles.css` — desain responsif biru/putih/aksen kuning
- `public/assets/buggy-car.webp` — ilustrasi kendaraan konsep hasil ImageGen (bukan foto unit resmi ITS)
- `public/vendor/` — Leaflet dan Inter lokal serta lisensi
- `public/app.js` — map layer, ETA UI, demo, navigasi dan integrasi API
- `data/campus-routes.json` — geometri, koordinat landmark dan halte perkiraan
- `server.js` — API, validasi perjalanan dan perhitungan ETA
- `buggygo.db` — SQLite

### Pembaruan backend
Skema inti ERD awal tetap dipakai; penambahan dua kolom pada vehicle_locations (source dan progress_m) untuk membedakan GPS/simulasi dan mendukung ETA berbasis jalur. Server menambahkan tiga rute rancangan secara idempoten; jika database lama memiliki riwayat perjalanan, rute lama dipertahankan demi integritas. Prototipe lokal ini belum merupakan sistem production-ready. Akun demo dan token sesi sederhana tidak ditujukan untuk deployment publik tanpa pengamanan tambahan.

### Pengujian
Uji otomatis alur API dan DOM dengan Leaflet lokal, simulasi GPS, pemilihan semua rute, klik halte, kontrol peta, status kendaraan, login dan business rules (maintenance, satu trip aktif per kendaraan, kepemilikan dan larangan GPS setelah selesai) berhasil. Pengujian server di lingkungan kerja menggunakan adapter SQLite bawaan Node karena biner asli di ZIP awal merupakan biner Windows; adapter hanya untuk pengujian dan tidak disertakan. Tile OSM online dan tampilan browser desktop/mobile secara visual belum dapat diverifikasi langsung di lingkungan ini.
