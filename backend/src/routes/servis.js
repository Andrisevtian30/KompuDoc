// Eskalasi servis perangkat: pesanan servis terhubung ke tiket konsultasi (riwayat diagnosis).
const db = require("../db");
const { HttpError } = require("../http");
const chat = require("../chat");
const v = require("../validate");

const STATUSES = ["diajukan", "dijadwalkan", "dikerjakan", "selesai", "dibatalkan"];
// Alur status yang diizinkan
const NEXT = {
  diajukan: ["dijadwalkan", "dibatalkan"],
  dijadwalkan: ["dikerjakan", "dibatalkan"],
  dikerjakan: ["selesai"],
  selesai: [],
  dibatalkan: [],
};

const toServis = (r) => ({
  id: r.id, tiketId: r.konsultasi_id, device: r.device, userEmail: r.user_email, alamat: r.alamat,
  catatan: r.catatan, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at,
});
const SQL = "SELECT s.*, k.device FROM pesanan_servis s JOIN konsultasi k ON k.id = s.konsultasi_id";

function getServis(id) {
  const row = db.prepare(`${SQL} WHERE s.id = ?`).get(v.id(id));
  if (!row) throw new HttpError(404, "Pesanan servis tidak ditemukan.");
  return row;
}

module.exports = [
  {
    method: "POST", path: "/api/servis", auth: true,
    handler: ({ body, user }) => {
      const tiketId = v.id(body.tiketId, "tiketId");
      const tiket = db.prepare("SELECT * FROM konsultasi WHERE id = ? AND user_email = ?").get(tiketId, user.email);
      if (!tiket) throw new HttpError(404, "Tiket tidak ditemukan.");
      const alamat = v.text(body.alamat, "alamat", "Alamat", { min: 10, max: 300 });
      const catatan = v.text(body.catatan, "catatan", "Catatan", { max: 500, optional: true });
      if (db.prepare("SELECT 1 FROM pesanan_servis WHERE konsultasi_id = ? AND status NOT IN ('selesai','dibatalkan')").get(tiketId)) {
        throw new HttpError(409, "Tiket ini sudah memiliki pesanan servis yang aktif.");
      }
      const { lastInsertRowid } = db
        .prepare("INSERT INTO pesanan_servis (konsultasi_id, user_email, alamat, catatan) VALUES (?, ?, ?, ?)")
        .run(tiketId, user.email, alamat, catatan);
      return [201, toServis(getServis(lastInsertRowid))];
    },
  },
  // User: milik sendiri. Teknisi/admin: semua.
  {
    method: "GET", path: "/api/servis", auth: true,
    handler: ({ query, user }) => {
      if (query.status !== undefined && !STATUSES.includes(query.status)) throw new HttpError(400, "status tidak valid.");
      const where = [];
      const args = {};
      if (user.role === "user") { where.push("s.user_email = @email"); args.email = user.email; }
      if (query.status) { where.push("s.status = @status"); args.status = query.status; }
      args.limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
      args.offset = Math.max(parseInt(query.offset, 10) || 0, 0);
      const rows = db.prepare(`${SQL} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY s.created_at DESC, s.id DESC LIMIT @limit OFFSET @offset`).all(args);
      return [200, { items: rows.map(toServis), limit: args.limit, offset: args.offset }];
    },
  },
  // Teknisi/admin mengatur status; pemilik hanya boleh membatalkan saat masih "diajukan".
  {
    method: "PATCH", path: "/api/servis/:id/status", auth: true,
    handler: ({ params, body, user }) => {
      const row = getServis(params.id);
      const staff = user.role === "teknisi" || user.role === "admin";
      if (!staff && row.user_email !== user.email) throw new HttpError(404, "Pesanan servis tidak ditemukan.");
      if (typeof body.status !== "string" || !STATUSES.includes(body.status)) {
        throw new HttpError(400, "Status tidak valid.", { fields: { status: `Pilih salah satu: ${STATUSES.join(", ")}.` } });
      }
      if (!staff && !(body.status === "dibatalkan" && row.status === "diajukan")) {
        throw new HttpError(403, "Anda hanya dapat membatalkan pesanan yang masih diajukan.");
      }
      if (!NEXT[row.status].includes(body.status)) {
        throw new HttpError(409, `Status tidak dapat diubah dari ${row.status} ke ${body.status}.`);
      }
      db.prepare("UPDATE pesanan_servis SET status = ?, updated_at = ? WHERE id = ?")
        .run(body.status, new Date().toISOString(), row.id);
      return [200, toServis(getServis(row.id))];
    },
  },
];
