// Kategori kerusakan dan video tutorial DIY. Hanya kategori yang di-seed; video diisi admin/teknisi.
module.exports = `
  CREATE TABLE kategori_kerusakan (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    slug      TEXT NOT NULL UNIQUE,
    nama      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    deskripsi TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE video_tutorial (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kategori_id INTEGER NOT NULL REFERENCES kategori_kerusakan(id) ON DELETE RESTRICT,
    judul       TEXT NOT NULL,
    url         TEXT NOT NULL,
    deskripsi   TEXT NOT NULL DEFAULT '',
    device      TEXT,
    created_by  TEXT REFERENCES users(email) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX idx_video_kategori ON video_tutorial(kategori_id);
  INSERT INTO kategori_kerusakan (slug, nama, deskripsi) VALUES
    ('tidak-mau-menyala', 'Tidak mau menyala', 'Perangkat mati total, tidak ada lampu indikator, atau tidak bisa boot.'),
    ('lambat-hang', 'Lambat / hang', 'Perangkat terasa berat, freeze, atau aplikasi sering tidak merespons.'),
    ('layar-bermasalah', 'Layar bermasalah', 'Layar blank, bergaris, berkedip, atau retak.'),
    ('internet-wifi', 'Internet / Wi-Fi', 'Tidak bisa terhubung ke Wi-Fi atau koneksi sering terputus.'),
    ('baterai-charger', 'Baterai / charger', 'Baterai cepat habis, tidak mengisi daya, atau charger bermasalah.'),
    ('printer', 'Printer', 'Printer tidak terdeteksi, macet kertas, atau hasil cetak buruk.');
`;
