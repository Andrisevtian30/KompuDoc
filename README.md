# KompuDoc

## Tentang Proyek
KompuDoc adalah website untuk konsultasi dan troubleshooting komputer. Pengguna dapat mendaftar dengan email, username, dan password, lalu masuk memakai username dan password.

Proyek ini dibuat menggunakan **HTML**, **CSS**, dan **JavaScript**
## Fitur
- Pendaftaran akun dan login dengan validasi kredensial
- Password akun disimpan sebagai hash di database SQLite lokal
- Tombol visibilitas password
- Penyimpanan data login sederhana menggunakan `sessionStorage`
- Alur konsultasi responsif: pilih jenis bantuan, jenis perangkat, lalu perangkat terdaftar
- Profil, pendaftaran dan pengelolaan perangkat, riwayat konsultasi, dan pencarian solusi
- Perangkat disimpan di penyimpanan lokal browser, terpisah per email akun
- Pratinjau chat teknisi dalam mode demo; pesan hanya tersimpan di browser dan belum dikirim ke teknisi
- Dukungan mode terang dan gelap

## Teknologi yang Digunakan
- HTML5
- CSS3
- JavaScript
- Node.js 22.13 atau lebih baru
- SQLite bawaan Node.js
- `sessionStorage` untuk sesi browser

## Cara Menjalankan
1. Pastikan Node.js versi 22.13 atau lebih baru sudah terpasang.
2. Jalankan backend dari terminal:
   ```bash
   cd backend
   npm start
   ```
   Backend berjalan di `http://localhost:3000`. Data akun disimpan di `backend/data/kompudoc.db`.
3. Buka folder proyek di VS Code, lalu jalankan `index.html` menggunakan extension **Live Server**. Biarkan backend tetap berjalan di terminal.
4. Pilih **Daftar sekarang** untuk membuat akun. Setelah berhasil, aplikasi membuka menu konsultasi.
5. Daftarkan perangkat melalui **Profil → Perangkat saya**, lalu pilih jenis konsultasi untuk memulai alur.

Jalankan tes backend dari folder `backend` dengan `npm test`.

### Konfigurasi backend
Salin `backend/.env.example` ke `backend/.env` lalu isi. `ADMIN_EMAIL` dan `ADMIN_PASSWORD` membuat akun admin pertama saat server start. Admin bisa menjadikan akun lain teknisi lewat `PATCH /api/users/:email/role`. Semua endpoint terautentikasi memakai header `Authorization: Bearer <token>`. Daftar lengkap endpoint ada di `backend/API.md`. Jalankan `npm install` di folder `backend` sekali (dependensi: `ws` untuk live chat WebSocket). Panduan deployment (Vercel + backend di PC lewat Tailscale Funnel) ada di `DEPLOY.md`; untuk produksi baca juga `backend/SECURITY.md` (`NODE_ENV=production`, `CORS_ORIGIN`, `TRUST_PROXY=1`).

## Struktur Proyek
```text
KompuDoc/
├── index.html             # Login (dari Figma)
├── home.html
├── konsultasi.html          # Menu utama konsultasi (dari Figma)
├── pilih-perangkat.html     # Pilih perangkat konsultasi (dari Figma)
├── pilih-model.html         # Pilih hape/laptop/komputer (dari Figma)
├── mencari-teknisi.html     # (dari Figma)
├── chat-teknisi.html        # (dari Figma) pratinjau lokal, belum terhubung ke layanan chat
├── akun.html                # (dari Figma) Profil, Perangkat saya, Daftarkan perangkat
├── riwayat.html
├── bantuan.html
├── assets/                # semua ikon & aset SVG hasil ekspor Figma
|    ├── menu-konsultasi/
|    ├── pilih-perangkat/
|    ├── alur/               # Langkah 3, Mencari teknisi, Chat
|    ├── akun/               # Profil, Perangkat saya, Daftarkan perangkat
|    └── login/
├── backend/
|    ├── src/
|    └── test/
├── css/
|    ├── style.css
|    ├── konsultasi.css
|    ├── kd-figma.css         # halaman lanjutan dari Figma (login, langkah 3, chat, akun)
|    ├── kd-pages.css         # riwayat & bantuan
|    └── auth.css
└── js/
     ├── login.js
     ├── home.js
     ├── kd-state.js
     ├── kd-frame.js
     ├── konsultasi.js
     ├── pilih-perangkat.js
     ├── pilih-model.js
     ├── akun.js
     ├── mencari-teknisi.js
     ├── chat-teknisi.js
     ├── riwayat.js
     └── bantuan.js
```