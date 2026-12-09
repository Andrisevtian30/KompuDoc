# Deployment KompuDoc (tugas #15)

Arsitektur: **frontend statis di Vercel**, **backend (REST + WebSocket) di Render**. WebSocket tidak bisa berjalan di Vercel serverless, dan database SQLite butuh disk persisten, jadi backend dipisah.

```
Browser ──https──> Vercel (HTML/CSS/JS statis)
Browser ──https/wss──> Render (backend Node + ws + SQLite di disk /var/data)
```

## 1. Backend di Render

1. Render → **New → Blueprint** → pilih repo ini. `render.yaml` membuat layanan `kompudoc-api` (plan Starter + disk 1 GB; disk hanya ada di plan berbayar).
2. Isi environment variable yang `sync: false`:
   | Variabel | Nilai |
   |---|---|
   | `CORS_ORIGIN` | Domain frontend, mis. `https://kompudoc.vercel.app` (boleh beberapa, pisahkan koma). Wajib: server menolak start jika kosong/`*` di produksi |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Akun admin pertama (password kuat) |
3. Variabel lain sudah di `render.yaml`: `NODE_ENV=production`, `TRUST_PROXY=1` (wajib di balik proxy Render), `DB_FILE=/var/data/kompudoc.db`.
4. Setelah deploy, cek `https://<layanan>.onrender.com/api/health` → `{"ok":true}`. Setelah admin terbentuk, hapus `ADMIN_PASSWORD` dari dashboard.
5. HTTPS dan sertifikat SSL disediakan otomatis oleh Render (domain kustom: Settings → Custom Domains).

## 2. Frontend di Vercel

1. Vercel → **Add New Project** → import repo ini. Framework preset: **Other**; tanpa build command; output directory: `.` (root). Pengaturan header keamanan ada di `vercel.json`, dan `.vercelignore` mengecualikan folder `backend`.
2. Setiap push ke `main` otomatis dideploy (continuous deployment); PR mendapat preview.
3. Buka `js/config.js` dan samakan `PRODUCTION_API` dengan URL layanan Render. Bila memakai domain kustom selain `*.onrender.com`, tambahkan juga ke `connect-src` di `vercel.json`.
4. Salin domain Vercel ke `CORS_ORIGIN` di Render (langkah 1.2), lalu redeploy backend.

## 3. Uji setelah go-live

- [ ] `GET /api/health` di backend → 200
- [ ] Daftar akun dan login dari domain Vercel (tidak ada error CORS di console)
- [ ] Login admin → ubah role satu akun jadi `teknisi` → buat konsultasi sebagai user, ambil sebagai teknisi, kirim chat (WebSocket `wss://`)
- [ ] Redeploy backend lalu cek data (akun, tiket) masih ada → membuktikan disk persisten bekerja
- [ ] Header keamanan terlihat di respons Vercel dan Render

## Catatan

- Satu instance saja (disk persisten + rate limiter in-memory). Jangan scale ke banyak instance tanpa memindah database dan pembatas laju.
- Backup: SQLite ada di `/var/data/kompudoc.db`; aktifkan Render Disk Snapshots atau salin berkala. Backup otomatis database adalah tugas #11 (Andriy).
- Plan gratis Render tidak punya disk dan tidur saat idle, sehingga data hilang dan chat putus; tidak cocok untuk produksi.
