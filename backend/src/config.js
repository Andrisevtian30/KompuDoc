// Semua konfigurasi dibaca dari environment variables (lihat .env.example).
// File .env (jika ada) dimuat otomatis; variabel yang sudah diset di shell tidak ditimpa.
const fs = require("node:fs");
const path = require("node:path");

const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const int = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

module.exports = {
  port: int(process.env.PORT, 3000),
  dbFile: process.env.DB_FILE || path.join(__dirname, "..", "data", "kompudoc.db"),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  sessionTtlHours: int(process.env.SESSION_TTL_HOURS, 24 * 7),
  // Akun admin pertama dibuat saat start jika kedua variabel ini diisi dan akun belum ada.
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  // Host yang diizinkan untuk tautan video tutorial (dipisah koma).
  videoHosts: (process.env.VIDEO_HOSTS || "youtube.com,www.youtube.com,m.youtube.com,youtu.be")
    .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean),
};
