# OSIS LIMATA — Panduan Pasang

Ada 2 file: **Code.gs** (server di Google Sheet) dan **index.html** (aplikasinya, untuk GitHub Pages).

## A. Siapkan Google Sheet (±10 menit, cukup sekali)
1. Buka Google Drive → **Baru → Google Spreadsheet**, beri nama *Data OSIS SMPN 5*.
2. Menu **Ekstensi → Apps Script**. Hapus isi editor, tempel seluruh isi **Code.gs**, lalu klik **Simpan**.
3. Pilih fungsi **setup** di toolbar → klik **Jalankan** → izinkan akses (Advanced → Go to … → Allow).
   Sheet `siswa`, `kelas`, `pelanggaran`, `terlambat`, `prestasi`, `pengurus`, `proker`, dan `config` akan dibuat, juga folder Drive *Foto Prestasi OSIS*.
4. Klik **Terapkan (Deploy) → Deployment baru** → jenis **Aplikasi web**:
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
5. Salin **URL aplikasi web** (berakhiran `/exec`).

PIN awal: **pembina 123456**, **pengurus 1111**. Segera ganti di menu **Data → Pengaturan → Ganti PIN**.

## B. Pasang di GitHub
1. Buka **index.html**, cari baris `const API_URL = "";` lalu tempel URL tadi di antara tanda kutip.
   (Dengan begitu pengurus tidak perlu mengetik alamat server.)
2. Simpan perubahan index.html di repo ini (tombol pensil → Commit changes).
   Alamat aplikasi: `https://teachdev-sylvya.github.io/OSIS/`

## C. Mulai pakai
1. Masuk dengan PIN pembina → menu **Data** → pilih sekaligus file *Daftar Siswa Semua Kelas* dan *Rekap Guru & Wali Kelas* → Simpan.
2. Lengkapi nomor WA wali kelas di tabel **Kelas & wali kelas**.
3. Isi nama pembina, NIP, kepala sekolah, dan alamat kop di **Pengaturan**.
4. Menu **Proker → Pengurus OSIS**: masukkan ketua, wakil, sekretaris, bendahara, dan koordinator sekbid.
5. Bagikan link dan PIN pengurus ke pengurus OSIS.

Agenda tahunan (MPLS s.d. Pesantren Kilat) beserta RAB-nya otomatis terisi saat pembina pertama kali masuk.

## Catatan
- Kalau **Code.gs** diubah lagi, pilih **Deploy → Kelola deployment → Edit → Versi baru** supaya URL tetap sama.
- Catatan yang dihapus bisa dipulihkan dari **Data → Data terhapus**.
- Kalau sinyal hilang, catatan tetap tersimpan di HP dan terkirim otomatis begitu online lagi.
