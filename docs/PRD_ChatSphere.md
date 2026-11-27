# PRODUCT REQUIREMENTS DOCUMENT (PRD)

## ChatSphere --- Real-Time Messaging & Communication Platform

**Versi:** 1.0\
**Tanggal:** 9 November 2026\
**Status:** Draft

------------------------------------------------------------------------

## 1. Ringkasan Produk

ChatSphere adalah platform komunikasi berbasis web yang memungkinkan
pengguna berinteraksi melalui percakapan pribadi dan grup secara
real-time. Pengguna dapat mengelola profil dan pertemanan, mengirim
pesan serta lampiran, memantau status aktivitas, dan mengatur privasi
akun.

Sistem menggunakan WebSocket untuk komunikasi real-time, MongoDB untuk
penyimpanan data utama, serta Redis untuk mendukung presence dan
kebutuhan komunikasi sementara.

## 2. Tujuan Produk

1.  Menyediakan komunikasi pribadi dan grup melalui browser.
2.  Memastikan pesan terkirim dan diterima tanpa memuat ulang halaman.
3.  Menyediakan informasi status pesan dan aktivitas pengguna.
4.  Memudahkan pengguna mengelola pertemanan, grup, dan riwayat
    percakapan.
5.  Memberikan kontrol privasi dan keamanan akun kepada pengguna.

## 3. Pengguna dan Hak Akses

### 3.1 Pengguna Terdaftar

Pengguna yang telah membuat akun dan dapat: - Mengelola profil dan
pengaturan akun. - Mencari pengguna serta mengelola permintaan
pertemanan. - Membuat percakapan pribadi dan grup. - Mengirim, menerima,
menghapus, dan mencari pesan sesuai aturan sistem. - Mengelola daftar
blokir dan laporan akun. - Mengatur privasi, notifikasi, serta sesi
login.

### 3.2 Administrator Grup

Pengguna yang memiliki hak pengelolaan pada grup tertentu: - Mengubah
nama, foto, dan deskripsi grup. - Mengundang atau mengeluarkan
anggota. - Menetapkan atau mencabut administrator lain. - Mengelola
keanggotaan sesuai kebijakan grup.

### 3.3 Administrator Sistem

Peran operasional untuk pengelolaan platform: - Meninjau laporan akun
atau konten. - Mengambil tindakan moderasi sesuai kebijakan. - Menangani
akun yang dilaporkan. - Melihat data operasional yang diperlukan untuk
moderasi.

Hak administrator sistem tidak memberikan akses bebas untuk membaca
percakapan pribadi. Akses terhadap konten hanya boleh dilakukan melalui
mekanisme pelaporan dan kewenangan yang ditetapkan.

## 4. Ruang Lingkup Fungsional

### 4.1 Registrasi, Login, dan Sesi

**FR-AUTH-01 --- Registrasi** - Pengguna dapat membuat akun menggunakan
nama, alamat email, dan kata sandi. - Sistem memvalidasi format email
dan memastikan email belum digunakan. - Sistem memvalidasi kekuatan dan
panjang minimum kata sandi. - Sistem memberikan konfirmasi keberhasilan
atau alasan kegagalan registrasi.

**FR-AUTH-02 --- Login dan Logout** - Pengguna dapat login menggunakan
email dan kata sandi. - Sistem memvalidasi kredensial sebelum membuat
sesi. - Pengguna dapat logout dari sesi aktif. - Sistem menolak akses ke
fitur privat bagi pengguna yang belum terautentikasi.

**FR-AUTH-03 --- Pengelolaan Sesi** - Pengguna dapat melihat daftar
sesi/perangkat yang sedang atau pernah digunakan. - Pengguna dapat
mengakhiri sesi tertentu. - Pengguna dapat mengakhiri seluruh sesi lain
selain sesi yang sedang digunakan. - Sesi yang dicabut tidak dapat
digunakan kembali untuk mengakses akun.

**FR-AUTH-04 --- Pemulihan Akun** - Pengguna dapat meminta tautan atau
kode untuk mengatur ulang kata sandi. - Tautan atau kode pemulihan
memiliki masa berlaku dan hanya dapat digunakan sesuai ketentuan sistem.

### 4.2 Profil dan Pencarian Pengguna

**FR-PROFILE-01 --- Profil Pengguna** - Pengguna dapat mengatur nama
tampilan, foto profil, dan bio singkat. - Pengguna dapat melihat profil
pengguna lain sesuai pengaturan privasi. - Sistem menampilkan identitas
pengguna yang konsisten pada daftar kontak dan percakapan.

**FR-USER-01 --- Pencarian Pengguna** - Pengguna dapat mencari pengguna
berdasarkan nama tampilan atau username. - Hasil pencarian menampilkan
informasi publik minimum, seperti foto profil dan nama tampilan. -
Pengguna yang diblokir atau membatasi penemuan akun tidak ditampilkan
sesuai aturan privasi.

### 4.3 Pertemanan

**FR-FRIEND-01 --- Permintaan Pertemanan** - Pengguna dapat mengirim
permintaan pertemanan kepada pengguna lain. - Pengguna dapat menerima
atau menolak permintaan masuk. - Pengguna dapat membatalkan permintaan
keluar yang belum diproses. - Sistem mencegah permintaan duplikat dan
permintaan kepada akun sendiri.

**FR-FRIEND-02 --- Daftar Teman** - Pengguna dapat melihat daftar
teman. - Pengguna dapat membuka profil teman dan memulai percakapan
pribadi. - Pengguna dapat menghapus hubungan pertemanan.

**FR-FRIEND-03 --- Aturan Interaksi** - Sistem menerapkan pengaturan
privasi dan status blokir ketika pengguna mengirim permintaan atau
memulai percakapan. - Penghapusan pertemanan tidak otomatis menghapus
riwayat pesan, kecuali pengguna memilih tindakan penghapusan percakapan.

### 4.4 Percakapan Pribadi

**FR-CHAT-01 --- Membuat Percakapan** - Pengguna dapat memulai
percakapan pribadi dengan pengguna lain. - Sistem memastikan satu
pasangan pengguna tidak menghasilkan percakapan pribadi duplikat yang
tidak diperlukan. - Percakapan dapat dibuka kembali dari daftar
percakapan.

**FR-CHAT-02 --- Daftar Percakapan** - Sistem menampilkan daftar
percakapan yang dapat diakses pengguna. - Setiap item menampilkan
identitas lawan bicara/grup, cuplikan pesan terakhir, waktu aktivitas
pesan, dan jumlah pesan belum dibaca. - Daftar diperbarui ketika pesan
baru diterima.

**FR-CHAT-03 --- Pengaturan Percakapan** - Pengguna dapat mengarsipkan
percakapan. - Pengguna dapat menghapus percakapan dari daftar miliknya
tanpa menghapus salinan riwayat milik peserta lain. - Pengguna dapat
membisukan notifikasi percakapan. - Sistem menyimpan status pengaturan
percakapan per pengguna.

### 4.5 Pesan dan Lampiran

**FR-MSG-01 --- Mengirim Pesan Teks** - Pengguna dapat mengirim pesan
teks dalam percakapan pribadi maupun grup. - Pesan mendukung teks dan
emoji. - Sistem menyimpan pesan secara persisten dan mengirimkannya
kepada peserta yang berhak. - Pesan memiliki identitas unik, pengirim,
percakapan, waktu pembuatan, dan status.

**FR-MSG-02 --- Lampiran** - Pengguna dapat mengirim gambar, dokumen,
dan file lain yang diizinkan. - Sistem memvalidasi tipe file dan ukuran
maksimum sebelum menerima unggahan. - Pesan lampiran menampilkan nama
file, tipe, ukuran, dan pratinjau jika didukung. - File hanya dapat
diakses oleh peserta percakapan yang memiliki izin. - Sistem menolak
file yang tidak sesuai kebijakan tipe atau ukuran.

**FR-MSG-03 --- Status Pesan** - Sistem mendukung status `sending`,
`sent`, `delivered`, `read`, dan `failed`. - `sent` berarti pesan telah
diterima dan disimpan oleh server. - `delivered` berarti pesan telah
diteruskan ke perangkat penerima atau sesi penerima yang aktif sesuai
mekanisme sistem. - `read` berarti penerima telah membuka percakapan dan
pesan telah ditandai terbaca. - Pada grup, status baca dapat ditampilkan
per anggota atau dalam ringkasan jumlah pembaca.

**FR-MSG-04 --- Penanda Waktu dan Urutan** - Pesan ditampilkan
berdasarkan urutan waktu server. - Sistem mempertahankan urutan pesan
ketika beberapa pesan dikirim berdekatan. - Waktu pesan ditampilkan
dalam zona waktu lokal pengguna.

**FR-MSG-05 --- Penghapusan Pesan** - Pengguna dapat menghapus pesan
dari tampilan/riwayat miliknya. - Jika fitur hapus untuk semua peserta
disediakan, sistem menerapkan batas waktu dan aturan yang konsisten
serta menampilkan penanda bahwa pesan telah dihapus. - Penghapusan
lampiran mengikuti kebijakan retensi dan referensi file agar tidak
menghapus file yang masih digunakan pesan lain.

**FR-MSG-06 --- Pengiriman Ulang** - Pesan yang gagal dikirim dapat
dicoba kembali oleh pengirim. - Sistem mencegah duplikasi pesan ketika
klien mengulangi permintaan akibat koneksi terputus, menggunakan
identitas pesan/idempotency key.

### 4.6 Komunikasi Real-Time

**FR-REALTIME-01 --- WebSocket** - Klien terautentikasi dapat membangun
koneksi WebSocket. - Server mengirim pesan baru kepada peserta
percakapan yang berhak secara real-time. - Server memvalidasi identitas
dan keanggotaan percakapan pada setiap event yang memerlukan otorisasi.

**FR-REALTIME-02 --- Sinkronisasi** - Pesan yang diterima ketika
pengguna offline disimpan dan ditampilkan saat pengguna kembali
online. - Setelah koneksi tersambung kembali, klien menyinkronkan pesan
dan status yang terlewat. - Sistem menangani reconnect tanpa membuat
pesan ganda.

**FR-REALTIME-03 --- Typing Indicator** - Sistem menampilkan indikator
ketika peserta sedang mengetik. - Indikator otomatis berhenti setelah
periode tidak aktif atau ketika pesan dikirim. - Event mengetik bersifat
sementara dan tidak disimpan sebagai riwayat pesan.

**FR-REALTIME-04 --- Presence** - Sistem menampilkan status
online/offline berdasarkan koneksi aktif. - Sistem menampilkan last seen
sesuai pengaturan privasi. - Redis digunakan untuk menyimpan status
presence sementara dan mendukung pembaruan lintas instance server. -
Status pengguna diperbarui ketika koneksi terputus, berakhir, atau
kembali aktif.

**FR-REALTIME-05 --- Notifikasi** - Pengguna menerima notifikasi dalam
aplikasi ketika pesan baru diterima. - Notifikasi memperlihatkan
pengirim/grup, cuplikan pesan sesuai pengaturan privasi, dan waktu. -
Pengguna dapat mengatur preferensi notifikasi. - Pesan dari percakapan
yang dibisukan tidak menghasilkan notifikasi sesuai aturan yang
ditetapkan.

### 4.7 Grup Percakapan

**FR-GROUP-01 --- Membuat Grup** - Pengguna dapat membuat grup dengan
nama dan foto grup opsional. - Pembuat grup menjadi administrator
pertama. - Pembuat dapat menambahkan anggota dari pengguna yang memenuhi
aturan privasi.

**FR-GROUP-02 --- Keanggotaan** - Administrator dapat mengundang
anggota. - Anggota dapat keluar dari grup. - Administrator dapat
mengeluarkan anggota. - Sistem menyimpan waktu bergabung dan keluar
serta riwayat perubahan keanggotaan yang relevan.

**FR-GROUP-03 --- Administrasi Grup** - Administrator dapat mengubah
nama, foto, dan deskripsi grup. - Administrator dapat menunjuk atau
mencabut administrator lain. - Sistem mencegah grup kehilangan seluruh
administrator; jika administrator terakhir keluar, kepemilikan harus
dialihkan atau ditangani dengan aturan sistem.

**FR-GROUP-04 --- Pesan Grup** - Pesan grup dikirim kepada seluruh
anggota aktif yang berhak. - Pesan yang dikirim setelah seseorang keluar
tidak dapat diakses sebagai pesan baru oleh anggota tersebut. - Status
pengiriman dan pembacaan mengikuti aturan pesan grup.

### 4.8 Riwayat dan Pencarian Pesan

**FR-HISTORY-01 --- Riwayat Percakapan** - Pengguna dapat memuat riwayat
pesan secara bertahap/pagination. - Sistem menampilkan pesan lama ketika
pengguna menggulir ke bagian sebelumnya. - Riwayat disinkronkan dengan
status pesan terbaru.

**FR-HISTORY-02 --- Pencarian Pesan** - Pengguna dapat mencari pesan
berdasarkan kata kunci. - Pencarian dapat dibatasi pada percakapan
tertentu. - Hasil menampilkan cuplikan pesan, pengirim, waktu, dan
percakapan asal. - Hasil pencarian hanya mencakup pesan yang boleh
diakses pengguna. - Sistem menyediakan navigasi dari hasil pencarian ke
pesan terkait.

### 4.9 Privasi dan Keamanan Interaksi

**FR-PRIVACY-01 --- Pengaturan Privasi** - Pengguna dapat mengatur siapa
yang dapat melihat last seen dan status online. - Pengguna dapat
mengatur siapa yang dapat menemukan atau menghubungi akun. - Sistem
menerapkan preferensi privasi pada pencarian, permintaan pertemanan,
presence, dan interaksi pesan.

**FR-PRIVACY-02 --- Blokir Pengguna** - Pengguna dapat memblokir dan
membuka blokir pengguna lain. - Pengguna yang diblokir tidak dapat
mengirim permintaan pertemanan atau memulai interaksi baru dengan
pemblokir. - Sistem menyembunyikan informasi presence sesuai kebijakan
blokir. - Blokir tidak otomatis menghapus pesan lama atau mengeluarkan
kedua pihak dari grup bersama, kecuali kebijakan produk menetapkan
sebaliknya.

**FR-PRIVACY-03 --- Pelaporan Akun** - Pengguna dapat melaporkan akun
dengan memilih kategori dan memberikan keterangan. - Sistem menyimpan
pelapor, akun terlapor, kategori, keterangan, waktu, dan status
penanganan. - Pengguna dapat mengirim laporan tanpa memperoleh akses ke
identitas pelapor lain. - Sistem mencegah penyalahgunaan pelaporan
melalui pembatasan frekuensi.

### 4.10 Moderasi dan Administrasi Sistem

**FR-ADMIN-01 --- Dashboard Moderasi** - Administrator dapat melihat
daftar laporan berdasarkan status dan waktu. - Administrator dapat
membuka detail laporan sesuai kewenangannya. - Administrator dapat
mengubah status laporan menjadi baru, ditinjau, ditindaklanjuti, atau
ditutup.

**FR-ADMIN-02 --- Tindakan Moderasi** - Administrator dapat memberikan
peringatan, membatasi, menangguhkan, atau menonaktifkan akun sesuai
kebijakan. - Setiap tindakan menyimpan pelaksana, alasan, waktu, dan
jenis tindakan. - Pengguna yang terkena tindakan menerima informasi yang
sesuai kebijakan platform.

## 5. Aturan Bisnis

1.  Setiap akun harus memiliki identitas unik, minimal alamat email dan
    username.
2.  Pengguna hanya dapat mengakses percakapan jika tercatat sebagai
    peserta atau anggota aktif yang berhak.
3.  Pesan harus disimpan oleh server sebelum berstatus `sent`.
4.  Pengiriman ulang tidak boleh menghasilkan pesan duplikat.
5.  Status `read` hanya diberikan setelah pesan benar-benar
    ditampilkan/dibaca sesuai mekanisme aplikasi.
6.  Status online merupakan status sementara yang ditentukan dari
    koneksi aktif, bukan sekadar waktu login.
7.  Data presence dan typing indicator disimpan sementara; riwayat pesan
    disimpan secara persisten.
8.  Pengaturan privasi dan blokir harus diperiksa pada setiap operasi
    yang relevan, bukan hanya di antarmuka.
9.  Penghapusan percakapan oleh satu pengguna tidak otomatis menghapus
    riwayat peserta lain.
10. Hanya administrator grup yang berwenang mengubah pengaturan dan
    keanggotaan grup.
11. File lampiran harus melalui validasi tipe, ukuran, dan otorisasi
    akses.
12. Seluruh tindakan sensitif harus tercatat dalam audit log.

## 6. Alur Pengguna Utama

### 6.1 Registrasi hingga Percakapan Pribadi

1.  Pengguna membuka halaman registrasi.
2.  Pengguna mengisi data akun dan mengirim formulir.
3.  Sistem memvalidasi data dan membuat akun.
4.  Pengguna login dan melengkapi profil.
5.  Pengguna mencari akun lain dan mengirim permintaan pertemanan jika
    diperlukan.
6.  Setelah interaksi diizinkan, pengguna membuka atau membuat
    percakapan pribadi.
7.  Pengguna mengirim pesan dan menerima pembaruan status secara
    real-time.

### 6.2 Pengiriman Pesan dengan Lampiran

1.  Pengguna membuka percakapan.
2.  Pengguna memilih file dan menambahkan teks opsional.
3.  Sistem memvalidasi tipe serta ukuran file.
4.  File diunggah dan pesan disimpan.
5.  Server meneruskan event pesan kepada penerima.
6.  Pengirim melihat status pengiriman; penerima melihat pesan dan
    lampiran.
7.  Sistem memperbarui status menjadi delivered dan read sesuai kondisi.

### 6.3 Membuat dan Mengelola Grup

1.  Pengguna membuat grup dan menentukan nama.
2.  Sistem menetapkan pembuat sebagai administrator.
3.  Administrator mengundang anggota.
4.  Anggota menerima akses ke percakapan grup.
5.  Administrator mengelola informasi dan keanggotaan grup.
6.  Seluruh anggota aktif dapat bertukar pesan sesuai hak akses.

### 6.4 Pemblokiran dan Pelaporan

1.  Pengguna membuka profil atau menu percakapan.
2.  Pengguna memilih blokir atau laporkan.
3.  Untuk laporan, pengguna memilih kategori dan menambahkan keterangan.
4.  Sistem menerapkan blokir atau menyimpan laporan.
5.  Administrator meninjau laporan dan mencatat tindakan jika
    diperlukan.

## 7. Kebutuhan Data Utama

Entitas berikut merupakan kebutuhan konseptual dan dapat disesuaikan
saat perancangan database:

  -----------------------------------------------------------------------
  Entitas                             Data utama
  ----------------------------------- -----------------------------------
  User                                ID, username, email, password hash,
                                      display name, avatar, bio, account
                                      status, created at

  Session                             ID, user ID, device information,
                                      token/session reference, last
                                      activity, expiry, revoked at

  Friendship                          ID, requester ID, recipient ID,
                                      status, created at, updated at

  Conversation                        ID, type (private/group), created
                                      by, title, avatar, created at

  ConversationMember                  ID, conversation ID, user ID, role,
                                      joined at, left at, notification
                                      settings

  Message                             ID, conversation ID, sender ID,
                                      client message ID, message type,
                                      text, created at, edited at,
                                      deleted state

  Attachment                          ID, message ID, storage key, file
                                      name, MIME type, file size

  MessageReceipt                      ID, message ID, user ID, delivered
                                      at, read at

  UserBlock                           ID, blocker ID, blocked ID, created
                                      at

  UserReport                          ID, reporter ID, reported user ID,
                                      category, description, status,
                                      reviewed by, created at

  UserPrivacy                         User ID, presence visibility, last
                                      seen visibility, discoverability,
                                      contact permissions

  Notification                        ID, user ID, type, reference ID,
                                      read state, created at

  AuditLog                            ID, actor ID, action, target type,
                                      target ID, metadata, created at
  -----------------------------------------------------------------------

**Pembagian penyimpanan:** - **MongoDB:** akun, sesi (atau metadata
sesi), pertemanan, percakapan, anggota, pesan, lampiran metadata,
receipt, laporan, notifikasi, dan audit log. - **Redis:** presence,
koneksi aktif, typing indicator, cache sementara, rate limiting, serta
mekanisme pub/sub atau adapter lintas instance WebSocket. - **Object
storage/file storage:** isi file lampiran. MongoDB menyimpan metadata
dan referensi file, bukan idealnya seluruh binary file berukuran besar.

## 8. Kebutuhan Antarmuka Fungsional

1.  **Authentication:** registrasi, login, lupa kata sandi.
2.  **Main Chat:** daftar percakapan, pencarian, panel pesan, composer,
    dan detail percakapan.
3.  **Contacts:** pencarian pengguna, permintaan pertemanan, dan daftar
    teman.
4.  **Group Management:** pembuatan grup, daftar anggota, serta
    pengaturan administrator.
5.  **User Profile:** informasi profil dan pengaturan akun.
6.  **Notifications:** daftar notifikasi dan pengaturan preferensi.
7.  **Privacy & Security:** pengaturan privasi, daftar blokir, dan
    pengelolaan sesi.
8.  **Moderation Dashboard:** daftar laporan, detail laporan, dan
    tindakan moderasi untuk administrator.

## 9. Kebutuhan Nonfungsional

Walaupun fokus utama PRD ini adalah fungsionalitas, kebutuhan berikut
menjadi batas implementasi:

-   **Keamanan:** password di-hash menggunakan algoritma yang sesuai;
    seluruh endpoint dan event WebSocket menerapkan autentikasi serta
    otorisasi.
-   **Transport:** komunikasi menggunakan HTTPS dan WSS.
-   **Validasi:** input, file, dan payload event divalidasi di sisi
    server.
-   **Skalabilitas:** arsitektur mendukung lebih dari satu instance
    backend dengan Redis sebagai pendukung sinkronisasi event.
-   **Reliabilitas:** pesan yang sudah dikonfirmasi server tersimpan
    secara persisten dan dapat disinkronkan setelah reconnect.
-   **Privasi:** data percakapan hanya dapat diakses peserta yang
    berwenang.
-   **Observabilitas:** error, koneksi WebSocket, kegagalan pengiriman,
    dan tindakan sensitif dapat dipantau melalui log.
-   **Responsivitas:** antarmuka dapat digunakan pada desktop, tablet,
    dan perangkat mobile.

## 10. Kriteria Penerimaan Utama

Produk dinyatakan memenuhi kebutuhan inti apabila:

1.  Pengguna dapat mendaftar, login, logout, dan mengelola sesi.
2.  Pengguna dapat mengubah profil, mencari pengguna, serta mengelola
    permintaan pertemanan.
3.  Pengguna dapat membuat percakapan pribadi dan bertukar pesan teks
    secara real-time.
4.  Pesan dan lampiran dapat dikirim, disimpan, dimuat kembali, serta
    dilindungi dengan pemeriksaan hak akses.
5.  Status sent, delivered, dan read diperbarui sesuai definisi
    masing-masing.
6.  Typing indicator, online/offline, last seen, dan notifikasi bekerja
    sesuai pengaturan privasi.
7.  Pengguna dapat membuat grup, mengundang anggota, dan mengelola peran
    administrator.
8.  Riwayat pesan dapat dimuat bertahap dan dicari berdasarkan kata
    kunci.
9.  Pengguna dapat mengarsipkan percakapan, membisukan notifikasi,
    memblokir akun, dan mengirim laporan.
10. Administrator dapat meninjau laporan serta mencatat tindakan
    moderasi.
11. Pesan yang terlewat selama offline dapat disinkronkan setelah
    koneksi pulih tanpa duplikasi.
12. Redis mendukung presence dan kebutuhan real-time sementara,
    sedangkan data pesan utama tersimpan secara persisten di MongoDB.

## 11. Prioritas Pengembangan

### P0 --- Fondasi dan MVP

-   Registrasi, login, logout, dan pengelolaan sesi dasar.
-   Profil pengguna dan pencarian pengguna.
-   Percakapan pribadi.
-   Pengiriman dan penerimaan pesan teks real-time.
-   Penyimpanan riwayat pesan.
-   Daftar percakapan dan unread count.
-   Online/offline sederhana.
-   Otorisasi percakapan dan keamanan dasar.

### P1 --- Fitur Komunikasi Lengkap

-   Permintaan pertemanan.
-   Pengiriman gambar dan dokumen.
-   Delivery status dan read receipts.
-   Typing indicator dan last seen.
-   Notifikasi dalam aplikasi.
-   Grup dan administrator grup.
-   Pencarian riwayat pesan.
-   Reconnect dan sinkronisasi pesan.

### P2 --- Privasi, Moderasi, dan Penyempurnaan

-   Pengaturan privasi lebih rinci.
-   Blokir pengguna dan pelaporan akun.
-   Dashboard moderasi.
-   Pengelolaan sesi multi-perangkat.
-   Pengarsipan dan mute percakapan.
-   Penghapusan pesan dengan aturan yang jelas.
-   Penyempurnaan audit log, rate limiting, dan observabilitas.

## 12. Di Luar Ruang Lingkup Versi Ini

Fitur berikut tidak termasuk dalam ruang lingkup awal kecuali ditetapkan
pada fase berikutnya: - Panggilan suara dan video. - Screen sharing. -
End-to-end encryption (E2EE). - Stories/status berbatas waktu. - Bot dan
integrasi pihak ketiga. - Pembayaran atau fitur berlangganan. - Aplikasi
native Android dan iOS.

## 13. Asumsi dan Keputusan yang Perlu Ditetapkan

Sebelum implementasi, keputusan berikut perlu difinalisasi: 1. Apakah
akun wajib diverifikasi melalui email sebelum dapat mengirim pesan? 2.
Berapa batas ukuran dan tipe file lampiran yang diizinkan? 3. Apakah
pesan dapat diedit dan dihapus untuk semua peserta? Jika ya, berapa
batas waktunya? 4. Apakah pengguna non-teman dapat mengirim pesan, atau
harus melalui permintaan pesan? 5. Apakah read receipts grup ditampilkan
per anggota atau hanya sebagai jumlah pembaca? 6. Apakah last seen dan
online status memiliki satu pengaturan atau pengaturan terpisah? 7.
Berapa lama metadata sesi, notifikasi, laporan, dan audit log disimpan?
8. Apakah moderasi dilakukan hanya berdasarkan laporan atau juga melalui
deteksi otomatis?

Keputusan tersebut harus dituangkan dalam konfigurasi dan aturan bisnis
agar perilaku frontend dan backend konsisten.
