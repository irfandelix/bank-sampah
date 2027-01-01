# Catatan Rilis — Bank Sampah DLH Sragen

Semua perubahan penting pada aplikasi web **Bank Sampah DLH Sragen** (`https://banksampahsragen.vercel.app`) dicatat di sini dalam format sederhana.

## v1.0.0 — 1 Januari 2027 (Rilis Siap Verifikasi)

### Fitur Utama
- **Login 2 jalur & keamanan sesi:** tab **Nasabah** (Nomor Rekening) dan **Pengurus** (Username), tombol tampil/sembunyikan password, wajib ganti password saat login pertama, dan sesi singkat otomatis.
- **Portal Nasabah:** kartu saldo putih dengan 3 tombol cepat (**Riwayat**, **Tarik**, **Struk**), layanan cepat, grafik pertumbuhan bulanan (`kg` dan `Rp`), rincian saldo per unit (jika menabung di lebih dari 1 unit), **QR Code nomor rekening**, serta cetak struk / rekening koran PDF A4 (1 bulan atau 1 minggu patokan Jumat).
- **Portal Petugas Timbang:** input setoran berat `kg` desimal, tombol **Scan QR** kamera (dengan fallback pencarian manual), penguncian harga otomatis saat transaksi disimpan, dan tombol **Kirim Struk WA**.
- **Panel Bendahara (DLH & Unit):**
  - Ringkasan saldo, berat terkumpul, kas pengelola, pencarian & filter tanggal transaksi, serta **Peringkat Setoran Bulanan (Top 10 kg)** khusus bendahara.
  - Tarik tunai penuh ke `Rp 0` lewat 2 jalur (pengajuan nasabah atau langsung di pos) dengan modal konfirmasi ganda.
  - Kelola **Harga Jumat & Kategori** fleksibel (CRUD penuh, grafik carry-forward bulanan, dan banner **Bagikan Harga ke WhatsApp** tanpa teks terima bersih).
  - **Rekap & Cetak PDF A4**, **Export CSV** pemisah titik koma (`;`) untuk Excel Indonesia, dan pengaturan **Ganti Logo Profil Unit**.
  - **Katalog Pengepul** (nama, alamat, kontak WhatsApp, dan harga beli masing-masing sampah per kg).
  - **Import Massal Nasabah (Excel `.xlsx`)** dengan validasi ketat 3 kolom (`nama`, `no_hp`, `unit_daftar`), penggabungan otomatis nasabah lintas unit, dan fitur **Reset PW** 1 klik.
  - **Jurnal Koreksi & Audit Log** permanen (otomatis tercatat, tidak bisa dihapus, dilengkapi pencarian, filter tanggal, dan pagination 15 baris).
- **Multi-Unit (Induk → Unit):** format nomor rekening `17XXYYYY` tanpa tanda hubung (`17010001` DLH Pusat, `17020001` Unit 2, dst.), data terisolasi per unit, dan tarik tunai gabungan mereset saldo total beserta rincian per unit ke `Rp 0`.

### Tampilan, PWA & Notifikasi
- Tema **Fresh Leaf** (hijau zaitun + putih bersih) untuk HP & desktop, termasuk `MonthPicker` bahasa Indonesia dan `ThemedSelect` kustom.
- Favicon & ikon PWA terkunci ke logo utama **Bank Sampah DLH Sragen** (`public/logo-dlh.jpg` & `src/app/favicon.ico`).
- **PWA** (`manifest.webmanifest` + `sw.js`) dapat dipasang di layar utama Android & iPhone.
- **Notifikasi Push (FCM):** setoran baru, pengajuan tarik tunai, dan persetujuan/penolakan dikirim hanya ke akun terkait, dengan pelepasan token otomatis saat logout.

### Dokumentasi & Kualitas
- Presentasi verifikator 22 slide berbahasa awam: `Presentasi-Bank-Sampah-DLH-Sragen.pptx`.
- Pemeriksaan akhir: `eslint` **0 error**, `npm run build` lulus (**19/19 route**).

### Rencana Lanjutan (Setelah Diskusi Verifikator)
- Opsi konfirmasi ulang password bendahara saat menyetujui pencairan (bila dibutuhkan).
- Statistik dampak lingkungan (bila sudah ada rumus/acuan resmi DLH Sragen).
- Finalisasi daftar kategori dan harga sesuai keputusan terbaru DLH.
