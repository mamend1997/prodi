# PundakProdi

Sistem Layanan & Operasional Program Studi berbasis Node.js, Express, dan SQLite.

## Struktur

- `index.html` - entry aplikasi, markup, styling, data UI, dan logika JavaScript.
- `server.js` - server Express, API akun, dan koneksi SQLite.
- `data/pundakprodi.db` - database lokal yang dibuat otomatis.
- `railway.json` - konfigurasi deploy Railway.
- `.env.example` - contoh lokasi database untuk volume `/data`.
- `.vscode/tasks.json` - task VS Code untuk menjalankan server lokal.

## Menjalankan Lokal

1. Buka folder proyek di VS Code.
2. Tekan `Ctrl+Shift+B` untuk menjalankan task **PundakProdi: Run Local Server**.
3. Buka `http://127.0.0.1:5500/` di browser.

Untuk mode lokal jalankan `npm start`. Server akan membuka port yang ditentukan oleh `PORT` (default `5500`) dan memastikan database tersedia.

## Database SQLite dan Railway

Secara lokal database dibuat di `data/pundakprodi.db`. Pada Railway:

1. Tambahkan Volume dan mount pada `/data`.
2. Tambahkan variabel:
   - `SQLITE_DIR=/data`
   - `SQLITE_PATH=/data/pundakprodi.db`
3. Deploy aplikasi. Server membuat tabel dan membersihkan fixture demo versi lama satu kali. Akun bootstrap hanya dibuat saat database benar-benar baru.

Fitur **Analisis Judul** mendukung Gemini dan endpoint OpenAI-compatible. Jika `VPS_AI_KEY` diisi, aplikasi menggunakan provider VPS AI dengan default `VPS_AI_BASE_URL=https://my.hostingmurah.co.id/api/v1` dan `VPS_AI_MODEL=sonnet-5`; konfigurasi VPS AI akan diprioritaskan daripada Gemini. VPS AI menganalisis kelompok maksimal 6 mahasiswa serta pasangan antar-kelompok agar hasil tidak terpotong; satu analisis dapat memakai beberapa panggilan dan kredit, dengan batas 12 panggilan. Jika `VPS_AI_KEY` kosong, aplikasi menggunakan Gemini `gemini-3.8-flash` dan `GEMINI_API_KEY`. Atur variabel yang dipakai melalui `.env` lokal atau tab Variables di Railway. Jangan menaruh token/API key di kode frontend atau membagikannya.

Sesi aplikasi disimpan di `sessionStorage` browser dan divalidasi ulang dari status akun SQLite saat refresh. Logout mengubah status sesi database dan menghapus sesi browser.

Variabel Railway `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dipakai untuk sinkronisasi akun Operator/Staf saat server mulai. Jika variabel belum ada, gunakan username `operator` dan password `123456`.

Pada database yang benar-benar baru, akun bootstrap awal:

- Kaprodi: `kaprodi` / `123456`
- Operator: `operator` / `123456`

Password disimpan sebagai bcrypt hash. Data akun CRUD menggunakan tabel SQLite `accounts`.

Data mahasiswa, dosen, instansi, workflow, survei, dan log aktivitas tidak diisi dengan data contoh. Record lama yang memiliki ID fixture demo dibersihkan satu kali saat migrasi.

## Kotak Sampah

Data akun nonaktif, dosen, instansi PPL, respons survei, dan pengajuan KKN/Sempro/Sidang Akhir yang dihapus disimpan di tab **Pengaturan > Kotak Sampah**. Data dapat dipulihkan atau dihapus permanen. Pemulihan akun meminta kata sandi baru. Kotak Sampah tersimpan pada `app_state` SQLite, sehingga gunakan volume persisten Railway agar isinya bertahan setelah redeploy.

## API Utama

- `GET /api/health`
- `POST /api/auth/login`
- `GET /api/accounts`
- `POST /api/accounts`
- `PUT /api/accounts/:id`
- `PATCH /api/accounts/:id/status`
- `PUT /api/accounts/:id/password`
- `DELETE /api/accounts/:id`

## Route Halaman

- `/dashboard`
- `/ppl`
- `/kkn`
- `/uji-komprehensif`
- `/pengajuan-judul`
- `/sempro`
- `/sidang-akhir`
- `/persuratan`
- `/laporan`
- `/data-mahasiswa`
- `/data-dosen`
- `/pengaturan`

## Identitas dan Data Dosen

- Identitas Kampus dan Identitas Prodi tersimpan pada tabel SQLite `campus_identity` dan `prodi_identity`.
- Logo Prodi disimpan sebagai Data URL pada SQLite dan dipasang otomatis sebagai favicon aplikasi.
- Data Dosen tersimpan pada tabel SQLite `lecturers` dengan kode status AA–TW.
- Data Mahasiswa tersimpan pada tabel SQLite `mahasiswa` dengan status dropdown termasuk Aktif, Lulus, Mutasi, Wafat, dan opsi status lain.
- Halaman Data Mahasiswa tidak memiliki panel filter kategori; tabel hanya menampilkan checkbox, nomor urut, nama, NIM, status, dan aksi.
- Import CSV/XLS/XLSX menggunakan library SheetJS yang dimuat dari CDN; template Excel dapat diunduh langsung dari modal Import.

## Dosen Pembimbing Akademik

- Form admin dan portal Pengajuan Judul memilih DPA dari Data Dosen. Pencarian mulai setelah tiga karakter dan hanya menerima dosen aktif dengan nama serta NIDN.

Root `/` dialihkan ke `/dashboard`. Route tidak dikenal juga dialihkan ke `/dashboard`.

## Pemeriksaan Browser

1. Tekan `F12` atau `Ctrl+Shift+I`.
2. Pilih tab **Console** untuk memeriksa pesan error JavaScript/CDN.
3. Pilih tab **Network** dan aktifkan **Disable cache** untuk memastikan Tailwind, Google Fonts, dan Lucide berhasil dimuat.
4. Uji menu, modal, import/template Excel, filter, animasi perpindahan halaman, dan tampilan desktop/mobile.

Jangan ubah alur workflow yang ada tanpa verifikasi pada role Kaprodi dan Staf Prodi.
