// Migrasi dijalankan berurutan sekali per database (dicatat di tabel schema_migrations).
// Tambah file baru NNN_nama.js dan daftarkan di bawah; jangan ubah migrasi lama.
const list = [
  ["001_init", require("./001_init")],
  ["002_roles_sessions", require("./002_roles_sessions")],
  ["003_content", require("./003_content")],
  ["004_chat_orders", require("./004_chat_orders")],
  ["005_lampiran", require("./005_lampiran")],
];

function migrate(db) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))");
  const done = new Set(db.prepare("SELECT name FROM schema_migrations").all().map((r) => r.name));
  for (const [name, sql] of list) {
    if (done.has(name)) continue;
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (name) VALUES (?)").run(name);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw new Error(`Migrasi ${name} gagal: ${err.message}`);
    }
  }
}

module.exports = { migrate };
