# PundakProdi

Sistem Layanan & Operasional Program Studi dalam bentuk prototipe frontend single-page.

## Struktur

- `index.html` - entry aplikasi, markup, styling, data demo, dan logika JavaScript.
- `.vscode/tasks.json` - task VS Code untuk menjalankan server lokal.

## Menjalankan Lokal

1. Buka folder proyek di VS Code.
2. Tekan `Ctrl+Shift+B` untuk menjalankan task **PundakProdi: Run Local Server**.
3. Buka `http://127.0.0.1:5500/` di browser.

Task menggunakan `npx serve -s` dan memerlukan Node.js. Mode `-s` memastikan direct URL/refresh tetap dimuat sebagai aplikasi SPA. Jika `npx` diblokir ExecutionPolicy PowerShell, jalankan terminal CMD atau gunakan ekstensi **Live Server** dari VS Code.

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
- `/pengaturan`

Root `/` dialihkan ke `/dashboard`. Route tidak dikenal juga dialihkan ke `/dashboard`.

## Pemeriksaan Browser

1. Tekan `F12` atau `Ctrl+Shift+I`.
2. Pilih tab **Console** untuk memeriksa pesan error JavaScript/CDN.
3. Pilih tab **Network** dan aktifkan **Disable cache** untuk memastikan Tailwind, Google Fonts, dan Lucide berhasil dimuat.
4. Uji menu, modal, import/template Excel, filter, animasi perpindahan halaman, dan tampilan desktop/mobile.

Jangan ubah alur workflow yang ada tanpa verifikasi pada role Kaprodi dan Staf Prodi.
