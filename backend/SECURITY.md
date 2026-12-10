# Keamanan backend KompuDoc (tugas #12)

Audit mengacu pada OWASP Top 10 (2021). Status: ✅ ditangani · ⚠️ sebagian / keterbatasan yang diketahui.

| # | Risiko | Penanganan | Status |
|---|---|---|---|
| A01 | Broken Access Control | RBAC (`user`/`teknisi`/`admin`) diperiksa **sebelum** body dibaca. Data milik pengguna difilter di query; tiket/lampiran orang lain dijawab 404 (bukan 403) agar tidak membocorkan keberadaan. Admin hanya baca di chat. | ✅ |
| A02 | Cryptographic Failures | Password: scrypt + salt acak. Token sesi acak 256-bit, hanya hash SHA-256 yang disimpan. HSTS aktif saat `NODE_ENV=production`; TLS disediakan hosting. Database tidak dienkripsi saat disimpan. | ⚠️ |
| A03 | Injection | Semua SQL memakai parameter; fragmen SQL dinamis hanya konstanta di kode. Wildcard `LIKE` di-escape. Frontend memakai `textContent` (tanpa `innerHTML`). Tautan video: wajib `https`, tanpa kredensial, host allowlist (`VIDEO_HOSTS`). | ✅ |
| A04 | Insecure Design | Batas ukuran (JSON 20 KB, gambar 2 MB, log 200 KB, pesan 2000 karakter), maks 10 lampiran/tiket, 10 sesi/akun, 20 item/pesanan. Stok dikurangi atomik dalam satu transaksi. | ✅ |
| A05 | Security Misconfiguration | Header: CSP `default-src 'none'`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store`. CORS memakai allowlist; di produksi `CORS_ORIGIN=*` ditolak saat start. `.env` di-gitignore. Error 500 tidak membocorkan detail. Timeout header/request mencegah slowloris. | ✅ |
| A06 | Vulnerable Components | Satu dependensi (`ws`); `npm audit` 0 kerentanan; `package-lock.json` di-commit. | ✅ |
| A07 | Identification & Authentication Failures | Rate limit login/register per IP (20 per 15 menit), kunci akun+IP setelah 5 kali gagal (15 menit), respons login seragam + hash dummy (anti user-enumeration timing), sesi kedaluwarsa & bisa dicabut. **Belum ada**: reset password, verifikasi email, MFA. Password minimal 6 karakter (disarankan naik ke 8+, perlu ubah validasi frontend). | ⚠️ |
| A08 | Software & Data Integrity | Lockfile; tidak ada deserialisasi berbahaya (hanya `JSON.parse`). Belum ada CI. | ⚠️ |
| A09 | Logging & Monitoring | Hanya `console.error` untuk error 500. Belum ada audit log (login gagal, perubahan role). | ⚠️ |
| A10 | SSRF | Satu-satunya request keluar adalah ke Stack Exchange API dengan host tetap; tidak ada URL dari pengguna yang di-fetch. | ✅ |

## Upload screenshot / log error

`POST /api/tiket/:id/lampiran` (lihat `API.md`):
- Jenis ditentukan dari **isi** (magic bytes PNG/JPEG/WebP), harus cocok dengan `Content-Type`; SVG/HTML/lainnya ditolak (415). Log harus UTF-8 valid tanpa karakter kontrol.
- Disimpan sebagai BLOB di database, tidak pernah sebagai path file; nama berkas hanya label tampilan yang sudah dibersihkan (tidak ada path traversal).
- Diunduh dengan `Content-Disposition: attachment`, `nosniff`, dan `Content-Security-Policy: sandbox`; hanya peserta tiket dan admin.

## Rate limiting

- Umum: 300 permintaan/menit/IP (`RATE_LIMIT_PER_MIN`). Login+register: 20 per 15 menit/IP (`AUTH_RATE_LIMIT`). Kunci login: `LOGIN_MAX_FAILS` gagal per akun+IP. Hasilnya 429 dengan header `Retry-After`.
- WebSocket: 10 pesan per 10 detik per koneksi, payload maks 8 KB, auth dalam 5 detik, cek `Origin`.
- Di belakang proxy (Render/Fly) **wajib** `TRUST_PROXY=1`, kalau tidak semua pengguna terlihat sebagai satu IP proxy dan akan saling memblokir. Jangan aktifkan bila server diakses langsung (header `X-Forwarded-For` bisa dipalsukan).

## Keterbatasan yang diketahui

- Pembatas laju disimpan di memori: reset saat server restart dan tidak dibagi antar instance (cukup untuk satu instance).
- Token sesi disimpan di `sessionStorage` frontend; aman dari CSRF tetapi akan terbaca bila ada XSS. Frontend saat ini tidak memakai `innerHTML`; pertahankan.
- Penyimpanan SQLite di hosting dengan disk sementara akan hilang saat redeploy — butuh disk persisten atau database terkelola (dibahas di tugas #15).

## Checklist sebelum go-live

- [ ] `NODE_ENV=production`, `CORS_ORIGIN=<domain frontend>`, `TRUST_PROXY=1`
- [ ] `ADMIN_PASSWORD` kuat; hapus `ADMIN_*` dari environment setelah akun admin dibuat
- [ ] Semua rahasia hanya di environment hosting, bukan di repo
- [ ] `npm audit` bersih dan `npm test` lulus
