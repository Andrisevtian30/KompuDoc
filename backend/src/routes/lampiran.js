// Lampiran tiket: screenshot (PNG/JPEG/WebP) dan log error (teks UTF-8).
// Jenis berkas ditentukan dari isi (magic bytes), bukan dari header atau nama berkas; SVG/HTML ditolak.
const db = require("../db");
const { HttpError } = require("../http");
const chat = require("../chat");
const { publish } = require("../realtime");
const v = require("../validate");

const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_LOG = 200 * 1024;
const MAX_PER_TIKET = 10;

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);

function detectImage(buf) {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

function validateLog(buf) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { throw new HttpError(400, "Log harus berupa teks UTF-8."); }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new HttpError(400, "Log berisi karakter kontrol yang tidak diizinkan.");
}

// Hanya nama untuk tampilan; tidak pernah dipakai sebagai path file.
function cleanName(raw, tipe) {
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "text/plain": "log" }[tipe];
  const base = String(raw || "").split(/[\\/]/).pop().replace(/[^A-Za-z0-9._ -]/g, "").replace(/^\.+/, "").trim().slice(0, 80);
  return base || `lampiran.${ext}`;
}

const toLampiran = (r) => ({ id: r.id, tiketId: r.konsultasi_id, nama: r.nama, tipe: r.tipe, ukuran: r.ukuran, createdAt: r.created_at });
const META = "SELECT id, konsultasi_id, nama, tipe, ukuran, created_at FROM lampiran";

module.exports = [
  // Body = berkas mentah; Content-Type = jenis yang diklaim (harus cocok dengan isi). ?nama=error.log
  {
    method: "POST", path: "/api/tiket/:id/lampiran", auth: true, raw: { max: MAX_IMAGE },
    handler: ({ params, query, raw, contentType, user }) => {
      const tiket = chat.loadTiket(params.id, user, { write: true });
      if (tiket.status === "closed") throw new HttpError(409, "Tiket sudah ditutup.");
      if (!raw.length) throw new HttpError(400, "Berkas kosong.");

      let tipe;
      if (contentType === "text/plain") {
        if (raw.length > MAX_LOG) throw new HttpError(413, "Log terlalu besar (maks 200 KB).");
        validateLog(raw);
        tipe = "text/plain";
      } else if (["image/png", "image/jpeg", "image/webp"].includes(contentType)) {
        tipe = detectImage(raw);
        if (tipe !== contentType) throw new HttpError(400, "Isi berkas tidak cocok dengan jenisnya.");
      } else {
        throw new HttpError(415, "Jenis berkas harus PNG, JPEG, WebP, atau teks biasa (text/plain).");
      }

      const count = db.prepare("SELECT COUNT(*) AS n FROM lampiran WHERE konsultasi_id = ?").get(tiket.id).n;
      if (count >= MAX_PER_TIKET) throw new HttpError(409, `Maksimal ${MAX_PER_TIKET} lampiran per tiket.`);

      const { lastInsertRowid } = db.prepare(
        "INSERT INTO lampiran (konsultasi_id, user_email, nama, tipe, ukuran, data) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(tiket.id, user.email, cleanName(query.nama, tipe), tipe, raw.length, raw);
      const item = toLampiran(db.prepare(`${META} WHERE id = ?`).get(lastInsertRowid));
      publish(tiket.id, { type: "attachment", ...item });
      return [201, item];
    },
  },
  {
    method: "GET", path: "/api/tiket/:id/lampiran", auth: true,
    handler: ({ params, user }) => {
      const tiket = chat.loadTiket(params.id, user);
      return [200, db.prepare(`${META} WHERE konsultasi_id = ? ORDER BY id`).all(tiket.id).map(toLampiran)];
    },
  },
  // Unduh sebagai attachment + sandbox agar tidak pernah dieksekusi/dirender di origin API.
  {
    method: "GET", path: "/api/lampiran/:id", auth: true,
    handler: ({ params, user }) => {
      const row = db.prepare("SELECT * FROM lampiran WHERE id = ?").get(v.id(params.id));
      if (!row) throw new HttpError(404, "Lampiran tidak ditemukan.");
      chat.loadTiket(row.konsultasi_id, user); // 404 bila bukan peserta
      return [200, Buffer.from(row.data), {
        "Content-Type": row.tipe,
        "Content-Disposition": `attachment; filename="${row.nama}"`,
        "Content-Security-Policy": "sandbox; default-src 'none'",
      }];
    },
  },
];
