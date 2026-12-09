// Pembantu kecil pengganti Express: error HTTP dan autentikasi token sesi.
const { createHash, randomBytes } = require("node:crypto");
const db = require("./db");
const config = require("./config");

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// Buat token sesi baru; hanya hash-nya yang disimpan di database.
function createSession(email) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, email, expires_at) VALUES (?, ?, ?)")
    .run(sha256(token), email, expiresAt);
  // Batasi 10 sesi aktif per akun; yang paling lama dicabut.
  db.prepare(`DELETE FROM sessions WHERE email = ? AND token_hash NOT IN
    (SELECT token_hash FROM sessions WHERE email = ? ORDER BY created_at DESC, rowid DESC LIMIT 10)`).run(email, email);
  return { token, expiresAt };
}

function revokeToken(token) {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function bearerToken(req) {
  const match = /^Bearer ([0-9a-f]{64})$/.exec(String(req.headers.authorization || ""));
  return match ? match[1] : null;
}

// Mengembalikan { email, username, role, token } untuk token yang valid, atau melempar 401.
function authenticateToken(token) {
  const user = typeof token === "string" && /^[0-9a-f]{64}$/.test(token) && db.prepare(
    `SELECT u.email, u.username, u.role FROM sessions s JOIN users u ON u.email = s.email
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).get(sha256(token), new Date().toISOString());
  if (!user) throw new HttpError(401, "Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.");
  return { ...user, token };
}

const authenticate = (req) => authenticateToken(bearerToken(req));

// Pemeriksaan role (RBAC); roles kosong = semua pengguna yang sudah login.
function requireRole(user, roles) {
  if (roles && roles.length && !roles.includes(user.role)) {
    throw new HttpError(403, "Anda tidak memiliki akses untuk tindakan ini.");
  }
}

module.exports = { HttpError, authenticate, authenticateToken, requireRole, createSession, revokeToken };
