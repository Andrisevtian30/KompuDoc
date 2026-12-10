// Logika tiket konsultasi dan chat, dipakai oleh REST dan WebSocket.
const db = require("./db");
const { HttpError } = require("./http");
const { devices } = require("./devices");

const MAX_TEXT = 2000;

const toTiket = (r) => ({
  id: r.id,
  device: r.device,
  deviceLabel: devices[r.device]?.label ?? r.device,
  answers: JSON.parse(r.answers),
  status: r.status,
  userEmail: r.user_email,
  teknisiEmail: r.teknisi_email,
  createdAt: r.created_at,
});

const toPesan = (r) => ({ id: r.id, tiketId: r.konsultasi_id, from: r.from_email, role: r.role, teks: r.teks, createdAt: r.created_at });

// Peserta tiket: pemilik dan teknisi yang mengambilnya. Admin hanya boleh membaca.
function loadTiket(id, user, { write = false } = {}) {
  const n = Number(id);
  const row = Number.isInteger(n) && n > 0 && db.prepare("SELECT * FROM konsultasi WHERE id = ?").get(n);
  const isParticipant = row && (row.user_email === user.email || row.teknisi_email === user.email);
  const canRead = isParticipant || (row && user.role === "admin");
  // 404 (bukan 403) agar keberadaan tiket orang lain tidak bocor
  if (!row || !(write ? isParticipant : canRead)) throw new HttpError(404, "Tiket tidak ditemukan.");
  return row;
}

function listPesan(tiketId, after = 0) {
  return db.prepare("SELECT * FROM pesan_konsultasi WHERE konsultasi_id = ? AND id > ? ORDER BY id LIMIT 200")
    .all(tiketId, after).map(toPesan);
}

function addPesan(tiket, user, teks) {
  if (tiket.status !== "assigned") {
    throw new HttpError(409, tiket.status === "closed" ? "Tiket sudah ditutup." : "Tunggu teknisi mengambil tiket ini.");
  }
  const clean = typeof teks === "string" ? teks.trim() : "";
  if (!clean || clean.length > MAX_TEXT || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(clean)) {
    throw new HttpError(400, `Pesan harus berisi 1-${MAX_TEXT} karakter.`, { fields: { teks: "Pesan tidak valid." } });
  }
  const { lastInsertRowid } = db
    .prepare("INSERT INTO pesan_konsultasi (konsultasi_id, from_email, role, teks) VALUES (?, ?, ?, ?)")
    .run(tiket.id, user.email, user.role, clean);
  return toPesan(db.prepare("SELECT * FROM pesan_konsultasi WHERE id = ?").get(lastInsertRowid));
}

module.exports = { toTiket, toPesan, loadTiket, listPesan, addPesan, MAX_TEXT };
