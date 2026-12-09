const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");
const { migrate } = require("./migrations");

// DB_FILE dibaca saat load agar test bisa mengganti ke :memory:
const file = process.env.DB_FILE || config.dbFile;
if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });

const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON");
migrate(db);

module.exports = db;
