// Backup konsisten database SQLite (VACUUM INTO aman saat server berjalan). Menyimpan 14 salinan terakhir.
// Memakai DB_FILE dan BACKUP_DIR dari environment.
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

const dbFile = process.env.DB_FILE;
const dir = process.env.BACKUP_DIR;
const KEEP = 14;
if (!dbFile || !dir) { console.error("DB_FILE dan BACKUP_DIR wajib diisi."); process.exit(1); }

fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const target = path.join(dir, `kompudoc-${stamp}.db`);

const db = new DatabaseSync(dbFile);
db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
db.close();
console.log(`Backup dibuat: ${target}`);

const old = fs.readdirSync(dir).filter((f) => /^kompudoc-.*\.db$/.test(f)).sort().slice(0, -KEEP);
for (const f of old) fs.unlinkSync(path.join(dir, f));
if (old.length) console.log(`Backup lama dihapus: ${old.length}`);
