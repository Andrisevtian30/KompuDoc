// Katalog spare part dan pesanan. Pengurangan stok atomik: UPDATE ... WHERE stok >= jumlah dalam satu transaksi.
const db = require("../db");
const { HttpError } = require("../http");
const v = require("../validate");

const toPart = (r) => ({ id: r.id, nama: r.nama, deskripsi: r.deskripsi, harga: r.harga, stok: r.stok });

function int(value, field, label, { min, max }) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, "Data belum valid.", { fields: { [field]: `${label} harus bilangan bulat ${min}-${max}.` } });
  }
  return value;
}

function partInput(body) {
  return {
    nama: v.text(body.nama, "nama", "Nama", { min: 3, max: 100 }),
    deskripsi: v.text(body.deskripsi, "deskripsi", "Deskripsi", { max: 500, optional: true }),
    harga: int(body.harga, "harga", "Harga", { min: 0, max: 1_000_000_000 }),
    stok: int(body.stok, "stok", "Stok", { min: 0, max: 100000 }),
  };
}

function getPart(id) {
  const row = db.prepare("SELECT * FROM spare_parts WHERE id = ?").get(v.id(id));
  if (!row) throw new HttpError(404, "Spare part tidak ditemukan.");
  return row;
}

const duplicate = (err) => err.message.includes("UNIQUE") && new HttpError(409, "Nama spare part sudah dipakai.");

function loadPesanan(row) {
  const items = db.prepare("SELECT sparepart_id, nama, harga, jumlah FROM pesanan_part_item WHERE pesanan_id = ? ORDER BY id").all(row.id);
  return {
    id: row.id, userEmail: row.user_email, total: row.total, status: row.status, createdAt: row.created_at,
    items: items.map((i) => ({ sparepartId: i.sparepart_id, nama: i.nama, harga: i.harga, jumlah: i.jumlah })),
  };
}

function normalizeItems(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) {
    throw new HttpError(400, "Pesanan harus berisi 1-20 item.", { fields: { items: "Item tidak valid." } });
  }
  const merged = new Map();
  for (const it of input) {
    if (!it || typeof it !== "object") throw new HttpError(400, "Item pesanan tidak valid.");
    const id = v.id(it.sparepartId, "sparepartId");
    const jumlah = int(it.jumlah, "jumlah", "Jumlah", { min: 1, max: 100 });
    merged.set(id, (merged.get(id) || 0) + jumlah);
  }
  return [...merged];
}

module.exports = [
  {
    method: "GET", path: "/api/sparepart",
    handler: ({ query }) => {
      const q = (query.q || "").trim().slice(0, 100);
      const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
      const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
      const rows = db.prepare(
        "SELECT * FROM spare_parts WHERE nama LIKE @q ESCAPE '\\' ORDER BY nama LIMIT @limit OFFSET @offset"
      ).all({ q: `%${q.replace(/[\\%_]/g, "\\$&")}%`, limit, offset });
      return [200, { items: rows.map(toPart), limit, offset }];
    },
  },
  { method: "GET", path: "/api/sparepart/:id", handler: ({ params }) => [200, toPart(getPart(params.id))] },
  {
    method: "POST", path: "/api/sparepart", roles: ["admin"],
    handler: ({ body }) => {
      const d = partInput(body);
      try {
        const { lastInsertRowid } = db.prepare("INSERT INTO spare_parts (nama, deskripsi, harga, stok) VALUES (?, ?, ?, ?)")
          .run(d.nama, d.deskripsi, d.harga, d.stok);
        return [201, toPart(getPart(lastInsertRowid))];
      } catch (err) { throw duplicate(err) || err; }
    },
  },
  {
    method: "PUT", path: "/api/sparepart/:id", roles: ["admin"],
    handler: ({ params, body }) => {
      const current = getPart(params.id);
      const d = partInput(body);
      try {
        db.prepare("UPDATE spare_parts SET nama = ?, deskripsi = ?, harga = ?, stok = ? WHERE id = ?")
          .run(d.nama, d.deskripsi, d.harga, d.stok, current.id);
      } catch (err) { throw duplicate(err) || err; }
      return [200, toPart(getPart(current.id))];
    },
  },
  {
    method: "DELETE", path: "/api/sparepart/:id", roles: ["admin"],
    handler: ({ params }) => {
      db.prepare("DELETE FROM spare_parts WHERE id = ?").run(getPart(params.id).id);
      return [204];
    },
  },

  {
    method: "POST", path: "/api/pesanan", auth: true,
    handler: ({ body, user }) => {
      const items = normalizeItems(body.items);
      db.exec("BEGIN IMMEDIATE");
      try {
        const lines = [];
        for (const [id, jumlah] of items) {
          const part = db.prepare("SELECT * FROM spare_parts WHERE id = ?").get(id);
          if (!part) throw new HttpError(404, `Spare part ${id} tidak ditemukan.`);
          const { changes } = db.prepare("UPDATE spare_parts SET stok = stok - ? WHERE id = ? AND stok >= ?").run(jumlah, id, jumlah);
          if (!changes) throw new HttpError(409, `Stok ${part.nama} tidak mencukupi (tersisa ${part.stok}).`, { sparepartId: id, stok: part.stok });
          lines.push({ part, jumlah });
        }
        const total = lines.reduce((sum, l) => sum + l.part.harga * l.jumlah, 0);
        const { lastInsertRowid } = db.prepare("INSERT INTO pesanan_part (user_email, total) VALUES (?, ?)").run(user.email, total);
        const ins = db.prepare("INSERT INTO pesanan_part_item (pesanan_id, sparepart_id, nama, harga, jumlah) VALUES (?, ?, ?, ?, ?)");
        for (const l of lines) ins.run(lastInsertRowid, l.part.id, l.part.nama, l.part.harga, l.jumlah);
        db.exec("COMMIT");
        return [201, loadPesanan(db.prepare("SELECT * FROM pesanan_part WHERE id = ?").get(lastInsertRowid))];
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  },
  // User: milik sendiri. Admin: semua.
  {
    method: "GET", path: "/api/pesanan", auth: true,
    handler: ({ query, user }) => {
      const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
      const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
      const rows = user.role === "admin"
        ? db.prepare("SELECT * FROM pesanan_part ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?").all(limit, offset)
        : db.prepare("SELECT * FROM pesanan_part WHERE user_email = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?").all(user.email, limit, offset);
      return [200, { items: rows.map(loadPesanan), limit, offset }];
    },
  },
];
