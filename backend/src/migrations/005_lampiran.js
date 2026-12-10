// Lampiran tiket (screenshot/log error). Disimpan sebagai BLOB di database, tidak pernah sebagai path file.
module.exports = `
  CREATE TABLE lampiran (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    konsultasi_id INTEGER NOT NULL REFERENCES konsultasi(id) ON DELETE CASCADE,
    user_email    TEXT NOT NULL,
    nama          TEXT NOT NULL,
    tipe          TEXT NOT NULL,
    ukuran        INTEGER NOT NULL,
    data          BLOB NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX idx_lampiran_tiket ON lampiran(konsultasi_id);
`;
