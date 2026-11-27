# Arsitektur dan keputusan produk

## Komponen

```mermaid
flowchart LR
  Browser[React + Socket.IO client] --> Nginx[Nginx / Vite proxy]
  Nginx --> API[Express HTTP + Socket.IO]
  API --> Mongo[(MongoDB replica set)]
  API --> Redis[(Redis)]
  Redis <--> Other[Instance backend lain]
  API --> Files[Private file storage]
  API --> SMTP[SMTP / Mailpit lokal]
```

HTTP dan WebSocket menggunakan cookie sesi HttpOnly yang sama. Token acak 256 bit hanya berada dalam cookie; MongoDB menyimpan SHA-256 token. Password memakai bcrypt cost 12. Tidak ada token di localStorage dan tidak ada kredensial backend di bundle frontend. Mutasi HTTP dan handshake WebSocket memeriksa Origin yang cocok persis dengan `APP_ORIGIN`; cookie SameSite=Lax dan Secure pada produksi.

## Data dan transaksi

User, Session, Reset, Friendship, Conversation (anggota tersemat), Message (receipt tersemat), Attachment, Block, Report, Notification, dan AuditLog disimpan di MongoDB. Anggota conversation menyimpan role, joinedAt/leftAt, batas visibilitas sequence, dan preferensi **per akun**. Preferensi anggota lain tidak diserialisasikan ke klien.

Pengiriman pesan berada dalam transaksi MongoDB: validasi keanggotaan, aturan kontak, lampiran milik pengirim, increment sequence server pada conversation, insert pesan, tautkan lampiran, dan buat notifikasi. Perubahan anggota juga menulis dokumen conversation yang sama, sehingga konflik transaksi diselesaikan sebelum commit. MongoDB harus berbentuk replica set; koneksi memakai majority + journaled writes. Balasan `sent` hanya setelah commit. Index unik `(senderId, clientMessageId)` menahan pengiriman ulang bersamaan; index `(conversationId, seq)` menahan urutan ganda. Pasangan private memakai unique `privateKey`.

`sending` dan `failed` adalah state klien. Draft gagal dapat dikirim ulang dengan clientMessageId sama. `delivered` memerlukan ACK dari klien penerima atau pesan yang berhasil dimuat di perangkatnya. `read` hanya dikirim frontend untuk bubble yang berada di area terlihat pada tab yang terlihat dan memiliki fokus. Receipt menyimpan waktu pertama delivery/read. Grup menampilkan jumlah pembaca dan detail receipt tersedia pada respons pesan. Unread dihitung dari receipt tiap pesan, sehingga melihat pesan terbaru tidak menandai pesan lama yang belum ditampilkan.

Urutan menggunakan sequence monoton per conversation, bukan jam perangkat. Waktu menggunakan createdAt server dan ditampilkan dengan locale/zona waktu browser.

## Sinkronisasi dan Redis

Socket.IO memakai Redis adapter untuk meneruskan event antarpeladen. Socket bergabung ke room **user** dan **session**, bukan room conversation yang dapat tertinggal setelah anggota dikeluarkan. Event pengiriman dan typing memeriksa sesi dan keanggotaan setiap kali; pencabutan sesi melakukan disconnect lintas instance. Sesi juga diperiksa secara periodik (15 detik) untuk expiry.

Redis menyimpan presence dalam sorted set socket dengan lease 45 detik; heartbeat 15 detik. Sweep 10 detik menangani koneksi/instance yang mati tanpa disconnect. Profile API menilai online dari lease yang belum kedaluwarsa dan memeriksa privasi serta blokir. Typing memiliki TTL 4 detik di Redis dan timer expiry di frontend. Rate limiting memakai operasi Redis atomik dengan expiry.

Adapter pub/sub tidak menyimpan histori event; reconnect melakukan sinkronisasi HTTP dari MongoDB berdasarkan sequence dan menggabungkan berdasarkan ID. Ini mengikuti keterbatasan [Redis adapter Socket.IO](https://socket.io/docs/v4/redis-adapter/). Pesan saat offline tetap persisten. Sinkronisasi diulang per 100 pesan sampai tuntas.

## Lampiran

File disimpan dengan UUID acak di luar static web root. MIME dikenali dari konten, bukan klaim browser. Daftar izin: JPEG, PNG, WebP, GIF, PDF, ZIP, DOCX, XLSX, PPTX, TXT/CSV UTF-8 tanpa null byte. SVG, HTML, executable, dan format tak dikenal ditolak. File hanya diunduh melalui sesi dan pemeriksaan akses pesan. Teks, Office, PDF, ZIP dikirim sebagai attachment dengan nosniff dan CSP sandbox; gambar raster dapat dipratinjau.

Upload pesan terikat conversation dan pengunggah, maksimal 10 MB dan 5 per pesan. Avatar memakai alur gambar yang sama; foto grup hanya dapat diganti admin. Lampiran yang belum terhubung ke pesan tidak dapat diunduh. Cleanup hanya menghapus file yang tidak memiliki referensi pesan aktif/avatar aktif dan berumur lebih dari 24 jam; tombstone pesan tetap dipertahankan. Antivirus atau penghilangan metadata foto belum ditambahkan; file unduhan tetap harus diperlakukan sebagai file dari pengirim.

## Keputusan untuk pertanyaan PRD §13

| Pertanyaan              | Keputusan implementasi                                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verifikasi email wajib? | Tidak pada versi lokal ini; registrasi langsung membuat sesi. Reset selalu melalui SMTP.                                                                                                                            |
| Lampiran?               | 10 MB/file, 5/pesan; allowlist di atas. MAX_FILE_MB dikembalikan lewat `/auth/me`.                                                                                                                                  |
| Edit/hapus semua?       | Edit pesan tidak disediakan. Pengirim dapat hapus semua ≤15 menit; tombstone tetap ada. Hapus untuk saya tanpa batas waktu.                                                                                         |
| Pesan non-teman?        | Default everyone. Opsi everyone/friends/nobody diperiksa server untuk DM, friend request, dan undangan grup.                                                                                                        |
| Read grup?              | Ringkasan jumlah pembaca; API mengirim receipt tiap anggota penerima.                                                                                                                                               |
| Online dan last seen?   | Pengaturan terpisah: everyone/friends/nobody.                                                                                                                                                                       |
| Retensi?                | Sesi berlaku 30 hari, metadata dihapus 30 hari setelah expiry; notifikasi 90 hari; audit 365 hari; reset 30 menit. Laporan/pesan disimpan sampai ada kebijakan operasional lanjutan. TTL MongoDB berjalan asinkron. |
| Moderasi?               | Berdasarkan laporan manual. Tidak ada deteksi otomatis atau akses umum ke pesan privat.                                                                                                                             |

## Aturan tambahan

- Grup maksimal 100 anggota. Pembuat menjadi admin pertama. Admin terakhir tidak boleh keluar/demote/remove jika masih ada anggota lain: promosikan pengganti dahulu. Admin terakhir boleh keluar bila grup kosong setelah keluar.
- Anggota baru/bergabung kembali hanya melihat pesan setelah sequence join terbaru. Riwayat join/leave/promote/demote/remove dicatat pada conversation dan audit.
- Blokir bersifat dua arah untuk DM/permintaan/undangan dan presence; riwayat lama tetap tersedia. Grup bersama tetap menerima pesan, sesuai ruang lingkup PRD.
- Arsip tidak dibuka otomatis ketika pesan baru datang. Hapus conversation membersihkan riwayat akun pemilik hingga sequence saat penghapusan; pesan baru memunculkan conversation lagi tanpa memulihkan riwayat yang sudah dibersihkan.
- Unfriend mempertahankan pesan. Kebijakan contact=friends dapat menghentikan DM berikutnya sampai berteman kembali.
- Mute dan notifications=false mencegah pembuatan notifikasi pesan baru; previews=false menyimpan teks umum “Pesan baru”. Preferensi baru tidak mengubah notifikasi historis.
- Restrict menghentikan pengiriman pesan, unggahan, permintaan pertemanan, dan percakapan baru; akun tetap dapat membaca. Suspend/disable mencabut sesi dan menolak login. Restore memulihkan akun, lalu pengguna login kembali bila sesinya telah dicabut.
- Admin sistem harus ditetapkan lewat proses operasional/CLI; tidak ada endpoint untuk mendaftarkan diri sebagai admin.

MongoDB menggunakan transaksi multi-dokumen pada replica set; referensi [dokumentasi MongoDB](https://www.mongodb.com/docs/manual/core/transactions/).
