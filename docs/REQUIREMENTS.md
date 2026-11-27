# Pemetaan PRD ke implementasi

Pekerjaan dibagi menjadi P0 → P1 → P2 mengikuti §11 PRD. Seluruh kelompok FR di bawah mempunyai handler backend dan alur antarmuka. Pengujian otomatis memeriksa alur representatif dan batas otorisasi; ini tidak menyatakan setiap kombinasi input atau kapasitas produksi sudah tervalidasi.

| FR              | Implementasi backend                                                     | Antarmuka / perilaku                                                    |
| --------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| AUTH-01/02      | routes/auth.js, bcrypt, unique email/username, cookie HttpOnly           | Register, login, logout; validasi dan error terarah                     |
| AUTH-03         | Session, `/auth/sessions`, revoke individual/others; Redis disconnect    | Settings → Perangkat & sesi, expiry, last activity, status              |
| AUTH-04         | Token SHA-256, TTL 30 menit, SMTP, transaksi single-use + revoke         | Lupa kata sandi → tautan email → form reset                             |
| PROFILE-01      | `/users/me`, image upload, `publicUser`                                  | Nama/foto/bio, profil kontak, identitas konsisten                       |
| USER-01         | Escaped search, discoverability, block filtering                         | Contacts → cari nama/username                                           |
| FRIEND-01/02/03 | Friendship unique pair, recipient authorization, privacy                 | Request masuk/keluar, accept/reject/cancel/remove, mulai DM             |
| CHAT-01         | Private unique key per pasangan                                          | Tombol pesan kontak / percakapan baru                                   |
| CHAT-02         | Summary per pemilik: last message/time, unread receipt                   | Daftar percakapan diperbarui via event                                  |
| CHAT-03         | Settings pada anggota: archived/muted/hidden/clearedSeq                  | Detail percakapan, tab Arsip, hapus untuk saya                          |
| MSG-01          | Transaksi MongoDB dan relay Socket.IO                                    | Composer teks/emoji untuk DM/grup                                       |
| MSG-02          | Deteksi MIME, limit, UUID disk, download ACL                             | Pilih beberapa file, chips, gambar, metadata unduhan                    |
| MSG-03          | ACK delivered, explicit visible read, per-member receipt                 | Ikon sending/sent/delivered/read/failed, jumlah read grup               |
| MSG-04          | Monotonic server sequence + createdAt                                    | Urutan konsisten, tanggal pemisah dan waktu lokal                       |
| MSG-05          | hiddenFor / deletedAt; kepemilikan dan limit waktu                       | Hapus untuk saya / semua, tombstone, file retention                     |
| MSG-06          | Unique `(senderId, clientMessageId)`                                     | Tombol coba kirim lagi dengan ID yang sama                              |
| REALTIME-01     | Origin+session handshake, event auth, Redis adapter                      | WebSocket terautentikasi dan indikator koneksi                          |
| REALTIME-02     | Persistent messages, after cursor, dedupe ID                             | Reconnect menyinkronkan batch pesan terlewat                            |
| REALTIME-03     | Typing event, Redis TTL                                                  | Nama yang mengetik, timeout 4 detik                                     |
| REALTIME-04     | Redis socket lease, heartbeat, expiry sweep, lastSeen                    | Online/last seen sesuai privasi, multi-device                           |
| REALTIME-05     | Notification persist, previews, mute/preferences                         | Toast dan daftar notifikasi, mark read, pagination                      |
| GROUP-01        | Pembuat admin, anggota privacy checked                                   | Dialog grup baru dengan teman/pencarian                                 |
| GROUP-02/03     | Transaksi add/remove/leave/role, invariant last admin, events            | Detail grup, invite teman, promosi/demosi, foto/nama/deskripsi, histori |
| GROUP-04        | Active members + join sequence, receipt recipients                       | Kirim grup dan pembaca; anggota keluar kehilangan akses                 |
| HISTORY-01      | before/after/around cursor, limit maksimum 100                           | Scroll ke atas dan tombol muat lama; sinkronisasi receipt               |
| HISTORY-02      | Keyword escaped, per-member visibility scopes                            | Search global/per-chat, klik hasil menuju bubble                        |
| PRIVACY-01      | publicUser/contactAllowed di operasi relevan                             | Settings → online/last seen/contact/discovery                           |
| PRIVACY-02      | Block unique, symmetric checks, unblock                                  | Profil → Blokir; Settings → daftar blokir                               |
| PRIVACY-03      | Category, description, reporter, reported, snapshot evidence; rate limit | Profil → laporkan, pilih bukti yang dimiliki                            |
| ADMIN-01        | RBAC, status filter, cursor, report status                               | Dashboard moderasi, detail bukti dan status                             |
| ADMIN-02        | Warn/restrict/suspend/disable/restore + AuditLog + notice                | Form alasan, pemberitahuan pengguna, audit moderasi                     |

## Nonfungsional

| Persyaratan         | Status implementasi / verifikasi                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Keamanan & validasi | Zod payload, sesi server, RBAC, ACL file/chat, Origin, bcrypt, Helmet, Redis rate limits                                 |
| HTTPS/WSS           | Contoh konfigurasi produksi dan panduan reverse proxy; demo lokal HTTP/WS                                                |
| Skalabilitas        | Redis adapter, presence dan rate limit terdistribusi; integrasi dua instance diuji; shared storage wajib pada multi-host |
| Reliabilitas        | MongoDB majority/journal + transaksi, unique index, reconnect cursor; uji offline dan concurrent retry                   |
| Privasi             | Scope peserta, join boundary, deleted-for-user, blocked presence, bukti moderasi terpilih                                |
| Observabilitas      | Pino HTTP status/latency, error, koneksi dan event WS; AuditLog tindakan sensitif                                        |
| Responsivitas       | CSS breakpoint desktop/tablet/mobile; browser test viewport 390×844                                                      |

Di luar ruang lingkup tetap mengikuti §12: panggilan suara/video, screen sharing, E2EE, stories, bot/integrasi pihak ketiga, pembayaran, dan aplikasi native.
