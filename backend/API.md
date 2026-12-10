# Kontrak API KompuDoc

Basis URL: `http://localhost:3000` (produksi: lihat `CORS_ORIGIN` / domain deployment).
Format: JSON UTF-8. Status: ✅ sudah ada · 🔜 direncanakan (kontrak ini jadi acuan frontend dan database).

## Konvensi

- **Autentikasi**: `Authorization: Bearer <token>` (token dari `/api/auth/login` atau `/register`).
- **Role**: `user` (pelanggan), `teknisi`, `admin`. Register selalu membuat `user`; role diubah admin.
- **Error**: `{ "error": "pesan", "fields"?: { "namaField": "pesan" } }` dengan status 400 (validasi), 401 (belum login / token salah), 403 (role tidak cukup), 404, 409 (konflik), 413, 429, 5xx.
- **Paginasi**: `?limit=` (1-100, default 20) dan `?offset=`.
- **Waktu**: ISO 8601 UTC.
- **Batas laju**: melewati batas menghasilkan 429 dengan header `Retry-After` (detik). Lihat `SECURITY.md`.
- **Header keamanan** (CSP, `nosniff`, dll.) dikirim di setiap respons.

## Sistem

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/health` ✅ | publik | `{ok:true}` untuk health check hosting |

## Auth

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/api/auth/register` ✅ | publik | `{email, username, password}` → 201 `{email, username, role, token, expiresAt}` |
| POST | `/api/auth/login` ✅ | publik | `{username, password}` atau `{email, username, password}` → 200 sama seperti register |
| POST | `/api/auth/logout` ✅ | login | Mencabut token saat ini → 204 |
| GET | `/api/auth/me` ✅ | login | `{email, username, role}` |
| PATCH | `/api/users/:email/role` ✅ | admin | `{role}` → `{email, username, role}` |

## Konten DIY (kategori kerusakan & video tutorial)

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/kategori` ✅ | publik | Daftar kategori `{id, slug, nama, deskripsi, jumlahVideo}` |
| GET | `/api/kategori/:id` ✅ | publik | Satu kategori |
| POST | `/api/kategori` ✅ | admin, teknisi | `{nama, deskripsi?}` → 201 (slug dibuat dari nama) |
| PUT | `/api/kategori/:id` ✅ | admin, teknisi | `{nama, deskripsi?}` |
| DELETE | `/api/kategori/:id` ✅ | admin | 204; 409 bila masih memiliki video |
| GET | `/api/video` ✅ | publik | `?kategori=<id>&q=<teks>&device=<key>` → `{items, limit, offset}` |
| GET | `/api/video/:id` ✅ | publik | Satu video |
| POST | `/api/video` ✅ | admin, teknisi | `{kategoriId, judul, url, deskripsi?, device?}` → 201 |
| PUT | `/api/video/:id` ✅ | admin, teknisi | Field sama dengan POST |
| DELETE | `/api/video/:id` ✅ | admin, teknisi | 204 |

`url` wajib `https://` dengan host di `VIDEO_HOSTS`. Video: `{id, kategoriId, kategori, judul, url, deskripsi, device, createdBy, createdAt}`.

## Konsultasi, riwayat, troubleshooting (sudah ada)

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/konsultasi/devices` ✅ | publik | Jenis perangkat |
| GET | `/api/konsultasi/devices/:device/form` ✅ | publik | Pertanyaan formulir |
| POST | `/api/konsultasi` ✅ | login | Buat konsultasi `{device, answers}` |
| GET | `/api/konsultasi/:id` ✅ | login (pemilik) | Detail |
| GET | `/api/riwayat` ✅ | login | `?type=konsultasi\|troubleshooting` |
| GET | `/api/troubleshooting` ✅ | login | `?q=&device=` |

## Tiket konsultasi & live chat ✅ (tugas #8)

Tiket = baris `konsultasi` (dibuat lewat `POST /api/konsultasi`) dengan `teknisi_email`. Status: `open → assigned → closed`.
Chat hanya bisa dikirim saat `assigned`, oleh pemilik dan teknisi yang mengambil tiket. Admin hanya membaca. Tiket orang lain menghasilkan 404.

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/tiket` ✅ | login | `?status=&limit=&offset=`. User: tiket sendiri. Teknisi: tiket `open` + yang ia ambil. Admin: semua |
| POST | `/api/tiket/:id/ambil` ✅ | teknisi | Ambil tiket `open` secara atomik; 409 bila sudah diambil |
| POST | `/api/tiket/:id/tutup` ✅ | pemilik, teknisi pengambil | Tutup tiket |
| GET | `/api/tiket/:id/pesan` ✅ | peserta, admin | `?after=<id pesan>` → `{status, items}` |
| POST | `/api/tiket/:id/pesan` ✅ | peserta | `{teks}` (1-2000 karakter) → 201; disiarkan ke WebSocket |

Pesan: `{id, tiketId, from, role, teks, createdAt}`.

**Lampiran** (screenshot / log error) ✅ — maks 10 per tiket, hanya saat tiket belum ditutup:

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/api/tiket/:id/lampiran?nama=error.log` ✅ | peserta | Body = berkas mentah; `Content-Type`: `image/png`, `image/jpeg`, `image/webp` (maks 2 MB, isi harus cocok) atau `text/plain` (UTF-8, maks 200 KB). Selain itu 415 → 201 `{id, tiketId, nama, tipe, ukuran, createdAt}` |
| GET | `/api/tiket/:id/lampiran` ✅ | peserta, admin | Daftar metadata |
| GET | `/api/lampiran/:id` ✅ | peserta, admin | Unduh berkas (`attachment`). Pakai `fetch` + Authorization lalu blob, bukan `<img src>` |

Lampiran baru juga disiarkan di WebSocket: `{"type":"attachment", ...metadata}`.

**WebSocket** `ws://<host>/ws?tiket=<id>` ✅
1. Setelah terhubung, kirim `{"type":"auth","token":"<token>"}` dalam 5 detik (token tidak ditaruh di URL agar tidak masuk log). Gagal auth atau bukan peserta → ditutup dengan kode 4401; JSON rusak → 4400.
2. Server → klien: `{"type":"ready","status","messages":[...]}` (riwayat), `{"type":"message", ...pesan}`, `{"type":"status","status"}`, `{"type":"error","error"}`.
3. Klien → server: `{"type":"message","teks":"..."}`. Maksimal 10 pesan per 10 detik per koneksi; payload maks 8 KB.
4. Bila `CORS_ORIGIN` bukan `*`, header `Origin` harus sama dengan nilainya.

## Eskalasi servis & suku cadang ✅ (tugas #8)

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/api/servis` ✅ | login (pemilik tiket) | `{tiketId, alamat (10-300), catatan?}` → 201; 409 bila tiket sudah punya servis aktif |
| GET | `/api/servis` ✅ | login | User: milik sendiri. Teknisi/admin: semua. `?status=` |
| PATCH | `/api/servis/:id/status` ✅ | teknisi, admin; pemilik hanya `dibatalkan` | Alur: `diajukan → dijadwalkan → dikerjakan → selesai`; `dibatalkan` dari `diajukan`/`dijadwalkan` |
| GET | `/api/sparepart` ✅ | publik | `?q=` → `{items:[{id,nama,deskripsi,harga,stok}]}` |
| GET | `/api/sparepart/:id` ✅ | publik | Satu spare part |
| POST/PUT/DELETE | `/api/sparepart[/:id]` ✅ | admin | `{nama, deskripsi?, harga, stok}` (bilangan bulat rupiah) |
| POST | `/api/pesanan` ✅ | login | `{items:[{sparepartId, jumlah}]}`. Stok dikurangi atomik dalam satu transaksi; 409 bila ada item kurang (tidak ada pengurangan sebagian). Harga di-snapshot |
| GET | `/api/pesanan` ✅ | login | User: milik sendiri. Admin: semua |

## Skema database

Migrasi ada di `src/migrations/` dan dijalankan otomatis saat start (dicatat di `schema_migrations`).

- ✅ `users(email PK, username, password_*, role, created_at)`, `sessions(token_hash PK, email, expires_at, created_at)`
- ✅ `kategori_kerusakan(id, slug, nama, deskripsi)`, `video_tutorial(id, kategori_id FK, judul, url, deskripsi, device, created_by, created_at)`
- ✅ `konsultasi`, `troubleshooting_log`
- ✅ `konsultasi` + `teknisi_email`, `pesan_konsultasi`, `pesanan_servis`, `spare_parts`, `pesanan_part`, `pesanan_part_item`
- ✅ `lampiran(id, konsultasi_id FK, user_email, nama, tipe, ukuran, data BLOB, created_at)`

Catatan untuk Andriy (database): sesuaikan nama tabel/kolom dengan ERD di timeline (#3) bila berbeda; perubahan dilakukan lewat migrasi baru.
