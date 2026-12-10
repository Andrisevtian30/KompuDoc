// Tiket konsultasi: antrean teknisi, ambil/tutup tiket, dan chat via REST (WebSocket ada di realtime.js).
const db = require("../db");
const { HttpError } = require("../http");
const chat = require("../chat");
const { publish } = require("../realtime");
const v = require("../validate");

const STATUSES = ["open", "assigned", "closed"];
const now = () => new Date().toISOString();

module.exports = [
  // User: tiket sendiri. Teknisi: tiket open + yang ia ambil. Admin: semua.
  {
    method: "GET", path: "/api/tiket", auth: true,
    handler: ({ query, user }) => {
      if (query.status !== undefined && !STATUSES.includes(query.status)) {
        throw new HttpError(400, "status harus open, assigned, atau closed.");
      }
      const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
      const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
      const where = [];
      const args = { limit, offset };
      if (user.role === "user") { where.push("user_email = @email"); args.email = user.email; }
      else if (user.role === "teknisi") { where.push("(status = 'open' OR teknisi_email = @email)"); args.email = user.email; }
      if (query.status) { where.push("status = @status"); args.status = query.status; }
      const rows = db.prepare(
        `SELECT * FROM konsultasi ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC, id DESC LIMIT @limit OFFSET @offset`
      ).all(args);
      return [200, { items: rows.map(chat.toTiket), limit, offset }];
    },
  },
  // Pengambilan atomik: hanya satu teknisi yang berhasil.
  {
    method: "POST", path: "/api/tiket/:id/ambil", roles: ["teknisi"],
    handler: ({ params, user }) => {
      const id = v.id(params.id, "ID tiket");
      const { changes } = db.prepare(
        "UPDATE konsultasi SET status = 'assigned', teknisi_email = ?, updated_at = ? WHERE id = ? AND status = 'open'"
      ).run(user.email, now(), id);
      if (!changes) {
        if (!db.prepare("SELECT 1 FROM konsultasi WHERE id = ?").get(id)) throw new HttpError(404, "Tiket tidak ditemukan.");
        throw new HttpError(409, "Tiket sudah diambil teknisi lain atau sudah ditutup.");
      }
      const tiket = db.prepare("SELECT * FROM konsultasi WHERE id = ?").get(id);
      publish(id, { type: "status", status: "assigned" });
      return [200, chat.toTiket(tiket)];
    },
  },
  {
    method: "POST", path: "/api/tiket/:id/tutup", auth: true,
    handler: ({ params, user }) => {
      const tiket = chat.loadTiket(params.id, user, { write: true });
      if (tiket.status === "closed") throw new HttpError(409, "Tiket sudah ditutup.");
      db.prepare("UPDATE konsultasi SET status = 'closed', updated_at = ? WHERE id = ?").run(now(), tiket.id);
      publish(tiket.id, { type: "status", status: "closed" });
      return [200, chat.toTiket(db.prepare("SELECT * FROM konsultasi WHERE id = ?").get(tiket.id))];
    },
  },
  {
    method: "GET", path: "/api/tiket/:id/pesan", auth: true,
    handler: ({ params, query, user }) => {
      const tiket = chat.loadTiket(params.id, user);
      const after = Math.max(parseInt(query.after, 10) || 0, 0);
      return [200, { status: tiket.status, items: chat.listPesan(tiket.id, after) }];
    },
  },
  {
    method: "POST", path: "/api/tiket/:id/pesan", auth: true,
    handler: ({ params, body, user }) => {
      const tiket = chat.loadTiket(params.id, user, { write: true });
      const pesan = chat.addPesan(tiket, user, body.teks);
      publish(tiket.id, { type: "message", ...pesan });
      return [201, pesan];
    },
  },
];
