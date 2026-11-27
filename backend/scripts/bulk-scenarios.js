// Curated operational conversations. Each exchange keeps one subject and its resolution together.
export const teams = [
  ['Produk & Riset', 'Menyelaraskan kebutuhan pelanggan, hasil riset, dan prioritas produk.'],
  ['Rekayasa Platform', 'Rilis aplikasi, keandalan layanan, dan perbaikan pengalaman pengguna.'],
  ['Desain Pengalaman', 'Tinjauan desain, aksesibilitas, dan dokumentasi komponen.'],
  ['Layanan Pelanggan', 'Serah terima tiket, pendampingan pelanggan, dan evaluasi layanan.'],
  ['Operasional Cabang', 'Koordinasi persediaan, pengiriman, dan kesiapan cabang.'],
  ['Keuangan & Pengadaan', 'Pencocokan dokumen, persetujuan biaya, dan jadwal pembayaran.'],
  ['People & Culture', 'Orientasi karyawan, pelatihan, dan pengembangan tim.'],
  ['Kemitraan Bisnis', 'Pendampingan mitra, proposal kerja sama, dan tindak lanjut pertemuan.'],
  ['Pemasaran & Konten', 'Kalender editorial, materi kampanye, dan evaluasi saluran.'],
  ['Keamanan Informasi', 'Pemeriksaan akses, edukasi keamanan, dan penanganan insiden.'],
  ['Penjualan Korporat', 'Kebutuhan calon pelanggan dan koordinasi implementasi.'],
  ['Komunitas Pelanggan', 'Berbagi praktik penggunaan dan masukan pelanggan.'],
];
export const cities = [
  'Jakarta',
  'Bandung',
  'Surabaya',
  'Yogyakarta',
  'Semarang',
  'Denpasar',
  'Medan',
  'Makassar',
];
export const clients = [
  'Kirana Retail',
  'Bumi Pangan',
  'Lintas Karya',
  'Sagara Logistik',
  'Cakrawala Edukasi',
  'Pijar Nusantara',
  'Arunika Studio',
  'Teras Sehat',
  'Rimbun Hospitality',
  'Nala Teknologi',
  'Lentera Distribusi',
  'Karsa Mandiri',
];
const scenarios = [
  [
    'Pagi teman-teman, hasil wawancara {client} sudah saya rangkum. Mereka paling sering kesulitan mencari lampiran lama di percakapan grup.',
    'Terima kasih. Apakah kendalanya pada kata kunci atau posisi tombol pencarian? Saya ingin memastikan masalahnya sebelum menyusun usulan.',
    'Dari {people} peserta, sebagian besar tidak ingat nama file. Mereka ingat topik pembahasannya dan siapa yang mengirim.',
    'Berarti kita perlu menguji pencarian berdasarkan isi pesan dan pengirim. Saya siapkan alur untuk sesi validasi di {city}.',
    'Setuju. Mohon sertakan kondisi koneksi lambat; dua peserta kemarin memakai jaringan seluler sepanjang wawancara.',
    'Sudah saya tambahkan ke catatan riset. Jadwal validasi saya kirim setelah pelanggan mengonfirmasi ketersediaan.',
  ],
  [
    'Pembaruan rilis {version}: perbaikan sinkronisasi riwayat sudah masuk staging. Mohon QA ulang saat perangkat kembali online.',
    'Saya cek di Android dan Edge. Riwayat muncul lengkap, tetapi indikator belum dibaca sempat terlambat diperbarui.',
    'Bisa kirim langkah reproduksinya? Saya ingin membedakan keterlambatan event dengan perhitungan receipt.',
    'Urutannya: putus jaringan, kirim dua pesan dari perangkat lain, sambungkan kembali, lalu buka grup. Selisihnya sekitar {seconds} detik.',
    'Ketemu, refresh daftar percakapan menunggu permintaan yang lebih lama. Perbaikannya sudah masuk cabang rilis.',
    'Uji ulang selesai. Indikator sekarang sesuai pesan yang benar-benar sudah dibaca. Skenario reconnect juga lolos.',
    'Terima kasih. Rilis dilanjutkan setelah jam sibuk dan kita pantau log selama 30 menit pertama.',
  ],
  [
    'Saya titip tinjauan alur orientasi {client}. Bagian undangan anggota masih membutuhkan terlalu banyak langkah.',
    'Saya sudah buka prototipenya. Bagaimana kalau pemilihan kontak dan penamaan grup tetap di satu dialog?',
    'Boleh, selama pesan validasi tetap dekat dengan kolom yang bermasalah. Pengguna perlu tahu alasan undangan ditolak.',
    'Saya tambahkan state saat akun tidak ditemukan dan saat pengaturan privasi membatasi undangan.',
    'Kontras warna dan navigasi keyboard juga sudah saya periksa. Ada dua label yang saya perjelas supaya pembaca layar mudah memahaminya.',
    'Revisi diterima. Besok saya bawa ke sesi usability singkat sebelum kita serahkan ke pengembang.',
  ],
  [
    'Serah terima tiket {ticket} dari {client}: pelanggan belum menerima notifikasi untuk percakapan yang mereka ikuti.',
    'Saya periksa pengaturannya. Grup tersebut dalam kondisi mute sejak sesi pelatihan, sementara notifikasi akun tetap aktif.',
    'Baik, tolong jelaskan perbedaan mute grup dan preferensi akun. Hindari mengubah pengaturan tanpa persetujuan pelanggan.',
    'Pelanggan sudah mengaktifkan kembali notifikasi grup sendiri. Pesan uji masuk dan indikatornya sesuai.',
    'Saya tambahkan panduannya ke catatan tiket. Adakah perangkat lain yang masih mengalami kendala?',
    'Tidak ada. Pelanggan mengonfirmasi dari laptop dan ponsel. Tiket bisa ditutup setelah pemantauan sore ini.',
  ],
  [
    'Cabang {city} menerima {units} paket untuk {client}. Ada dua kemasan luar yang penyok, tetapi segel bagian dalam masih utuh.',
    'Terima kasih laporannya. Pisahkan dulu dua paket tersebut dan catat nomor surat jalan {delivery} pada berita acara.',
    'Sudah dipisahkan. Petugas penerimaan juga mencocokkan jumlah fisik dengan daftar kirim, tidak ada selisih.',
    'Saya hubungi koordinator pengiriman untuk pemeriksaan bersama. Jangan lanjutkan distribusi paket yang ditahan dulu.',
    'Pemeriksaan selesai, isi sesuai dan tidak ada kerusakan. Berita acara sudah ditandatangani kedua pihak.',
    'Baik, distribusi dilanjutkan. Mohon arsipkan berita acara agar tim cabang bisa melacaknya saat rekonsiliasi.',
  ],
  [
    'Rekonsiliasi tagihan {invoice} untuk {client} belum bisa selesai. Nilai pada berita acara berbeda Rp{amount} dari rincian pesanan.',
    'Selisihnya berasal dari tambahan pengiriman ke {city}. Apakah persetujuan biaya tambahan sudah dilampirkan?',
    'Persetujuannya ada, tetapi nomor referensi pada tagihan belum dicantumkan. Saya minta pemasok memperbaiki dokumennya.',
    'Terima kasih. Pembayaran tetap mengikuti jadwal setelah dokumen lengkap, mohon informasikan estimasinya ke pemasok.',
    'Tagihan revisi sudah diterima dan totalnya cocok. Saya lampirkan catatan pemeriksaan agar tidak dihitung dua kali.',
    'Sudah saya periksa. Dokumen diteruskan untuk persetujuan pembayaran, tidak ada biaya tambahan di luar pesanan.',
  ],
  [
    'Untuk orientasi tim {city}, ada {people} peserta yang sudah mengonfirmasi. Dua orang akan mengikuti sesi secara daring.',
    'Saya siapkan akses ruang pelatihan dan materi pengenalan. Apakah mentor tiap peserta sudah ditetapkan?',
    'Sudah, daftar mentor ada di catatan serah terima. Mohon jangan bagikan data kontak pribadi di grup umum.',
    'Baik. Undangan kalender memakai email kerja dan tautan materi hanya dibagikan ke anggota yang terkait.',
    'Sesi pertama selesai. Peserta paling banyak bertanya tentang pencarian pesan, arsip grup, dan pengaturan privasi.',
    'Saya tambahkan tiga topik tersebut ke latihan mandiri. Evaluasi singkat akan dibahas pada pertemuan berikutnya.',
  ],
  [
    'Pertemuan dengan {client} selesai. Mereka ingin memulai pilot di {city} sebelum memperluas ke cabang lain.',
    'Ruang lingkup awalnya berapa tim? Saya perlu menghitung kebutuhan pendampingan dan jadwal implementasi.',
    'Tahap awal {people} koordinator, lalu diperluas setelah evaluasi dua minggu. Belum ada komitmen di luar ruang lingkup pilot.',
    'Saya siapkan proposal dengan kriteria keberhasilan yang terukur: aktivasi anggota, penyelesaian orientasi, dan waktu respons.',
    'Mohon sertakan satu sesi khusus untuk admin grup. Mereka ingin memahami peran anggota dan batas akses riwayat.',
    'Sudah saya tambahkan. Proposal akan saya kirim setelah penanggung jawab pelanggan menyetujui jadwalnya.',
  ],
  [
    'Draf konten untuk kisah pelanggan {client} sudah siap ditinjau. Saya menahan publikasi sampai ada persetujuan tertulis.',
    'Terima kasih. Tolong hilangkan angka internal yang belum mendapat izin, cukup gunakan perubahan proses yang disepakati.',
    'Sudah direvisi. Kutipan narasumber juga saya kirim kembali untuk memastikan konteksnya tepat.',
    'Materi visual perlu versi ponsel dan desktop. Jangan sampai judul terpotong pada pratinjau saluran distribusi.',
    'Kedua ukuran sudah dicek. Tautan menuju halaman informasi yang sama dan parameter kampanyenya sudah konsisten.',
    'Persetujuan pelanggan masuk. Materi dijadwalkan sesuai kalender editorial, hasilnya kita evaluasi pada rapat pekanan.',
  ],
  [
    'Pemeriksaan akses proyek {client} menemukan akun mitra yang kontraknya sudah berakhir. Mohon validasi daftar penanggung jawab.',
    'Saya cocokkan dengan daftar proyek. Ada satu akun yang masih dibutuhkan untuk serah terima sampai dokumen diterima.',
    'Baik, mohon catat masa berlakunya dan batasi akses ke ruang serah terima. Akses tim lain tidak diperlukan.',
    'Pembatasan sudah diterapkan oleh admin terkait. Pemilik proyek menyetujui penutupan akses setelah konfirmasi penerimaan.',
    'Serah terima sudah diterima. Silakan lanjutkan pencabutan sesi dan keanggotaan sesuai catatan persetujuan.',
    'Selesai. Bukti pemeriksaan disimpan dalam arsip internal, dan tidak ada akses aktif yang tertinggal.',
  ],
  [
    'Demo untuk {client} berjalan lancar. Mereka meminta contoh alur komunikasi lintas cabang dan pembagian peran admin.',
    'Apakah mereka juga memerlukan impor anggota? Saya ingin mencatat kebutuhan yang benar-benar masuk tahap implementasi.',
    'Belum diputuskan. Untuk saat ini fokusnya grup operasional, pencarian riwayat, dan lampiran dokumen serah terima.',
    'Baik, saya susun ringkasan kebutuhan dan batasannya. Estimasi jadwal akan diberikan setelah tim teknis meninjau.',
    'Pelanggan setuju dengan ringkasannya. Mohon tambahkan sesi pendampingan untuk koordinator {city}.',
    'Sudah masuk rencana tindak lanjut. Saya kirim notulen agar semua pihak punya acuan yang sama.',
  ],
  [
    'Ada yang punya cara rapi mengelola grup proyek yang sudah selesai? Riwayatnya masih kami butuhkan untuk referensi.',
    'Di tim kami grupnya diarsipkan, jadi riwayat tetap ada dan daftar percakapan harian lebih ringkas.',
    'Kalau ada pesan baru, apakah grup itu masih bisa ditemukan? Kadang pelanggan kembali menanyakan dokumen lama.',
    'Bisa dicari dari tab Arsip. Kalau ingin mengurangi gangguan saja, opsi mute juga cukup tanpa menghapus riwayat.',
    'Terima kasih, saya coba di proyek {client}. Dokumen serah terima tetap bisa dibuka dan pencariannya membantu sekali.',
    'Senang bisa membantu. Kami biasanya juga menulis ringkasan penutupan proyek supaya anggota baru memahami konteksnya.',
  ],
];
export function exchange(topic, round, conversation) {
  const values = {
    client: clients[(conversation + round) % clients.length],
    city: cities[(conversation * 3 + round) % cities.length],
    people: 6 + ((conversation * 7 + round * 3) % 25),
    units: 48 + ((conversation * 11 + round * 17) % 180),
    version: `2.${1 + (round % 5)}.${conversation % 9}`,
    seconds: 2 + (round % 6),
    ticket: `CS-${7200 + conversation * 13 + round}`,
    delivery: `SJ-${String(4100 + conversation * 19 + round)}`,
    invoice: `INV/${2026}/${String(1100 + conversation * 11 + round)}`,
    amount: new Intl.NumberFormat('id-ID').format(
      75000 + ((conversation * 13 + round) % 35) * 25000,
    ),
  };
  return scenarios[topic % scenarios.length].map((line) =>
    line.replace(/\{(\w+)\}/g, (_, key) => values[key]),
  );
}
export const reportCases = [
  [
    'spam',
    'Saya menawarkan paket promosi lagi di luar topik diskusi meskipun sebelumnya sudah diminta berhenti.',
    'Promosi berulang masuk ke ruang koordinasi setelah pengirim diminta menghentikannya. Mohon tinjau pesan yang saya sertakan.',
  ],
  [
    'harassment',
    'Komentar terhadap hasil kerja kamu akan saya ulang di semua grup, meskipun kamu sudah meminta diskusi dihentikan.',
    'Pengirim terus menyasar anggota yang sama setelah diminta menghentikan komentar personal. Mohon bantu menjaga diskusi tetap profesional.',
  ],
  [
    'impersonation',
    'Saya mengaku sebagai koordinator pengadaan pengganti. Tidak perlu konfirmasi lewat kanal resmi untuk perubahan ini.',
    'Akun menggunakan identitas koordinator tanpa konfirmasi. Kami menahan perubahan proses sampai identitasnya dapat diverifikasi.',
  ],
  [
    'unsafe-content',
    'Saya akan membagikan daftar kontak pribadi peserta ke ruang umum tanpa meminta persetujuan mereka.',
    'Pesan menyebut rencana membagikan informasi pribadi anggota tanpa izin. Tidak ada data pribadi yang saya sertakan dalam laporan.',
  ],
  [
    'other',
    'Dokumen internal proyek ini akan saya teruskan ke peserta di luar tim sebelum mendapat persetujuan pemiliknya.',
    'Ada rencana membagikan dokumen internal di luar ruang lingkup proyek. Mohon tinjau konteks dan bantu edukasi pengirim.',
  ],
];

export function closingMessage(index, type) {
  const client = clients[index % clients.length];
  const city = cities[Math.floor(index / 12) % cities.length];
  const variants = [
    `Pagi, ringkasan pembahasan ${client} untuk cabang ${city} sudah tersedia. Mohon cek bagian penanggung jawab sebelum kita kirim ke tim pelaksana.`,
    `Saya titip catatan serah terima ${client}, ya. Tim ${city} masih menunggu konfirmasi dua butir terakhir; kalau ada koreksi, boleh langsung balas di sini.`,
    `Terima kasih atas masukannya kemarin. Catatan ${client} sudah saya sesuaikan dengan hasil diskusi cabang ${city}. Boleh dibantu pemeriksaan terakhir?`,
    `Sebelum rapat koordinasi berikutnya, mohon tim ${city} meninjau catatan ${client} yang saya kirim. Bagian yang belum disepakati tetap saya tandai untuk dibahas bersama.`,
    `Pembaruan dari ${city}: dokumen pendukung ${client} sudah terkumpul. Saya sedang mencocokkan tindak lanjutnya; mohon kabari kalau masih ada catatan yang terlewat.`,
    `Catatan untuk ${client} sudah dirapikan. Mohon konfirmasi penanggung jawab di ${city} pada hari kerja berikutnya agar serah terima bisa dilanjutkan.`,
    `Saya sudah merangkum keputusan terkait ${client} beserta pekerjaan yang masih terbuka di ${city}. Silakan ditinjau dulu, terutama bagian ketergantungan antar tim.`,
    `Menutup koordinasi hari ini, saya kirim ringkasan ${client} dari tim ${city}. Belum saya teruskan ke pihak lain karena masih menunggu persetujuan koordinator. Terima kasih bantuannya.`,
  ];
  const text = variants[(Math.floor(index / 12) + (index % 12)) % variants.length];
  return type === 'private' ? text.replace('mohon tim', 'boleh bantu tim') : text;
}
