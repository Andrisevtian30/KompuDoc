// Kategori kerusakan dan video tutorial (basis pengetahuan DIY).
const db = require("../db");
const { devices } = require("../devices");
const { HttpError } = require("../http");
const v = require("../validate");

const EDITORS = ["admin", "teknisi"];

const toKategori = (r) => ({ id: r.id, slug: r.slug, nama: r.nama, deskripsi: r.deskripsi, jumlahVideo: r.jumlah_video });
const toVideo = (r) => ({
  id: r.id, kategoriId: r.kategori_id, kategori: r.kategori, judul: r.judul, url: r.url,
  deskripsi: r.deskripsi, device: r.device, createdBy: r.created_by, createdAt: r.created_at,
});

const KATEGORI_SQL = `SELECT k.*, (SELECT COUNT(*) FROM video_tutorial WHERE kategori_id = k.id) AS jumlah_video FROM kategori_kerusakan k`;
const VIDEO_SQL = `SELECT v.*, k.nama AS kategori FROM video_tutorial v JOIN kategori_kerusakan k ON k.id = v.kategori_id`;

function kategoriInput(body) {
  return {
    nama: v.text(body.nama, "nama", "Nama", { min: 3, max: 60 }),
    deskripsi: v.text(body.deskripsi, "deskripsi", "Deskripsi", { max: 300, optional: true }),
  };
}

function videoInput(body) {
  const kategoriId = v.id(body.kategoriId, "kategoriId");
  if (!db.prepare("SELECT 1 FROM kategori_kerusakan WHERE id = ?").get(kategoriId)) {
    throw new HttpError(400, "Data belum valid.", { fields: { kategoriId: "Kategori tidak ditemukan." } });
  }
  const device = body.device == null || body.device === "" ? null : body.device;
  if (device !== null && (typeof device !== "string" || !Object.hasOwn(devices, device))) {
    throw new HttpError(400, "Data belum valid.", { fields: { device: "Jenis perangkat tidak valid." } });
  }
  return {
    kategoriId,
    judul: v.text(body.judul, "judul", "Judul", { min: 3, max: 120 }),
    url: v.videoUrl(body.url),
    deskripsi: v.text(body.deskripsi, "deskripsi", "Deskripsi", { max: 500, optional: true }),
    device,
  };
}

function getKategori(id) {
  const row = db.prepare(`${KATEGORI_SQL} WHERE k.id = ?`).get(v.id(id));
  if (!row) throw new HttpError(404, "Kategori tidak ditemukan.");
  return row;
}

function getVideo(id) {
  const row = db.prepare(`${VIDEO_SQL} WHERE v.id = ?`).get(v.id(id));
  if (!row) throw new HttpError(404, "Video tidak ditemukan.");
  return row;
}

// Slug unik: tambahkan -2, -3, ... bila sudah dipakai.
function uniqueSlug(nama) {
  const base = v.slugify(nama);
  let slug = base;
  for (let n = 2; db.prepare("SELECT 1 FROM kategori_kerusakan WHERE slug = ?").get(slug); n++) slug = `${base}-${n}`;
  return slug;
}

const duplicateName = (err) => err.message.includes("UNIQUE") && new HttpError(409, "Nama kategori sudah dipakai.");

module.exports = [
  // Health check untuk hosting (tanpa auth, tanpa akses database berat).
  { method: "GET", path: "/api/health", handler: () => [200, { ok: true }] },
  { method: "GET", path: "/api/kategori", handler: () => [200, db.prepare(`${KATEGORI_SQL} ORDER BY k.nama`).all().map(toKategori)] },
  { method: "GET", path: "/api/kategori/:id", handler: ({ params }) => [200, toKategori(getKategori(params.id))] },
  {
    method: "POST", path: "/api/kategori", roles: EDITORS,
    handler: ({ body }) => {
      const { nama, deskripsi } = kategoriInput(body);
      try {
        const { lastInsertRowid } = db.prepare("INSERT INTO kategori_kerusakan (slug, nama, deskripsi) VALUES (?, ?, ?)")
          .run(uniqueSlug(nama), nama, deskripsi);
        return [201, toKategori(getKategori(lastInsertRowid))];
      } catch (err) { throw duplicateName(err) || err; }
    },
  },
  {
    method: "PUT", path: "/api/kategori/:id", roles: EDITORS,
    handler: ({ params, body }) => {
      const current = getKategori(params.id);
      const { nama, deskripsi } = kategoriInput(body);
      try {
        db.prepare("UPDATE kategori_kerusakan SET nama = ?, deskripsi = ? WHERE id = ?").run(nama, deskripsi, current.id);
      } catch (err) { throw duplicateName(err) || err; }
      return [200, toKategori(getKategori(current.id))];
    },
  },
  {
    method: "DELETE", path: "/api/kategori/:id", roles: ["admin"],
    handler: ({ params }) => {
      const current = getKategori(params.id);
      if (current.jumlah_video > 0) throw new HttpError(409, "Kategori masih memiliki video. Hapus atau pindahkan videonya dulu.");
      db.prepare("DELETE FROM kategori_kerusakan WHERE id = ?").run(current.id);
      return [204];
    },
  },

  {
    method: "GET", path: "/api/video",
    handler: ({ query }) => {
      const where = [];
      const args = {};
      if (query.kategori) { where.push("v.kategori_id = @kategori"); args.kategori = v.id(query.kategori, "kategori"); }
      if (query.device) {
        if (!Object.hasOwn(devices, query.device)) throw new HttpError(400, "Jenis perangkat tidak valid.");
        where.push("(v.device = @device OR v.device IS NULL)"); args.device = query.device;
      }
      const q = (query.q || "").trim().slice(0, 100);
      if (q) {
        where.push("(v.judul LIKE @q ESCAPE '\\' OR v.deskripsi LIKE @q ESCAPE '\\')");
        args.q = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
      }
      args.limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
      args.offset = Math.max(parseInt(query.offset, 10) || 0, 0);
      const rows = db.prepare(`${VIDEO_SQL} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY v.created_at DESC, v.id DESC LIMIT @limit OFFSET @offset`).all(args);
      return [200, { items: rows.map(toVideo), limit: args.limit, offset: args.offset }];
    },
  },
  { method: "GET", path: "/api/video/:id", handler: ({ params }) => [200, toVideo(getVideo(params.id))] },
  {
    method: "POST", path: "/api/video", roles: EDITORS,
    handler: ({ body, user }) => {
      const d = videoInput(body);
      const { lastInsertRowid } = db.prepare(
        "INSERT INTO video_tutorial (kategori_id, judul, url, deskripsi, device, created_by) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(d.kategoriId, d.judul, d.url, d.deskripsi, d.device, user.email);
      return [201, toVideo(getVideo(lastInsertRowid))];
    },
  },
  {
    method: "PUT", path: "/api/video/:id", roles: EDITORS,
    handler: ({ params, body }) => {
      const current = getVideo(params.id);
      const d = videoInput(body);
      db.prepare("UPDATE video_tutorial SET kategori_id = ?, judul = ?, url = ?, deskripsi = ?, device = ? WHERE id = ?")
        .run(d.kategoriId, d.judul, d.url, d.deskripsi, d.device, current.id);
      return [200, toVideo(getVideo(current.id))];
    },
  },
  {
    method: "DELETE", path: "/api/video/:id", roles: EDITORS,
    handler: ({ params }) => {
      db.prepare("DELETE FROM video_tutorial WHERE id = ?").run(getVideo(params.id).id);
      return [204];
    },
  },
];
