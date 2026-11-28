# Product Requirements Document (PRD)
**Nama Produk:** Sistem Presensi Satu Arah  
**Organisasi:** Yayasan Majlis Ta'lim Miftahul Khoir — Luar Batang Jakarta  
**Versi:** 3.0 — React + Vite, Excel Only  
**Target Pengguna:** Guru / tenaga pendidik  
**Arsitektur:** React Client-Side, berjalan secara lokal, tanpa backend aplikasi dan tanpa database server

---

## 1. Ringkasan Produk

Aplikasi presensi satu arah yang hanya dioperasikan oleh guru/pengampu ketika kegiatan majelis berlangsung. Murid dan wali murid tidak membutuhkan akun.

Microsoft Excel (`.xlsx`) menjadi satu-satunya sumber data permanen (*Single Source of Truth*). Guru mengimpor file Excel, mengelola direktori dan absensi, lalu mengekspor workbook baru yang memuat seluruh perubahan serta riwayat.

Aplikasi digunakan secara lokal dan tidak membutuhkan hosting, login online, sinkronisasi multi-user, maupun database SQL.

## 2. Tujuan dan Batasan

### Tujuan
- Mempercepat pencatatan kehadiran.
- Memisahkan data setiap direktori.
- Menjaga riwayat absensi dalam file Excel.
- Menghasilkan laporan Excel dan PDF yang siap digunakan.

### Di luar ruang lingkup
- Aplikasi online atau multi-user.
- Akun murid dan wali murid.
- Sinkronisasi antarperangkat.
- Backend Express/API.
- Database SQL/NoSQL.
- Penyimpanan permanen di browser.

## 3. Teknologi dan Arsitektur

### Frontend
- React JS.
- Vite.
- JavaScript JSX.
- CSS.
- Lucide Icons.

### Pemrosesan dokumen
- SheetJS (`xlsx`) untuk membaca dan menulis Excel.
- jsPDF dan jspdf-autotable untuk membuat PDF.

### Ketentuan arsitektur
- Semua data Excel diproses di browser.
- Tidak membuat backend Node.js/Express.
- Node.js dan npm hanya digunakan sebagai alat pengembangan untuk menjalankan Vite, memasang dependensi, dan membuat build.
- Tidak menggunakan LocalStorage, SessionStorage, IndexedDB, maupun database server.
- Data hasil impor dan perubahan hanya berada di memori aplikasi selama aplikasi berjalan.
- Hasil export diunduh sebagai file baru; file sumber tidak ditimpa.
- Aplikasi dikembangkan dan dijalankan melalui lingkungan lokal. Jangan mengasumsikan hasil build dapat dibuka langsung melalui `file://`; sediakan instruksi menjalankan aplikasi lokal melalui Vite.

## 4. Alur Kerja

1. Pengguna membuka aplikasi lokal.
2. Jika belum ada data, tampilkan onboarding: **Buat Database Baru** atau **Import Database Excel**.
3. Pengguna memilih file `.xlsx`.
4. Aplikasi memvalidasi dan membaca workbook.
5. Pengguna mengelola direktori, anggota, sesi, dan status kehadiran.
6. Perubahan berada sementara di memori aplikasi.
7. Pengguna memilih **Export Excel** untuk mengunduh workbook terbaru.
8. File hasil export menjadi database yang diimpor kembali pada acara berikutnya.

Tampilkan peringatan yang jelas ketika ada perubahan belum diekspor. Refresh atau menutup aplikasi sebelum export dapat menghilangkan perubahan tersebut.

## 5. Direktori dan Data Peserta

### Direktori
Direktori bawaan:
- Direktori Murid.
- Direktori Wali Murid.

Pengguna dapat menambah direktori terpisah, misalnya Direktori Pengurus atau Direktori Guru.

Aturan:
- Tidak boleh ada tab **Semua Direktori**.
- Setiap direktori memiliki anggota, judul kegiatan, sesi/tanggal, riwayat, dan statistik sendiri.
- Data antar-direktori tidak boleh tercampur.
- Export Excel menghasilkan sheet terpisah untuk setiap direktori.
- PDF harus dibuat untuk satu direktori yang dipilih.

### Data anggota
Setiap anggota memiliki:
- ID/NISN (disimpan sebagai string).
- Nama lengkap.
- Kelas/keterangan.

Fitur:
- Tambah anggota.
- Edit anggota.
- Hapus anggota dengan konfirmasi.
- Cari berdasarkan nama atau ID.

## 6. Fitur Absensi

- Pilih direktori aktif.
- Buat sesi/tanggal baru.
- Isi judul kegiatan.
- Isi nama guru/pengampu.
- Tampilkan anggota dari direktori aktif saja.
- Cari anggota berdasarkan nama atau ID.
- Sediakan tombol **Tandai Semua Hadir**.
- Status hanya **Hadir** dan **Tidak Hadir**.
- Status awal peserta pada sesi baru adalah **Hadir**.
- Status dapat diubah per peserta.
- Statistik Hadir, Tidak Hadir, dan persentase kehadiran diperbarui secara langsung.
- Sesi lama dapat dibuka kembali.
- Setiap sesi terhubung hanya dengan direktori tempat sesi dibuat.

## 7. Pengelolaan Excel

### Import
- Menerima file `.xlsx`.
- Membaca data anggota, direktori, dan seluruh riwayat sesi.
- Memvalidasi struktur sheet, header, dan tipe data.
- Menampilkan pesan kesalahan yang mudah dipahami jika format tidak valid.
- Mendukung file hasil export aplikasi untuk diimpor kembali.
- Tidak membuat data peserta palsu.
- Menyediakan pembuatan database kosong jika pengguna belum memiliki file.

### Perubahan sementara
- Simpan perubahan hanya dalam state/memori React.
- Tampilkan indikator **Belum Diekspor** jika ada perubahan.
- Sediakan aksi **Buang Perubahan** dengan konfirmasi.
- Jangan menampilkan tombol Simpan Sementara.
- Jangan mengklaim data tersimpan permanen sebelum export berhasil.

### Export
- Menghasilkan file `.xlsx` baru.
- Tidak menimpa file sumber.
- Memuat semua direktori, anggota, sesi, dan riwayat absensi.
- Membuat sheet terpisah untuk setiap direktori.
- Membuat sheet rekap dengan jumlah Hadir, Tidak Hadir, dan persentase.
- Menjamin file hasil export dapat diimpor kembali tanpa kehilangan riwayat.
- Gunakan nama file yang jelas dan menyertakan tanggal export.

## 8. Laporan PDF

Pengguna memilih satu direktori dan salah satu cakupan:
- Laporan sesi tertentu.
- Rekap keseluruhan direktori.

Isi PDF:
- Logo dan kop resmi yayasan.
- Nama yayasan dan lokasi.
- Judul kegiatan.
- Nama guru/pengampu.
- Tanggal sesi dan tanggal cetak.
- Total peserta.
- Jumlah Hadir dan Tidak Hadir.
- Persentase kehadiran.
- Tabel peserta, ID, dan status.
- Area tanda tangan guru/pengampu.

Pastikan tabel multi-halaman tidak terpotong dan hasil cetak tetap terbaca.

## 9. Aturan Data dan Keamanan

- ID/NISN harus diperlakukan sebagai string agar angka nol di depan tidak hilang.
- Gunakan format tanggal yang konsisten.
- Hindari duplikasi anggota saat import.
- Pertahankan riwayat sesi lama.
- Jangan menghapus atau mengubah file sumber.
- Jangan menampilkan data contoh sebagai data asli.
- Jika format Excel tidak sesuai, jelaskan masalahnya dan jangan memuat data secara diam-diam.
- Beri peringatan sebelum pengguna mengimpor file lain, mereset data, atau meninggalkan aplikasi ketika masih ada perubahan yang belum diekspor.

## 10. Kriteria Penerimaan

1. Project React + Vite dapat dijalankan secara lokal mengikuti README.
2. Tidak ada backend aplikasi atau database server.
3. Tidak menggunakan LocalStorage, SessionStorage, atau IndexedDB.
4. Import Excel membaca direktori, anggota, dan riwayat dengan benar.
5. CRUD direktori dan anggota berfungsi.
6. Data antar-direktori tidak tercampur.
7. Status absensi hanya Hadir dan Tidak Hadir.
8. Statistik diperbarui ketika status berubah.
9. Export menghasilkan workbook baru yang dapat diimpor kembali.
10. PDF memuat kop, statistik, tabel, dan area tanda tangan.
11. Peringatan perubahan belum diekspor berfungsi.
12. Tidak ada data dummy yang dianggap data asli.
13. Semua tombol dan navigasi berfungsi.
14. Tampilan responsif untuk desktop dan mobile.

## 11. Tahapan Implementasi

1. Setup React + Vite, struktur folder, dan layout.
2. Implementasi onboarding, model data, import, dan validasi Excel.
3. Implementasi direktori dan CRUD anggota.
4. Implementasi sesi absensi dan statistik.
5. Implementasi export Excel dan uji import ulang.
6. Implementasi laporan PDF.
7. Uji alur lengkap, responsivitas, dan perlindungan perubahan belum diekspor.

Jangan menambahkan fitur di luar ruang lingkup MVP tanpa persetujuan pengguna.
