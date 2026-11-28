# design.md — UI/UX Design Specification
**Project:** Sistem Presensi Satu Arah — Yayasan Majlis Ta'lim Miftahul Khoir (Luar Batang Jakarta)  
**Version:** 3.0 — React Local App, Excel Only, Binary Attendance  
**Design Philosophy:** Minimalist Glassmorphism, Institutional Heritage Identity, High-Speed Thumb Ergonomics

---

## 1. Brand Identity & Official Logo

Desain mengadopsi identitas logo resmi Yayasan Majlis Ta'lim Miftahul Khoir — Luar Batang Jakarta.

### 1.1 Logo Placement
Gunakan logo resmi `logoaja.png`. Jangan membuat logo pengganti, mengubah ejaan, atau mengubah identitas yayasan.

1. **Welcome / Onboarding:** Logo `96px × 96px`, di dalam wadah putih rounded-3xl dengan padding 8px.
2. **Desktop Floating Pill Navbar:** Logo `40px × 40px` di sisi kiri navbar.
3. **Mobile Top Header:** Logo `44px × 44px` di sudut kiri atas, berdampingan dengan nama yayasan dan tombol Panduan.
4. **PDF Letterhead:** Logo sekitar `21mm × 21mm` di dalam kotak putih pada sisi kiri kop laporan.

Nama yang ditampilkan:
- Yayasan Majlis Ta'lim Miftahul Khoir
- Luar Batang Jakarta

Pertahankan ejaan resmi yang tertera pada aset logo jika berbeda dari teks UI.

## 2. Color System & Design Tokens

### 2.1 Institutional Colors
- Background Canvas: `#F2F6F4`, dengan radial mesh gradient lembut dari `#D8F3DC` dan `#B7E4C7`.
- Glass Card Surface: `rgba(255, 255, 255, 0.84)`.
- Glass Blur: `16px`.
- Glass Border: `1px solid rgba(255, 255, 255, 0.85)`.
- Soft Shadow: `0 8px 30px rgba(27, 67, 50, 0.05)`.
- Primary Forest: `#1B4332`.
- Forest Hover: `#2D6A4F`.
- Leaf Green: `#38A11A`.
- Sage: `#D8F3DC`.
- Primary Text: `#111827`.
- Secondary Text: `#4B5563`.
- Divider: `rgba(27, 67, 50, 0.12)`.

### 2.2 Binary Attendance Status
Antarmuka hanya menyediakan dua status.

**Hadir**
- Aktif: background `#1B4332`, teks putih, ikon check.
- Tidak aktif: background `#F3F4F6`, teks `#4B5563`.

**Tidak Hadir**
- Aktif: background `#E11D48`, teks putih, ikon x.
- Tidak aktif: background `#F3F4F6`, teks `#4B5563`.

Gunakan tombol yang mudah disentuh dengan tinggi minimum 40px.

## 3. Typography
- Primary UI Font: Plus Jakarta Sans.
- Data & Counter Font: JetBrains Mono.
- JetBrains Mono digunakan untuk ID/NISN, tanggal sesi, dan angka statistik.
- Pastikan ukuran, kontras, dan jarak teks nyaman dibaca.

## 4. Core UX Architecture

### 4.1 Strict Directory Isolation
Direktori tidak pernah digabung. Jangan membuat tab **Semua** atau daftar gabungan lintas direktori.

Gunakan segmented directory switcher untuk berpindah di antara:
- Direktori Murid.
- Direktori Wali Murid.
- Direktori tambahan yang dibuat pengguna, misalnya Direktori Pengurus atau Direktori Guru.

Setiap direktori memiliki anggota, sesi, judul kegiatan, riwayat, dan statistik sendiri.

Output:
- Excel memiliki sheet terpisah untuk setiap direktori.
- PDF hanya dibuat untuk satu direktori yang dipilih.

### 4.2 Excel-Only Change Control Bar
**PENTING: Tidak ada LocalStorage, SessionStorage, IndexedDB, maupun penyimpanan browser permanen.**

Ganti Draft Control Bar versi lama dengan **Excel Change Control Bar**.

Komponen:
- Indikator **Database Belum Dimuat** ketika belum ada workbook.
- Indikator **Tidak Ada Perubahan** ketika data belum berubah sejak import/export.
- Indikator **Belum Diekspor** ketika ada perubahan di memori.
- Tombol **Import Excel**.
- Tombol **Export Excel**.
- Tombol **Buang Perubahan** dengan modal konfirmasi.

Perilaku:
- Data hasil import dan perubahan hanya berada di memori aplikasi.
- Jangan menampilkan timestamp penyimpanan lokal.
- Jangan menampilkan tombol **Simpan Sementara** atau **Reset Draft**.
- Setelah export berhasil, tampilkan notifikasi bahwa file Excel baru telah diunduh.
- Jangan menyatakan file sumber telah ditimpa atau tersimpan otomatis.
- Sebelum import file lain atau membuang perubahan, tampilkan konfirmasi jika terdapat perubahan belum diekspor.
- Berikan peringatan bahwa refresh atau menutup aplikasi dapat menghilangkan perubahan yang belum diekspor.

## 5. Navigation & Screen Layout

### 5.1 Three Main Menus
1. **Absensi:** Pencatatan status Hadir/Tidak Hadir pada direktori aktif.
2. **Direktori:** Pengelolaan direktori dan anggota.
3. **Laporan & Excel:** Import/export workbook dan pembuatan PDF.

### 5.2 Responsive Navigation
**Desktop (≥ 768px)**
- Floating Pill Navbar di bagian atas tengah layar.
- Saat halaman digulir melewati `scrollY > 55px`, navbar menyusut menjadi kapsul ringkas berisi logo dan ikon.

**Mobile (< 768px)**
- Floating Bottom Navigation.
- Tinggi sekitar `64px`.
- Border radius `24px`.
- Tab aktif menggunakan kapsul hijau sage.
- Semua kontrol utama mudah dijangkau ibu jari.

## 6. Screen Blueprint

### 6.1 Welcome / Onboarding
Tampilkan saat database belum dimuat:
- Logo dan identitas yayasan.
- Penjelasan singkat bahwa Excel adalah database utama.
- Tombol **Import Database Excel**.
- Tombol **Buat Database Baru**.
- Keterangan bahwa perubahan harus diekspor agar menjadi file database terbaru.

Jangan tampilkan data peserta contoh atau dummy.

### 6.2 Tab Absensi
1. **Isolated Session Card:** Judul kegiatan, tanggal sesi, dan nama guru/pengampu.
2. **Directory Switcher:** Pilih satu direktori aktif.
3. **Search & Bulk Action:** Pencarian nama/ID dan tombol **Tandai Semua Hadir**.
4. **Binary Live Counter:** Total Hadir, Tidak Hadir, dan persentase Hadir.
5. **Participant Cards:** Nama, ID/kelas, serta dua tombol segmented **Hadir** dan **Tidak Hadir**.

Hanya peserta direktori aktif yang boleh tampil.

### 6.3 Tab Direktori
- Tampilkan direktori aktif dan daftar anggotanya.
- Sediakan tambah, edit, hapus direktori.
- Sediakan tambah, edit, hapus anggota.
- Sediakan pencarian nama atau ID.
- Tampilkan jumlah anggota.
- Jangan tampilkan gabungan seluruh direktori.
- Hapus anggota/direktori harus menggunakan konfirmasi dan menjaga konsistensi riwayat.

### 6.4 Tab Laporan & Excel
Pisahkan area menjadi:
- Import Database Excel.
- Status file/database aktif.
- Export Database Excel.
- Riwayat/rekap direktori.
- Generator Laporan PDF.

Tampilkan nama file yang diimpor jika tersedia. Jelaskan status perubahan: **Tidak Ada Perubahan** atau **Belum Diekspor**.

### 6.5 PDF Report
- Kop resmi dengan logo.
- Nama yayasan dan lokasi.
- Judul kegiatan, nama guru, tanggal sesi, tanggal cetak.
- Statistik total peserta, Hadir, Tidak Hadir, dan persentase.
- Tabel peserta.
- Area tanda tangan guru/pengampu.
- Tabel multi-halaman tidak boleh terpotong.

## 7. Interaction & Feedback
- Gunakan toast untuk hasil import, export, dan perubahan.
- Gunakan modal konfirmasi untuk tindakan yang berpotensi membuang data.
- Tampilkan loading state ketika file sedang diproses.
- Tampilkan empty state yang jelas ketika direktori atau sesi belum memiliki data.
- Berikan pesan error yang spesifik dan mudah dipahami.
- Semua tombol harus memiliki aksi nyata.
- Hindari animasi berlebihan; gunakan transisi halus dan singkat.
- Jaga konsistensi komponen, spacing, radius, shadow, dan warna.

## 8. Responsive & Accessibility
- Mobile-first.
- Tidak ada konten penting yang terpotong pada layar kecil.
- Tabel dapat digulir horizontal bila diperlukan.
- Tombol memiliki area sentuh yang memadai.
- Gunakan label yang jelas, kontras memadai, dan fokus keyboard.
- Pastikan navigasi desktop dan mobile tidak menutupi konten.

## 9. Design Acceptance Checklist
- [ ] Identitas dan logo resmi digunakan dengan benar.
- [ ] Warna dan tipografi konsisten.
- [ ] Tidak ada tab Semua Direktori.
- [ ] Status hanya Hadir dan Tidak Hadir.
- [ ] Tidak ada elemen LocalStorage atau Simpan Sementara.
- [ ] Change Control Bar menampilkan status database dan export.
- [ ] Onboarding menyediakan Import Excel dan Buat Database Baru.
- [ ] Seluruh tombol memiliki fungsi.
- [ ] Layout responsif di desktop dan mobile.
- [ ] PDF memiliki kop, statistik, tabel, dan area tanda tangan.
