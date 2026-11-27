# Pengujian dan hasil verifikasi

## Lingkungan verifikasi

Windows, Node.js 26.13.0 untuk pengembangan; Docker image Node.js 22 + Nginx untuk paket aplikasi. MongoDB 8 replica set, Redis 7, SMTP Mailpit. Browser menggunakan Microsoft Edge headless. Tanggal verifikasi: 10 November 2026.

## Perintah

```powershell
docker compose up -d mongo redis mailpit
npm.cmd ci
npm.cmd run check
npm.cmd test
```

`npm test` menyiapkan dua instance HTTP/Socket.IO pada port acak, memakai database khusus `chatsphere_test_<pid>` dan prefix Redis yang terisolasi. Setelah pengujian, hanya database/prefix/file test milik proses tersebut yang dibersihkan. MongoDB, Redis dan Mailpit tetap berjalan. Jangan ubah URI test menjadi database produksi.

Untuk browser, jalankan aplikasi melalui Docker penuh atau mode dev dan seed akun demo:

```powershell
# Pilihan Docker:
docker compose up -d --build --wait
docker compose exec -e ALLOW_DEMO_SEED=1 backend node scripts/seed.js
# Browser test dijalankan dari host:
npm.cmd run test:e2e
```

Di Windows default browser adalah Edge. Untuk sistem tanpa Edge, install Chromium lalu atur channel:

```powershell
node node_modules/@playwright/test/cli.js install chromium
$env:E2E_CHANNEL = 'chromium'
npm.cmd run test:e2e
```

Linux/macOS: `E2E_CHANNEL=chromium npm run test:e2e`. E2E_BASE_URL boleh diubah, tetapi harus cocok dengan APP_ORIGIN backend. Test moderasi memakai akun admin demo dari seed. Browser tests membuat akun unik dan data percakapan/laporan nyata pada **database lokal aplikasi**; jalankan hanya pada environment pengembangan.

Rate limit tetap aktif selama E2E. Registrasi dibatasi 20/jam/IP, sehingga pengulangan beberapa suite dapat menghasilkan 429 yang memang benar. Bila perlu mengulang suite lokal, jalankan helper khusus ini dari host sebelum suite:

```powershell
node backend/scripts/reset-local-test-limits.js
```

Helper hanya berjalan pada konfigurasi development dengan origin localhost dan Redis loopback. Ia membersihkan counter register/login lokal, tanpa menghapus akun, pesan, presence, atau data Redis lainnya. Jangan menonaktifkan rate limit produksi untuk pengujian.

## Cakupan integrasi backend — 16 skenario

1. Password policy, unique identity, sanitasi response, Origin guard dan akses privat.
2. Self/duplicate friendship, recipient-only accept, reject, cancel.
3. Private conversation unik dan penolakan outsider.
4. Relay WebSocket **lintas dua instance backend melalui Redis**, ACK delivered/read, typing dan otorisasi.
5. Retry bersamaan dengan idempotency key sama dan sequence pesan concurrent.
6. Pagination, pencarian scope, sinkronisasi offline tanpa duplikasi.
7. Upload nyata, download peserta, penolakan outsider/anonim, content spoofing, attachment reuse, deleted attachment.
8. Group roles, join history boundary, remove/leave dan invariant admin terakhir.
9. Discoverability, contact permissions, privacy presence/last seen, block/unblock tanpa menghapus riwayat.
10. Mute menahan notifikasi, archive dan clearing per akun, pesan baru setelah clearing.
11. Hapus untuk saya/semua, penolakan non-pengirim dan batas waktu.
12. Evidence scope, moderator tidak dapat membuka private history, restrict/restore dan audit.
13. Pencabutan sesi memutus socket lintas instance dan menolak cookie lama.
14. SMTP reset nyata, token single-use, pencabutan seluruh sesi dan login password baru.
15. Pesan baru dibaca sementara pesan lama belum terlihat tetap unread; preferensi anggota lain tidak bocor.
16. Token reset kedaluwarsa ditolak; revoke-others mempertahankan sesi pemanggil.

## Cakupan browser — 5 skenario

- Registrasi melalui formulir, simpan/reload profil, privasi, daftar sesi, logout dan login.
- Dua browser bertukar pesan live, typing, read receipt, kegagalan jaringan yang dipaksa lalu retry, lampiran/unduhan asli, search navigation, offline reconnect, reload persistence.
- Permintaan pertemanan melalui UI → accept → buat grup → rename/deskripsi → mute → archive.
- Layar mobile 390×844: buat grup dan kirim pesan tanpa horizontal overflow.
- Profil → report dengan bukti → moderator review/warn → akun menerima notice dan notifikasi.

## Verifikasi data masif — 22 November 2026

Pengisian dilakukan pada database MongoDB **`chatsphere`** yang digunakan aplikasi Docker di `http://localhost:5183`. MongoDB, Redis, Mailpit, backend, dan frontend telah dijalankan kembali. Volume database/unggahan dipertahankan saat backend dibangun dan dibuat ulang.

### Isi batch

Batch `operational-20261122-v1` menambahkan 50.525 dokumen, terpisah dari data lama:

| Koleksi       | Tambahan |
| ------------- | -------: |
| users         |      360 |
| conversations |      512 |
| messages      |   41.233 |
| friendships   |    1.594 |
| notifications |    5.366 |
| reports       |      240 |
| auditlogs     |      992 |
| blocks        |       36 |
| attachments   |      192 |

Terdapat 96 grup dan 416 percakapan pribadi, 12 tim operasional, 8 kota, 12 mitra, dan 60 laporan untuk masing-masing status `new`, `reviewing`, `actioned`, `closed`. Pesan mencakup riset, QA/rilis, desain, tiket dukungan, penerimaan barang, rekonsiliasi, orientasi staf, kemitraan, konten, keamanan, penjualan, dan komunitas. Percakapan memiliki tanggal, pengirim, peserta, sequence, receipt, serta preferensi anggota yang konsisten. Lampiran berisi catatan serah terima/tinjauan dengan penanggung jawab dan konteks proyek, bukan tautan berkas kosong.

Profil, pertemanan, notifikasi, grup/anggota, pesan/lampiran, daftar blokir, pengaturan, perangkat/sesi, laporan/bukti, dan audit sudah terisi dan diperiksa melalui halaman yang tersedia. Aplikasi tidak mempunyai modul grafik, dashboard statistik, atau laporan keuangan terpisah. Form autentikasi dan formulir tindakan tetap meminta masukan pengguna; token keamanan tidak dipalsukan untuk mengisi tabel.

### Pelestarian data

- Cadangan MongoDB: `backups/chatsphere-before-bulk-20261122.archive.gz`.
- Cadangan unggahan: `backups/uploads-before-bulk-20261122/`.
- Sebanyak **340 dokumen lama** diperiksa menggunakan SHA-256 atas representasi kanonis seluruh field, termasuk field yang biasanya disembunyikan model. Tidak ada dokumen lama yang hilang atau berubah.
- Seed memakai ID deterministik, pemeriksaan benturan, validasi schema, dan satu transaksi untuk penyisipan batch beserta manifest. Tidak menggunakan truncate, drop database, atau upsert terhadap akun lama.
- Perbaikan data sintetis awal hanya menyasar ID yang tercatat sebagai milik batch: tanggal pertemanan, urutan ID laporan/notifikasi, aturan username, dan variasi ringkasan percakapan.
- Menjalankan seed ulang setelah pengisian menghasilkan `already-seeded`, tanpa penambahan dokumen atau penggantian password.
- Pengujian browser menambahkan akun/pesan/lampiran miliknya sendiri. Karena itu total koleksi akhir sedikit lebih tinggi daripada jumlah batch ditambah data lama. Data pengujian tersebut dibiarkan tersimpan; data asli tidak dibersihkan.

### Hasil dan perbaikan

1. **2.980 pemeriksaan integritas lulus**, termasuk sidik jari data lama, keberadaan semua ID batch, anggota/admin grup, private pair, sequence tanpa celah, pengirim/penerima, aturan username, tanggal, receipt, relasi lampiran, ukuran/hash file, snapshot bukti, notifikasi sesuai mute/privasi, blokir, dan aktor audit. Bukti: [integrity-result.json](data-population/integrity-result.json).
2. **16 pengujian integrasi backend lulus** setelah optimasi respons profil. Cakupannya meliputi autentikasi, Origin/RBAC, pertemanan, privasi, transaksi/concurrency, Socket.IO lintas instance, pagination, receipt, file privat, peran grup, penghapusan, moderasi, sesi, dan SMTP reset.
3. **9 skenario browser pada suite lengkap lulus** menggunakan Edge headless. Bukti: [browser-result.json](data-population/browser-result.json). Selain 5 alur browser awal, terdapat pengujian API dengan data masif, navigasi desktop berisi data, seluruh halaman laporan/filter, serta tampilan mobile berisi data.
4. Setelah backend dibuat ulang, pengujian terfokus mengulangi API data masif dan navigasi desktop, serta menambah pengujian formulir publik, pengiriman email pemulihan melalui Mailpit, reset password, dan login akun sintetis. Secara keseluruhan tercakup **10 skenario browser berbeda**. Bukti: [persistence-public-result.json](data-population/persistence-public-result.json).
5. Seluruh **192 lampiran batch diunduh melalui API** dengan autentikasi peserta; ukuran respons sesuai metadata dan isi dokumen dapat dibaca. Riwayat satu grup dimuat sampai habis dengan ukuran halaman 17, tanpa pesan hilang/duplikat; pencarian, navigasi ke hasil, sinkronisasi `after`, serta pagination notifikasi/laporan diuji.
6. Pagination moderasi diperbaiki: sebelumnya tombol lanjutan hanya muncul saat jumlah baris tepat 50, sehingga berhenti setelah halaman kedua. Kini tombol mengikuti keberadaan halaman berikutnya dan seluruh laporan dapat dibuka.
7. Respons percakapan/pesan memakai cache profil **hanya selama satu respons dan untuk satu viewer**. Ini mengurangi kueri profil/privasi berulang pada workspace besar tanpa menyimpan keputusan akses lintas permintaan.
8. Pemeriksaan syntax backend, build frontend host, build image frontend/backend, serta pemeriksaan kesehatan layanan lulus. Screenshot desktop, sesi, mobile, dan moderasi diperiksa secara visual; desain tidak diubah.

Untuk mengulang suite lengkap dengan akun moderator sintetis:

```powershell
$env:BULK_DATA_E2E = '1'
$env:E2E_MODERATOR_EMAIL = 'yasmin.puspitasari@nusaloka.example'
node node_modules/@playwright/test/cli.js test --config frontend/playwright.config.js
```

Untuk verifikasi Docker gunakan perintah pada bagian data operasional di README. Dalam mode dev dengan unggahan host, tersedia `npm.cmd run seed:bulk` dan `npm.cmd run verify:bulk`. Laporan awal batch ada di [seed-result.json](data-population/seed-result.json). Screenshot: [desktop](data-population/desktop-chat.png), [perangkat/sesi](data-population/desktop-sessions.png), [mobile](data-population/mobile-chat.png), [moderasi](data-population/moderation.png).

Verifikasi ini memeriksa konsistensi dan alur fungsional pada data besar lokal. Ini bukan pengujian beban pengguna serentak atau sertifikasi deployment produksi.

## Pemeriksaan tambahan

- Build frontend pada host dan di image Docker.
- Syntax check seluruh source backend.
- `docker compose config --quiet` dan health check MongoDB/Redis/backend.
- `npm audit`: tidak ada advisory yang dilaporkan pada dependency lock saat pemeriksaan.
- Screenshot desktop/mobile dari aplikasi berjalan, disimpan di `docs/screenshots/`. Untuk memperbarui: `node frontend/scripts/capture.js` dari root setelah seed.

Kapasitas/beban, failover multi-node, aksesibilitas lengkap dengan screen reader, antivirus, penetrasi menyeluruh, dan disaster recovery belum diuji. Passing test lokal tidak menggantikan verifikasi deployment publik.
