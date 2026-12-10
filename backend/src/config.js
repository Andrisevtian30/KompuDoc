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

const nodeEnv = process.env.NODE_ENV || "development";
const corsOrigins = (process.env.CORS_ORIGIN || "*").split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
if (nodeEnv === "production" && (corsOrigins.includes("*") || !corsOrigins.length)) {
  throw new Error("CORS_ORIGIN wajib diisi dengan domain frontend (bukan *) saat NODE_ENV=production.");
}

module.exports = {
  nodeEnv,
  isProd: nodeEnv === "production",
  port: int(process.env.PORT, 3000),
  // Alamat yang di-listen; isi 127.0.0.1 bila diakses lewat reverse proxy/tunnel di mesin yang sama.
  host: process.env.HOST || undefined,
  dbFile: process.env.DB_FILE || path.join(__dirname, "..", "data", "kompudoc.db"),
  corsOrigins,
  originAllowed: (origin) => corsOrigins.includes("*") || corsOrigins.includes(origin),
  // Aktifkan bila di belakang satu reverse proxy (Render/Fly/Vercel) agar IP klien dibaca dari X-Forwarded-For.
  trustProxy: process.env.TRUST_PROXY === "1",
  rateLimitPerMin: int(process.env.RATE_LIMIT_PER_MIN, 300),
  authRateLimit: int(process.env.AUTH_RATE_LIMIT, 20), // login+register per IP per 15 menit
  loginMaxFails: int(process.env.LOGIN_MAX_FAILS, 5), // gagal login per akun+IP sebelum dikunci 15 menit
  sessionTtlHours: int(process.env.SESSION_TTL_HOURS, 24 * 7),
  // Akun admin pertama dibuat saat start jika kedua variabel ini diisi dan akun belum ada.
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  // Host yang diizinkan untuk tautan video tutorial (dipisah koma).
  videoHosts: (process.env.VIDEO_HOSTS || "youtube.com,www.youtube.com,m.youtube.com,youtu.be")
    .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean),
};
