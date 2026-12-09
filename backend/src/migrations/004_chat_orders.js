// Tiket konsultasi + chat, pesanan servis, dan jual beli spare part.
// Spare part tidak di-seed; admin mengisi katalog sendiri. Harga dalam rupiah (bilangan bulat).
module.exports = `
  ALTER TABLE konsultasi ADD COLUMN teknisi_email TEXT REFERENCES users(email) ON DELETE SET NULL;
  ALTER TABLE konsultasi ADD COLUMN updated_at TEXT;
  CREATE INDEX idx_konsultasi_status ON konsultasi(status, created_at);

  CREATE TABLE pesan_konsultasi (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    konsultasi_id INTEGER NOT NULL REFERENCES konsultasi(id) ON DELETE CASCADE,
    from_email   TEXT NOT NULL,
    role         TEXT NOT NULL,
    teks         TEXT NOT NULL,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX idx_pesan_tiket ON pesan_konsultasi(konsultasi_id, id);

  CREATE TABLE pesanan_servis (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    konsultasi_id INTEGER NOT NULL REFERENCES konsultasi(id) ON DELETE CASCADE,
    user_email    TEXT NOT NULL,
    alamat        TEXT NOT NULL,
    catatan       TEXT NOT NULL DEFAULT '',
    status        TEXT NOT NULL DEFAULT 'diajukan'
                  CHECK (status IN ('diajukan','dijadwalkan','dikerjakan','selesai','dibatalkan')),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX idx_servis_user ON pesanan_servis(user_email, created_at);
  CREATE INDEX idx_servis_tiket ON pesanan_servis(konsultasi_id);

  CREATE TABLE spare_parts (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    nama      TEXT NOT NULL COLLATE NOCASE UNIQUE,
    deskripsi TEXT NOT NULL DEFAULT '',
    harga     INTEGER NOT NULL CHECK (harga >= 0),
    stok      INTEGER NOT NULL CHECK (stok >= 0)
  );

  CREATE TABLE pesanan_part (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL,
    total      INTEGER NOT NULL,
    status     TEXT NOT NULL DEFAULT 'dibuat',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX idx_pesanan_user ON pesanan_part(user_email, created_at);

  CREATE TABLE pesanan_part_item (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    pesanan_id   INTEGER NOT NULL REFERENCES pesanan_part(id) ON DELETE CASCADE,
    sparepart_id INTEGER REFERENCES spare_parts(id) ON DELETE SET NULL,
    nama         TEXT NOT NULL,
    harga        INTEGER NOT NULL,
    jumlah       INTEGER NOT NULL CHECK (jumlah > 0)
  );
  CREATE INDEX idx_item_pesanan ON pesanan_part_item(pesanan_id);
`;
