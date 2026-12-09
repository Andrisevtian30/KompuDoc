# Deployment KompuDoc (tugas #15)

Arsitektur: **frontend statis di Vercel**, **backend (REST + WebSocket + SQLite) di PC pengembang**, dipublikasikan lewat **Tailscale Funnel** (HTTPS/WSS gratis, tanpa port-forward dan tanpa domain).

```
Browser ──https──> Vercel (HTML/CSS/JS statis)
Browser ──https/wss──> Tailscale Funnel ──> 127.0.0.1:3700 (systemd: kompudoc.service)
                                              └─ SQLite di /mnt/ssd/kompudoc/data
```

Vercel serverless tidak bisa menjalankan WebSocket maupun menyimpan file SQLite, jadi backend dipisah. Tersedia opsi hosting gratis lain (mis. VM Oracle Always Free) bila PC tidak bisa menyala terus; kode backend sama, hanya cara menjalankannya yang berbeda.

## 1. Backend di PC (sekali pasang)

```bash
git clone https://github.com/Andrisevtian30/KompuDoc && cd KompuDoc
CORS_ORIGIN=https://<domain-vercel> bash deploy/install.sh
```

`deploy/install.sh` membuat salinan produksi di `/mnt/ssd/kompudoc/app`, folder data/backup, file rahasia `~/.config/kompudoc/backend.env` (termasuk `ADMIN_PASSWORD` acak), dan mengaktifkan layanan systemd **user** `kompudoc.service` (restart otomatis, sandbox, jalan walau tidak login karena linger) serta timer backup harian 03:30 (`kompudoc-backup.timer`, 14 salinan terakhir di `/mnt/ssd/kompudoc/backups`).

Periksa: `systemctl --user status kompudoc` dan `curl http://127.0.0.1:3700/api/health` → `{"ok":true}`.
Ubah konfigurasi di `~/.config/kompudoc/backend.env` lalu `systemctl --user restart kompudoc`. Login admin: username `admin`, email dan password dari file itu.

## 2. Publikasi lewat Tailscale Funnel

1. Sekali saja: aktifkan Funnel untuk mesin ini di tautan yang ditampilkan `tailscale funnel` (admin console Tailscale).
2. `tailscale funnel --bg 3700` — tetap aktif setelah reboot. Cek dengan `tailscale funnel status`.
3. URL publik: `https://<nama-mesin>.<tailnet>.ts.net`. Salin ke `PRODUCTION_API` di `js/config.js` (bila berbeda) dan pastikan `connect-src` di `vercel.json` mencakupnya.
4. Setelah URL jadi, uji `https://<url>/api/health` dari jaringan lain (mis. data seluler).

`TRUST_PROXY=1` sudah diset karena Funnel meneruskan IP klien lewat `X-Forwarded-For`; tanpa itu semua pengunjung dianggap satu IP oleh pembatas laju.

## 3. Frontend di Vercel

1. Vercel → **Add New Project** → import repo → preset **Other**, tanpa build command, output directory `.`. Header keamanan ada di `vercel.json`; `.vercelignore` mengecualikan `backend/`.
2. Setiap push ke `main` otomatis dideploy; PR mendapat preview. HTTPS/SSL otomatis dari Vercel.
3. Salin domain Vercel ke `CORS_ORIGIN` di `~/.config/kompudoc/backend.env` lalu `systemctl --user restart kompudoc`.

## 4. Operasional

- Perbarui backend: `bash /mnt/ssd/kompudoc/app/deploy/update.sh` (tarik kode, `npm ci`, restart, cek kesehatan).
- Log: `journalctl --user -u kompudoc -f`.
- Backup manual: `systemctl --user start kompudoc-backup`. Pulihkan dengan menghentikan layanan dan menyalin salinan ke `kompudoc.db`. Backup ada di disk yang sama; salin berkala ke tempat lain.
- Setelah akun admin berfungsi, ganti `ADMIN_PASSWORD` atau hapus baris itu dari `backend.env`.

## 5. Uji setelah go-live

- [ ] `https://<url>/api/health` → 200 dari jaringan lain
- [ ] Daftar akun dan login dari domain Vercel (tidak ada error CORS)
- [ ] Login admin → jadikan satu akun teknisi → buat konsultasi sebagai user, ambil sebagai teknisi, kirim chat lewat `wss://`
- [ ] `sudo reboot` (atau restart layanan) lalu cek data masih ada
- [ ] Header keamanan terlihat di respons Vercel dan backend

## Batasan

- Situs hanya hidup selama PC menyala, terhubung internet, dan tidak hang. Jangan dimatikan atau di-suspend saat penilaian.
- Satu instance saja (SQLite + pembatas laju in-memory).
- Funnel membatasi bandwidth dan bukan untuk trafik besar; cukup untuk demo/penilaian.
