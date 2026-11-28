# Sistem Presensi Satu Arah — Yayasan Majlis Ta'lim Miftahul Khoir

Aplikasi presensi mandiri berbasis web lokal (*client-side only*) untuk Yayasan Majlis Ta'lim Miftahul Khoir, Luar Batang Jakarta.

---

## 1. Arsitektur & Prinsip Utama
- **Excel Single Source of Truth:** Dokumen Microsoft Excel (`.xlsx`) merupakan satu-satunya database permanen. Tidak ada database server, tidak ada REST API, dan **tidak menggunakan LocalStorage, SessionStorage, maupun IndexedDB**.
- **Memory-Only State:** Selama aplikasi dibuka, data berada dalam state React di memori RAM browser.
- **Change Control & Proteksi Data:** Aplikasi menampilkan indikator jelas status perubahan (`Tidak Ada Perubahan` / `Belum Diekspor`), modal konfirmasi sebelum membuang perubahan, serta proteksi `beforeunload` jika tab/browser tidak sengaja ditutup.
- **Roundtrip Excel Compatibility:** Seluruh file Excel yang diekspor dari aplikasi memuat seluruh direktori, riwayat kehadiran setiap sesi, metadata kegiatan, dan sheet `_Rekap`. File hasil ekspor dijamin dapat diimpor kembali pada acara berikutnya tanpa kehilangan data apapun.
- **Preservasi ID / NISN:** Seluruh nomor identitas diperlakukan sebagai teks (`string`) sehingga angka nol di depan (misal: `0012345678`) tidak hilang.
- **Binary Attendance Status:** Status kehadiran murni biner: **Hadir** (aktif: `#1B4332`) dan **Tidak Hadir** (aktif: `#E11D48`). Status awal seluruh peserta pada sesi baru secara otomatis adalah Hadir.

---

## 2. Fitur Utama
1. **Onboarding / Welcome Screen:**
   - Impor Database Excel yang sudah ada
   - Buat Database Baru dengan template direktori bawaan (*Direktori Murid* dan *Direktori Wali Murid*)
2. **Dashboard & Absensi:**
   - Pemilihan direktori aktif (isolasi penuh per direktori, tanpa tab gabungan)
   - Manajemen sesi kegiatan (tanggal, judul kegiatan, guru/pengampu)
   - Pencarian cepat peserta berdasarkan nama, ID, atau kelas
   - Tombol **Tandai Semua Hadir** (*one-click bulk action*)
   - Toggle segmented Hadir / Tidak Hadir berkecepatan tinggi
   - Penghitung statistik langsung (*Total*, *Hadir*, *Tidak Hadir*, *% Kehadiran*)
3. **Manajemen Direktori & Anggota:**
   - Tambah, ubah nama, dan hapus direktori terpisah
   - Tambah, edit, dan hapus anggota per direktori
   - Isolasi ketat: Data dan sesi antar-direktori tidak pernah tercampur
4. **Laporan & Ekspor Excel:**
   - Ekspor workbook `.xlsx` baru dengan format multi-sheet
   - Sheet rekapitulasi kehadiran otomatis
5. **Cetak Dokumen Laporan PDF Resmi:**
   - Kop surat resmi Yayasan Majlis Ta'lim Miftahul Khoir Luar Batang Jakarta
   - Logo resmi
   - Pilihan cakupan: Sesi Tertentu atau Rekap Keseluruhan
   - Statistik kehadiran dan tabel peserta lengkap
   - Area tanda tangan guru / pengampu yang siap dicetak

---

## 3. Menjalankan Aplikasi Secara Lokal

### Prasyarat
- Node.js (v18+)
- npm (v9+)

### Langkah Instalasi & Menjalankan:
1. Buka terminal pada direktori project:
   ```bash
   cd "d:\sistem kehadiran penutupan majlis"
   ```
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembang lokal (Vite):
   ```bash
   npm run dev
   ```
4. Buka tautan di browser:
   ```
   http://localhost:3000
   ```

### Membuat Versi Produksi:
```bash
npm run build
npm run preview
```
