# Kontrak API KompuDoc

Basis URL: `http://localhost:3000` (produksi: lihat `CORS_ORIGIN` / domain deployment).
Format: JSON UTF-8. Status: ✅ sudah ada · 🔜 direncanakan (kontrak ini jadi acuan frontend dan database).

## Konvensi

- **Autentikasi**: `Authorization: Bearer <token>` (token dari `/api/auth/login` atau `/register`).
- **Role**: `user` (pelanggan), `teknisi`, `admin`. Register selalu membuat `user`; role diubah admin.
- **Error**: `{ "error": "pesan", "fields"?: { "namaField": "pesan" } }` dengan status 400 (validasi), 401 (belum login / token salah), 403 (role tidak cukup), 404, 409 (konflik), 413, 429, 5xx.
- **Paginasi**: `?limit=` (1-100, default 20) dan `?offset=`.
- **Waktu**: ISO 8601 UTC.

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

## Tiket konsultasi & live chat 🔜 (tugas #8)

Tiket = baris `konsultasi` yang diperluas dengan `teknisi_email` dan status `open → assigned → closed`.

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/tiket` 🔜 | login | User: tiket sendiri. Teknisi/admin: antrean (`?status=`) |
| POST | `/api/tiket/:id/ambil` 🔜 | teknisi | Ambil tiket `open` |
| POST | `/api/tiket/:id/tutup` 🔜 | teknisi, pemilik | Tutup tiket |
| GET | `/api/tiket/:id/pesan` 🔜 | peserta tiket | Riwayat chat `?after=<id>` |
| POST | `/api/tiket/:id/pesan` 🔜 | peserta tiket | `{teks}` (fallback bila WebSocket tidak tersedia) |

**WebSocket** `GET /ws?token=<token>&tiket=<id>` 🔜 (hanya peserta tiket):
- Server → klien: `{"type":"message","id","from","role","teks","createdAt"}`, `{"type":"status","status"}`.
- Klien → server: `{"type":"message","teks"}` (maks 2000 karakter).

## Eskalasi servis & suku cadang 🔜 (tugas #8)

| Method | Path | Akses | Keterangan |
|---|---|---|---|
| POST | `/api/servis` 🔜 | login | `{tiketId, alamat, catatan?}` → pesanan servis terhubung ke tiket |
| GET | `/api/servis` 🔜 | login / teknisi | Pesanan servis |
| PATCH | `/api/servis/:id/status` 🔜 | teknisi, admin | `{status}` |
| GET | `/api/sparepart` 🔜 | publik | Katalog `{id, nama, harga, stok}` |
| POST/PUT/DELETE | `/api/sparepart[/:id]` 🔜 | admin | Kelola katalog |
| POST | `/api/pesanan` 🔜 | login | `{items:[{sparepartId, jumlah}]}`; stok dikurangi atomik, 409 bila kurang |
| GET | `/api/pesanan` 🔜 | login | Pesanan sendiri |

## Skema database

Migrasi ada di `src/migrations/` dan dijalankan otomatis saat start (dicatat di `schema_migrations`).

- ✅ `users(email PK, username, password_*, role, created_at)`, `sessions(token_hash PK, email, expires_at, created_at)`
- ✅ `kategori_kerusakan(id, slug, nama, deskripsi)`, `video_tutorial(id, kategori_id FK, judul, url, deskripsi, device, created_by, created_at)`
- ✅ `konsultasi`, `troubleshooting_log`
- 🔜 `konsultasi` + `teknisi_email`; `pesan_konsultasi`; `pesanan_servis`; `spare_parts`; `pesanan_part` + `pesanan_part_item`

Catatan untuk Andriy (database): skema final tabel 🔜 mengikuti ERD di timeline (#3); sesuaikan nama kolom di sini bila ERD berbeda.
