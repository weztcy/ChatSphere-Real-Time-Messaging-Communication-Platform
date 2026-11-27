# Operasional

## Port lokal

| Service    | Host            | Catatan                                                                |
| ---------- | --------------- | ---------------------------------------------------------------------- |
| Frontend   | localhost:5183  | Selalu akses memakai localhost, bukan 127.0.0.1, agar Origin konsisten |
| API        | 127.0.0.1:4183  | Vite/Nginx meneruskan /api dan /socket.io                              |
| MongoDB    | 127.0.0.1:27183 | Single-node replica set rs0 lokal                                      |
| Redis      | 127.0.0.1:6383  | Presence, TTL typing, rate limit, pub/sub                              |
| SMTP       | 127.0.0.1:1183  | Mailpit untuk email reset lokal                                        |
| Mail inbox | localhost:8183  | Hanya untuk pengembangan                                               |

Semua port Compose terikat loopback untuk penggunaan lokal. Project/container/volume memakai prefix `chatsphere`; tidak bergantung pada aplikasi lain yang mungkin berjalan pada komputer.

## Konfigurasi

`backend/src/config.js` membaca backend/.env. Compose memasukkan environment langsung; mengubah backend/.env tidak mengubah environment container. Untuk Docker ubah environment Compose/override dan recreate service. Frontend menggunakan URL relatif agar cookie, REST, dan WebSocket tetap same-origin.

| Variabel                 | Default                                | Arti                                                       |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------- |
| APP_ORIGIN               | http://localhost:5183                  | Origin tunggal frontend, juga untuk tautan reset           |
| MONGODB_URI              | localhost:27183/chatsphere, rs0 direct | Wajib replica set untuk transaksi                          |
| REDIS_URL / REDIS_PREFIX | localhost:6383 / chatsphere            | Namespace terpisah untuk setiap environment                |
| UPLOAD_DIR               | backend/uploads                        | Direktori privat; gunakan volume persisten                 |
| SESSION_DAYS             | 30                                     | Sesi dengan expiry server dan cookie                       |
| MAX_FILE_MB              | 10                                     | Limit multipart; sesuaikan pula client_max_body_size Nginx |
| DELETE_FOR_ALL_MINUTES   | 15                                     | Batas penghapusan oleh pengirim                            |
| COOKIE_SECURE            | false lokal                            | true wajib pada produksi HTTPS                             |
| TRUST_PROXY              | false                                  | true bila berada tepat di belakang satu proxy tepercaya    |
| SMTP_*                   | Mailpit lokal                          | Host, port, secure, user, pass, from                       |
| LOG_LEVEL                | info                                   | Pino; jangan memasukkan token/password ke metadata log     |

## Produksi

Salin pola `backend/.env.production.example`, gunakan secret manager untuk kredensial, dan ganti domain. Compose lokal sengaja bukan konfigurasi deployment internet siap pakai. Untuk deployment:

1. Terminasi TLS dengan sertifikat valid pada reverse proxy; pakai APP_ORIGIN=https://domain-anda dan COOKIE_SECURE=true. Hapus ALLOW_LOCAL_HTTP. Redirect HTTP ke HTTPS dan tambahkan HSTS setelah domain siap.
2. Gunakan MongoDB replica set berautentikasi dengan TLS, backup dan akun database terbatas. Redis harus privat, memakai auth/TLS dan namespace/ACL khusus aplikasi.
3. Pakai SMTP yang dapat mengirim ke alamat pengguna nyata. Mailpit tidak mengantarkan email ke internet.
4. Mount file storage persisten; semua instance backend harus mengakses direktori yang sama. Implementasi saat ini memakai filesystem lokal/shared volume; untuk beberapa host gunakan shared filesystem privat atau tambahkan adapter object storage dengan signed access setelah ACL.
5. Proxy `/socket.io` dengan Upgrade/Connection dan timeout >45 detik, `/api` ke backend. Transport WebSocket saja; tidak membutuhkan sticky sessions untuk HTTP long polling. Pertahankan header Origin dan pastikan TRUST_PROXY sesuai topologi.
6. Jangan seed akun demo pada produksi. Tetapkan admin melalui akses operasional terkontrol; rotasi kredensial bila akun demo digunakan untuk review.
7. Pantau `/api/health`, log kegagalan MongoDB/Redis, error 5xx dan latency. Jalankan load test, uji pemulihan backup, serta review keamanan sebelum menerima pengguna publik. Belum ada hasil uji kapasitas produksi.

## Pemeliharaan lampiran

```powershell
npm.cmd run cleanup -w backend
# Atau Docker:
docker compose exec backend node scripts/cleanup.js
```

Jalankan melalui penjadwal deployment harian. Cleanup mempertahankan file yang masih direferensikan pesan tidak terhapus atau avatar aktif dan hanya membersihkan file tidak direferensikan setelah 24 jam. Tidak ada job otomatis yang dipasang di komputer pengguna.

## Backup dan restore

Backup MongoDB dan volume `uploads` pada periode konsisten; pesan dan metadata file harus pulih bersama. Untuk demo lokal, hentikan backend sebelum snapshot volume untuk konsistensi. Pada produksi gunakan mongodump/backup replica set dan snapshot file storage dengan prosedur pemulihan teruji. Redis presence/typing dapat dibangun ulang; notifikasi dan pesan utama berada di MongoDB.

## Troubleshooting

- **403 Origin:** buka localhost:5183; domain/port harus sama persis dengan APP_ORIGIN. Origin tetap wajib pada klien REST yang membuat mutasi.
- **Transaksi memerlukan replica set:** periksa `docker compose ps` dan `docker compose logs mongo`; jangan mengganti URI ke MongoDB standalone.
- **Port dipakai:** hentikan service ChatSphere lama sebelum beralih dev ↔ Docker; ubah port dan APP_ORIGIN secara konsisten bila diperlukan.
- **Login gagal setelah mengubah seed:** seed tidak mereset password akun existing; gunakan alur lupa kata sandi.
- **Email tidak sampai:** di lokal lihat Mailpit localhost:8183; untuk internet konfigurasi SMTP nyata.
- **WebSocket reconnect terus:** periksa proxy Upgrade, Origin, serta kesehatan Redis dan sesi. HTTP riwayat tetap dapat dimuat meski socket belum terhubung.
- **NPM di PowerShell diblokir:** gunakan npm.cmd; jangan mengubah execution policy global.

## Batas operasional yang perlu diketahui

Implementasi fungsional lokal sudah dapat dipakai untuk review dan pengembangan. Belum ada antivirus file, pipeline deployment CI eksternal, dashboard metrics terpusat, pengujian beban, failover MongoDB multi-node, atau uji disaster recovery. Hasil browser test bergantung pada Edge/Chromium yang tersedia. Pencarian keyword memakai regex literal escaped dengan scope otorisasi dan limit; untuk koleksi besar, migrasikan ke MongoDB Atlas Search/full-text index sesuai kebutuhan bahasa.
